import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { withRevalidatingCache } from '$lib/server/withRevalidatingCache';

type FetchFunction = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const url = 'https://api.example.org/communes/12345/indicators/am_bev_g';
const minute = 60_000;

const origin = vi.fn<FetchFunction>();

function ok(body: string, headers: Record<string, string> = {}) {
	return async () =>
		new Response(body, { headers: { 'content-type': 'application/json', ...headers } });
}

function status(status: number) {
	return async () => new Response(status === 304 ? null : 'failed', { status });
}

function sent(call: number) {
	return new Headers(origin.mock.calls[call][1]?.headers);
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	origin.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

test('an answer is served again without asking while it is fresh', async () => {
	origin.mockImplementationOnce(ok('{"year":2024}', { etag: '"v1"' }));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	const first = await fetch(url);
	vi.advanceTimersByTime(4 * minute);
	const second = await fetch(url);

	expect(origin).toHaveBeenCalledTimes(1);
	expect(await first.json()).toEqual({ year: 2024 });
	expect(await second.json()).toEqual({ year: 2024 });
	expect(second.headers.get('content-type')).toBe('application/json');
});

test('an old answer that still holds is served after asking with its validators', async () => {
	origin
		.mockImplementationOnce(
			ok('{"year":2024}', { etag: '"v1"', 'last-modified': 'Thu, 10 Dec 2026 08:00:00 GMT' })
		)
		.mockImplementationOnce(status(304));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);
	vi.advanceTimersByTime(6 * minute);
	const revalidated = await fetch(url);

	expect(origin).toHaveBeenCalledTimes(2);
	expect(sent(0).has('if-none-match')).toBe(false);
	expect(sent(1).get('if-none-match')).toBe('"v1"');
	expect(sent(1).get('if-modified-since')).toBe('Thu, 10 Dec 2026 08:00:00 GMT');
	expect(revalidated.status).toBe(200);
	expect(await revalidated.json()).toEqual({ year: 2024 });

	// The answer is fresh again
	vi.advanceTimersByTime(4 * minute);
	await fetch(url);
	expect(origin).toHaveBeenCalledTimes(2);
});

test('fetch asks an origin whether an old answer still holds, not for the answer again', async () => {
	// An origin that confirms an answer as the Kommunal-Atlas does: not for a
	// request that rules out what a cache has kept
	const answered: number[] = [];
	const server = createServer((request, response) => {
		const holds =
			request.headers['if-none-match'] === '"v1"' &&
			!request.headers['cache-control']?.includes('no-cache');
		answered.push(holds ? 304 : 200);
		response.writeHead(holds ? 304 : 200, { 'content-type': 'application/json', etag: '"v1"' });
		response.end(holds ? undefined : '{"year":2024}');
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	onTestFinished(() => {
		server.closeAllConnections();
		server.close();
	});
	const { port } = server.address() as AddressInfo;
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(globalThis.fetch);

	await fetch(`http://127.0.0.1:${port}/`);
	vi.advanceTimersByTime(6 * minute);
	const revalidated = await fetch(`http://127.0.0.1:${port}/`);

	expect(answered).toEqual([200, 304]);
	expect(await revalidated.json()).toEqual({ year: 2024 });
});

test('an old answer that changed is replaced', async () => {
	origin
		.mockImplementationOnce(ok('{"year":2024}', { etag: '"v1"' }))
		.mockImplementationOnce(ok('{"year":2025}', { etag: '"v2"' }))
		.mockImplementationOnce(status(304));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);
	vi.advanceTimersByTime(6 * minute);
	expect(await (await fetch(url)).json()).toEqual({ year: 2025 });
	vi.advanceTimersByTime(6 * minute);
	expect(await (await fetch(url)).json()).toEqual({ year: 2025 });

	expect(sent(2).get('if-none-match')).toBe('"v2"');
});

test('answers to requests with headers are kept and the headers are passed on', async () => {
	origin.mockImplementationOnce(ok('{}', { etag: '"v1"' })).mockImplementationOnce(status(304));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);
	const init = { headers: { Authorization: 'Bearer hyp_test' } };

	await fetch(url, init);
	await fetch(url, init);
	expect(origin).toHaveBeenCalledTimes(1);

	vi.advanceTimersByTime(6 * minute);
	await fetch(new URL(url), init);

	expect(sent(1).get('authorization')).toBe('Bearer hyp_test');
	expect(sent(1).get('if-none-match')).toBe('"v1"');
});

test('answers are kept by URL', async () => {
	origin.mockImplementation(ok('{}'));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);
	await fetch(`${url}?page=2`);
	await fetch(new Request(url));

	expect(origin).toHaveBeenCalledTimes(2);
});

test('a failure is passed on and not kept', async () => {
	origin.mockImplementationOnce(status(404)).mockImplementationOnce(ok('{}'));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	expect((await fetch(url)).status).toBe(404);
	expect((await fetch(url)).status).toBe(200);
	expect(origin).toHaveBeenCalledTimes(2);
});

test('a stored answer stands in for a failure only where that is asked for', async () => {
	const failures = () =>
		origin
			.mockReset()
			.mockImplementationOnce(ok('{"year":2024}', { etag: '"v1"' }))
			.mockImplementationOnce(status(429))
			.mockImplementationOnce(status(503))
			.mockImplementationOnce(async () => {
				throw new TypeError('fetch failed');
			})
			.mockImplementationOnce(status(404));

	failures();
	const lenient = withRevalidatingCache({ staleIfError: true, ttl: 5 * minute })(origin);
	await lenient(url);
	for (const expected of [200, 200, 200, 404]) {
		vi.advanceTimersByTime(6 * minute);
		expect((await lenient(url)).status).toBe(expected);
	}
	expect(origin).toHaveBeenCalledTimes(5);

	failures();
	const strict = withRevalidatingCache({ ttl: 5 * minute })(origin);
	await strict(url);
	vi.advanceTimersByTime(6 * minute);
	expect((await strict(url)).status).toBe(429);
	expect((await strict(url)).status).toBe(503);
	await expect(strict(url)).rejects.toThrow('fetch failed');
});

test('a caller that gave up is not served a stored answer', async () => {
	const controller = new AbortController();
	origin.mockImplementationOnce(ok('{}')).mockImplementation(async (_, init) => {
		throw init?.signal?.reason;
	});
	const fetch = withRevalidatingCache({ staleIfError: true, ttl: 5 * minute })(origin);

	await fetch(url);
	vi.advanceTimersByTime(6 * minute);
	controller.abort();

	await expect(fetch(url, { signal: controller.signal })).rejects.toMatchObject({
		name: 'AbortError'
	});
	// One whose time ran out is: the origin was too slow
	const timedOut = AbortSignal.timeout(0);
	await new Promise((resolve) => timedOut.addEventListener('abort', resolve));
	expect((await fetch(url, { signal: timedOut })).status).toBe(200);
});

test('a request says how it wants the cache to be used', async () => {
	origin
		.mockImplementationOnce(ok('{"year":2024}', { etag: '"v1"' }))
		.mockImplementationOnce(status(304))
		.mockImplementationOnce(ok('{"year":2025}', { etag: '"v2"' }))
		.mockImplementationOnce(ok('{"year":2026}', { etag: '"v3"' }));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);

	// no-cache asks although the answer is fresh
	expect(await (await fetch(url, { cache: 'no-cache' })).json()).toEqual({ year: 2024 });
	expect(sent(1).get('if-none-match')).toBe('"v1"');

	// reload fetches anew
	expect(await (await fetch(url, { cache: 'reload' })).json()).toEqual({ year: 2025 });
	expect(sent(2).has('if-none-match')).toBe(false);

	// no-store neither reads nor writes
	expect(await (await fetch(url, { cache: 'no-store' })).json()).toEqual({ year: 2026 });
	expect(await (await fetch(url)).json()).toEqual({ year: 2025 });

	expect(origin).toHaveBeenCalledTimes(4);
});

test('a request with conditions of its own passes through', async () => {
	origin.mockImplementation(status(304));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	expect((await fetch(url, { headers: { 'If-None-Match': '"mine"' } })).status).toBe(304);
	expect((await fetch(url, { headers: { 'If-None-Match': '"mine"' } })).status).toBe(304);
	expect(origin).toHaveBeenCalledTimes(2);
});

test('the origin says what may be kept', async () => {
	origin
		.mockImplementationOnce(ok('{}', { 'cache-control': 'private, no-store' }))
		.mockImplementationOnce(ok('{}', { 'cache-control': 'no-cache', etag: '"v1"' }))
		.mockImplementationOnce(status(304));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);
	await fetch(url);
	expect(origin).toHaveBeenCalledTimes(2);

	// What is kept under no-cache is asked about every time
	expect((await fetch(url)).status).toBe(200);
	expect(sent(2).get('if-none-match')).toBe('"v1"');
});

test('a request that changes a resource drops its stored answer', async () => {
	origin.mockImplementation(ok('{}'));
	const fetch = withRevalidatingCache({ ttl: 5 * minute })(origin);

	await fetch(url);
	await fetch(url, { method: 'HEAD' });
	await fetch(url);
	expect(origin).toHaveBeenCalledTimes(2);

	await fetch(url, { method: 'POST' });
	await fetch(url);
	expect(origin).toHaveBeenCalledTimes(4);
});

test('what the wrapped function says about itself is passed on', () => {
	const about = Symbol('about');
	const described = Object.assign(vi.fn<FetchFunction>(), { [about]: 'inner' });

	const fetch = withRevalidatingCache({ ttl: minute })(described) as typeof described;

	expect(fetch[about]).toBe('inner');
});

test('the time to live has to be a positive number', () => {
	for (const ttl of [0, -1, Number.POSITIVE_INFINITY, Number.NaN]) {
		expect(() => withRevalidatingCache({ ttl })).toThrow(TypeError);
	}
});
