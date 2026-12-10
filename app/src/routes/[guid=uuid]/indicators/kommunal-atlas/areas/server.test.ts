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
	}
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
const indicatorGuid = '00000000-0000-4000-8000-000000000002';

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

const organization = stored(organizationGuid, {
	name: 'Stadt der Schulungen',
	officialRegionalCode: '123450000000',
	type: 'organization',
	visibility: 'public'
});

function indicator(payload: Record<string, unknown>) {
	return stored(indicatorGuid, {
		externalReference: externalReference('12345', 'am_bev_g'),
		title: 'Einwohner',
		type: 'indicator',
		unit: 'unit.n',
		visibility: 'public',
		...payload
	});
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

function get(indicator: string | null = indicatorGuid) {
	const url = new URL(`http://localhost/${organizationGuid}/indicators/kommunal-atlas/areas`);
	if (indicator) {
		url.searchParams.set('indicator', indicator);
	}
	return GET({
		locals: {
			pool: { connect: async (operation: (connection: object) => unknown) => operation({}) },
			user: anonymous
		},
		params: { guid: organizationGuid },
		url
	} as never);
}

beforeEach(() => {
	vi.resetAllMocks();
	mocks.containers.clear();
	mocks.containers.set(organizationGuid, organization);
	mocks.containers.set(indicatorGuid, indicator({}));
	mocks.series.mockResolvedValue([
		{
			forecast: false,
			spatialType: { id: 'd', name: 'Stadtteile', spatialLevel: null },
			values: [
				{ area: { key: 'demo_1', name: 'Demo Nord-West' }, value: 14421 },
				{ area: { key: 'kreis', name: null }, value: 36165 }
			],
			year: 2024
		}
	]);
});

test('readers of a public indicator get the values of its areas', async () => {
	expect(await (await get()).json()).toEqual([
		{
			key: 'd/demo_1',
			name: 'Demo Nord-West',
			spatialType: 'Stadtteile',
			values: [[2024, 14421]]
		}
	]);
	expect(mocks.series).toHaveBeenCalledWith('12345', 'am_bev_g');
});

test('the request has to name an indicator', async () => {
	await expect(get(null)).rejects.toMatchObject({ status: 400 });
	await expect(get('am_bev_g')).rejects.toMatchObject({ status: 400 });
});

test('an indicator that may not be read is not found', async () => {
	mocks.containers.set(indicatorGuid, indicator({ visibility: 'organization' }));
	await expect(get()).rejects.toMatchObject({ status: 404 });

	mocks.containers.delete(indicatorGuid);
	await expect(get()).rejects.toMatchObject({ status: 404 });

	expect(mocks.series).not.toHaveBeenCalled();
});

test('an indicator from another source has no areas', async () => {
	mocks.containers.set(
		indicatorGuid,
		indicator({
			externalReference: 'https://www.wegweiser-kommune.de/data-api/rest/indicator/get/geburten'
		})
	);

	expect(await (await get()).json()).toEqual([]);
	expect(mocks.series).not.toHaveBeenCalled();
});

test('an indicator has areas only where it was imported', async () => {
	mocks.containers.set(organizationGuid, {
		...organization,
		payload: { ...organization.payload, officialRegionalCode: '066320020000' }
	});
	expect(await (await get()).json()).toEqual([]);

	mocks.containers.set(organizationGuid, {
		...organization,
		payload: { ...organization.payload, officialRegionalCode: undefined }
	});
	expect(await (await get()).json()).toEqual([]);

	expect(mocks.series).not.toHaveBeenCalled();
});

test('an unreachable API answers with 502', async () => {
	mocks.series.mockRejectedValue(new Error('Kommunal-Atlas answered 429'));

	await expect(get()).rejects.toMatchObject({ status: 502 });
});
