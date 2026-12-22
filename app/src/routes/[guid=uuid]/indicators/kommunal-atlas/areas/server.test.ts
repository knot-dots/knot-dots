import { NotFoundError } from 'slonik';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	containers: new Map<string, unknown>(),
	series: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	getContainerByGuid: (guid: string) => async () => {
		if (!mocks.containers.has(guid)) {
			throw new NotFoundError('not found', { sql: 'SELECT 1', values: [] });
		}
		return mocks.containers.get(guid);
	},
	getManyContainers: (organizations: string[], filters: { guid: string[] }) => async () =>
		filters.guid.flatMap((guid) => (mocks.containers.has(guid) ? [mocks.containers.get(guid)] : []))
}));

vi.mock('$lib/server/kommunalAtlas', () => ({
	fetchSeries: mocks.series
}));

import { locale } from 'svelte-i18n';
import { externalReference } from '$lib/kommunalAtlas';
import { emptyGrantRecords } from '$lib/models';
import { GET } from './+server';

locale.set('en');

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const totalGuid = '00000000-0000-4000-8000-000000000002';
const femaleGuid = '00000000-0000-4000-8000-000000000003';

function stored(guid: string, payload: Record<string, unknown>) {
	return {
		guid,
		managed_by: [organizationGuid],
		organization: organizationGuid,
		organizational_unit: null,
		payload,
		realm: 'knot-dots',
		relation: [],
		revision: 1,
		user: []
	};
}

function organization(payload: Record<string, unknown> = {}) {
	return stored(organizationGuid, {
		name: 'Stadt der Schulungen',
		officialRegionalCode: '123450000000',
		type: 'organization',
		visibility: 'public',
		...payload
	});
}

function indicator(guid: string, key: string, payload: Record<string, unknown> = {}) {
	return stored(guid, {
		externalReference: externalReference('12345', key),
		title: key,
		type: 'indicator',
		unit: 'unit.n',
		visibility: 'public',
		...payload
	});
}

function series(value: number) {
	return [
		{
			forecast: false,
			spatialType: { id: 'd', name: 'Stadtteile', spatialLevel: null },
			values: [
				{ area: { key: 'demo_1', name: 'Demo Nord-West' }, value },
				{ area: { key: 'kreis', name: null }, value: 36165 }
			],
			year: 2024
		}
	];
}

function areas(value: number) {
	return [
		{ key: 'd/demo_1', name: 'Demo Nord-West', spatialType: 'Stadtteile', values: [[2024, value]] }
	];
}

const anonymous = {
	familyName: '',
	givenName: '',
	grants: emptyGrantRecords(),
	guid: '',
	isAuthenticated: false,
	roles: [],
	settings: {}
};

function get(indicators: string[] = [totalGuid], scope = organizationGuid) {
	const url = new URL(`http://localhost/${scope}/indicators/kommunal-atlas/areas`);
	for (const guid of indicators) {
		url.searchParams.append('indicator', guid);
	}
	return GET({
		locals: {
			pool: { connect: async (operation: (connection: object) => unknown) => operation({}) },
			user: anonymous
		},
		params: { guid: scope },
		url
	} as never);
}

beforeEach(() => {
	vi.resetAllMocks();
	mocks.containers.clear();
	mocks.containers.set(organizationGuid, organization());
	mocks.containers.set(totalGuid, indicator(totalGuid, 'am_bev_g'));
	mocks.containers.set(femaleGuid, indicator(femaleGuid, 'am_bev_w'));
	mocks.series.mockImplementation(async (communeKey: string, key: string) =>
		series(key === 'am_bev_g' ? 14421 : 7300)
	);
});

test('readers of public indicators get the values of their areas by indicator', async () => {
	expect(await (await get([totalGuid, femaleGuid])).json()).toEqual({
		[totalGuid]: areas(14421),
		[femaleGuid]: areas(7300)
	});
	expect(mocks.series).toHaveBeenCalledWith('12345', 'am_bev_g');
	expect(mocks.series).toHaveBeenCalledWith('12345', 'am_bev_w');
});

test('the request has to name indicators, and not too many', async () => {
	await expect(get([])).rejects.toMatchObject({ status: 400 });
	await expect(get(['am_bev_g'])).rejects.toMatchObject({ status: 400 });
	await expect(get(Array.from({ length: 51 }, () => crypto.randomUUID()))).rejects.toMatchObject({
		status: 400
	});
});

test('an organization that may not be read is not found', async () => {
	mocks.containers.set(organizationGuid, organization({ visibility: 'organization' }));
	await expect(get()).rejects.toMatchObject({ status: 404 });

	mocks.containers.delete(organizationGuid);
	await expect(get()).rejects.toMatchObject({ status: 404 });

	// An indicator is no place to import into
	await expect(get([totalGuid], totalGuid)).rejects.toMatchObject({ status: 404 });

	expect(mocks.series).not.toHaveBeenCalled();
});

test('an indicator that may not be read or does not exist has no areas', async () => {
	const missing = crypto.randomUUID();
	mocks.containers.set(
		femaleGuid,
		indicator(femaleGuid, 'am_bev_w', { visibility: 'organization' })
	);

	expect(await (await get([totalGuid, femaleGuid, missing])).json()).toEqual({
		[totalGuid]: areas(14421),
		[femaleGuid]: [],
		[missing]: []
	});
	expect(mocks.series).toHaveBeenCalledTimes(1);
});

test('an indicator from another source has no areas', async () => {
	mocks.containers.set(
		totalGuid,
		indicator(totalGuid, 'am_bev_g', {
			externalReference: 'https://www.wegweiser-kommune.de/data-api/rest/indicator/get/geburten'
		})
	);

	expect(await (await get()).json()).toEqual({ [totalGuid]: [] });
	expect(mocks.series).not.toHaveBeenCalled();
});

test('an indicator has areas only where it was imported', async () => {
	mocks.containers.set(organizationGuid, organization({ officialRegionalCode: '066320020000' }));
	expect(await (await get()).json()).toEqual({ [totalGuid]: [] });

	mocks.containers.set(organizationGuid, organization({ officialRegionalCode: undefined }));
	expect(await (await get()).json()).toEqual({ [totalGuid]: [] });

	expect(mocks.series).not.toHaveBeenCalled();
});

test('an indicator the API cannot be asked about is left out', async () => {
	mocks.series.mockImplementation(async (communeKey: string, key: string) => {
		if (key === 'am_bev_w') {
			throw new Error('Kommunal-Atlas answered 429');
		}
		return series(14421);
	});

	expect(await (await get([totalGuid, femaleGuid])).json()).toEqual({
		[totalGuid]: areas(14421)
	});
});
