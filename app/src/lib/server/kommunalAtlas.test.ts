import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';

const env = vi.hoisted((): Record<string, string | undefined> => ({}));

vi.mock('$env/dynamic/private', () => ({ env }));

import { fetchCatalog, fetchSeries, fetchStatistics } from '$lib/server/kommunalAtlas';

const origin = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function sent(call: number) {
	const [input, init] = origin.mock.calls[call];
	return { headers: new Headers(init?.headers), url: new URL(String(input)) };
}

function series(year: number) {
	return {
		forecast: false,
		spatialType: { id: 'd', name: 'Stadtteile', spatialLevel: 'district' },
		values: [{ area: { key: 'demo_1', name: 'Demo Nord-West' }, value: year }],
		year
	};
}

const catalog = {
	data: [
		{
			category: ['Bevölkerung'],
			isSet: false,
			key: 'am_bev_g',
			name: 'gesamt',
			parent: null,
			unit: null,
			years: [2024]
		}
	],
	meta: { pages: 1 }
};

function status(status: number) {
	return async () => new Response(null, { status });
}

// Answers are kept by URL for all tests, so every test asks for an
// administrative area of its own
let communeKey: string;

beforeEach(() => {
	origin.mockReset();
	vi.stubGlobal('fetch', origin);
	env.KOMMUNAL_ATLAS_API_TOKEN = 'hyp_test';
	communeKey = crypto.randomUUID();
});

test('every page of an answer is read with our token', async () => {
	origin
		.mockImplementationOnce(async () =>
			Response.json({ meta: { pages: 2 }, series: [series(2023)] })
		)
		.mockImplementationOnce(async () =>
			Response.json({ meta: { pages: 2 }, series: [series(2024)] })
		);

	expect(await fetchSeries(communeKey, 'am_bev_g')).toEqual([series(2023), series(2024)]);

	expect(origin).toHaveBeenCalledTimes(2);
	expect(sent(0).url.pathname).toBe(`/api/external/v1/communes/${communeKey}/indicators/am_bev_g`);
	expect(sent(0).url.searchParams.get('forecast')).toBe('exclude');
	expect([sent(0), sent(1)].map(({ url }) => url.searchParams.get('page'))).toEqual(['1', '2']);
	expect(sent(1).headers.get('authorization')).toBe('Bearer hyp_test');
});

test('the API is not asked without a token', async () => {
	env.KOMMUNAL_ATLAS_API_TOKEN = '';

	await expect(fetchCatalog([communeKey])).rejects.toThrow('KOMMUNAL_ATLAS_API_TOKEN is not set');
	expect(origin).not.toHaveBeenCalled();
});

test('an administrative area is asked for under its keys until the API knows one', async () => {
	origin
		.mockImplementationOnce(status(404))
		.mockImplementationOnce(async () => Response.json(catalog));

	expect(await fetchCatalog(['123450000000', '12345', '12345000'])).toEqual({
		catalog: catalog.data,
		communeKey: '12345'
	});

	expect(origin).toHaveBeenCalledTimes(2);
	expect(sent(0).url.pathname).toBe('/api/external/v1/communes/123450000000/indicators');
	expect(sent(1).url.pathname).toBe('/api/external/v1/communes/12345/indicators');
});

test('an administrative area the API knows by none of its keys has no catalog', async () => {
	origin.mockImplementation(status(404));

	expect(await fetchCatalog(['543210000000', '54321000'])).toBeUndefined();
	expect(origin).toHaveBeenCalledTimes(2);
});

test('an administrative area closed to others has no catalog', async () => {
	origin.mockImplementation(status(403));

	expect(await fetchCatalog(['678900000000', '67890000'])).toBeUndefined();
	expect(origin).toHaveBeenCalledTimes(1);
});

test('an answer is kept, and confirmed where current values are wanted', async () => {
	origin
		.mockImplementationOnce(async () => Response.json(catalog, { headers: { etag: '"v1"' } }))
		.mockImplementationOnce(async () => new Response(null, { status: 304 }));

	const answer = { catalog: catalog.data, communeKey };
	expect(await fetchCatalog([communeKey])).toEqual(answer);
	expect(await fetchCatalog([communeKey])).toEqual(answer);
	expect(origin).toHaveBeenCalledTimes(1);

	expect(await fetchCatalog([communeKey], { revalidate: true })).toEqual(answer);
	expect(origin).toHaveBeenCalledTimes(2);
	expect(sent(1).headers.get('if-none-match')).toBe('"v1"');
});

test('a kept answer serves where the API limits the rate of requests', async () => {
	origin
		.mockImplementationOnce(async () => Response.json(catalog, { headers: { etag: '"v1"' } }))
		.mockImplementationOnce(async () => new Response('Too many requests', { status: 429 }));

	await fetchCatalog([communeKey]);

	expect(await fetchCatalog([communeKey], { revalidate: true })).toEqual({
		catalog: catalog.data,
		communeKey
	});
});

test('a failure of the API without a kept answer is an error', async () => {
	origin.mockImplementation(async () => new Response('Too many requests', { status: 429 }));

	await expect(fetchCatalog([communeKey, crypto.randomUUID()])).rejects.toMatchObject({
		name: 'HttpError'
	});
	expect(origin).toHaveBeenCalledTimes(1);
});

test('an answer of another shape is refused', async () => {
	origin.mockImplementation(async () => Response.json({ data: [{ key: 'am_bev_g' }], meta: {} }));

	await expect(fetchCatalog([communeKey])).rejects.toMatchObject({
		name: 'SchemaValidationError'
	});
});

test('the values of many indicators are asked for a hundred indicators a call', async () => {
	origin.mockImplementation(async (input) =>
		Response.json({
			areas: { k: { land: { name: null }, stadt: { ags: null, name: 'Stadt der Schulungen' } } },
			columns: ['indicator', 'spatialType', 'year', 'forecast', 'area', 'value'],
			meta: { pages: 1 },
			rows: (new URL(String(input)).searchParams.get('indicator') ?? '')
				.split(',')
				.map((indicator) => [indicator, 'k', '2024', false, 'stadt', 111]),
			spatialTypes: { k: { name: 'Kreis', spatialLevel: 'district' } }
		})
	);

	const found = await fetchStatistics(
		communeKey,
		Array.from({ length: 150 }, (_, index) => `indicator_${index}`),
		'district'
	);

	expect(origin).toHaveBeenCalledTimes(2);
	expect(sent(0).url.pathname).toBe(`/api/external/v1/communes/${communeKey}/statistics`);
	expect(sent(0).url.searchParams.get('forecast')).toBe('exclude');
	expect(sent(0).url.searchParams.get('spatialLevel')).toBe('district');
	expect(
		[sent(0), sent(1)].map(({ url }) => url.searchParams.get('indicator')?.split(',').length)
	).toEqual([100, 50]);
	expect(found.size).toBe(150);
	expect(found.get('indicator_149')).toEqual([
		{
			forecast: false,
			spatialType: { id: 'k', name: 'Kreis', spatialLevel: 'district' },
			values: [
				{ area: { key: 'stadt', keys: { AGS: null }, name: 'Stadt der Schulungen' }, value: 111 }
			],
			year: 2024
		}
	]);
});

test('a request beyond those of the minute waits for the next free call', async () => {
	vi.useFakeTimers();
	// The time limit of a call is not among the timers vitest replaces
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((milliseconds) => {
		const controller = new AbortController();
		setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), milliseconds);
		return controller.signal;
	});
	onTestFinished(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});
	// The calls of a minute are counted for all tests, so this one counts anew
	vi.resetModules();
	const client = await import('$lib/server/kommunalAtlas');
	origin.mockImplementation(async () => Response.json({ meta: { pages: 1 }, series: [] }));

	for (let index = 0; index < 60; index++) {
		await client.fetchSeries(communeKey, `indicator_${index}`);
	}
	const waiting = client.fetchSeries(communeKey, 'one_more');

	await vi.advanceTimersByTimeAsync(59_000);
	expect(origin).toHaveBeenCalledTimes(60);

	await vi.advanceTimersByTimeAsync(1_000);
	await expect(waiting).resolves.toEqual([]);
	expect(origin).toHaveBeenCalledTimes(61);
});
