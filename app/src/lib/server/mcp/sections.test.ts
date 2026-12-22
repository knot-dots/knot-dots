import { locale } from 'svelte-i18n';
import { beforeEach, expect, test, vi } from 'vitest';
import { anyContainer, emptyGrantRecords, type AnyPayload, type Container } from '$lib/models';
import type { McpAuth } from '$lib/server/mcp/auth';

const mocks = vi.hoisted(() => ({
	changeManyContainerRelations: vi.fn(),
	containers: new Map<string, Container<AnyPayload>>(),
	createAuthorizedContainer: vi.fn(),
	deniedUpdates: new Set<string>(),
	features: [] as string[],
	getUserFeatures: vi.fn(),
	podFeatures: [] as string[],
	recordMcpWriteEvent: vi.fn(),
	transactionConnection: { transaction: true },
	unreadableGuids: new Set<string>(),
	updateContainer: vi.fn()
}));

vi.mock('$lib/authorization', () => ({
	default: () => {
		const isDenied = (action: string, subject: Container<AnyPayload>) =>
			(action === 'read' && mocks.unreadableGuids.has(subject.guid)) ||
			(action === 'update' && mocks.deniedUpdates.has(subject.guid));
		return {
			can: (action: string, subject: Container<AnyPayload>) => !isDenied(action, subject),
			cannot: isDenied
		};
	}
}));
vi.mock('$lib/server/computeManagedBy', () => ({
	applyComputedManagedBy: async (_connection: unknown, containers: unknown[]) => containers
}));
vi.mock('$lib/server/containerCreation', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/containerCreation')>()),
	createAuthorizedContainer: mocks.createAuthorizedContainer
}));
vi.mock('$lib/server/db', () => ({
	changeManyContainerRelations:
		(
			changes: unknown,
			{ afterChange }: { afterChange?: (connection: unknown) => Promise<void> } = {}
		) =>
		async () => {
			mocks.changeManyContainerRelations(changes);
			await afterChange?.(mocks.transactionConnection);
		},
	ContainerRevisionConflictError: class ContainerRevisionConflictError extends Error {},
	getContainerByGuid: (guid: string) => async () => {
		const container = mocks.containers.get(guid);
		if (!container) {
			const { NotFoundError } = await import('slonik');
			throw new NotFoundError('Resource not found.', { sql: '', values: [] });
		}
		return container;
	},
	getManyContainers:
		(_organizations: string[], { guid }: { guid: string[] }) =>
		async () =>
			guid.map((value) => mocks.containers.get(value)).filter(Boolean),
	recordMcpWriteEvent: (event: unknown) => async (connection: unknown) =>
		mocks.recordMcpWriteEvent(event, connection),
	updateContainer: (container: unknown, options: unknown) => async () =>
		mocks.updateContainer(container, options)
}));
vi.mock('$lib/server/features', () => ({
	getFeatures: () => mocks.podFeatures,
	getUserFeatures: mocks.getUserFeatures
}));
vi.mock('$lib/server/mcp/userContext', () => ({
	loadMcpUserContext: async (_connection: unknown, userId: string) => ({
		familyName: '',
		givenName: '',
		grants: emptyGrantRecords(),
		guid: userId,
		isAuthenticated: true,
		roles: [],
		settings: { features: ['ResourceV2'] }
	})
}));

import {
	addSectionInput,
	reorderSectionsInput,
	updateSectionInput
} from '$lib/server/mcp/contracts/sections';
import { addMcpSection, reorderMcpSections, updateMcpSection } from '$lib/server/mcp/sections';

// Like hooks.server.ts, as containerOfType resolves the default titles.
locale.set('de');

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const unitGuid = '00000000-0000-4000-8000-000000000002';
const measureGuid = '00000000-0000-4000-8000-000000000003';
const goalGuid = '00000000-0000-4000-8000-000000000004';
const measureGoalGuid = '00000000-0000-4000-8000-000000000005';
const simpleMeasureGuid = '00000000-0000-4000-8000-000000000006';
const taskGuid = '00000000-0000-4000-8000-000000000007';
const textGuid = '00000000-0000-4000-8000-000000000008';
const existingSectionGuid = '00000000-0000-4000-8000-000000000009';
const userId = '00000000-0000-4000-8000-00000000000a';
const tokenId = '00000000-0000-4000-8000-00000000000b';
const createdGuid = '00000000-0000-4000-8000-00000000000c';
const listGuid = '00000000-0000-4000-8000-00000000000d';
const clientId = 'knot-dots-mcp';

type Relation = { object: string; position: number; predicate: string; subject: string };

function container(
	guid: string,
	payload: unknown,
	{
		organizationalUnit = null,
		relation = []
	}: { organizationalUnit?: string | null; relation?: Relation[] } = {}
): Container<AnyPayload> {
	return anyContainer.parse({
		guid,
		managed_by: [organizationalUnit ?? organizationGuid],
		organization: organizationGuid,
		organizational_unit: organizationalUnit,
		payload,
		realm: 'test',
		relation,
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-11-10T00:00:00.000Z')
	});
}

function section(guid: string, parentGuid: string, position: number): Relation {
	return { object: parentGuid, position, predicate: 'is-section-of', subject: guid };
}

function store(...containers: Container<AnyPayload>[]) {
	for (const value of containers) {
		mocks.containers.set(value.guid, value);
	}
}

function add(input: Record<string, unknown>, auth: McpAuth = { tokenId, userId }) {
	return addMcpSection({ ...addSectionInput.parse(input), ...auth })({} as never);
}

function update(
	input: Record<string, unknown>,
	expectedRevision = 1,
	auth: McpAuth = { tokenId, userId }
) {
	return updateMcpSection({
		...updateSectionInput.parse({ expectedRevision, guid: existingSectionGuid, ...input }),
		...auth
	})({} as never);
}

function updatedPayload() {
	return mocks.updateContainer.mock.calls[0][0].payload;
}

function createdData() {
	return mocks.createAuthorizedContainer.mock.calls[0][0].data;
}

beforeEach(() => {
	mocks.containers.clear();
	store(
		container(organizationGuid, { name: 'Anytown', type: 'organization' }),
		container(
			unitGuid,
			{
				geometry: '00000000-0000-4000-8000-0000000000ff',
				name: 'Old town',
				type: 'organizational_unit'
			},
			{ organizationalUnit: unitGuid }
		),
		container(
			measureGuid,
			{ title: 'Cycle paths', type: 'measure' },
			{ relation: [section(textGuid, measureGuid, 3)] }
		),
		container(
			textGuid,
			{ title: 'Background', type: 'text' },
			{
				relation: [section(textGuid, measureGuid, 3)]
			}
		),
		container(goalGuid, { title: 'Climate neutrality', type: 'goal' }),
		container(
			measureGoalGuid,
			{ title: 'Fewer cars', type: 'goal' },
			{
				relation: [
					{
						object: measureGuid,
						position: 0,
						predicate: 'is-part-of-measure',
						subject: measureGoalGuid
					}
				]
			}
		),
		container(simpleMeasureGuid, { title: 'Bike racks', type: 'simple_measure' }),
		container(taskGuid, { title: 'Plan the route', type: 'task' }),
		container(listGuid, { item: [], title: 'Mobility', type: 'indicator_list' })
	);
	mocks.changeManyContainerRelations.mockReset();
	mocks.deniedUpdates.clear();
	mocks.unreadableGuids.clear();
	mocks.features = [];
	mocks.podFeatures = [];
	mocks.getUserFeatures.mockReset();
	mocks.getUserFeatures.mockImplementation(async () => mocks.features);
	mocks.recordMcpWriteEvent.mockReset();
	mocks.createAuthorizedContainer.mockReset();
	mocks.createAuthorizedContainer.mockImplementation(({ afterCreate, data }) => async () => {
		const created = { ...data, guid: createdGuid, revision: 1, user: [] };
		await afterCreate?.(created, mocks.transactionConnection);
		return created;
	});
	mocks.updateContainer.mockReset();
	mocks.updateContainer.mockImplementation(async (next, { afterUpdate }) => {
		const updated = { ...next, revision: 2 };
		await afterUpdate?.(updated, mocks.transactionConnection);
		return updated;
	});
});

test.each([
	['administrative_area_basic_data', organizationGuid, {}, 'Basisinformationen'],
	['demographic_data', unitGuid, {}, 'Basisindikatoren'],
	['effect_collection', measureGuid, {}, 'Wirkung'],
	['effect_collection', simpleMeasureGuid, {}, 'Wirkung'],
	['goal_collection', measureGuid, {}, 'Ziele'],
	['indicator_collection', organizationGuid, {}, 'Indikatoren'],
	['indicator_collection', listGuid, {}, 'Indikatoren'],
	['indicator_list_figures', listGuid, {}, 'Kennzahl'],
	['map', unitGuid, {}, 'Gebietsgrenze'],
	['measure_collection', organizationGuid, {}, 'Maßnahmen'],
	['objective_collection', goalGuid, {}, 'Gewünschte Entwicklung'],
	['program_collection', organizationGuid, {}, 'Programme'],
	[
		'progress',
		goalGuid,
		{ measurement: 'subordinateObjects', objectType: 'measure' },
		'Fortschritt'
	],
	['resource_collection', simpleMeasureGuid, {}, 'Ressourcen'],
	[
		'resource_data_collection',
		measureGuid,
		{ resourceDataType: 'resource_data_type.actual_resource_allocation' },
		'Verwendete Ressourcen'
	],
	['summary', goalGuid, {}, 'Zusammenfassung'],
	['task_collection', measureGuid, {}, 'Aufgaben']
])('adds a %s section with its German title', async (type, parentGuid, options, title) => {
	if (type === 'resource_data_collection') {
		mocks.features = ['ResourceV2'];
	}

	const output = await add({ parentGuid, type, ...options });

	expect(createdData()).toMatchObject({
		payload: { ...options, title, type },
		relation: [
			{
				object: parentGuid,
				position: parentGuid === measureGuid ? 4 : 0,
				predicate: 'is-section-of'
			}
		]
	});
	expect(output).toMatchObject({ guid: createdGuid, label: title, revision: 1, type });
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
		{ containerGuid: createdGuid, revision: 1, tokenId, tool: 'add_section', userId },
		mocks.transactionConnection
	);
});

test('decides about resource sections with the features of the token owner', async () => {
	await add({ parentGuid: simpleMeasureGuid, type: 'resource_collection' });

	expect(mocks.getUserFeatures).toHaveBeenCalledExactlyOnceWith({ features: ['ResourceV2'] });
});

test('decides about resource sections with the features of the deployment', async () => {
	mocks.podFeatures = ['ResourceV2'];

	await expect(add({ parentGuid: simpleMeasureGuid, type: 'resource_collection' })).rejects.toThrow(
		'With resource planning, add a resource_data_collection instead.'
	);
});

test('adds a section for an OAuth client', async () => {
	await add({ parentGuid: measureGuid, type: 'goal_collection' }, { clientId, userId });

	expect(createdData().payload).not.toHaveProperty('clientId');
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
		{ clientId, containerGuid: createdGuid, revision: 1, tool: 'add_section', userId },
		mocks.transactionConnection
	);
});

test('adds the section of an organizational unit to the unit', async () => {
	await add({ parentGuid: unitGuid, type: 'map' });

	expect(createdData()).toMatchObject({ organizational_unit: unitGuid });
});

test('titles a task collection below a task as subtasks', async () => {
	await add({ parentGuid: taskGuid, type: 'task_collection' });

	expect(createdData().payload.title).toBe('Unteraufgaben');
});

test('keeps a chosen color and visibility', async () => {
	await add({
		color: 'color.blue',
		parentGuid: measureGuid,
		type: 'goal_collection',
		visibility: 'members'
	});

	expect(createdData().payload).toMatchObject({ color: 'color.blue', visibility: 'members' });
});

test('titles a budget like the heading of its section', async () => {
	mocks.features = ['ResourceV2'];

	await add({
		parentGuid: goalGuid,
		resourceDataType: 'resource_data_type.budget',
		type: 'resource_data_collection'
	});

	expect(createdData().payload.title).toBe('Budget');
});

test.each([
	[
		'goal_collection',
		goalGuid,
		'Sections of type goal_collection can only be added to containers of type measure, simple_measure.'
	],
	[
		'progress',
		simpleMeasureGuid,
		'Sections of type progress can only be added to containers of type goal, measure.'
	],
	[
		'map',
		measureGuid,
		'Sections of type map can only be added to containers of type organization, organizational_unit.'
	]
])('rejects a %s section in a parent of another type', async (type, parentGuid, message) => {
	await expect(add({ parentGuid, type })).rejects.toThrow(message);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('rejects a parent the user cannot find', async () => {
	await expect(
		add({ parentGuid: '00000000-0000-4000-8000-0000000000ee', type: 'goal_collection' })
	).rejects.toThrow('Parent container not found or inaccessible.');
});

test.each([
	[['measures'], 'An indicator_collection needs the indicators workspace to be visible.'],
	[['indicators', 'measures'], undefined]
])('checks the visible workspaces %j for an indicator collection', async (workspaces, message) => {
	store(
		container(organizationGuid, {
			name: 'Anytown',
			type: 'organization',
			visibleWorkspaces: workspaces
		})
	);

	const result = add({ parentGuid: organizationGuid, type: 'indicator_collection' });

	if (message) {
		await expect(result).rejects.toThrow(message);
	} else {
		await expect(result).resolves.toMatchObject({ type: 'indicator_collection' });
	}
});

test.each([
	[['measures'], 'An indicator_collection needs the indicators workspace to be visible.'],
	[['indicators', 'measures'], undefined]
])(
	'checks the visible workspaces %j of the organization for an indicator collection of a unit following it',
	async (workspaces, message) => {
		store(
			container(organizationGuid, {
				name: 'Anytown',
				type: 'organization',
				visibleWorkspaces: workspaces
			})
		);
		store(
			container(
				unitGuid,
				{ name: 'Old town', type: 'organizational_unit' },
				{ organizationalUnit: unitGuid }
			)
		);

		const result = add({ parentGuid: unitGuid, type: 'indicator_collection' });

		if (message) {
			await expect(result).rejects.toThrow(message);
		} else {
			await expect(result).resolves.toMatchObject({ type: 'indicator_collection' });
		}
	}
);

test('adds an indicator collection to a list whatever the workspaces of its organization', async () => {
	store(
		container(organizationGuid, {
			name: 'Anytown',
			type: 'organization',
			visibleWorkspaces: ['measures']
		})
	);

	await expect(add({ parentGuid: listGuid, type: 'indicator_collection' })).resolves.toMatchObject({
		type: 'indicator_collection'
	});
});

test('rejects demographic data for an organizational unit without a geometry', async () => {
	store(
		container(
			unitGuid,
			{ name: 'Old town', type: 'organizational_unit' },
			{ organizationalUnit: unitGuid }
		)
	);

	await expect(add({ parentGuid: unitGuid, type: 'demographic_data' })).rejects.toThrow(
		'A demographic_data section needs an organizational unit with a geometry.'
	);
});

test('adds effects to a goal only if it is part of a measure', async () => {
	await expect(add({ parentGuid: goalGuid, type: 'effect_collection' })).rejects.toThrow(
		'An effect_collection can only be added to a goal that is part of a measure.'
	);
	await expect(
		add({ parentGuid: measureGoalGuid, type: 'effect_collection' })
	).resolves.toMatchObject({ type: 'effect_collection' });
});

test('rejects objectives for a goal that is part of a measure', async () => {
	await expect(add({ parentGuid: measureGoalGuid, type: 'objective_collection' })).rejects.toThrow(
		'An objective_collection cannot be added to a goal that is part of a measure.'
	);
});

test.each([
	[
		[],
		{
			resourceDataType: 'resource_data_type.actual_resource_allocation',
			type: 'resource_data_collection'
		},
		measureGuid,
		'A resource_data_collection needs resource planning (the ResourceV2 feature).'
	],
	[
		['ResourceV2'],
		{ type: 'resource_collection' },
		measureGuid,
		'With resource planning, add a resource_data_collection instead.'
	],
	[
		['ResourceV2'],
		{ resourceDataType: 'resource_data_type.budget', type: 'resource_data_collection' },
		measureGuid,
		'Only a goal can show its budget.'
	],
	[
		['ResourceV2'],
		{
			resourceDataType: 'resource_data_type.planned_resource_allocation',
			type: 'resource_data_collection'
		},
		goalGuid,
		'Only a measure or a simple measure can show its resource allocation.'
	]
])(
	'applies the resource rules with features %j to %j',
	async (features, input, parentGuid, message) => {
		mocks.features = features;

		await expect(add({ parentGuid, ...input })).rejects.toThrow(message);
	}
);

test('adds a budget to a goal with resource planning', async () => {
	mocks.features = ['ResourceV2'];

	await expect(
		add({
			parentGuid: goalGuid,
			resourceDataType: 'resource_data_type.budget',
			type: 'resource_data_collection'
		})
	).resolves.toMatchObject({ type: 'resource_data_collection' });
});

test('adds a resource allocation to a simple measure with resource planning', async () => {
	mocks.features = ['ResourceV2'];

	await expect(
		add({
			parentGuid: simpleMeasureGuid,
			resourceDataType: 'resource_data_type.planned_resource_allocation',
			type: 'resource_data_collection'
		})
	).resolves.toMatchObject({ type: 'resource_data_collection' });
});

test('rejects a second section of the same type', async () => {
	store(
		container(
			measureGuid,
			{ title: 'Cycle paths', type: 'measure' },
			{
				relation: [section(textGuid, measureGuid, 3), section(existingSectionGuid, measureGuid, 4)]
			}
		),
		container(existingSectionGuid, { title: 'Ziele', type: 'goal_collection' })
	);

	await expect(add({ parentGuid: measureGuid, type: 'goal_collection' })).rejects.toThrow(
		'The measure has a section of type goal_collection already.'
	);
	await expect(add({ parentGuid: measureGuid, type: 'task_collection' })).resolves.toMatchObject({
		type: 'task_collection'
	});
});

test('adds one resource data collection per type of resource data', async () => {
	mocks.features = ['ResourceV2'];
	store(
		container(
			measureGuid,
			{ title: 'Cycle paths', type: 'measure' },
			{ relation: [section(existingSectionGuid, measureGuid, 0)] }
		),
		container(existingSectionGuid, {
			resourceDataType: 'resource_data_type.actual_resource_allocation',
			title: 'Ressourcendaten',
			type: 'resource_data_collection'
		})
	);

	await expect(
		add({
			parentGuid: measureGuid,
			resourceDataType: 'resource_data_type.actual_resource_allocation',
			type: 'resource_data_collection'
		})
	).rejects.toThrow(
		'The measure has a section of type resource_data_collection for resource_data_type.actual_resource_allocation already.'
	);
	await expect(
		add({
			parentGuid: measureGuid,
			resourceDataType: 'resource_data_type.planned_resource_allocation',
			type: 'resource_data_collection'
		})
	).resolves.toMatchObject({ type: 'resource_data_collection' });
});

test.each([
	[
		{ measurement: 'manual', type: 'goal_collection' },
		'measurement and objectType apply only to a progress section.'
	],
	[
		{ resourceDataType: 'resource_data_type.budget', type: 'goal_collection' },
		'resourceDataType is required for a resource_data_collection, and only for it.'
	],
	[
		{ type: 'resource_data_collection' },
		'resourceDataType is required for a resource_data_collection, and only for it.'
	],
	[
		{ color: 'color.blue', type: 'effect_collection' },
		'An effect_collection has no background color.'
	],
	[
		{ resourceDataType: 'resource_data_type.total_budget', type: 'resource_data_collection' },
		'Invalid option'
	],
	[{ type: 'goal_collection', visibility: 'public' }, 'Invalid option'],
	[{ type: 'text' }, 'Add text sections with create_container.'],
	[{ type: 'teaser' }, 'Add teaser sections with create_container.'],
	[
		{ type: 'custom_collection' },
		'Add custom_collection sections with add_custom_collection_section.'
	],
	[{ type: 'html' }, 'Invalid option'],
	[{ type: 'constructor' }, 'Invalid option']
])('rejects the input %j in the contract', (input, message) => {
	const result = addSectionInput.safeParse({ parentGuid: measureGuid, ...input });

	expect(result.success).toBe(false);
	expect(result.error?.issues.map(({ message }) => message).join(' ')).toContain(message);
});

function storeProgress() {
	store(
		container(
			existingSectionGuid,
			{ color: 'color.blue', title: 'Fortschritt', type: 'progress' },
			{ relation: [section(existingSectionGuid, measureGuid, 4)] }
		)
	);
}

test('changes the given settings of a section and keeps the others', async () => {
	storeProgress();

	const output = await update({ measurement: 'subordinateObjects', objectType: 'measure' });

	expect(updatedPayload()).toMatchObject({
		color: 'color.blue',
		measurement: 'subordinateObjects',
		objectType: 'measure',
		title: 'Fortschritt',
		type: 'progress',
		visibility: 'organization'
	});
	expect(output).toMatchObject({ guid: existingSectionGuid, label: 'Fortschritt', revision: 2 });
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
		{ containerGuid: existingSectionGuid, revision: 2, tokenId, tool: 'update_section', userId },
		mocks.transactionConnection
	);
});

test('changes a section for an OAuth client', async () => {
	storeProgress();

	await update({ color: 'color.gray' }, 1, { clientId, userId });

	expect(updatedPayload()).not.toHaveProperty('clientId');
	expect(updatedPayload()).toMatchObject({ color: 'color.gray' });
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
		{ clientId, containerGuid: existingSectionGuid, revision: 2, tool: 'update_section', userId },
		mocks.transactionConnection
	);
});

test('changes the color and visibility of a section', async () => {
	store(container(existingSectionGuid, { title: 'Ziele', type: 'goal_collection' }));

	await update({ color: 'color.gray', visibility: 'members' });

	expect(updatedPayload()).toMatchObject({ color: 'color.gray', visibility: 'members' });
});

test.each([
	[{ title: 'Background', type: 'text' }, 'Change text sections with update_container.'],
	[{ title: 'Cycling', type: 'teaser' }, 'Change teaser sections with update_container.'],
	[
		{ title: 'Climate goals', type: 'custom_collection' },
		'Change custom collection sections with update_custom_collection_section.'
	],
	[{ title: 'Climate neutrality', type: 'goal' }, 'Section not found or inaccessible.']
])('only changes sections added with add_section, not %j', async (payload, message) => {
	store(container(existingSectionGuid, payload));

	await expect(update({ color: 'color.blue' })).rejects.toThrow(message);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test.each([
	[
		{ title: 'Ziele', type: 'goal_collection' },
		{ measurement: 'manual' },
		'measurement and objectType apply only to a progress section.'
	],
	[
		{ title: 'Wirkung', type: 'effect_collection' },
		{ color: 'color.blue' },
		'An effect_collection has no background color.'
	]
])('rejects settings that %j does not have', async (payload, settings, message) => {
	store(container(existingSectionGuid, payload));

	await expect(update(settings)).rejects.toThrow(message);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('rejects a stale expected revision before writing', async () => {
	storeProgress();

	await expect(update({ color: 'color.gray' }, 7)).rejects.toThrow(
		'The container changed since revision 7.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test.each([
	[{}, 'Change at least one setting.'],
	[{ type: 'map' }, 'Unrecognized key'],
	[{ resourceDataType: 'resource_data_type.budget' }, 'Unrecognized key'],
	[{ visibility: 'public' }, 'Invalid option']
])('rejects the update %j in the contract', (input, message) => {
	const result = updateSectionInput.safeParse({
		expectedRevision: 1,
		guid: existingSectionGuid,
		...input
	});

	expect(result.success).toBe(false);
	expect(result.error?.issues.map(({ message }) => message).join(' ')).toContain(message);
});

const programGuid = '00000000-0000-4000-8000-000000000010';
const introGuid = '00000000-0000-4000-8000-000000000011';
const goalsGuid = '00000000-0000-4000-8000-000000000012';
const hiddenGuid = '00000000-0000-4000-8000-000000000013';
const outroGuid = '00000000-0000-4000-8000-000000000014';

// A program with sections at the given positions, each section of type text.
function storeProgram(
	positions: Record<string, number>,
	payload: Record<string, unknown> = { title: 'Climate plan', type: 'program' }
) {
	const relations = Object.entries(positions).map(([guid, position]) =>
		section(guid, programGuid, position)
	);
	store(
		container(programGuid, payload, { relation: relations }),
		...relations.map((relation) =>
			container(
				relation.subject,
				{ title: relation.subject, type: 'text' },
				{ relation: [relation] }
			)
		)
	);
}

function reorder(sectionGuids: string[], auth: McpAuth = { tokenId, userId }) {
	return reorderMcpSections({
		...reorderSectionsInput.parse({ parentGuid: programGuid, sectionGuids }),
		...auth
	})({} as never);
}

function reordered() {
	return mocks.changeManyContainerRelations.mock.calls[0][0].upserted.map(
		({ position, subject }: Relation) => [subject, position]
	);
}

test('puts the sections in the given order', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1, [outroGuid]: 2 });

	const output = await reorder([outroGuid, introGuid, goalsGuid]);

	expect(output).toMatchObject({
		changed: true,
		sections: [{ guid: outroGuid }, { guid: introGuid }, { guid: goalsGuid }]
	});
	expect(mocks.changeManyContainerRelations).toHaveBeenCalledExactlyOnceWith({
		removed: [],
		upserted: [
			{
				deleted: false,
				object: programGuid,
				position: 0,
				predicate: 'is-section-of',
				subject: outroGuid
			},
			{
				deleted: false,
				object: programGuid,
				position: 1,
				predicate: 'is-section-of',
				subject: introGuid
			},
			{
				deleted: false,
				object: programGuid,
				position: 2,
				predicate: 'is-section-of',
				subject: goalsGuid
			}
		]
	});
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledTimes(3);
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledWith(
		{
			containerGuid: outroGuid,
			relation: { predicate: 'is-section-of', relatedContainerGuid: programGuid },
			revision: null,
			tokenId,
			tool: 'reorder_sections',
			userId
		},
		mocks.transactionConnection
	);
});

test('writes only the relations whose position changes', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1, [outroGuid]: 2 });

	await reorder([goalsGuid, introGuid, outroGuid]);

	expect(reordered()).toEqual([
		[goalsGuid, 0],
		[introGuid, 1]
	]);
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledTimes(2);
});

test('changes nothing if the sections are in this order already', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1 });

	await expect(reorder([introGuid, goalsGuid])).resolves.toMatchObject({ changed: false });
	expect(mocks.changeManyContainerRelations).not.toHaveBeenCalled();
	expect(mocks.recordMcpWriteEvent).not.toHaveBeenCalled();
});

test('leaves hidden sections in their places', async () => {
	storeProgram({ [introGuid]: 0, [hiddenGuid]: 1, [goalsGuid]: 2, [outroGuid]: 5 });
	mocks.unreadableGuids.add(hiddenGuid);

	const output = await reorder([outroGuid, goalsGuid, introGuid]);

	expect(output.sections.map(({ guid }) => guid)).toEqual([outroGuid, goalsGuid, introGuid]);
	expect(reordered()).toEqual([
		[outroGuid, 0],
		[introGuid, 5]
	]);
});

test('makes equal positions consecutive', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 0, [outroGuid]: 1 });

	await reorder([introGuid, goalsGuid, outroGuid]);

	expect(reordered()).toEqual([
		[goalsGuid, 1],
		[outroGuid, 2]
	]);
});

test.each([
	[
		'a missing section',
		[introGuid],
		`List every section of the container that you can see; missing: ${goalsGuid}.`
	],
	[
		'a container that is not a section',
		[introGuid, goalsGuid, goalGuid],
		`Not sections of the container, or not visible to you: ${goalGuid}.`
	],
	[
		'a hidden section',
		[introGuid, goalsGuid, hiddenGuid],
		`Not sections of the container, or not visible to you: ${hiddenGuid}.`
	]
])('rejects a list with %s', async (_case, sectionGuids, message) => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1, [hiddenGuid]: 2 });
	mocks.unreadableGuids.add(hiddenGuid);

	await expect(reorder(sectionGuids)).rejects.toThrow(message);
	expect(mocks.changeManyContainerRelations).not.toHaveBeenCalled();
});

test('requires update permission on the container', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1 });
	mocks.deniedUpdates.add(programGuid);

	await expect(reorder([introGuid, goalsGuid])).rejects.toThrow(
		'You are not allowed to change the sections of this container.'
	);
	await expect(reorder([goalsGuid, introGuid])).rejects.toThrow(
		'You are not allowed to change the sections of this container.'
	);
	expect(mocks.changeManyContainerRelations).not.toHaveBeenCalled();
});

test('does not reorder the sections of a hidden container', async () => {
	storeProgram({ [introGuid]: 0, [goalsGuid]: 1 });
	mocks.unreadableGuids.add(programGuid);

	await expect(reorder([goalsGuid, introGuid])).rejects.toThrow(
		'Container not found or inaccessible.'
	);
});

test('does not reorder the sections of a template', async () => {
	storeProgram(
		{ [introGuid]: 0, [goalsGuid]: 1 },
		{ template: true, title: 'Climate plan', type: 'program' }
	);

	await expect(reorder([goalsGuid, introGuid])).rejects.toThrow(
		'The sections of containers marked as templates (template: true) cannot be reordered by this tool.'
	);
	expect(mocks.changeManyContainerRelations).not.toHaveBeenCalled();
});

test.each([
	[[], 'Too small'],
	[[introGuid, introGuid], 'List each section once.']
])('rejects the section list %j in the contract', (sectionGuids, message) => {
	const result = reorderSectionsInput.safeParse({ parentGuid: programGuid, sectionGuids });

	expect(result.success).toBe(false);
	expect(result.error?.issues.map(({ message }) => message).join(' ')).toContain(message);
});
