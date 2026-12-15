import { beforeEach, expect, test, vi } from 'vitest';
import { locale } from 'svelte-i18n';

const {
	getContainerByGuid,
	getIncludedTemplateGuids,
	getManyContainersWithES,
	loadCategoryContext
} = vi.hoisted(() => ({
	getContainerByGuid: vi.fn(),
	getIncludedTemplateGuids: vi.fn(),
	getManyContainersWithES: vi.fn(),
	loadCategoryContext: vi.fn()
}));

vi.mock('$lib/server/applicationContext', () => ({
	loadApplicationContext: vi.fn()
}));

vi.mock('$lib/server/categoryOptions', () => ({
	loadCategoryContext
}));

vi.mock('$lib/server/db', () => ({
	getAdoptedContainerGuids: vi.fn(),
	getAllRelatedContainers: vi.fn(),
	getContainerByGuid,
	getIncludedTemplateGuids,
	getManyContainers: vi.fn(),
	getManyOrganizationContainers: vi.fn(() => async () => [{ guid: defaultOrganizationGuid }])
}));

vi.mock('$lib/server/elasticsearch', () => ({
	getManyContainersWithES
}));

vi.mock(import('$lib/authorization'), async (importOriginal) => ({
	...(await importOriginal()),
	filterVisible: (containers) => containers
}));

import { loadApplicationContext } from '$lib/server/applicationContext';
import { loadContainerGroupsV2, loadContainerV2 } from '$lib/server/containerQuery';
import { anyContainer, payloadTypes } from '$lib/models';

locale.set('en');

const defaultOrganizationGuid = '00000000-0000-4000-8000-000000000099';

const categoryContext = {
	keys: [],
	labels: new Map(),
	objectTypesPerKey: {},
	options: {}
};

beforeEach(() => {
	getManyContainersWithES.mockReset();
	getManyContainersWithES.mockResolvedValue({ containers: [], facets: {}, total: 0 });
	loadCategoryContext.mockReset();
	loadCategoryContext.mockResolvedValue(categoryContext);
});

test('passes availableIn to the v2 Elasticsearch filter', async () => {
	const availableIn = '00000000-0000-4000-8000-000000000001';
	const connect = vi.fn(async (operation: (connection: object) => Promise<unknown>) =>
		operation({})
	);

	await loadContainerV2({
		locals: {
			pool: { connect },
			user: { isAuthenticated: false }
		} as never,
		url: new URL(
			`http://localhost/container/v2?availableIn=${availableIn}&template=true&type=report`
		)
	});

	expect(getManyContainersWithES).toHaveBeenCalledOnce();
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ availableIn, template: true, type: ['report'] }),
		'alpha',
		expect.objectContaining({ includeFacets: true })
	);
});

test('rejects availableIn without template=true', async () => {
	await expect(
		loadContainerV2({
			locals: {} as never,
			url: new URL('http://localhost/container/v2?availableIn=00000000-0000-4000-8000-000000000001')
		})
	).rejects.toMatchObject({ status: 400 });
});

test('passes templateRoot to Elasticsearch only for template queries', async () => {
	const connect = vi.fn(async (operation: (connection: object) => Promise<unknown>) =>
		operation({})
	);

	await loadContainerV2({
		locals: { pool: { connect }, user: { isAuthenticated: false } } as never,
		url: new URL('http://localhost/container/v2?template=true&templateRoot=true&type=report')
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ template: true, templateRoot: true, type: ['report'] }),
		'alpha',
		expect.objectContaining({ includeFacets: true })
	);

	await expect(
		loadContainerV2({
			locals: {} as never,
			url: new URL('http://localhost/container/v2?templateRoot=true')
		})
	).rejects.toMatchObject({ status: 400 });
});

test('omits facets if they are not requested', async () => {
	const connect = vi.fn(async (operation: (connection: object) => Promise<unknown>) =>
		operation({})
	);
	getManyContainersWithES.mockResolvedValue({
		containers: [],
		facets: { status: { 'status.idea': 1 } },
		total: 0
	});

	const response = await loadContainerV2({
		locals: { pool: { connect }, user: { isAuthenticated: false } } as never,
		url: new URL('http://localhost/container/v2?facets=false&type=goal')
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ type: ['goal'] }),
		'alpha',
		expect.objectContaining({ includeFacets: false })
	);
	expect(response.facets).toEqual({});
});

test('pages the groups of the containers found with a single search', async () => {
	const connect = vi.fn(async (operation: (connection: object) => Promise<unknown>) =>
		operation({})
	);
	const containers = [
		{ guid: '00000000-0000-4000-8000-000000000001', payload: { type: 'program' }, relation: [] },
		{ guid: '00000000-0000-4000-8000-000000000002', payload: { type: 'goal' }, relation: [] },
		{
			guid: '00000000-0000-4000-8000-000000000003',
			payload: { hierarchyLevel: 2, type: 'goal' },
			relation: []
		},
		{
			guid: '00000000-0000-4000-8000-000000000004',
			payload: { type: 'goal' },
			relation: [
				{
					object: '00000000-0000-4000-8000-000000000005',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '00000000-0000-4000-8000-000000000004'
				}
			]
		},
		{ guid: '00000000-0000-4000-8000-000000000006', payload: { type: 'goal' }, relation: [] }
	];
	getManyContainersWithES.mockResolvedValue({
		containers,
		facets: { status: { 'status.idea': 5 } },
		total: containers.length
	});

	const response = await loadContainerGroupsV2({
		locals: { pool: { connect }, user: { isAuthenticated: false } } as never,
		url: new URL(
			'http://localhost/container/v2/groups?type=goal&type=program&limit=1' +
				'&group=type:program' +
				'&group=type:goal,hierarchyLevel:1,excludeRelation:is-part-of-measure' +
				'&group=type:goal,hierarchyLevel:3'
		)
	});

	expect(getManyContainersWithES).toHaveBeenCalledOnce();
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ excludeRelation: [] }),
		'alpha',
		expect.objectContaining({ includeFacets: true })
	);
	expect(response.groups.map(({ containers }) => containers.map(({ guid }) => guid))).toEqual([
		['00000000-0000-4000-8000-000000000001'],
		['00000000-0000-4000-8000-000000000002'],
		[]
	]);
	expect(response.groups.map(({ page }) => page)).toEqual([
		{ hasMore: false, limit: 1, nextOffset: null, offset: 0, total: 1 },
		{ hasMore: true, limit: 1, nextOffset: 1, offset: 0, total: 2 },
		{ hasMore: false, limit: 1, nextOffset: null, offset: 0, total: 0 }
	]);
	expect(response.facets.status).toMatchObject({ 'status.idea': 5 });
});

test('rejects groups with unknown fields', async () => {
	await expect(
		loadContainerGroupsV2({
			locals: {} as never,
			url: new URL('http://localhost/container/v2/groups?group=terms:climate')
		})
	).rejects.toMatchObject({ status: 400 });

	await expect(
		loadContainerGroupsV2({
			locals: {} as never,
			url: new URL('http://localhost/container/v2/groups?type=goal')
		})
	).rejects.toMatchObject({ status: 400 });

	expect(getManyContainersWithES).not.toHaveBeenCalled();
});

const scopeGuid = '00000000-0000-4000-8000-000000000011';
const organizationGuid = '00000000-0000-4000-8000-000000000012';
const includedGuid = '00000000-0000-4000-8000-000000000013';

function scopeOfType(type: string) {
	return anyContainer.parse({
		guid: scopeGuid,
		managed_by: [organizationGuid],
		organization: organizationGuid,
		organizational_unit: null,
		payload: {
			...(type === payloadTypes.enum.organizational_unit ? { name: 'Scope' } : { title: 'Scope' }),
			type,
			visibility: 'public'
		},
		realm: 'test',
		relation: [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-12-14T00:00:00.000Z')
	});
}

function locals(features = ['Templating']) {
	return {
		pool: {
			connect: vi.fn(async (operation: (connection: object) => Promise<unknown>) => operation({}))
		},
		features,
		user: { isAuthenticated: false }
	} as never;
}

test('passes the templates included in a scope to the search', async () => {
	getIncludedTemplateGuids.mockReturnValue(async () => [includedGuid]);

	await loadContainerV2({
		locals: locals(),
		url: new URL(
			`http://localhost/container/v2?availableIn=${scopeGuid}&includedIn=${scopeGuid}&template=true`
		)
	});

	expect(getIncludedTemplateGuids).toHaveBeenCalledWith(scopeGuid);
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({
			availableIn: scopeGuid,
			includeGuids: [includedGuid],
			includedTemplates: [includedGuid]
		}),
		'alpha',
		expect.anything()
	);
});

test('marks included templates before the search index has caught up with them', async () => {
	getIncludedTemplateGuids.mockReturnValue(async () => [includedGuid]);
	getManyContainersWithES.mockResolvedValue({
		containers: [{ ...scopeOfType(payloadTypes.enum.goal), guid: includedGuid }],
		facets: {},
		total: 1
	});

	const response = await loadContainerV2({
		locals: locals(),
		url: new URL(
			`http://localhost/container/v2?availableIn=${scopeGuid}&includedIn=${scopeGuid}&template=true`
		)
	});

	expect(response.containers[0].relation).toEqual([
		{ object: scopeGuid, position: 0, predicate: 'is-included-in', subject: includedGuid }
	]);
});

test('includes no templates without template workspaces', async () => {
	await loadContainerV2({
		locals: locals([]),
		url: new URL(
			`http://localhost/container/v2?availableIn=${scopeGuid}&includedIn=${scopeGuid}&template=true`
		)
	});

	expect(getIncludedTemplateGuids).not.toHaveBeenCalled();
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ includeGuids: [], includedTemplates: [] }),
		'alpha',
		expect.anything()
	);

	await expect(
		loadContainerV2({
			locals: locals([]),
			url: new URL(`http://localhost/container/v2?includableIn=${scopeGuid}&template=true`)
		})
	).rejects.toMatchObject({ status: 404 });
});

test('finds the templates an organizational unit could include in any organization', async () => {
	getContainerByGuid.mockReturnValue(async () =>
		scopeOfType(payloadTypes.enum.organizational_unit)
	);
	getIncludedTemplateGuids.mockReturnValue(async () => [includedGuid]);

	await loadContainerV2({
		locals: locals(),
		url: new URL(`http://localhost/container/v2?includableIn=${scopeGuid}&template=true`)
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({
			excludeGuids: [scopeGuid, includedGuid],
			notOwnedBy: { organization: organizationGuid, organizationalUnit: scopeGuid },
			organizationOrPublic: organizationGuid,
			template: true,
			templateRoot: true
		}),
		'alpha',
		expect.anything()
	);
});

test('finds the templates to include outside of the organizational units in context', async () => {
	getContainerByGuid.mockReturnValue(async () =>
		scopeOfType(payloadTypes.enum.organizational_unit)
	);
	getIncludedTemplateGuids.mockReturnValue(async () => []);
	vi.mocked(loadApplicationContext).mockResolvedValueOnce({
		categoryContext,
		currentOrganization: { guid: organizationGuid, payload: { default: false } },
		currentOrganizationalUnit: { guid: scopeGuid },
		organizationalUnits: []
	} as never);

	await loadContainerV2({
		locals: locals(),
		url: new URL(
			`http://localhost/container/v2?contextGuid=${scopeGuid}&includableIn=${scopeGuid}&template=true`
		)
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ organizationalUnits: [] }),
		'alpha',
		expect.anything()
	);
});

test('finds the templates a program could include without excluding its organization', async () => {
	getContainerByGuid.mockReturnValue(async () => scopeOfType(payloadTypes.enum.program));
	getIncludedTemplateGuids.mockReturnValue(async () => []);

	await loadContainerV2({
		locals: locals(),
		url: new URL(`http://localhost/container/v2?includableIn=${scopeGuid}&template=true`)
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[],
		expect.objectContaining({ notOwnedBy: undefined, organizationOrPublic: organizationGuid }),
		'alpha',
		expect.anything()
	);
});

test('filters the templates to include by the categories of the organization including them', async () => {
	getContainerByGuid.mockReturnValue(async () =>
		scopeOfType(payloadTypes.enum.organizational_unit)
	);
	getIncludedTemplateGuids.mockReturnValue(async () => []);

	await loadContainerV2({
		locals: locals(),
		url: new URL(`http://localhost/container/v2?includableIn=${scopeGuid}&template=true`)
	});

	expect(loadCategoryContext).toHaveBeenCalledWith(
		expect.objectContaining({ scope: [defaultOrganizationGuid, organizationGuid] })
	);
});

test('finds the templates to include in the organizations chosen', async () => {
	const otherOrganizationGuid = '00000000-0000-4000-8000-000000000014';
	getContainerByGuid.mockReturnValue(async () =>
		scopeOfType(payloadTypes.enum.organizational_unit)
	);
	getIncludedTemplateGuids.mockReturnValue(async () => []);

	await loadContainerV2({
		locals: locals(),
		url: new URL(
			`http://localhost/container/v2?includableIn=${scopeGuid}&organization=${otherOrganizationGuid}&template=true`
		)
	});

	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[otherOrganizationGuid],
		expect.objectContaining({ organizationOrPublic: organizationGuid }),
		'alpha',
		expect.anything()
	);
});

test('rejects includable templates of containers that include no templates', async () => {
	getContainerByGuid.mockReturnValue(async () => scopeOfType(payloadTypes.enum.goal));

	await expect(
		loadContainerV2({
			locals: locals(),
			url: new URL(`http://localhost/container/v2?includableIn=${scopeGuid}&template=true`)
		})
	).rejects.toMatchObject({ status: 404 });
	expect(getManyContainersWithES).not.toHaveBeenCalled();
});

test('rejects includedIn and includableIn without template=true or together with a scope', async () => {
	for (const query of [
		`includedIn=${scopeGuid}`,
		`includableIn=${scopeGuid}`,
		`includableIn=${scopeGuid}&availableIn=${scopeGuid}&template=true`
	]) {
		await expect(
			loadContainerV2({
				locals: locals(),
				url: new URL(`http://localhost/container/v2?${query}`)
			})
		).rejects.toMatchObject({ status: 400 });
	}
});
