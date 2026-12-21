import { beforeEach, expect, test, vi } from 'vitest';
import {
	anyContainer,
	emptyGrantRecords,
	type AnyPayload,
	type Container,
	type PayloadType
} from '$lib/models';
import { parentTypesOf } from '$lib/relations';

// Categories are identified by the GUID of their category container and
// their values by the GUID of their term container.
const sdg = vi.hoisted(() => ({
	climateAction: '00000000-0000-4000-8000-0000000000c2',
	key: '00000000-0000-4000-8000-0000000000c1'
}));

const mocks = vi.hoisted(() => ({
	categoryContext: {
		keys: [sdg.key],
		labels: new Map([[sdg.key, 'Sustainable Development Goal']]),
		objectTypesPerKey: { [sdg.key]: ['indicator'] },
		options: { [sdg.key]: [{ label: 'Climate action', value: sdg.climateAction }] }
	},
	containers: new Map<string, Container<AnyPayload>>(),
	createAuthorizedContainer: vi.fn(),
	recordMcpWriteEvent: vi.fn(),
	transactionConnection: { transaction: true },
	unreadableGuids: new Set<string>(),
	unupdatableGuids: new Set<string>()
}));

function isDenied(action: string, subject: Container<AnyPayload>) {
	return (
		(action === 'read' && mocks.unreadableGuids.has(subject.guid)) ||
		(action === 'update' && mocks.unupdatableGuids.has(subject.guid))
	);
}

vi.mock('$lib/authorization', () => ({
	default: () => ({
		can: (action: string, subject: Container<AnyPayload>) => !isDenied(action, subject),
		cannot: isDenied
	})
}));
vi.mock('$lib/server/containerCreation', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/containerCreation')>()),
	createAuthorizedContainer: mocks.createAuthorizedContainer
}));
vi.mock('$lib/server/db', () => ({
	getContainerByGuid: (guid: string) => async () => mocks.containers.get(guid),
	getManyContainers:
		(_organizations: string[], { guid }: { guid: string[] }) =>
		async () =>
			guid.map((value) => mocks.containers.get(value)).filter(Boolean),
	recordMcpWriteEvent: (event: unknown) => async (connection: unknown) =>
		mocks.recordMcpWriteEvent(event, connection)
}));
vi.mock('$lib/server/features', () => ({ getFeatures: () => [] }));
vi.mock('$lib/server/s3', () => ({
	isUploadedFileURL: (url: string) => url.startsWith('https://files.example.org/')
}));
vi.mock('$lib/server/mcp/categories', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/mcp/categories')>()),
	loadMcpCategoryContext: async () => mocks.categoryContext
}));
vi.mock('$lib/server/mcp/userContext', () => ({
	loadMcpUserContext: async (_connection: unknown, userId: string) => ({
		familyName: '',
		givenName: '',
		grants: emptyGrantRecords(),
		guid: userId,
		isAuthenticated: true,
		roles: [],
		settings: {}
	})
}));

import {
	createContainerInput,
	createContainersInput,
	mcpPartOfParentTypes
} from '$lib/server/mcp/contracts/creation';
import { mcpPayloadTypeValues } from '$lib/server/mcp/contracts/payloads';
import { createMcpContainer, createMcpContainers } from '$lib/server/mcp/creation';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const pageGuid = '00000000-0000-4000-8000-000000000002';
const userId = '00000000-0000-4000-8000-000000000003';
const createdGuid = '00000000-0000-4000-8000-000000000004';
const createdRevision = 11;
const tokenId = '00000000-0000-4000-8000-000000000009';
const parentGuid = '00000000-0000-4000-8000-000000000005';
const organizationalUnitGuid = '00000000-0000-4000-8000-000000000006';
const otherOrganizationGuid = '00000000-0000-4000-8000-000000000007';

function container(
	guid: string,
	payload: unknown,
	options: {
		organization?: string;
		organizationalUnit?: string | null;
		relation?: Array<{ object: string; position: number; predicate: string; subject: string }>;
	} = {}
): Container<AnyPayload> {
	return anyContainer.parse({
		guid,
		managed_by: [options.organizationalUnit ?? options.organization ?? organizationGuid],
		organization: options.organization ?? organizationGuid,
		organizational_unit: options.organizationalUnit ?? null,
		payload,
		realm: 'test',
		relation: options.relation ?? [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-09-23T00:00:00.000Z')
	});
}

beforeEach(() => {
	mocks.containers.clear();
	mocks.containers.set(
		organizationGuid,
		container(organizationGuid, { name: 'Anytown', type: 'organization' })
	);
	mocks.containers.set(
		pageGuid,
		container(pageGuid, {
			body: '',
			title: 'Climate',
			type: 'page',
			visibility: 'organization'
		})
	);
	mocks.unreadableGuids.clear();
	mocks.unupdatableGuids.clear();
	mocks.recordMcpWriteEvent.mockReset();
	mocks.createAuthorizedContainer.mockReset();
	mocks.createAuthorizedContainer.mockImplementation(({ afterCreate, data }) => async () => {
		const created = { ...data, guid: createdGuid, revision: createdRevision };
		await afterCreate?.(created, mocks.transactionConnection);
		return created;
	});
});

const payloadCases = [
	['page', { body: '', title: 'Created page', type: 'page' }],
	['program', { title: 'Created program', type: 'program' }],
	['goal', { title: 'Created goal', type: 'goal' }],
	['measure', { title: 'Created measure', type: 'measure' }],
	['simple_measure', { title: 'Created simple measure', type: 'simple_measure' }],
	['task', { title: 'Created task', type: 'task' }],
	['knowledge', { title: 'Created knowledge', type: 'knowledge' }],
	['indicator', { title: 'Created indicator', type: 'indicator', unit: 't CO2e' }],
	['resource_v2', { title: 'Created resource', type: 'resource_v2' }],
	['binary_indicator', { title: 'Created binary indicator', type: 'binary_indicator' }],
	['effect', { title: 'Created effect', type: 'effect' }],
	['objective', { title: 'Created objective', type: 'objective' }],
	['rule', { title: 'Created rule', type: 'rule' }],
	['category', { title: 'Created category', type: 'category' }]
] as const;

// Sections need a parent, a post in these tests, which takes all of them.
const sectionPayloadCases = [
	['text', { body: 'Created text', title: 'Created text', type: 'text' }],
	['col_content', { title: 'Created columns', type: 'col_content' }],
	['ignite_video', { title: 'Created video', type: 'ignite_video' }],
	['image', { title: 'Created image', type: 'image' }],
	['info_box', { body: 'Created info', title: 'Created info box', type: 'info_box' }],
	['quote', { body: 'Created quote', title: 'Created quote', type: 'quote' }],
	['teaser', { title: 'Created teaser', type: 'teaser' }],
	['teaser_highlight', { title: 'Created highlight', type: 'teaser_highlight' }]
] as const;

// A term needs a parent, so it has tests of its own.
test('covers every resource-backed payload type with a creation fixture', () => {
	const types = [...payloadCases, ...sectionPayloadCases].map(([type]) => type);
	expect([...types, 'term'].toSorted()).toEqual(mcpPayloadTypeValues.toSorted());
});

test.each(payloadCases)(
	'creates a %s through the shared authorized service',
	async (_, payload) => {
		const input = createContainerInput.parse({ organizationGuid, payload });
		const created = await createMcpContainer({ ...input, tokenId, userId })({} as never);

		expect(created).toMatchObject({
			guid: createdGuid,
			payload: { title: payload.title, type: payload.type }
		});

		expect(mocks.createAuthorizedContainer).toHaveBeenCalledWith({
			afterCreate: expect.any(Function),
			data: expect.objectContaining({
				managed_by: [organizationGuid],
				organization: organizationGuid,
				organizational_unit: null,
				payload: expect.objectContaining({ title: payload.title, type: payload.type }),
				relation: []
			}),
			features: [],
			user: expect.objectContaining({ guid: userId })
		});
		expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
			{
				containerGuid: createdGuid,
				revision: createdRevision,
				tokenId,
				tool: 'create_container',
				userId
			},
			mocks.transactionConnection
		);
	}
);

test('uses the organizational unit as owner when creating in a unit', async () => {
	mocks.containers.set(
		organizationalUnitGuid,
		container(organizationalUnitGuid, { name: 'Climate office', type: 'organizational_unit' })
	);
	const input = createContainerInput.parse({
		organizationGuid,
		organizationalUnitGuid,
		payload: { body: '', title: 'Unit page', type: 'page' }
	});

	await createMcpContainer({ ...input, tokenId, userId })({} as never);

	expect(mocks.createAuthorizedContainer).toHaveBeenCalledWith({
		afterCreate: expect.any(Function),
		data: expect.objectContaining({
			managed_by: [organizationalUnitGuid],
			organizational_unit: organizationalUnitGuid
		}),
		features: [],
		user: expect.objectContaining({ guid: userId })
	});
});

test('appends structural parent relations using server-assigned positions', async () => {
	const parentGoalGuid = '00000000-0000-4000-8000-00000000000d';
	mocks.containers.set(
		parentGuid,
		container(
			parentGuid,
			{ title: 'Climate program', type: 'program' },
			{
				relation: [
					{ object: parentGuid, position: 4, predicate: 'is-part-of-program', subject: pageGuid },
					{ object: parentGuid, position: 6, predicate: 'is-section-of', subject: pageGuid }
				]
			}
		)
	);
	mocks.containers.set(
		parentGoalGuid,
		container(
			parentGoalGuid,
			{ title: 'Climate neutrality', type: 'goal' },
			{
				relation: [
					{ object: parentGoalGuid, position: 2, predicate: 'is-part-of', subject: pageGuid }
				]
			}
		)
	);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [
			{ parentGuid, predicate: 'is-part-of-program' },
			{ parentGuid: parentGoalGuid, predicate: 'is-part-of' }
		],
		payload: { title: 'New goal', type: 'goal' }
	});

	await createMcpContainer({ ...input, tokenId, userId })({} as never);

	expect(mocks.createAuthorizedContainer).toHaveBeenCalledWith({
		afterCreate: expect.any(Function),
		data: expect.objectContaining({
			relation: [
				{ object: parentGuid, position: 5, predicate: 'is-part-of-program' },
				{ object: parentGuid, position: 7, predicate: 'is-section-of' },
				{ object: parentGoalGuid, position: 3, predicate: 'is-part-of' }
			]
		}),
		features: [],
		user: expect.objectContaining({ guid: userId })
	});
});

test('rejects invalid payloads and templates', async () => {
	const invalidInput = createContainerInput.parse({
		organizationGuid,
		payload: { type: 'task' }
	});
	const templateInput = createContainerInput.parse({
		organizationGuid,
		payload: { template: true, title: 'Template goal', type: 'goal' }
	});

	await expect(
		createMcpContainer({ ...invalidInput, tokenId, userId })({} as never)
	).rejects.toThrow('payload.title');
	await expect(
		createMcpContainer({ ...templateInput, tokenId, userId })({} as never)
	).rejects.toThrow(
		'Containers marked as templates (template: true) cannot be created by this tool.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
	expect(mocks.recordMcpWriteEvent).not.toHaveBeenCalled();
});

test('refuses to make a new container public', async () => {
	const input = createContainerInput.parse({
		organizationGuid,
		payload: { title: 'Public goal', type: 'goal', visibility: 'public' }
	});

	await expect(createMcpContainer({ ...input, tokenId, userId })({} as never)).rejects.toThrow(
		'Agents cannot make content public; a person can change the visibility in the web application.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test.each([
	[{ title: 'Created category', type: 'category' }, 'organization'],
	[{ title: 'Created resource', type: 'resource_v2' }, 'organization'],
	[{ title: 'Created category', type: 'category', visibility: 'members' }, 'members']
])('creates %j, public by default, for the organization', async (payload, visibility) => {
	const input = createContainerInput.parse({ organizationGuid, payload });

	await createMcpContainer({ ...input, tokenId, userId })({} as never);

	expect(createdPayload()).toMatchObject({ visibility });
});

test.each(['hidden', 'other organization'])('rejects a %s parent', async (condition) => {
	const parentOrganization =
		condition === 'other organization' ? otherOrganizationGuid : organizationGuid;
	mocks.containers.set(
		parentGuid,
		container(
			parentGuid,
			{ title: 'Parent', type: 'program' },
			{ organization: parentOrganization }
		)
	);
	if (condition === 'hidden') mocks.unreadableGuids.add(parentGuid);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [{ parentGuid, predicate: 'is-part-of-program' }],
		payload: { title: 'New goal', type: 'goal' }
	});

	await expect(createMcpContainer({ ...input, tokenId, userId })({} as never)).rejects.toThrow(
		'Parent container not found or inaccessible.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('accepts a visible parent that the user cannot update', async () => {
	mocks.containers.set(parentGuid, container(parentGuid, { title: 'Parent', type: 'program' }));
	mocks.unupdatableGuids.add(parentGuid);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [{ parentGuid, predicate: 'is-part-of-program' }],
		payload: { title: 'New goal', type: 'goal' }
	});

	await createMcpContainer({ ...input, tokenId, userId })({} as never);

	expect(mocks.createAuthorizedContainer).toHaveBeenCalledWith(
		expect.objectContaining({
			data: expect.objectContaining({
				relation: [
					{ object: parentGuid, position: 0, predicate: 'is-part-of-program' },
					{ object: parentGuid, position: 0, predicate: 'is-section-of' }
				]
			})
		})
	);
});

test('rejects duplicate parent relations in the MCP contract', () => {
	expect(() =>
		createContainerInput.parse({
			organizationGuid,
			parentRelations: [
				{ parentGuid, predicate: 'is-part-of' },
				{ parentGuid, predicate: 'is-part-of' }
			],
			payload: { title: 'New goal', type: 'goal' }
		})
	).toThrow('Parent relations must be unique.');
});

test('rejects payload types without a schema resource in the MCP contract', () => {
	expect(
		createContainerInput.safeParse({
			organizationGuid,
			payload: { title: 'New collection', type: 'custom_collection' }
		}).success
	).toBe(false);
});

test('rejects an organizational unit of another organization', async () => {
	mocks.containers.set(
		organizationalUnitGuid,
		container(
			organizationalUnitGuid,
			{ name: 'Foreign office', type: 'organizational_unit' },
			{ organization: otherOrganizationGuid }
		)
	);
	const input = createContainerInput.parse({
		organizationGuid,
		organizationalUnitGuid,
		payload: { title: 'New goal', type: 'goal' }
	});

	await expect(createMcpContainer({ ...input, tokenId, userId })({} as never)).rejects.toThrow(
		'Organization or organizational unit not found or inaccessible.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

function setUnitScopedProgram(guid = parentGuid, unit = organizationalUnitGuid) {
	mocks.containers.set(
		unit,
		container(unit, { name: 'Climate office', type: 'organizational_unit' })
	);
	mocks.containers.set(
		guid,
		container(guid, { title: 'Unit program', type: 'program' }, { organizationalUnit: unit })
	);
}

function createGoalInProgram(organizationalUnit: string | null, parents = [parentGuid]) {
	return createMcpContainer({
		...createContainerInput.parse({
			organizationGuid,
			organizationalUnitGuid: organizationalUnit,
			parentRelations: parents.map((guid) => ({
				parentGuid: guid,
				predicate: 'is-part-of-program'
			})),
			payload: { title: 'Unit goal', type: 'goal' }
		}),
		tokenId,
		userId
	})({} as never);
}

test.each([
	['omitted', null],
	['given', organizationalUnitGuid]
])('creates the container in the unit of its parents when the unit is %s', async (_, unit) => {
	setUnitScopedProgram();

	await createGoalInProgram(unit);

	expect(mocks.createAuthorizedContainer).toHaveBeenCalledWith(
		expect.objectContaining({
			data: expect.objectContaining({
				managed_by: [organizationalUnitGuid],
				organizational_unit: organizationalUnitGuid
			})
		})
	);
});

test('rejects a unit that differs from the unit of the parents', async () => {
	const otherUnitGuid = '00000000-0000-4000-8000-00000000000a';
	setUnitScopedProgram();
	mocks.containers.set(
		otherUnitGuid,
		container(otherUnitGuid, { name: 'Mobility office', type: 'organizational_unit' })
	);

	await expect(createGoalInProgram(otherUnitGuid)).rejects.toThrow(
		'The organizational unit must be the one of the parents; omit it to use theirs.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('rejects parents of different units', async () => {
	const otherProgramGuid = '00000000-0000-4000-8000-00000000000b';
	setUnitScopedProgram();
	setUnitScopedProgram(otherProgramGuid, '00000000-0000-4000-8000-00000000000c');

	await expect(createGoalInProgram(null, [parentGuid, otherProgramGuid])).rejects.toThrow(
		'All parents must belong to the same organizational unit.'
	);
});

test.each([
	['goal', 'is-part-of-program', 'task'],
	['goal', 'is-part-of-measure', 'program'],
	['goal', 'is-part-of', 'program'],
	['task', 'is-part-of', 'task'],
	['page', 'is-part-of', 'goal'],
	['effect', 'is-part-of', 'goal'],
	['objective', 'is-part-of', 'measure'],
	['binary_indicator', 'is-part-of', 'goal'],
	['binary_indicator', 'is-part-of-program', 'program'],
	['task', 'is-part-of-program', 'program'],
	['effect', 'is-part-of-program', 'program'],
	['page', 'is-part-of-program', 'program'],
	['indicator', 'is-part-of-measure', 'measure'],
	['text', 'is-part-of-program', 'program'],
	['goal', 'is-section-of', 'page'],
	['goal', 'is-section-of', 'program'],
	['text', 'is-section-of', 'effect'],
	['text', 'is-section-of', 'objective'],
	['text', 'is-part-of', 'goal'],
	['quote', 'is-section-of', 'effect'],
	['ignite_video', 'is-section-of', 'page']
] as const)('rejects a %s %s a %s', async (type, predicate, parentType) => {
	mocks.containers.set(
		parentGuid,
		container(parentGuid, {
			...(parentType === 'page' ? { body: '' } : {}),
			title: 'Parent',
			type: parentType
		})
	);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [{ parentGuid, predicate }],
		payload:
			type === 'page'
				? { body: '', title: 'Page', type }
				: type === 'indicator'
					? { title: 'Child', type, unit: 'unit.percent' }
					: { title: 'Child', type }
	});

	await expect(createMcpContainer({ ...input, tokenId, userId })({} as never)).rejects.toThrow(
		`A container of type ${type} cannot have a parent of type ${parentType} through ${predicate}.`
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('places containers through is-part-of only below parents the registry allows', () => {
	for (const [type, parentTypes] of Object.entries(mcpPartOfParentTypes)) {
		expect(parentTypesOf(type as PayloadType, 'is-part-of')).toEqual(
			expect.arrayContaining([...parentTypes])
		);
	}
});

test('rejects a part of a program that is not set up for its type', async () => {
	mocks.containers.set(
		parentGuid,
		container(parentGuid, { chapterType: ['goal'], title: 'Program', type: 'program' })
	);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [{ parentGuid, predicate: 'is-part-of-program' }],
		payload: { title: 'Rule', type: 'rule' }
	});

	await expect(createMcpContainer({ ...input, tokenId, userId })({} as never)).rejects.toThrow(
		'The program takes no parts of type rule: its chapterType does not include it.'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test.each([
	['measure', 'is-part-of-measure', 'simple_measure'],
	['task', 'is-part-of', 'measure'],
	['knowledge', 'is-part-of', 'knowledge'],
	['measure', 'is-part-of-program', 'program'],
	['rule', 'is-part-of-program', 'program'],
	['effect', 'is-part-of', 'simple_measure'],
	['objective', 'is-part-of', 'goal'],
	['text', 'is-section-of', 'measure'],
	['text', 'is-section-of', 'page'],
	['text', 'is-section-of', 'program'],
	['teaser', 'is-section-of', 'simple_measure'],
	['ignite_video', 'is-section-of', 'post']
] as const)('accepts a %s %s a %s', async (type, predicate, parentType) => {
	mocks.containers.set(
		parentGuid,
		container(parentGuid, {
			...(parentType === 'page' ? { body: '' } : {}),
			title: 'Parent',
			type: parentType
		})
	);
	const input = createContainerInput.parse({
		organizationGuid,
		parentRelations: [{ parentGuid, predicate }],
		payload: { title: 'Child', type }
	});

	await createMcpContainer({ ...input, tokenId, userId })({} as never);

	expect(mocks.createAuthorizedContainer).toHaveBeenCalledOnce();
});

test.each(sectionPayloadCases)('creates a %s as a section', async (_, payload) => {
	mocks.containers.set(parentGuid, container(parentGuid, { title: 'News', type: 'post' }));

	await createWith(payload, [{ parentGuid, predicate: 'is-section-of' }]);

	expect(createdPayload()).toMatchObject({ title: payload.title, type: payload.type });
	expect(mocks.createAuthorizedContainer.mock.calls[0][0].data.relation).toEqual([
		{ object: parentGuid, position: 0, predicate: 'is-section-of' }
	]);
});

test.each([
	['no parent', []],
	[
		'a second parent',
		[
			{ parentGuid: pageGuid, predicate: 'is-section-of' },
			{ parentGuid, predicate: 'is-section-of' }
		]
	],
	['a measure it is part of', [{ parentGuid, predicate: 'is-part-of-measure' }]]
])('rejects a section with %s', async (_, parentRelations) => {
	mocks.containers.set(parentGuid, container(parentGuid, { title: 'Bike lanes', type: 'measure' }));

	await expect(
		createWith({ body: 'Quote', title: 'Quote', type: 'quote' }, parentRelations)
	).rejects.toThrow(
		'A container of type quote needs exactly one parent: the container it is a section of (is-section-of).'
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test.each(['https://example.org/bike-lanes', 'HTTP://example.org', '/programs', ''])(
	'accepts a link to %j',
	async (link) => {
		await createWith({ link, title: 'Teaser', type: 'teaser' }, [
			{ parentGuid: pageGuid, predicate: 'is-section-of' }
		]);

		expect(createdPayload()).toMatchObject({ link });
	}
);

test.each([
	'javascript:alert(1)',
	' javascript:alert(1)',
	'data:text/html,hello',
	'example.org',
	'//example.org',
	'/\\example.org'
])('rejects a link to %j', async (link) => {
	await expect(
		createWith({ linkRight: link, title: 'Teaser', type: 'teaser' }, [
			{ parentGuid: pageGuid, predicate: 'is-section-of' }
		])
	).rejects.toThrow('payload.linkRight: Links must start with https://, http:// or /.');
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('accepts an uploaded image', async () => {
	const image = 'https://files.example.org/upload/0b9c1d64-6f3a-4c55-9a35-2f0b8c0d6e11';

	await createWith({ image, title: 'Town hall', type: 'image' }, [
		{ parentGuid: pageGuid, predicate: 'is-section-of' }
	]);

	expect(createdPayload()).toMatchObject({ image });
});

test.each([
	[
		'another host',
		'image',
		{ image: 'https://example.org/town-hall.jpg', title: 'Town hall', type: 'image' }
	],
	[
		'another host',
		'imageRight',
		{ imageRight: 'https://example.org/town-hall.jpg', title: 'Teaser', type: 'teaser' }
	],
	[
		'upload.wikimedia.org',
		'image',
		{
			image: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg',
			title: 'Town hall',
			type: 'image'
		}
	]
])('rejects an image on %s in %s', async (_, field, payload) => {
	await expect(
		createWith(payload, [{ parentGuid: pageGuid, predicate: 'is-section-of' }])
	).rejects.toThrow(`payload.${field}: Images must be uploaded with create_image_upload.`);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

function createWith(payload: Record<string, unknown>, parentRelations: unknown[] = []) {
	return createMcpContainer({
		...createContainerInput.parse({ organizationGuid, parentRelations, payload }),
		tokenId,
		userId
	})({} as never);
}

function createdPayload() {
	return mocks.createAuthorizedContainer.mock.calls[0][0].data.payload;
}

test('accepts category values the organization offers', async () => {
	await createWith({
		category: { [sdg.key]: [sdg.climateAction] },
		title: 'Climate indicator',
		type: 'goal'
	});

	expect(createdPayload()).toMatchObject({ category: { [sdg.key]: [sdg.climateAction] } });
});

test.each([
	// The slug that identified the category before its GUID did.
	[{ sdg: [sdg.climateAction] }, 'Unknown category: sdg.'],
	[{ [sdg.key]: ['Climate action'] }, `Unknown value of category ${sdg.key}: Climate action.`]
])('rejects unknown categories and category values', async (category, message) => {
	await expect(createWith({ category, title: 'Climate goal', type: 'goal' })).rejects.toThrow(
		message
	);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('derives the hierarchy level of a measure below a measure', async () => {
	mocks.containers.set(
		parentGuid,
		container(parentGuid, { hierarchyLevel: 2, title: 'Mobility', type: 'measure' })
	);

	await createWith({ hierarchyLevel: 1, title: 'Bike lanes', type: 'measure' }, [
		{ parentGuid, predicate: 'is-part-of-measure' }
	]);

	expect(createdPayload()).toMatchObject({ hierarchyLevel: 3 });
});

test('keeps the hierarchy level of a measure that is not below a measure', async () => {
	mocks.containers.set(parentGuid, container(parentGuid, { title: 'Plan', type: 'program' }));

	await createWith({ hierarchyLevel: 2, title: 'Bike lanes', type: 'measure' }, [
		{ parentGuid, predicate: 'is-part-of-program' }
	]);

	expect(createdPayload()).toMatchObject({ hierarchyLevel: 2 });
});

test('rejects nesting measures deeper than the deepest hierarchy level', async () => {
	mocks.containers.set(
		parentGuid,
		container(parentGuid, { hierarchyLevel: 6, title: 'Detail', type: 'measure' })
	);

	await expect(
		createWith({ title: 'Too deep', type: 'measure' }, [
			{ parentGuid, predicate: 'is-part-of-measure' }
		])
	).rejects.toThrow('Measures can be nested at most 6 levels deep.');
});

test('marks created content as AI-generated whatever the payload says', async () => {
	await createWith({ aiContribution: 0, title: 'Climate goal', type: 'goal' });

	expect(createdPayload()).toMatchObject({ aiContribution: 1 });
});

test('appends a text section after the existing sections', async () => {
	const sectionGuid = '00000000-0000-4000-8000-00000000000e';
	mocks.containers.set(
		parentGuid,
		container(
			parentGuid,
			{ title: 'Bike lanes', type: 'measure' },
			{
				relation: [
					{ object: parentGuid, position: 1, predicate: 'is-section-of', subject: sectionGuid },
					{ object: parentGuid, position: 4, predicate: 'is-part-of', subject: pageGuid }
				]
			}
		)
	);

	await createWith({ body: 'Background', title: 'Background', type: 'text' }, [
		{ parentGuid, predicate: 'is-section-of' }
	]);

	expect(mocks.createAuthorizedContainer.mock.calls[0][0].data.relation).toEqual([
		{ object: parentGuid, position: 2, predicate: 'is-section-of' }
	]);
});

test.each(['goal', 'knowledge', 'measure', 'rule', 'simple_measure'] as const)(
	'makes a %s that is part of a program a section of the program',
	async (type) => {
		mocks.containers.set(
			parentGuid,
			container(
				parentGuid,
				{ title: 'Climate program', type: 'program' },
				{
					relation: [
						{ object: parentGuid, position: 0, predicate: 'is-section-of', subject: pageGuid },
						{ object: parentGuid, position: 3, predicate: 'is-part-of-program', subject: pageGuid }
					]
				}
			)
		);

		await createWith({ title: 'Part', type }, [{ parentGuid, predicate: 'is-part-of-program' }]);

		expect(mocks.createAuthorizedContainer.mock.calls[0][0].data.relation).toEqual([
			{ object: parentGuid, position: 4, predicate: 'is-part-of-program' },
			{ object: parentGuid, position: 1, predicate: 'is-section-of' }
		]);
	}
);

test.each([
	['an organization', organizationGuid, null],
	['an organizational unit', organizationalUnitGuid, organizationalUnitGuid]
])('creates a text section of %s in its area', async (_, areaGuid, unit) => {
	mocks.containers.set(
		organizationalUnitGuid,
		container(organizationalUnitGuid, { name: 'Climate office', type: 'organizational_unit' })
	);

	await createWith({ body: 'Welcome', title: 'Welcome', type: 'text' }, [
		{ parentGuid: areaGuid, predicate: 'is-section-of' }
	]);

	expect(mocks.createAuthorizedContainer.mock.calls[0][0].data).toMatchObject({
		managed_by: [areaGuid],
		organization: organizationGuid,
		organizational_unit: unit,
		relation: [{ object: areaGuid, position: 0, predicate: 'is-section-of' }]
	});
});

const firstGuid = '00000000-0000-4000-8000-000000000010';
const secondGuid = '00000000-0000-4000-8000-000000000011';

function createMany(containers: Array<Record<string, unknown>>) {
	return createMcpContainers({
		...createContainersInput.parse({ containers, organizationGuid }),
		tokenId,
		userId
	})({} as never);
}

function goalOf(guid: string, parentRelations: Array<Record<string, string>>) {
	return { guid, parentRelations, payload: { title: 'Less traffic', type: 'goal' } };
}

const inProgram = { parentGuid, predicate: 'is-part-of-program' };

test.each([
	[
		'whose parents are all created in the same call',
		[
			goalOf(firstGuid, [inProgram]),
			goalOf(secondGuid, [{ parentGuid: firstGuid, predicate: 'is-part-of' }])
		],
		'containers[1]: At least one parent must exist already, since the container gets its permissions from it; create the parents in an earlier call.'
	],
	[
		'listed before its parent',
		[
			goalOf(secondGuid, [inProgram, { parentGuid: firstGuid, predicate: 'is-part-of' }]),
			goalOf(firstGuid, [inProgram])
		],
		'containers[0]: A parent created in the same call must be listed before its children.'
	],
	[
		'related to itself',
		[
			{
				...goalOf(firstGuid, [inProgram]),
				relations: [{ objectGuid: firstGuid, predicate: 'contributes-to' }]
			}
		],
		'containers[0]: A container cannot be related to itself.'
	],
	[
		'that is a category with relations',
		[
			{
				guid: firstGuid,
				payload: { title: 'Mobility', type: 'category' },
				relations: [{ objectGuid: parentGuid, predicate: 'contributes-to' }]
			}
		],
		'containers[0]: A container of type category cannot be related to other containers; leave its relations empty.'
	],
	[
		'that is a section with relations',
		[
			{
				guid: firstGuid,
				parentRelations: [{ parentGuid: pageGuid, predicate: 'is-section-of' }],
				payload: { title: 'Cycling', type: 'teaser' },
				relations: [{ objectGuid: parentGuid, predicate: 'contributes-to' }]
			}
		],
		'containers[0]: A container of type teaser cannot be related to other containers; leave its relations empty.'
	],
	[
		'measured by an existing indicator',
		[
			{
				guid: firstGuid,
				payload: { title: 'Cycling share', type: 'effect' },
				relations: [{ objectGuid: pageGuid, predicate: 'is-measured-by' }]
			}
		],
		'containers[0]: is-measured-by links a new effect to an indicator or binary indicator created in the same call; to link an existing indicator, use attach_indicator.'
	]
])('rejects a container %s before writing', async (_, containers, message) => {
	mocks.containers.set(parentGuid, container(parentGuid, { title: 'Climate', type: 'program' }));
	mocks.containers.set(
		pageGuid,
		container(pageGuid, { title: 'Cycling share', type: 'indicator', unit: '%' })
	);

	await expect(createMany(containers)).rejects.toThrow(message);
});

test.each([
	['the same GUID twice', [goalOf(firstGuid, []), goalOf(firstGuid, [])]],
	[
		'a structural relation among the relations',
		[{ ...goalOf(firstGuid, []), relations: [{ objectGuid: parentGuid, predicate: 'is-part-of' }] }]
	],
	['no containers', []]
])('rejects %s in the contract', (_, containers) => {
	expect(createContainersInput.safeParse({ containers, organizationGuid }).success).toBe(false);
});

const categoryGuid = '00000000-0000-4000-8000-000000000012';
const termGuid = '00000000-0000-4000-8000-000000000013';
const subtermGuid = '00000000-0000-4000-8000-000000000014';

function setCategoryWithTerms() {
	mocks.containers.set(
		categoryGuid,
		container(
			categoryGuid,
			{ title: 'Mobility', type: 'category' },
			{
				relation: [
					{ object: categoryGuid, position: 0, predicate: 'is-part-of-category', subject: termGuid }
				]
			}
		)
	);
	mocks.containers.set(
		termGuid,
		container(
			termGuid,
			{ title: 'Cycling', type: 'term' },
			{
				relation: [
					{
						object: categoryGuid,
						position: 0,
						predicate: 'is-part-of-category',
						subject: termGuid
					},
					{ object: termGuid, position: 0, predicate: 'is-part-of', subject: subtermGuid }
				]
			}
		)
	);
	mocks.containers.set(
		subtermGuid,
		container(
			subtermGuid,
			{ title: 'Bike lanes', type: 'term' },
			{
				relation: [{ object: termGuid, position: 0, predicate: 'is-part-of', subject: subtermGuid }]
			}
		)
	);
}

test.each([
	['a term to its category', categoryGuid, 'is-part-of-category', 1],
	['a term below a term', termGuid, 'is-part-of', 1]
])('appends %s', async (_, parent, predicate, position) => {
	setCategoryWithTerms();

	await createWith({ title: 'Walking', type: 'term' }, [{ parentGuid: parent, predicate }]);

	expect(mocks.createAuthorizedContainer.mock.calls[0][0].data.relation).toEqual([
		{ object: parent, position, predicate }
	]);
	// Terms are public by default, but not when an agent creates them.
	expect(createdPayload().visibility).toBe('organization');
});

test.each([
	[
		'a term without a parent',
		{ title: 'Walking', type: 'term' },
		[],
		'A term needs exactly one parent: its category (is-part-of-category) or the term it is below (is-part-of).'
	],
	[
		'a term in a category and below a term',
		{ title: 'Walking', type: 'term' },
		[
			{ parentGuid: categoryGuid, predicate: 'is-part-of-category' },
			{ parentGuid: termGuid, predicate: 'is-part-of' }
		],
		'A term needs exactly one parent: its category (is-part-of-category) or the term it is below (is-part-of).'
	],
	[
		'a term below a term that is below a term',
		{ title: 'Painted lanes', type: 'term' },
		[{ parentGuid: subtermGuid, predicate: 'is-part-of' }],
		'A term can only be below a term that is part of a category.'
	],
	[
		'a term in a page',
		{ title: 'Walking', type: 'term' },
		[{ parentGuid: pageGuid, predicate: 'is-part-of-category' }],
		'A container of type term cannot have a parent of type page through is-part-of-category.'
	],
	[
		'a goal in a category',
		{ title: 'Less traffic', type: 'goal' },
		[{ parentGuid: categoryGuid, predicate: 'is-part-of-category' }],
		'A container of type goal cannot have a parent of type category through is-part-of-category.'
	],
	[
		'a category with a parent',
		{ title: 'Mobility', type: 'category' },
		[{ parentGuid: pageGuid, predicate: 'is-section-of' }],
		'A container of type category cannot have a parent of type page through is-section-of.'
	]
])('rejects %s', async (_, payload, parentRelations, message) => {
	setCategoryWithTerms();

	await expect(createWith(payload, parentRelations)).rejects.toThrow(message);
	expect(mocks.createAuthorizedContainer).not.toHaveBeenCalled();
});

test('derives the legacy slug of a category from its title instead of taking it', async () => {
	await createWith({ key: 'sdg', title: 'Mobility', type: 'category' });

	expect(createdPayload()).toMatchObject({ key: 'Mobility', title: 'Mobility' });
});
