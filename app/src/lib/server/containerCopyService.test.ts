import { NotFoundError, type DatabaseConnection } from 'slonik';
import { beforeEach, expect, test, vi } from 'vitest';

import { CopyPlanError, type ContainerCopyPlan } from '$lib/server/containerCopyPlan';

const mocks = vi.hoisted(() => ({
	graph: undefined as unknown,
	getContainerByGuid: vi.fn(),
	targets: new Map<string, unknown>(),
	persist: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	getContainerCopyGraph: () => async () => mocks.graph,
	getManyContainers:
		(_: string[], { guid }: { guid: string[] }) =>
		async () =>
			guid.flatMap((id) => (mocks.targets.has(id) ? [mocks.targets.get(id)] : [])),
	getContainerByGuid: (guid: string) => mocks.getContainerByGuid(guid)
}));

vi.mock('$lib/server/containerCopyPersistence', () => ({
	persistContainerCopyPlan: (plan: ContainerCopyPlan) => async () => {
		mocks.persist(plan);
		return new Map(
			[...plan].map(([originalGuid, container]) => [
				originalGuid,
				{
					...container,
					revision: 1,
					valid_currently: true,
					valid_from: new Date('2026-01-01T00:00:00.000Z')
				}
			])
		);
	}
}));

import {
	anyContainer,
	emptyGrantRecords,
	grantRecordsForRoleOn,
	memberRoles,
	payloadTypes,
	predicates,
	userGrants,
	visibility
} from '$lib/models';
import {
	ContainerCopyServiceError,
	executeContainerCopy,
	loadContainerCopyPreview
} from '$lib/server/containerCopyService';
import type { User } from '$lib/stores';

const sourceGuid = '00000000-0000-4000-8000-000000000001';
const childGuid = '00000000-0000-4000-8000-000000000002';
const organizationGuid = '10000000-0000-4000-8000-000000000000';
const otherOrganizationGuid = '10000000-0000-4000-8000-000000000001';
const creatorGuid = '20000000-0000-4000-8000-000000000000';

function container(
	guid: string,
	payload: Record<string, unknown>,
	relations: Array<{ object: string; position: number; predicate: string; subject: string }> = [],
	organization = organizationGuid
) {
	return anyContainer.parse({
		guid,
		managed_by: organization,
		organization,
		organizational_unit: null,
		payload,
		realm: 'source-realm',
		relation: relations,
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-01-01T00:00:00.000Z')
	});
}

const organization = container(organizationGuid, {
	name: 'Target organization',
	type: payloadTypes.enum.organization,
	visibility: visibility.enum.public
});
organization.realm = 'target-realm';

const sysadmin: User = {
	familyName: 'Admin',
	givenName: 'Test',
	grants: emptyGrantRecords(),
	guid: creatorGuid,
	isAuthenticated: true,
	roles: ['sysadmin'],
	settings: {}
};

const connection = {} as DatabaseConnection;

test.each([
	'matching',
	'inherited-manager',
	'other-measure',
	'no-placement',
	'global',
	'simple-scope',
	'hidden-scope',
	'foreign-scope'
] as const)('measure-scoped instantiation validates %s', async (scenario) => {
	const owner = container(childGuid, {
		type: scenario === 'simple-scope' ? 'simple_measure' : 'measure',
		title: 'Owner',
		visibility: 'members'
	});
	if (scenario === 'foreign-scope') owner.organization = otherOrganizationGuid;
	const source = container(
		sourceGuid,
		{ type: 'goal', title: 'Goal', template: true, visibility: 'public' },
		scenario === 'global'
			? []
			: [{ subject: sourceGuid, object: childGuid, predicate: 'is-provided-by', position: 0 }]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, owner] };
	mocks.targets.set(childGuid, owner);
	const other = container(otherOrganizationGuid, {
		type: 'measure',
		title: 'Other',
		visibility: 'public'
	});
	mocks.targets.set(other.guid, other);
	if (scenario === 'inherited-manager') {
		const manager = container(other.guid, {
			type: 'program',
			title: 'Manager',
			visibility: 'public'
		});
		mocks.targets.set(manager.guid, manager);
		owner.managed_by = [manager.guid];
	}
	const result = executeContainerCopy({
		request: {
			operation: 'template-instance',
			sourceGuid,
			availableIn: scenario === 'global' ? null : childGuid,
			targetManagedByGuid: scenario === 'inherited-manager' ? other.guid : undefined,
			rootPayload: source.payload,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPlacement:
				scenario === 'no-placement'
					? []
					: [
							{
								parentGuid: scenario === 'other-measure' ? other.guid : childGuid,
								predicate: 'is-part-of-measure',
								position: 0
							}
						]
		},
		connection,
		user: scenario === 'hidden-scope' ? { ...sysadmin, roles: [] } : sysadmin,
		features: ['Templating'],
		maxPlanSize: 500
	});
	if (scenario === 'matching' || scenario === 'inherited-manager' || scenario === 'simple-scope') {
		await expect(result).resolves.toMatchObject({
			payload: { template: false },
			relation: expect.arrayContaining([
				expect.objectContaining({ object: childGuid, predicate: 'is-part-of-measure' })
			])
		});
	} else {
		await expect(result).rejects.toBeInstanceOf(ContainerCopyServiceError);
		expect(mocks.persist).not.toHaveBeenCalled();
	}
});

beforeEach(() => {
	mocks.persist.mockReset();
	mocks.targets = new Map([[organizationGuid, organization]]);
	mocks.getContainerByGuid.mockReset();
	mocks.getContainerByGuid.mockImplementation((guid: string) => async () => {
		const target = mocks.targets.get(guid);
		if (!target) {
			throw new NotFoundError('Target not found', { sql: '', values: [] });
		}
		return target;
	});
});

test.each([true, false])(
	'an instance and its descendants inherit template=%s from their placement',
	async (template) => {
		const source = container(sourceGuid, {
			type: 'goal',
			title: 'Goal',
			template: true,
			visibility: 'public'
		});
		const child = container(
			childGuid,
			{ type: 'goal', title: 'Sub-goal', template: true, visibility: 'public' },
			[{ subject: childGuid, object: sourceGuid, predicate: 'is-part-of', position: 0 }]
		);
		mocks.graph = { rootGuid: sourceGuid, containers: [source, child] };
		const parent = container(crypto.randomUUID(), {
			type: 'goal',
			title: 'Parent',
			template,
			visibility: 'public'
		});
		mocks.targets.set(parent.guid, parent);
		if (source.payload.type !== payloadTypes.enum.goal) throw new Error('Expected a goal');

		await executeContainerCopy({
			request: {
				operation: 'template-instance',
				sourceGuid,
				availableIn: null,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: { ...source.payload, template: !template },
				rootPlacement: [{ parentGuid: parent.guid, predicate: 'is-part-of', position: 0 }]
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		});

		const plan = mocks.persist.mock.calls[0][0] as ContainerCopyPlan;
		expect(plan.get(sourceGuid)?.payload).toMatchObject({ template });
		expect(plan.get(childGuid)?.payload).toMatchObject({ template });
	}
);

test('derives the target envelope server-side and returns the persisted root-map entry', async () => {
	const source = container(sourceGuid, {
		title: 'Source',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	if (source.payload.type !== payloadTypes.enum.program) {
		throw new Error('Expected a program');
	}

	const root = await executeContainerCopy({
		request: {
			operation: 'copy',
			sourceGuid,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPayload: { ...source.payload, title: 'Edited' }
		},
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});

	expect(root.payload).toMatchObject({ title: 'Edited' });
	expect(root).toMatchObject({
		organization: organizationGuid,
		organizational_unit: null,
		realm: 'target-realm',
		user: [{ predicate: predicates.enum['is-creator-of'], subject: creatorGuid }]
	});
	expect(mocks.persist).toHaveBeenCalledOnce();
});

test('rejects an oversized plan before persistence', async () => {
	const structuralRelation = {
		object: sourceGuid,
		position: 0,
		predicate: predicates.enum['is-section-of'],
		subject: childGuid
	};
	const source = container(
		sourceGuid,
		{ title: 'Source', type: payloadTypes.enum.program, visibility: visibility.enum.public },
		[structuralRelation]
	);
	const child = container(
		childGuid,
		{ title: 'Child', type: payloadTypes.enum.text, visibility: visibility.enum.public },
		[structuralRelation]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, child] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxGraphSize: 500,
			maxPlanSize: 1
		})
	).rejects.toEqual(new ContainerCopyServiceError('copy_too_large'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('rejects an oversized graph after source authorization and before planning', async () => {
	const source = container(sourceGuid, {
		title: 'Source',
		type: payloadTypes.enum.text,
		visibility: visibility.enum.public
	});
	const reference = container(childGuid, {
		title: 'Reference',
		type: payloadTypes.enum.text,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [source, reference] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxGraphSize: 1,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('copy_too_large'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('fails the complete operation when any planned container cannot be created', async () => {
	const structuralRelation = {
		object: sourceGuid,
		position: 0,
		predicate: predicates.enum['is-section-of'],
		subject: childGuid
	};
	const source = container(
		sourceGuid,
		{ title: 'Source', type: payloadTypes.enum.text, visibility: visibility.enum.public },
		[structuralRelation]
	);
	const child = container(
		childGuid,
		{ title: 'Category', type: payloadTypes.enum.category, visibility: visibility.enum.public },
		[structuralRelation]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, child] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: {
				...sysadmin,
				grants: grantRecordsForRoleOn(memberRoles.enum.collaborator, organizationGuid),
				roles: []
			},
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('create_forbidden'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('uses the same opaque failure for missing and unreadable sources', async () => {
	mocks.graph = { rootGuid: sourceGuid, containers: [] };
	const publicSource = container(sourceGuid, {
		title: 'Source',
		type: payloadTypes.enum.text,
		visibility: visibility.enum.public
	});
	const copyRequest = {
		operation: 'copy' as const,
		sourceGuid,
		targetOrganizationGuid: organizationGuid,
		targetOrganizationalUnitGuid: null,
		rootPayload: publicSource.payload
	};

	await expect(
		executeContainerCopy({ request: copyRequest, connection, user: sysadmin, maxPlanSize: 500 })
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));

	const privateSource = container(sourceGuid, {
		title: 'Private source',
		type: payloadTypes.enum.text,
		visibility: visibility.enum.organization
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [privateSource] };
	await expect(
		executeContainerCopy({
			request: { ...copyRequest, rootPayload: privateSource.payload },
			connection,
			user: { ...sysadmin, roles: [] },
			maxGraphSize: 0,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('rejects missing, malformed, and cross-organization targets', async () => {
	const source = container(sourceGuid, {
		title: 'Source',
		type: payloadTypes.enum.text,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	const request = {
		operation: 'copy' as const,
		sourceGuid,
		targetOrganizationGuid: otherOrganizationGuid,
		targetOrganizationalUnitGuid: null,
		rootPayload: source.payload
	};

	await expect(
		executeContainerCopy({ request, connection, user: sysadmin, maxPlanSize: 500 })
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));

	mocks.targets.set(otherOrganizationGuid, source);
	await expect(
		executeContainerCopy({ request, connection, user: sysadmin, maxPlanSize: 500 })
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));

	const organizationalUnitGuid = '00000000-0000-4000-8000-000000000005';
	const organizationalUnit = container(
		organizationalUnitGuid,
		{
			name: 'Other unit',
			type: payloadTypes.enum.organizational_unit,
			visibility: visibility.enum.public
		},
		[],
		otherOrganizationGuid
	);
	mocks.targets.set(otherOrganizationGuid, {
		...organization,
		guid: otherOrganizationGuid,
		organization: otherOrganizationGuid,
		managed_by: [otherOrganizationGuid]
	});
	mocks.targets.set(organizationalUnitGuid, organizationalUnit);
	await expect(
		executeContainerCopy({
			request: {
				...request,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: organizationalUnitGuid
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('places a program-scoped template instance only in that program', async () => {
	const parent = container(childGuid, {
		title: 'Parent program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Template',
			type: payloadTypes.enum.program,
			visibility: visibility.enum.public
		},
		[
			{
				object: parent.guid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: sourceGuid
			}
		]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, parent] };
	mocks.targets.set(parent.guid, parent);
	if (source.payload.type !== payloadTypes.enum.program) {
		throw new Error('Expected a program template');
	}

	const root = await executeContainerCopy({
		request: {
			operation: 'template-instance',
			availableIn: parent.guid,
			rootPlacement: [
				{
					parentGuid: parent.guid,
					position: 2,
					predicate: predicates.enum['is-part-of-program']
				}
			],
			sourceGuid,
			targetManagedByGuid: parent.guid,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPayload: { ...source.payload, title: 'Edited template instance' }
		},
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});

	expect(root.payload).toMatchObject({ template: false, title: 'Edited template instance' });
	expect(mocks.persist).toHaveBeenCalledOnce();
	const plan = mocks.persist.mock.calls[0][0] as ContainerCopyPlan;
	const plannedRoot = plan.get(sourceGuid);
	expect(plannedRoot?.managed_by).toEqual([parent.guid]);
	expect(plannedRoot?.relation).toContainEqual({
		object: parent.guid,
		position: 2,
		predicate: predicates.enum['is-part-of-program'],
		subject: plannedRoot?.guid
	});
});

test('rejects a program manager outside the template availability scope', async () => {
	const availableIn = container(childGuid, {
		title: 'Available program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const otherProgram = container('00000000-0000-4000-8000-000000000003', {
		title: 'Other program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Template',
			type: payloadTypes.enum.goal,
			visibility: visibility.enum.public
		},
		[
			{
				object: availableIn.guid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: sourceGuid
			}
		]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, availableIn] };
	mocks.targets.set(availableIn.guid, availableIn);
	mocks.targets.set(otherProgram.guid, otherProgram);

	await expect(
		executeContainerCopy({
			request: {
				operation: 'template-instance',
				availableIn: availableIn.guid,
				rootPlacement: [
					{
						parentGuid: availableIn.guid,
						position: 0,
						predicate: predicates.enum['is-part-of-program']
					}
				],
				sourceGuid,
				targetManagedByGuid: otherProgram.guid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('rejects a global template instance placed directly in a program', async () => {
	const parent = container(childGuid, {
		title: 'Parent program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = container(sourceGuid, {
		template: true,
		title: 'Global template',
		type: payloadTypes.enum.report,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	mocks.targets.set(parent.guid, parent);

	await expect(
		executeContainerCopy({
			request: {
				operation: 'template-instance',
				availableIn: null,
				rootPlacement: [
					{
						parentGuid: parent.guid,
						position: 0,
						predicate: predicates.enum['is-part-of-program']
					}
				],
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('rejects a non-root template as an instance source', async () => {
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Subordinate template',
			type: payloadTypes.enum.report,
			visibility: visibility.enum.public
		},
		[
			{
				object: childGuid,
				position: 0,
				predicate: predicates.enum['is-section-of'],
				subject: sourceGuid
			}
		]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'template-instance',
				availableIn: null,
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('returns a sanitized preview of exactly the selected copy hierarchy', async () => {
	const structuralRelation = {
		object: sourceGuid,
		position: 4,
		predicate: predicates.enum['is-section-of'],
		subject: childGuid
	};
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Template',
			type: payloadTypes.enum.report,
			visibility: visibility.enum.public
		},
		[structuralRelation]
	);
	const child = container(
		childGuid,
		{
			title: 'Section',
			body: '<p>Full section content</p>',
			type: payloadTypes.enum.text,
			visibility: visibility.enum.public
		},
		[structuralRelation]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, child] };

	const preview = await loadContainerCopyPreview({
		request: { availableIn: null, sourceGuid },
		connection,
		user: sysadmin,
		maxGraphSize: 500
	});

	expect(preview.rootGuid).toBe(sourceGuid);
	expect(preview.containers).toEqual([source, child]);
	expect(preview.containers[1]).not.toBe(child);
	expect(preview.containers[1].payload).toMatchObject({ body: '<p>Full section content</p>' });
	expect(preview.rows.map(({ guid }) => guid)).toEqual([childGuid]);
	expect(preview.rows).toEqual([{ guid: childGuid, title: 'Section', type: 'text', depth: 0 }]);
});

test('omits program-scoped template branches from the preview', async () => {
	const scopedTemplateGuid = '00000000-0000-4000-8000-000000000004';
	const scopedChildGuid = '00000000-0000-4000-8000-000000000005';
	const structuralRelation = {
		object: sourceGuid,
		position: 0,
		predicate: predicates.enum['is-part-of-program'],
		subject: childGuid
	};
	const availabilityRelation = {
		object: sourceGuid,
		position: 0,
		predicate: predicates.enum['is-provided-by'],
		subject: scopedTemplateGuid
	};
	const scopedStructuralRelation = {
		object: scopedTemplateGuid,
		position: 0,
		predicate: predicates.enum['is-section-of'],
		subject: scopedChildGuid
	};
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Program template',
			type: payloadTypes.enum.program,
			visibility: visibility.enum.public
		},
		[structuralRelation, availabilityRelation]
	);
	const child = container(
		childGuid,
		{ title: 'Program child', type: payloadTypes.enum.text, visibility: visibility.enum.public },
		[structuralRelation]
	);
	const scopedTemplate = container(
		scopedTemplateGuid,
		{
			template: true,
			title: 'Scoped template',
			type: payloadTypes.enum.report,
			visibility: visibility.enum.public
		},
		[availabilityRelation, scopedStructuralRelation]
	);
	const scopedChild = container(
		scopedChildGuid,
		{ title: 'Scoped child', type: payloadTypes.enum.text, visibility: visibility.enum.public },
		[scopedStructuralRelation]
	);
	mocks.graph = {
		rootGuid: sourceGuid,
		containers: [source, child, scopedTemplate, scopedChild]
	};

	const preview = await loadContainerCopyPreview({
		request: { availableIn: null, sourceGuid },
		connection,
		user: sysadmin,
		maxGraphSize: 500
	});

	expect(preview.rows.map(({ guid }) => guid)).toEqual([childGuid]);
	expect(preview.containers.map(({ guid }) => guid)).toEqual([sourceGuid, childGuid]);
	expect(preview.containers.flatMap(({ relation }) => relation)).toEqual([
		structuralRelation,
		structuralRelation
	]);
});

test('does not expose unreadable descendants or reference-only containers', async () => {
	const referenceGuid = '00000000-0000-4000-8000-000000000009';
	const relations = [
		{ subject: childGuid, object: sourceGuid, predicate: 'is-section-of', position: 0 },
		{ subject: sourceGuid, object: referenceGuid, predicate: 'is-measured-by', position: 0 }
	];
	const source = container(
		sourceGuid,
		{ type: 'report', title: 'Root', template: true, visibility: 'public' },
		relations
	);
	const hidden = container(
		childGuid,
		{ type: 'text', title: 'Secret', visibility: 'creator' },
		relations
	);
	const reference = container(
		referenceGuid,
		{ type: 'indicator', title: 'Private reference', unit: '%', visibility: 'creator' },
		relations
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, hidden, reference] };
	const preview = await loadContainerCopyPreview({
		request: { sourceGuid, availableIn: null },
		connection,
		user: { ...sysadmin, roles: [] },
		maxGraphSize: 500
	});
	expect(preview.containers).toEqual([{ ...source, relation: [] }]);
	expect(preview.rows).toEqual([]);
	expect(source.relation).toEqual(relations);
});

test('keeps preview branches together and visits shared or cyclic descendants once', async () => {
	const siblingGuid = '00000000-0000-4000-8000-000000000004';
	const grandchildGuid = '00000000-0000-4000-8000-000000000005';
	const relations = [
		{ object: sourceGuid, subject: siblingGuid, position: 1, predicate: 'is-section-of' },
		{ object: sourceGuid, subject: childGuid, position: 0, predicate: 'is-section-of' },
		{ object: childGuid, subject: grandchildGuid, position: 0, predicate: 'is-section-of' },
		{ object: siblingGuid, subject: grandchildGuid, position: 0, predicate: 'is-section-of' },
		{ object: grandchildGuid, subject: childGuid, position: 0, predicate: 'is-section-of' }
	];
	mocks.graph = {
		rootGuid: sourceGuid,
		containers: [
			container(sourceGuid, { type: 'report', title: 'Root', template: true }, relations),
			container(siblingGuid, { type: 'text', title: 'B' }, relations),
			container(grandchildGuid, { type: 'text', title: 'A child' }, relations),
			container(childGuid, { type: 'text', title: 'A' }, relations)
		]
	};
	const preview = await loadContainerCopyPreview({
		request: { sourceGuid, availableIn: null },
		connection,
		user: sysadmin,
		maxGraphSize: 500
	});
	expect(preview.rows).toEqual([
		{ guid: childGuid, title: 'A', type: 'text', depth: 0 },
		{ guid: grandchildGuid, title: 'A child', type: 'text', depth: 1 },
		{ guid: siblingGuid, title: 'B', type: 'text', depth: 0 }
	]);
});

test.each(['missing', 'other organization', 'unreadable', 'duplicate'])(
	'rejects a %s placement before persistence',
	async (scenario) => {
		const source = container(sourceGuid, {
			type: 'report',
			title: 'Template',
			template: true,
			visibility: 'public'
		});
		mocks.graph = { rootGuid: sourceGuid, containers: [source] };
		if (scenario !== 'missing') {
			mocks.targets.set(
				childGuid,
				container(
					childGuid,
					{
						type: 'program',
						title: 'Parent',
						visibility: scenario === 'unreadable' ? 'creator' : 'public'
					},
					[],
					scenario === 'other organization' ? otherOrganizationGuid : organizationGuid
				)
			);
		}
		const placement = {
			parentGuid: childGuid,
			predicate: predicates.enum['is-part-of-program'],
			position: 0
		};
		await expect(
			executeContainerCopy({
				request: {
					operation: 'template-instance',
					sourceGuid,
					availableIn: null,
					targetOrganizationGuid: organizationGuid,
					targetOrganizationalUnitGuid: null,
					rootPayload: source.payload,
					rootPlacement: scenario === 'duplicate' ? [placement, placement] : [placement]
				},
				connection,
				user: scenario === 'unreadable' ? { ...sysadmin, roles: [] } : sysadmin,
				maxPlanSize: 500
			})
		).rejects.toMatchObject({ code: 'invalid_target' });
		expect(mocks.persist).not.toHaveBeenCalled();
	}
);

test.each([
	['is-part-of-program', 'program', true],
	['is-part-of-program', 'report', false],
	['is-part-of-program', 'text', false],
	['is-part-of-measure', 'measure', true],
	['is-part-of-measure', 'simple_measure', true],
	['is-part-of-measure', 'program', false],
	['is-part-of', 'report', true],
	['is-section-of', 'report', true]
] as const)('validates %s placement under %s', async (predicate, parentType, valid) => {
	const parent = container(childGuid, {
		type: parentType,
		title: 'Parent',
		visibility: 'public'
	});
	const availableIn =
		predicate === 'is-part-of-program' && parentType === 'program' ? childGuid : null;
	const source = container(
		sourceGuid,
		{
			type: 'report',
			title: 'Template',
			template: true,
			visibility: 'public'
		},
		availableIn
			? [
					{
						object: availableIn,
						position: 0,
						predicate: predicates.enum['is-provided-by'],
						subject: sourceGuid
					}
				]
			: []
	);
	mocks.graph = { rootGuid: sourceGuid, containers: availableIn ? [source, parent] : [source] };
	mocks.targets.set(childGuid, parent);
	const result = executeContainerCopy({
		request: {
			operation: 'template-instance',
			sourceGuid,
			availableIn,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPayload: source.payload,
			rootPlacement: [{ parentGuid: childGuid, predicate, position: 0 }]
		},
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});
	if (valid) {
		await expect(result).resolves.toMatchObject({ payload: { template: false } });
		expect(mocks.persist).toHaveBeenCalledOnce();
	} else {
		await expect(result).rejects.toMatchObject({ code: 'invalid_target' });
		expect(mocks.persist).not.toHaveBeenCalled();
	}
});

test('creates a template through the service and rejects existing templates', async () => {
	const source = container(sourceGuid, {
		title: 'Program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	if (source.payload.type !== payloadTypes.enum.program) {
		throw new Error('Expected a program');
	}

	const root = await executeContainerCopy({
		request: {
			operation: 'create-template',
			sourceGuid,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPayload: { ...source.payload, title: 'Edited template' }
		},
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});

	expect(root.payload).toMatchObject({
		template: true,
		title: 'Edited template'
	});

	const existingTemplate = container(sourceGuid, {
		template: true,
		title: 'Existing template',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [existingTemplate] };
	await expect(
		executeContainerCopy({
			request: {
				operation: 'create-template',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: existingTemplate.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('unsupported_copy_source'));
});

test('requires a scoped template instance to name its readable program', async () => {
	const programGuid = childGuid;
	const program = container(programGuid, {
		title: 'Program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Scoped template',
			type: payloadTypes.enum.report,
			visibility: visibility.enum.public
		},
		[
			{
				object: programGuid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: sourceGuid
			}
		]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, program] };

	const request = {
		operation: 'template-instance' as const,
		availableIn: programGuid,
		sourceGuid,
		targetOrganizationGuid: organizationGuid,
		targetOrganizationalUnitGuid: null,
		rootPayload: { ...source.payload, title: 'Instance' }
	};

	await expect(
		executeContainerCopy({ request, connection, user: sysadmin, maxPlanSize: 500 })
	).resolves.toMatchObject({ payload: { template: false, title: 'Instance' } });
	expect(mocks.getContainerByGuid).toHaveBeenCalledOnce();
	expect(mocks.getContainerByGuid).toHaveBeenCalledWith(organizationGuid);

	await expect(
		executeContainerCopy({
			request: { ...request, availableIn: null },
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));

	source.relation.push({
		object: otherOrganizationGuid,
		position: 0,
		predicate: predicates.enum['is-provided-by'],
		subject: sourceGuid
	});
	await expect(
		executeContainerCopy({ request, connection, user: sysadmin, maxPlanSize: 500 })
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
});

function includedTemplate(scopeGuid: string) {
	return container(
		sourceGuid,
		{
			template: true,
			title: 'Included template',
			type: payloadTypes.enum.goal,
			visibility: visibility.enum.public
		},
		[
			{
				object: scopeGuid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: sourceGuid
			}
		],
		otherOrganizationGuid
	);
}

test('places an instance of a template included in a program from another organization there', async () => {
	const program = container(childGuid, {
		title: 'Program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = includedTemplate(program.guid);
	// The copy graph only follows provided templates, so it does not reach the program.
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	mocks.targets.set(program.guid, program);

	const request = {
		availableIn: program.guid,
		rootPlacement: [
			{ parentGuid: program.guid, position: 0, predicate: predicates.enum['is-part-of-program'] }
		],
		sourceGuid,
		targetManagedByGuid: program.guid,
		targetOrganizationGuid: organizationGuid,
		targetOrganizationalUnitGuid: null
	};

	await expect(
		loadContainerCopyPreview({
			features: ['Templating'],
			request,
			connection,
			user: sysadmin,
			maxGraphSize: 500
		})
	).resolves.toMatchObject({ rootGuid: sourceGuid });

	await executeContainerCopy({
		features: ['Templating'],
		request: { ...request, operation: 'template-instance', rootPayload: source.payload },
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});

	const plannedRoot = (mocks.persist.mock.calls[0][0] as ContainerCopyPlan).get(sourceGuid);
	expect(plannedRoot?.organization).toBe(organizationGuid);
	expect(plannedRoot?.relation.map(({ object, predicate }) => [predicate, object])).toEqual([
		[predicates.enum['is-copy-of'], sourceGuid],
		[predicates.enum['is-part-of-program'], program.guid]
	]);
});

test('places an instance of a template that the instance includes from its original there', async () => {
	const program = container(childGuid, {
		title: 'Instance of the program template',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const programTemplateGuid = '00000000-0000-4000-8000-000000000097';
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Goal template of the program template',
			type: payloadTypes.enum.goal,
			visibility: visibility.enum.members
		},
		[
			{
				object: programTemplateGuid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: sourceGuid
			},
			{
				object: program.guid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: sourceGuid
			}
		]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	mocks.targets.set(program.guid, program);
	const request = {
		availableIn: program.guid,
		operation: 'template-instance' as const,
		rootPayload: source.payload,
		rootPlacement: [
			{ parentGuid: program.guid, position: 0, predicate: predicates.enum['is-part-of-program'] }
		],
		sourceGuid,
		targetManagedByGuid: program.guid,
		targetOrganizationGuid: organizationGuid,
		targetOrganizationalUnitGuid: null
	};

	await executeContainerCopy({
		features: ['Templating'],
		request,
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});
	const plannedRoot = (mocks.persist.mock.calls[0][0] as ContainerCopyPlan).get(sourceGuid);
	expect(plannedRoot?.relation.map(({ object, predicate }) => [predicate, object])).toEqual([
		[predicates.enum['is-copy-of'], sourceGuid],
		[predicates.enum['is-part-of-program'], program.guid]
	]);

	await expect(
		executeContainerCopy({ request, connection, user: sysadmin, maxPlanSize: 500 })
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
});

test('rejects included templates without template workspaces', async () => {
	const program = container(childGuid, {
		title: 'Program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = includedTemplate(program.guid);
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	mocks.targets.set(program.guid, program);

	await expect(
		loadContainerCopyPreview({
			request: { availableIn: program.guid, sourceGuid },
			connection,
			user: sysadmin,
			maxGraphSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
});

test('rejects a template included in another program', async () => {
	const program = container(childGuid, {
		title: 'Program',
		type: payloadTypes.enum.program,
		visibility: visibility.enum.public
	});
	const source = includedTemplate('00000000-0000-4000-8000-000000000099');
	mocks.graph = { rootGuid: sourceGuid, containers: [source] };
	mocks.targets.set(program.guid, program);

	await expect(
		executeContainerCopy({
			features: ['Templating'],
			request: {
				operation: 'template-instance',
				availableIn: program.guid,
				sourceGuid,
				targetManagedByGuid: program.guid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('source_unavailable'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test.each([
	{ features: ['Templating'], kept: ['same organization', 'public', 'provided by a program'] },
	{ features: [], kept: [] }
])(
	'an instance of a program template keeps the inclusions $kept with features $features',
	async ({ features, kept }) => {
		const otherProgramGuid = '00000000-0000-4000-8000-000000000098';
		const includedTemplates = [
			{ guid: '00000000-0000-4000-8000-0000000000a1', name: 'same organization' },
			{ guid: '00000000-0000-4000-8000-0000000000a2', name: 'public' },
			{ guid: '00000000-0000-4000-8000-0000000000a3', name: 'not public' },
			{ guid: '00000000-0000-4000-8000-0000000000a4', name: 'provided by a program' }
		].map(({ guid, name }) => {
			const inclusion = {
				object: sourceGuid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: guid
			};
			return {
				inclusion,
				name,
				template: container(
					guid,
					{
						template: true,
						title: name,
						type: payloadTypes.enum.goal,
						visibility:
							name === 'public' || name === 'provided by a program'
								? visibility.enum.public
								: visibility.enum.members
					},
					name === 'provided by a program'
						? [
								inclusion,
								{
									object: otherProgramGuid,
									position: 0,
									predicate: predicates.enum['is-provided-by'],
									subject: guid
								}
							]
						: [inclusion],
					name === 'same organization' ? organizationGuid : otherOrganizationGuid
				)
			};
		});
		const source = container(
			sourceGuid,
			{
				template: true,
				title: 'Program template',
				type: payloadTypes.enum.program,
				visibility: visibility.enum.public
			},
			includedTemplates.map(({ inclusion }) => inclusion),
			otherOrganizationGuid
		);
		mocks.graph = {
			rootGuid: sourceGuid,
			containers: [source, ...includedTemplates.map(({ template }) => template)]
		};

		await executeContainerCopy({
			features,
			request: {
				operation: 'template-instance',
				availableIn: null,
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		});

		const plan = mocks.persist.mock.calls[0][0] as ContainerCopyPlan;
		const plannedRoot = plan.get(sourceGuid)!;
		expect([...plan.keys()]).toEqual([sourceGuid]);
		expect(
			plannedRoot.relation.filter(
				({ predicate }) => predicate === predicates.enum['is-included-in']
			)
		).toEqual(
			includedTemplates
				.filter(({ name }) => kept.includes(name))
				.map(({ inclusion }) => ({ ...inclusion, object: plannedRoot.guid }))
		);
	}
);

test.each([
	{ features: ['Templating'], included: ['public'], copied: ['not public'] },
	{ features: [], included: [], copied: ['public', 'not public'] }
])(
	'an instance of a program template includes the provided templates $included with features $features',
	async ({ copied, features, included }) => {
		const providedTemplates = [
			{ guid: '00000000-0000-4000-8000-0000000000b1', name: 'public' },
			{ guid: '00000000-0000-4000-8000-0000000000b2', name: 'not public' }
		].map(({ guid, name }) => {
			const provision = {
				object: sourceGuid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: guid
			};
			return {
				name,
				provision,
				template: container(
					guid,
					{
						template: true,
						title: name,
						type: payloadTypes.enum.goal,
						visibility: name === 'public' ? visibility.enum.public : visibility.enum.members
					},
					[provision],
					otherOrganizationGuid
				)
			};
		});
		// A public program template of another organization, instanced in the target organization.
		const source = container(
			sourceGuid,
			{
				template: true,
				title: 'Program template',
				type: payloadTypes.enum.program,
				visibility: visibility.enum.public
			},
			providedTemplates.map(({ provision }) => provision),
			otherOrganizationGuid
		);
		mocks.graph = {
			rootGuid: sourceGuid,
			containers: [source, ...providedTemplates.map(({ template }) => template)]
		};

		await executeContainerCopy({
			features,
			request: {
				operation: 'template-instance',
				availableIn: null,
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		});

		const plan = mocks.persist.mock.calls[0][0] as ContainerCopyPlan;
		const plannedRoot = plan.get(sourceGuid)!;
		const guidOf = (name: string) => providedTemplates.find((t) => t.name === name)!.template.guid;
		expect([...plan.keys()]).toEqual([sourceGuid, ...copied.map(guidOf).sort()]);
		expect(
			plannedRoot.relation.filter(
				({ predicate }) => predicate === predicates.enum['is-included-in']
			)
		).toEqual(
			included.map((name) => ({
				object: plannedRoot.guid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: guidOf(name)
			}))
		);
	}
);

test('rejects instantiating a scoped template into another organization', async () => {
	const programGuid = childGuid;
	const program = container(
		programGuid,
		{
			title: 'Foreign program',
			type: payloadTypes.enum.program,
			visibility: visibility.enum.public
		},
		[],
		otherOrganizationGuid
	);
	const source = container(
		sourceGuid,
		{
			template: true,
			title: 'Foreign scoped template',
			type: payloadTypes.enum.report,
			visibility: visibility.enum.public
		},
		[
			{
				object: programGuid,
				position: 0,
				predicate: predicates.enum['is-provided-by'],
				subject: sourceGuid
			}
		],
		otherOrganizationGuid
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [source, program] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'template-instance',
				availableIn: programGuid,
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: source.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('invalid_target'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test.each([
	{ scenario: 'an admin', keepsScope: true },
	{ scenario: 'a member who may update the scope', keepsScope: true },
	{ scenario: 'a member who may not update the scope', keepsScope: false },
	{ scenario: 'a copy into another organization', keepsScope: false },
	{ scenario: 'a copy that is no template', keepsScope: false }
] as const)(
	'a copied template stays available in its scope for $scenario: $keepsScope',
	async ({ scenario, keepsScope }) => {
		const scopeOrganization =
			scenario === 'a copy into another organization' ? otherOrganizationGuid : organizationGuid;
		const program = container(
			childGuid,
			{ title: 'Program', type: payloadTypes.enum.program, visibility: visibility.enum.public },
			[],
			scopeOrganization
		);
		const source = container(
			sourceGuid,
			{
				template: true,
				title: 'Template',
				type: payloadTypes.enum.goal,
				visibility: visibility.enum.public
			},
			[
				{
					object: program.guid,
					position: 0,
					predicate: predicates.enum['is-provided-by'],
					subject: sourceGuid
				}
			],
			scopeOrganization
		);
		if (source.payload.type !== payloadTypes.enum.goal) {
			throw new Error('Expected a goal template');
		}
		mocks.graph = { rootGuid: sourceGuid, containers: [source, program] };

		const isMember = scenario.startsWith('a member');
		const memberGrant = (self: string[]) =>
			userGrants.parse({
				admin: false,
				member: true,
				organization_manager: false,
				own: [],
				scope_sourced: true,
				self,
				source: organizationGuid,
				sources: [organizationGuid],
				subordinates: ['create', 'read', 'update']
			});
		if (isMember) {
			mocks.targets.set(organizationGuid, { ...organization, user_grant: memberGrant(['read']) });
			if (scenario === 'a member who may update the scope') {
				program.user_grant = memberGrant(['read', 'update']);
			}
		}

		await executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: { ...source.payload, template: scenario !== 'a copy that is no template' }
			},
			connection,
			user: isMember
				? {
						...sysadmin,
						grants: grantRecordsForRoleOn(memberRoles.enum.collaborator, organizationGuid),
						roles: []
					}
				: sysadmin,
			maxPlanSize: 500
		});

		const plannedRoot = (mocks.persist.mock.calls[0][0] as ContainerCopyPlan).get(sourceGuid);
		const scope = {
			object: program.guid,
			position: 0,
			predicate: predicates.enum['is-provided-by'],
			subject: plannedRoot?.guid
		};
		if (keepsScope) {
			expect(plannedRoot?.relation).toContainEqual(scope);
		} else {
			expect(plannedRoot?.relation).not.toContainEqual(scope);
		}
	}
);

test('retains public and same-organization collection references only', async () => {
	const privateItemGuid = '00000000-0000-4000-8000-000000000010';
	const publicItemGuid = '00000000-0000-4000-8000-000000000011';
	const localItemGuid = '00000000-0000-4000-8000-000000000012';
	const privateTemplateGuid = '00000000-0000-4000-8000-000000000013';
	const publicTemplateGuid = '00000000-0000-4000-8000-000000000014';
	const localTemplateGuid = '00000000-0000-4000-8000-000000000015';
	const scopedTemplateGuid = '00000000-0000-4000-8000-000000000016';
	const source = container(sourceGuid, {
		allowSearch: false,
		allowSort: false,
		filter: {},
		item: [privateItemGuid, publicItemGuid, localItemGuid],
		listType: 'wall',
		newItemTemplate: [
			privateTemplateGuid,
			publicTemplateGuid,
			localTemplateGuid,
			scopedTemplateGuid
		],
		showDescription: false,
		sort: 'alpha',
		terms: '',
		title: 'Collection',
		type: payloadTypes.enum.custom_collection,
		visibility: visibility.enum.public
	});
	const references = [
		container(
			privateItemGuid,
			{ title: 'Private foreign item', type: payloadTypes.enum.text },
			[],
			otherOrganizationGuid
		),
		container(
			publicItemGuid,
			{
				title: 'Public foreign item',
				type: payloadTypes.enum.text,
				visibility: visibility.enum.public
			},
			[],
			otherOrganizationGuid
		),
		container(localItemGuid, { title: 'Private local item', type: payloadTypes.enum.text }),
		container(
			privateTemplateGuid,
			{ template: true, title: 'Private foreign template', type: payloadTypes.enum.program },
			[],
			otherOrganizationGuid
		),
		container(
			publicTemplateGuid,
			{
				template: true,
				title: 'Public foreign template',
				type: payloadTypes.enum.program,
				visibility: visibility.enum.public
			},
			[],
			otherOrganizationGuid
		),
		container(localTemplateGuid, {
			template: true,
			title: 'Private local template',
			type: payloadTypes.enum.program
		}),
		container(
			scopedTemplateGuid,
			{
				template: true,
				title: 'Program-scoped template',
				type: payloadTypes.enum.program
			},
			[
				{
					object: childGuid,
					position: 0,
					predicate: predicates.enum['is-provided-by'],
					subject: scopedTemplateGuid
				}
			]
		)
	];
	mocks.graph = { rootGuid: sourceGuid, containers: [source, ...references] };

	const root = await executeContainerCopy({
		request: {
			operation: 'copy',
			sourceGuid,
			targetOrganizationGuid: organizationGuid,
			targetOrganizationalUnitGuid: null,
			rootPayload: source.payload
		},
		connection,
		user: sysadmin,
		maxPlanSize: 500
	});

	expect(root.payload).toMatchObject({
		item: [publicItemGuid, localItemGuid],
		newItemTemplate: [publicTemplateGuid, localTemplateGuid]
	});
});

test('rejects organization roots and duplicate individual profiles before persistence', async () => {
	mocks.graph = { rootGuid: organizationGuid, containers: [organization] };
	await expect(
		executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid: organizationGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: organization.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('unsupported_copy_source'));

	const profileGuid = '00000000-0000-4000-8000-000000000004';
	const profileRelation = {
		object: sourceGuid,
		position: 0,
		predicate: predicates.enum['is-individual-profile-of'],
		subject: profileGuid
	};
	const organizationalUnit = container(
		sourceGuid,
		{
			name: 'Unit',
			type: payloadTypes.enum.organizational_unit,
			visibility: visibility.enum.public
		},
		[profileRelation]
	);
	mocks.graph = { rootGuid: sourceGuid, containers: [organizationalUnit] };
	await expect(
		executeContainerCopy({
			request: { operation: 'individual-profile', sourceGuid },
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('individual_profile_exists'));

	const existingProfile = container(
		profileGuid,
		{
			name: 'Individual profile',
			type: payloadTypes.enum.organizational_unit,
			visibility: visibility.enum.public
		},
		[profileRelation]
	);
	mocks.graph = { rootGuid: profileGuid, containers: [existingProfile] };
	await expect(
		executeContainerCopy({
			request: { operation: 'individual-profile', sourceGuid: profileGuid },
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new ContainerCopyServiceError('unsupported_copy_source'));
	expect(mocks.persist).not.toHaveBeenCalled();
});

test('rejects actual data roots before persistence', async () => {
	const actualData = container(sourceGuid, {
		indicator: childGuid,
		title: 'Actual data',
		type: payloadTypes.enum.actual_data,
		visibility: visibility.enum.organization
	});
	mocks.graph = { rootGuid: sourceGuid, containers: [actualData] };

	await expect(
		executeContainerCopy({
			request: {
				operation: 'copy',
				sourceGuid,
				targetOrganizationGuid: organizationGuid,
				targetOrganizationalUnitGuid: null,
				rootPayload: actualData.payload
			},
			connection,
			user: sysadmin,
			maxPlanSize: 500
		})
	).rejects.toEqual(new CopyPlanError('unsupported_copy_source'));
	expect(mocks.persist).not.toHaveBeenCalled();
});
