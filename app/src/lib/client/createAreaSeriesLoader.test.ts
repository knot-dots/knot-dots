import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetchAreaSeries: vi.fn() }));

vi.mock('$lib/client/fetchAreaSeries', () => ({ default: mocks.fetchAreaSeries }));

import createAreaSeriesLoader from '$lib/client/createAreaSeriesLoader';

const organization = '00000000-0000-4000-8000-000000000001';
const unit = '00000000-0000-4000-8000-000000000002';

function areas(indicator: string) {
	return [{ key: `d/${indicator}`, name: 'Demo Nord-West', spatialType: 'Stadtteile', values: [] }];
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
	mocks.fetchAreaSeries.mockReset();
	mocks.fetchAreaSeries.mockImplementation(async (scope: string, indicators: string[]) =>
		Object.fromEntries(indicators.map((indicator) => [indicator, areas(indicator)]))
	);
});

afterEach(() => {
	vi.useRealTimers();
});

test('the loads of one wave share a request per organization or organizational unit', async () => {
	const loader = createAreaSeriesLoader();

	const loaded = await Promise.all([
		loader.load({ indicator: 'a', scope: organization }),
		loader.load({ indicator: 'b', scope: unit }),
		loader.load({ indicator: 'c', scope: organization }),
		loader.load({ indicator: 'a', scope: organization })
	]);

	expect(loaded).toEqual([areas('a'), areas('b'), areas('c'), areas('a')]);
	expect(mocks.fetchAreaSeries.mock.calls).toEqual([
		[organization, ['a', 'c']],
		[unit, ['b']]
	]);
});

test('an answer is kept for five minutes', async () => {
	const loader = createAreaSeriesLoader();
	const key = { indicator: 'a', scope: organization };

	await loader.load(key);
	vi.advanceTimersByTime(4 * 60_000);
	await loader.load({ ...key });
	expect(mocks.fetchAreaSeries).toHaveBeenCalledTimes(1);

	vi.advanceTimersByTime(60_000);
	await loader.load(key);
	expect(mocks.fetchAreaSeries).toHaveBeenCalledTimes(2);
});

test('areas that could not be loaded are empty and asked for again', async () => {
	mocks.fetchAreaSeries.mockImplementationOnce(async () => ({ b: areas('b') }));
	const loader = createAreaSeriesLoader();

	expect(
		await Promise.all([
			loader.load({ indicator: 'a', scope: organization }),
			loader.load({ indicator: 'b', scope: organization })
		])
	).toEqual([[], areas('b')]);

	expect(
		await Promise.all([
			loader.load({ indicator: 'a', scope: organization }),
			loader.load({ indicator: 'b', scope: organization })
		])
	).toEqual([areas('a'), areas('b')]);
	expect(mocks.fetchAreaSeries.mock.calls).toEqual([
		[organization, ['a', 'b']],
		[organization, ['a']]
	]);
});
