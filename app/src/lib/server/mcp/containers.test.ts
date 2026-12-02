import { beforeEach, expect, test, vi } from 'vitest';
import { anyContainer, emptyGrantRecords, type AnyPayload, type Container } from '$lib/models';
import { getRequestUser } from '$lib/server/requestUser';

const getManyContainersWithES = vi.hoisted(() => vi.fn());
const getIndicatorGuidsInUse = vi.hoisted(() => vi.fn());

vi.mock('$lib/server/elasticsearch', () => ({ getManyContainersWithES }));
vi.mock('$lib/server/db', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/db')>()),
	getIndicatorGuidsInUse
}));

import { searchMcpContainers } from '$lib/server/mcp/containers';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const userGuid = '00000000-0000-4000-8000-000000000002';
const connection = {} as never;

function goalContainer(
	guid: string,
	{
		summary,
		title,
		visibility = 'organization'
	}: { summary?: string; title: string; visibility?: 'creator' | 'organization' }
): Container<AnyPayload> {
	return {
		guid,
		managed_by: [organizationGuid],
		organization: organizationGuid,
		organizational_unit: null,
		own_matrix: false,
		payload: {
			aiContribution: 0,
			aiSuggestion: false,
			category: {},
			hierarchyLevel: 1,
			status: 'status.idea',
			summary,
			template: false,
			title,
			type: 'goal',
			visibility,
			visibleWorkspaces: []
		},
		realm: 'test',
		relation: [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-09-22T00:00:00.000Z')
	};
}

// Mirrors the read-time enrichment of getManyContainersWithES: containers only
// carry the member's grants when the search runs as that member.
function resolveSearch(containers: Container<AnyPayload>[]) {
	getManyContainersWithES.mockImplementation(async () => ({
		containers: containers.map((container) =>
			getRequestUser() === userGuid
				? {
						...container,
						user_grant: {
							admin: false,
							member: true,
							organization_manager: false,
							own: [],
							scope_sourced: true,
							self: ['read'],
							source: organizationGuid,
							subordinates: ['read']
						}
					}
				: container
		),
		facets: {},
		total: containers.length
	}));
}

function memberUser() {
	return {
		familyName: '',
		givenName: '',
		grants: emptyGrantRecords(),
		guid: userGuid,
		isAuthenticated: true,
		roles: [],
		settings: {}
	};
}

beforeEach(() => {
	getManyContainersWithES.mockReset();
	getIndicatorGuidsInUse.mockReset();
	getIndicatorGuidsInUse.mockReturnValue(async () => []);
});

test('searches existing container data and paginates after authorization', async () => {
	const hidden = goalContainer('00000000-0000-4000-8000-000000000003', {
		title: 'Hidden',
		visibility: 'creator'
	});
	const alpha = goalContainer('00000000-0000-4000-8000-000000000004', {
		summary: 'First result',
		title: 'Alpha'
	});
	const bravo = goalContainer('00000000-0000-4000-8000-000000000005', {
		title: 'Bravo'
	});
	resolveSearch([hidden, alpha, bravo]);

	await expect(
		searchMcpContainers({
			connection,
			assigneeGuids: [userGuid],
			limit: 1,
			offset: 0,
			organizationGuid,
			statuses: ['status.idea'],
			terms: 'result',
			types: ['goal'],
			user: memberUser()
		})
	).resolves.toEqual({
		containers: [
			{
				assigneeGuids: [],
				creatorGuids: [],
				guid: alpha.guid,
				label: 'Alpha',
				organizationGuid,
				organizationalUnitGuid: null,
				status: 'status.idea',
				summary: 'First result',
				type: 'goal'
			}
		],
		nextOffset: 1
	});
	expect(getManyContainersWithES).toHaveBeenCalledExactlyOnceWith(
		[organizationGuid],
		{
			assignees: [userGuid],
			includeGuids: [],
			organizationalUnits: undefined,
			statuses: ['status.idea'],
			template: false,
			terms: 'result',
			type: ['goal']
		},
		'relevance',
		{ includeFacets: false, limit: 250, offset: 0 }
	);
	expect(getIndicatorGuidsInUse).not.toHaveBeenCalled();
});

test('supports organization-level filtering and an authorized-result offset', async () => {
	const alpha = goalContainer('00000000-0000-4000-8000-000000000004', { title: 'Alpha' });
	const bravo = goalContainer('00000000-0000-4000-8000-000000000005', { title: 'Bravo' });
	resolveSearch([alpha, bravo]);

	await expect(
		searchMcpContainers({
			connection,
			assigneeGuids: [],
			limit: 1,
			offset: 1,
			organizationGuid,
			organizationalUnitGuid: null,
			statuses: [],
			types: [],
			user: memberUser()
		})
	).resolves.toMatchObject({
		containers: [{ guid: bravo.guid }],
		nextOffset: null
	});
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.objectContaining({ organizationalUnits: null }),
		'alpha',
		expect.any(Object)
	);
});

test('exposes participant GUIDs so names can be resolved through the user tool', async () => {
	const creatorGuid = '00000000-0000-4000-8000-000000000006';
	const task = anyContainer.parse({
		guid: '00000000-0000-4000-8000-000000000003',
		managed_by: [organizationGuid],
		organization: organizationGuid,
		organizational_unit: null,
		payload: { assignee: [userGuid], title: 'Research AGENTS.md', type: 'task' },
		realm: 'test',
		revision: 1,
		user: [{ predicate: 'is-creator-of', subject: creatorGuid }],
		valid_currently: true,
		valid_from: new Date('2026-09-23T00:00:00.000Z')
	});
	resolveSearch([task]);

	await expect(
		searchMcpContainers({
			connection,
			assigneeGuids: [userGuid],
			limit: 50,
			offset: 0,
			organizationGuid,
			statuses: [],
			types: ['task'],
			user: memberUser()
		})
	).resolves.toMatchObject({
		containers: [{ assigneeGuids: [userGuid], creatorGuids: [creatorGuid], guid: task.guid }]
	});
});

test('includes indicators of other organizations that the organization uses', async () => {
	const otherOrganizationGuid = '00000000-0000-4000-8000-000000000007';
	const indicatorGuid = '00000000-0000-4000-8000-000000000008';
	const indicator = anyContainer.parse({
		guid: indicatorGuid,
		managed_by: [otherOrganizationGuid],
		organization: otherOrganizationGuid,
		organizational_unit: null,
		payload: { title: 'Bicycle lanes', type: 'indicator', unit: 'km', visibility: 'public' },
		realm: 'test',
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-09-23T00:00:00.000Z')
	});
	getIndicatorGuidsInUse.mockReturnValue(async () => [indicatorGuid]);
	resolveSearch([indicator]);

	await expect(
		searchMcpContainers({
			connection,
			assigneeGuids: [],
			limit: 50,
			offset: 0,
			organizationGuid,
			statuses: [],
			types: ['indicator'],
			user: memberUser()
		})
	).resolves.toMatchObject({
		containers: [{ guid: indicatorGuid, organizationGuid: otherOrganizationGuid }]
	});
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.objectContaining({ includeGuids: [indicatorGuid], type: ['indicator'] }),
		'alpha',
		expect.any(Object)
	);
});

test.each([
	['every unit', undefined, undefined, undefined],
	['the organization itself', null, undefined, null],
	[
		'a unit',
		'00000000-0000-4000-8000-000000000009',
		['00000000-0000-4000-8000-000000000009'],
		['00000000-0000-4000-8000-000000000009']
	]
])(
	'looks up the indicators in use in %s',
	async (_, organizationalUnitGuid, measuredScope, actualDataScope) => {
		resolveSearch([]);

		await searchMcpContainers({
			connection,
			assigneeGuids: [],
			limit: 50,
			offset: 0,
			organizationGuid,
			organizationalUnitGuid,
			statuses: [],
			types: [],
			user: memberUser()
		});

		expect(getIndicatorGuidsInUse).toHaveBeenCalledExactlyOnceWith(
			{ organizations: [organizationGuid], organizationalUnits: measuredScope },
			{ organizations: [organizationGuid], organizationalUnits: actualDataScope }
		);
	}
);
