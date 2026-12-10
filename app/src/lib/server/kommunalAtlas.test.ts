import { beforeEach, expect, test, vi } from 'vitest';

const env = vi.hoisted((): Record<string, string | undefined> => ({}));

vi.mock('$env/dynamic/private', () => ({ env }));

import { fetchCatalog } from '$lib/server/kommunalAtlas';

const origin = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function sent(call: number) {
	const [input, init] = origin.mock.calls[call];
	return { headers: new Headers(init?.headers), url: new URL(String(input)) };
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

beforeEach(() => {
	origin.mockReset();
	vi.stubGlobal('fetch', origin);
	env.KOMMUNAL_ATLAS_API_TOKEN = 'hyp_test';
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
	expect(sent(1).headers.get('authorization')).toBe('Bearer hyp_test');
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

test('other failures of the API are errors', async () => {
	origin.mockImplementation(status(429));

	await expect(fetchCatalog(['987650000000', '98765000'])).rejects.toThrow();
	expect(origin).toHaveBeenCalledTimes(1);
});

test('the API is not asked without a token', async () => {
	env.KOMMUNAL_ATLAS_API_TOKEN = '';

	await expect(fetchCatalog(['12345'])).rejects.toThrow('KOMMUNAL_ATLAS_API_TOKEN is not set');
	expect(origin).not.toHaveBeenCalled();
});
