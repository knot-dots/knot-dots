import { NotFoundError } from 'slonik';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	catalog: vi.fn(),
	committed: vi.fn(),
	containers: new Map<string, unknown>(),
	create: vi.fn(),
	enqueue: vi.fn(),
	many: vi.fn(),
	series: vi.fn(),
	update: vi.fn()
}));

vi.mock('$lib/server/computeUserGrants', () => ({
	enrichContainers: async (connection: object, containers: object[]) => containers
}));

vi.mock('$lib/server/db', () => ({
	createManyContainers: (inserts: Array<{ guid: string }>) => async () => {
		const containers = inserts.map((container) => ({ ...container, revision: 1 }));
		for (const container of containers) {
			mocks.create(container);
		}
		return { affectedIndexingGuids: inserts.map(({ guid }) => guid), containers };
	},
	getContainerByGuid: (guid: string) => async () => {
		if (!mocks.containers.has(guid)) {
			throw new NotFoundError('not found', { sql: 'SELECT 1', values: [] });
		}
		return mocks.containers.get(guid);
	},
	getManyContainers: (organizations: string[], filters: { type: string[] }) => async () =>
		mocks.many(filters.type[0]),
	updateContainer: (container: object) => async () => {
		mocks.update(container);
		return container;
	}
}));

vi.mock('$lib/server/indexingQueue', () => ({ enqueueIndexingEvents: mocks.enqueue }));

vi.mock('$lib/server/kommunalAtlas', () => ({
	fetchCatalog: mocks.catalog,
	fetchSeries: mocks.series
}));

import { locale } from 'svelte-i18n';
import { externalReference } from '$lib/kommunalAtlas';
import { emptyGrantRecords } from '$lib/models';
import { GET, POST } from './+server';

locale.set('en');

const organizationGuid = '00000000-0000-4000-8000-000000000001';

const organization = {
	guid: organizationGuid,
	managed_by: [organizationGuid],
	organization: organizationGuid,
	organizational_unit: null,
	payload: {
		name: 'Stadt der Schulungen',
		officialMunicipalityKey: '12345000',
		officialRegionalCode: '123450000000',
		type: 'organization',
		visibility: 'public'
	},
	realm: 'knot-dots',
	relation: [],
	revision: 1,
	user: []
};

const sysadmin = {
	familyName: 'Admin',
	givenName: 'Test',
	grants: emptyGrantRecords(),
	guid: '00000000-0000-4000-8000-000000000002',
	isAuthenticated: true,
	roles: ['sysadmin'],
	settings: {}
};
const member = { ...sysadmin, roles: [] };
const anonymous = { ...member, isAuthenticated: false };

const catalog = [
	{
		category: ['Bevölkerung'],
		isSet: true,
		key: 'am_bev_geschlecht',
		name: 'Bevölkerung nach Geschlecht',
		parent: null,
		unit: { name: 'absolut', symbol: null },
		years: []
	},
	{
		category: ['Bevölkerung'],
		isSet: false,
		key: 'am_bev_g',
		name: 'gesamt',
		parent: 'am_bev_geschlecht',
		unit: { name: 'absolut', symbol: null },
		years: [2023, 2024]
	}
];

// The test account of the atlas is a district: the API knows it by five digits
function administrativeAreaSeries(year: number, value: number) {
	return {
		forecast: false,
		spatialType: { id: 'k', name: 'Kreis', spatialLevel: 'district' },
		values: [{ area: { key: 'stadt', name: 'Stadt der Schulungen' }, value }],
		year
	};
}

function event(user: typeof sysadmin, features: string[], request?: Request) {
	return {
		locals: {
			features,
			pool: {
				connect: async (operation: (connection: object) => unknown) => operation({}),
				transaction: async (operation: (connection: object) => unknown) => {
					const result = await operation({});
					mocks.committed();
					return result;
				}
			},
			user
		},
		params: { guid: organizationGuid },
		request
	} as never;
}

function get(user = sysadmin, features = ['kommunal_atlas']) {
	return GET(event(user, features));
}

function post(keys: string[], user = sysadmin, features = ['kommunal_atlas']) {
	return POST(
		event(
			user,
			features,
			new Request(`http://localhost/${organizationGuid}/indicators/kommunal-atlas`, {
				body: new URLSearchParams(keys.map((key) => ['indicator', key])),
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				method: 'POST'
			})
		)
	);
}

beforeEach(() => {
	vi.resetAllMocks();
	mocks.containers.clear();
	mocks.containers.set(organizationGuid, organization);
	mocks.catalog.mockResolvedValue({ catalog, communeKey: '12345' });
	mocks.many.mockReturnValue([]);
	mocks.series.mockResolvedValue([
		administrativeAreaSeries(2023, 110),
		administrativeAreaSeries(2024, 111)
	]);
});

test('the import is hidden without the feature flag', async () => {
	await expect(get(sysadmin, [])).rejects.toMatchObject({ status: 404 });
	await expect(post(['am_bev_g'], sysadmin, [])).rejects.toMatchObject({ status: 404 });
	expect(mocks.catalog).not.toHaveBeenCalled();
});

test('anonymous requests are rejected', async () => {
	await expect(get(anonymous)).rejects.toMatchObject({ status: 401 });
	await expect(post(['am_bev_g'], anonymous)).rejects.toMatchObject({ status: 401 });
});

test('only those who may create indicators may import', async () => {
	await expect(get(member)).rejects.toMatchObject({ status: 403 });
	await expect(post(['am_bev_g'], member)).rejects.toMatchObject({ status: 403 });
	expect(mocks.catalog).not.toHaveBeenCalled();
	expect(mocks.create).not.toHaveBeenCalled();
});

test('an administrative area the Kommunal-Atlas does not share data of has nothing to import', async () => {
	mocks.catalog.mockResolvedValue(undefined);

	await expect(get()).rejects.toMatchObject({ status: 404 });
	await expect(post(['am_bev_g'])).rejects.toMatchObject({ status: 404 });
	expect(mocks.create).not.toHaveBeenCalled();
});

test('the catalog lists indicators without their sets and marks imported ones', async () => {
	expect(await (await get()).json()).toEqual([
		{
			category: ['Bevölkerung'],
			imported: false,
			key: 'am_bev_g',
			title: 'Bevölkerung nach Geschlecht: gesamt',
			years: [2023, 2024]
		}
	]);

	mocks.many.mockReturnValue([
		{
			guid: crypto.randomUUID(),
			payload: { externalReference: externalReference('12345', 'am_bev_g'), type: 'indicator' }
		}
	]);

	expect(await (await get()).json()).toMatchObject([{ imported: true, key: 'am_bev_g' }]);
});

test('an unreachable API answers with 502', async () => {
	mocks.catalog.mockRejectedValue(new Error('Kommunal-Atlas answered 429'));

	await expect(get()).rejects.toMatchObject({ status: 502 });
	await expect(post(['am_bev_g'])).rejects.toMatchObject({ status: 502 });
	expect(mocks.create).not.toHaveBeenCalled();
});

test('an import creates the indicator and stores the values of the administrative area', async () => {
	const response = await post(['am_bev_g', 'am_bev_geschlecht']);

	expect(response.status).toBe(201);
	// The administrative area is asked for under each of its keys, and its values
	// under the one the API knows. An import does not settle for answers kept from
	// earlier requests.
	expect(mocks.catalog).toHaveBeenCalledWith(['123450000000', '12345', '12345000'], {
		revalidate: true
	});
	expect(mocks.series).toHaveBeenCalledTimes(1);
	expect(mocks.series).toHaveBeenCalledWith('12345', 'am_bev_g', { revalidate: true });
	expect(mocks.create).toHaveBeenCalledTimes(2);

	const [[indicator], [actualData]] = mocks.create.mock.calls;
	expect(await response.json()).toEqual([indicator, actualData]);
	expect(indicator).toMatchObject({
		managed_by: [organizationGuid],
		organization: organizationGuid,
		organizational_unit: null,
		payload: {
			externalReference: externalReference('12345', 'am_bev_g'),
			indicatorCategory: ['indicator_category.kommunal_atlas'],
			title: 'Bevölkerung nach Geschlecht: gesamt',
			type: 'indicator',
			unit: 'unit.n'
		},
		user: [{ predicate: 'is-creator-of', subject: sysadmin.guid }]
	});
	expect(actualData).toMatchObject({
		organization: organizationGuid,
		payload: {
			indicator: indicator.guid,
			source: 'Kommunal-Atlas',
			title: 'Bevölkerung nach Geschlecht: gesamt',
			type: 'actual_data',
			values: [
				[2023, 110],
				[2024, 111]
			]
		}
	});
});

test('an indicator without values of the administrative area as a whole gets an empty set of actual data', async () => {
	mocks.series.mockResolvedValue([
		{
			forecast: false,
			spatialType: { id: 'd', name: 'Stadtteile', spatialLevel: null },
			values: [{ area: { key: 'demo_1', name: 'Demo Nord-West' }, value: 14421 }],
			year: 2024
		}
	]);

	await post(['am_bev_g']);

	expect(mocks.create).toHaveBeenCalledTimes(2);
	const [[indicator], [actualData]] = mocks.create.mock.calls;
	expect(indicator).toMatchObject({ payload: { type: 'indicator' } });
	expect(actualData).toMatchObject({
		organization: organizationGuid,
		payload: {
			indicator: indicator.guid,
			title: 'Bevölkerung nach Geschlecht: gesamt',
			type: 'actual_data',
			values: [],
			visibility: indicator.payload.visibility
		}
	});
	expect(actualData.payload.source).toBeUndefined();

	// Another import finds the indicator in use and adds nothing
	mocks.create.mockClear();
	mocks.many.mockImplementation((type: string) =>
		type === 'indicator' ? [indicator] : [actualData]
	);

	await post(['am_bev_g']);

	expect(mocks.create).not.toHaveBeenCalled();
	expect(mocks.update).not.toHaveBeenCalled();
});

test('a second import leaves the indicator alone and replaces the values', async () => {
	const indicator = {
		guid: '00000000-0000-4000-8000-000000000003',
		payload: {
			externalReference: externalReference('12345', 'am_bev_g'),
			title: 'Einwohner',
			type: 'indicator'
		}
	};
	const ownActualData = {
		guid: '00000000-0000-4000-8000-000000000004',
		payload: { indicator: indicator.guid, type: 'actual_data', values: [[2024, 1]] }
	};
	const importedActualData = {
		guid: '00000000-0000-4000-8000-000000000005',
		payload: {
			indicator: indicator.guid,
			source: 'Kommunal-Atlas',
			title: 'Einwohner',
			type: 'actual_data',
			values: [[2023, 100]]
		}
	};
	mocks.many.mockImplementation((type: string) =>
		type === 'indicator' ? [indicator] : [ownActualData, importedActualData]
	);

	const response = await post(['am_bev_g']);

	expect(response.status).toBe(200);
	expect(await response.json()).toEqual([]);
	expect(mocks.create).not.toHaveBeenCalled();
	expect(mocks.enqueue.mock.calls[0][0]).toMatchObject([
		{ action: 'upsert', guid: importedActualData.guid }
	]);
	expect(mocks.update).toHaveBeenCalledTimes(1);
	expect(mocks.update.mock.calls[0][0]).toMatchObject({
		guid: importedActualData.guid,
		payload: {
			source: 'Kommunal-Atlas',
			title: 'Einwohner',
			values: [
				[2023, 110],
				[2024, 111]
			]
		}
	});
});

test('the search index takes up what an import stored once the transaction is through', async () => {
	await post(['am_bev_g']);

	const [[indicator], [actualData]] = mocks.create.mock.calls;
	expect(mocks.enqueue).toHaveBeenCalledTimes(1);
	expect(mocks.enqueue.mock.calls[0][0]).toMatchObject([
		{ action: 'upsert', guid: indicator.guid },
		{ action: 'upsert', guid: actualData.guid }
	]);
	expect(mocks.committed.mock.invocationCallOrder[0]).toBeLessThan(
		mocks.enqueue.mock.invocationCallOrder[0]
	);
});
