import { beforeEach, expect, test, vi } from 'vitest';
import { anyContainer, emptyGrantRecords, type AnyPayload, type Container } from '$lib/models';

// Categories are identified by the GUID of their category container and
// their values by the GUID of their term container.
const sdg = {
	climateAction: '00000000-0000-4000-8000-0000000000c2',
	climateTarget: '00000000-0000-4000-8000-0000000000c3',
	key: '00000000-0000-4000-8000-0000000000c1',
	retired: '00000000-0000-4000-8000-0000000000c4'
};

const mocks = vi.hoisted(() => ({
	containers: new Map<string, Container<AnyPayload>>(),
	deniedUpdates: new Set<string>(),
	loadMcpCategoryContext: vi.fn(),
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
vi.mock('$lib/server/db', () => ({
	ContainerRevisionConflictError: class ContainerRevisionConflictError extends Error {},
	getContainerByGuid: (guid: string) => async () => {
		const container = mocks.containers.get(guid);
		if (!container) {
			const { NotFoundError } = await import('slonik');
			throw new NotFoundError('Resource not found.', { sql: '', values: [] });
		}
		return container;
	},
	recordMcpWriteEvent: (event: unknown) => async (connection: unknown) =>
		mocks.recordMcpWriteEvent(event, connection),
	updateContainer: (container: unknown, options: unknown) => async () =>
		mocks.updateContainer(container, options)
}));
vi.mock('$lib/server/upload', () => ({
	isUploadedFileURL: (url: string) => url.startsWith('https://files.example.org/')
}));
vi.mock('$lib/server/mcp/categories', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/mcp/categories')>()),
	loadMcpCategoryContext: mocks.loadMcpCategoryContext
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

import { UniqueIntegrityConstraintViolationError } from 'slonik';
import { ContainerRevisionConflictError } from '$lib/server/db';
import { updateContainerInput } from '$lib/server/mcp/contracts/update';
import { updateMcpContainer } from '$lib/server/mcp/update';

const guid = '00000000-0000-4000-8000-000000000001';
const organizationGuid = '00000000-0000-4000-8000-000000000002';
const userId = '00000000-0000-4000-8000-000000000003';
const tokenId = '00000000-0000-4000-8000-000000000004';

function container(payload: unknown, revision = 2): Container<AnyPayload> {
	return anyContainer.parse({
		guid,
		managed_by: organizationGuid,
		organization: organizationGuid,
		organizational_unit: null,
		payload,
		realm: 'test',
		relation: [],
		revision,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-09-24T00:00:00.000Z')
	});
}

function update(payloadPatch: Record<string, unknown>, expectedRevision = 2) {
	return updateMcpContainer({
		...updateContainerInput.parse({ expectedRevision, guid, payloadPatch }),
		tokenId,
		userId
	})({} as never);
}

beforeEach(() => {
	mocks.containers.clear();
	mocks.containers.set(
		guid,
		container({ description: 'Old description', title: 'Climate goal', type: 'goal' })
	);
	mocks.deniedUpdates.clear();
	mocks.unreadableGuids.clear();
	mocks.recordMcpWriteEvent.mockReset();
	mocks.loadMcpCategoryContext.mockReset();
	mocks.loadMcpCategoryContext.mockResolvedValue({
		keys: [sdg.key],
		labels: new Map([[sdg.key, 'Sustainable Development Goal']]),
		objectTypesPerKey: { [sdg.key]: ['goal'] },
		options: {
			[sdg.key]: [
				{
					label: 'Climate action',
					subOptions: [{ label: 'Target', value: sdg.climateTarget }],
					value: sdg.climateAction
				}
			]
		}
	});
	mocks.updateContainer.mockReset();
	mocks.updateContainer.mockImplementation(async (next, { afterUpdate }) => {
		const updated = { ...next, revision: 3 };
		await afterUpdate?.(updated, mocks.transactionConnection);
		return updated;
	});
});

test('merges the patch, writes a revision as the editor and records the write', async () => {
	const creatorGuid = '00000000-0000-4000-8000-000000000005';
	const relation = {
		object: organizationGuid,
		position: 0,
		predicate: 'is-part-of',
		subject: guid
	};
	mocks.containers.set(guid, {
		...container({ description: 'Old description', title: 'Climate goal', type: 'goal' }),
		relation: [relation],
		user: [{ predicate: 'is-creator-of', subject: creatorGuid }]
	});

	const updated = await update({ description: null, title: 'Renamed goal' });

	expect(mocks.updateContainer).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({
			guid,
			managed_by: [organizationGuid],
			payload: expect.objectContaining({ title: 'Renamed goal', type: 'goal' }),
			relation: [relation],
			user: [{ predicate: 'is-creator-of', subject: userId }]
		}),
		{ afterUpdate: expect.any(Function), expectedRevision: 2 }
	);
	expect(updated.payload).not.toHaveProperty('description');
	expect(mocks.recordMcpWriteEvent).toHaveBeenCalledExactlyOnceWith(
		{ containerGuid: guid, revision: 3, tokenId, tool: 'update_container', userId },
		mocks.transactionConnection
	);
});

test.each([
	['missing', () => mocks.containers.clear()],
	['hidden', () => mocks.unreadableGuids.add(guid)],
	[
		'not exposed through MCP',
		() => mocks.containers.set(guid, container({ title: 'HTML', type: 'html' }))
	]
])('rejects a %s container', async (_, arrange) => {
	arrange();

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'Container not found or inaccessible.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('points to update_custom_collection_section for custom collections', async () => {
	mocks.containers.set(guid, container({ title: 'Climate goals', type: 'custom_collection' }));

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'Change custom collection sections with update_custom_collection_section.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('points to update_section for sections that show related data', async () => {
	mocks.containers.set(guid, container({ title: 'Ziele', type: 'goal_collection' }));

	await expect(update({ color: 'color.blue' })).rejects.toThrow(
		'Change goal_collection sections with update_section.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('rejects a stale expected revision before writing', async () => {
	await expect(update({ title: 'Renamed' }, 1)).rejects.toThrow(
		'The container changed since revision 1.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('reports a revision replaced while writing as a conflict', async () => {
	mocks.updateContainer.mockRejectedValue(new ContainerRevisionConflictError());

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'The container changed since revision 2.'
	);
});

test('reports a slug taken by another container', async () => {
	mocks.updateContainer.mockRejectedValue(
		new UniqueIntegrityConstraintViolationError(
			Object.assign(new Error('duplicate key'), {
				constraint: 'container_payload_organization_slug_key'
			})
		)
	);

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'The slug is already used by another container.'
	);
});

test.each([
	['a type change', { type: 'task' }, 'The payload type cannot be changed.'],
	[
		'a template flag',
		{ template: true },
		'Containers marked as templates (template: true) cannot be updated by this tool.'
	],
	['an invalid field', { title: 42 }, 'payload.title']
])('rejects %s', async (_, patch, message) => {
	await expect(update(patch)).rejects.toThrow(message);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
	expect(mocks.recordMcpWriteEvent).not.toHaveBeenCalled();
});

test('refuses to make a container public', async () => {
	await expect(update({ visibility: 'public' })).rejects.toThrow(
		'Agents cannot make content public; a person can change the visibility in the web application.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('changes a container that is public already', async () => {
	mocks.containers.set(
		guid,
		container({ title: 'Public goal', type: 'goal', visibility: 'public' })
	);

	await update({ title: 'Renamed' });

	expect(mocks.updateContainer).toHaveBeenCalledWith(
		expect.objectContaining({
			payload: expect.objectContaining({ title: 'Renamed', visibility: 'public' })
		}),
		expect.anything()
	);
});

test('refuses a link that is not to a web page or a path', async () => {
	mocks.containers.set(guid, container({ title: 'Bike lanes', type: 'teaser' }));

	await expect(update({ link: 'javascript:alert(1)' })).rejects.toThrow(
		'payload.link: Links must start with https://, http:// or /.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('keeps a link a person entered as it is', async () => {
	mocks.containers.set(
		guid,
		container({ link: 'mailto:mobility@example.org', title: 'Bike lanes', type: 'teaser' })
	);

	await update({ link: 'mailto:mobility@example.org', title: 'Cycling' });

	expect(mocks.updateContainer).toHaveBeenCalledOnce();
});

test('refuses an image on another host', async () => {
	mocks.containers.set(guid, container({ title: 'Town hall', type: 'image' }));

	await expect(update({ image: 'https://example.org/town-hall.jpg' })).rejects.toThrow(
		'payload.image: Images must be uploaded with create_image_upload or come from upload.wikimedia.org.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('accepts an uploaded image', async () => {
	mocks.containers.set(guid, container({ title: 'Town hall', type: 'image' }));

	await update({ image: 'https://files.example.org/upload/0b9c1d64-6f3a-4c55-9a35-2f0b8c0d6e11' });

	expect(mocks.updateContainer).toHaveBeenCalledOnce();
});

test('keeps an image stored before as it is', async () => {
	mocks.containers.set(
		guid,
		container({ image: 'https://example.org/town-hall.jpg', title: 'Town hall', type: 'image' })
	);

	await update({ image: 'https://example.org/town-hall.jpg', title: 'Old town hall' });

	expect(mocks.updateContainer).toHaveBeenCalledOnce();
});

test('rejects updating a template', async () => {
	mocks.containers.set(guid, container({ template: true, title: 'Template', type: 'goal' }));

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'Containers marked as templates (template: true) cannot be updated by this tool.'
	);
});

test('rejects users who may not update the container', async () => {
	mocks.deniedUpdates.add(guid);

	await expect(update({ title: 'Renamed' })).rejects.toThrow(
		'You are not allowed to update this container.'
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('rejects an empty patch in the MCP contract', () => {
	expect(
		updateContainerInput.safeParse({ expectedRevision: 2, guid, payloadPatch: {} }).success
	).toBe(false);
});

test('accepts category values the organization offers, including sub-values', async () => {
	await update({ category: { [sdg.key]: [sdg.climateTarget] } });

	expect(mocks.updateContainer).toHaveBeenCalledWith(
		expect.objectContaining({
			payload: expect.objectContaining({ category: { [sdg.key]: [sdg.climateTarget] } })
		}),
		expect.anything()
	);
});

test('rejects unknown category values', async () => {
	// The slug that identified the value before its GUID did.
	await expect(update({ category: { [sdg.key]: ['sdg.13'] } })).rejects.toThrow(
		`Unknown value of category ${sdg.key}: sdg.13.`
	);
	expect(mocks.updateContainer).not.toHaveBeenCalled();
});

test('keeps stored category values the organization no longer offers', async () => {
	mocks.containers.set(
		guid,
		container({ category: { [sdg.key]: [sdg.retired] }, title: 'Climate goal', type: 'goal' })
	);

	await update({ title: 'Renamed' });
	await update({ category: { [sdg.key]: [sdg.retired, sdg.climateAction] } });

	expect(mocks.updateContainer).toHaveBeenCalledTimes(2);
});

test('does not load categories if no category value is added', async () => {
	await update({ title: 'Renamed' });

	expect(mocks.loadMcpCategoryContext).not.toHaveBeenCalled();
});

test.each([
	[0, 0.5],
	[0.5, 0.5],
	[1, 1]
])(
	'sets an AI contribution of %s to %s when content is changed through MCP',
	async (aiContribution, expected) => {
		mocks.containers.set(guid, container({ aiContribution, title: 'Climate goal', type: 'goal' }));

		await update({ aiContribution: 0.5 - aiContribution / 2, title: 'Renamed goal' });

		expect(mocks.updateContainer).toHaveBeenCalledWith(
			expect.objectContaining({
				payload: expect.objectContaining({ aiContribution: expected, title: 'Renamed goal' })
			}),
			expect.anything()
		);
	}
);

test('keeps the legacy slug of a term', async () => {
	mocks.containers.set(guid, container({ title: 'Cycling', type: 'term', value: 'Cycling' }));

	await update({ title: 'Walking', value: 'sdg.13' });

	expect(mocks.updateContainer).toHaveBeenCalledWith(
		expect.objectContaining({
			payload: expect.objectContaining({ title: 'Walking', value: 'Cycling' })
		}),
		expect.anything()
	);
});
