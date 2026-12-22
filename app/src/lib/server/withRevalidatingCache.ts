// A cache for the answers to GET requests in the style of the wrappers of
// fetch-extras: it takes a fetch function and returns one, so it can be put
// into a pipeline with them, after the wrappers that build the request and
// before the ones that read the response.
//
// Unlike withCache of that library it keeps answers to requests that carry
// headers, a token for instance. The URL alone tells the answers apart, so a
// wrapped function must not be shared by callers whose credentials lead to
// different answers for the same URL.
//
// An answer older than the given time is not thrown away. The origin is asked
// whether it still holds, with the validators it sent along (ETag,
// Last-Modified), and says so without sending the answer again.

type FetchFunction = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface RevalidatingCacheOptions {
	// Serve the stored answer when asking again fails: the origin cannot be
	// reached, has an error of its own or limits the rate of requests.
	staleIfError?: boolean;
	// How long an answer is served without asking again, in milliseconds
	ttl: number;
}

interface StoredAnswer {
	body: ArrayBuffer;
	headers: Headers;
	revalidateAt: number;
	status: number;
	statusText: string;
}

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

// Requests that state conditions of their own or ask for a part are not ours to answer
const conditions = [
	'if-match',
	'if-modified-since',
	'if-none-match',
	'if-range',
	'if-unmodified-since',
	'range'
];

const validators = [
	['etag', 'if-none-match'],
	['last-modified', 'if-modified-since']
];

function cacheControl(response: Response) {
	return new Set(
		(response.headers.get('cache-control') ?? '')
			.split(',')
			.map((directive) => directive.trim().split('=', 1)[0].toLowerCase())
	);
}

function answer({ body, headers, status, statusText }: StoredAnswer) {
	return new Response(body, { headers, status, statusText });
}

// A caller that gave up is not served; one whose time ran out is, the origin was too slow
function isCancelled(signal: AbortSignal | null | undefined) {
	return signal?.aborted === true && signal.reason?.name !== 'TimeoutError';
}

export function withRevalidatingCache({ staleIfError = false, ttl }: RevalidatingCacheOptions) {
	if (!Number.isFinite(ttl) || ttl <= 0) {
		throw new TypeError('`ttl` must be a positive finite number.');
	}

	return (fetchFunction: FetchFunction): FetchFunction => {
		const answers = new Map<string, StoredAnswer>();

		const fetchWithCache: FetchFunction = async (input, init = {}) => {
			const request = input instanceof Request ? input : undefined;
			const method = (init.method ?? request?.method ?? 'GET').toUpperCase();
			const mode = init.cache ?? request?.cache ?? 'default';
			const url = request?.url ?? String(input);
			const headers = new Headers(init.headers ?? request?.headers);

			if (method !== 'GET') {
				if (!safeMethods.has(method)) {
					answers.delete(url);
				}
				return fetchFunction(input, init);
			}

			if (mode === 'no-store' || conditions.some((name) => headers.has(name))) {
				return fetchFunction(input, init);
			}

			const stored = mode === 'reload' ? undefined : answers.get(url);

			if (stored && mode !== 'no-cache' && Date.now() < stored.revalidateAt) {
				return answer(stored);
			}

			for (const [validator, condition] of validators) {
				const value = stored?.headers.get(validator);
				if (value) {
					headers.set(condition, value);
				}
			}

			let response: Response;
			try {
				// A stored answer is confirmed in the cache mode made for that. In any
				// other, fetch takes a request with validators for one that wants
				// nothing a cache has kept and tells the origin so, which then sends
				// the whole answer again.
				response = await fetchFunction(input, {
					...init,
					cache: stored ? 'no-cache' : init.cache,
					headers
				});
			} catch (error) {
				if (stored && staleIfError && !isCancelled(init.signal ?? request?.signal)) {
					return answer(stored);
				}
				throw error;
			}

			if (response.status === 304 && stored) {
				for (const [validator] of validators) {
					const value = response.headers.get(validator);
					if (value) {
						stored.headers.set(validator, value);
					}
				}
				stored.revalidateAt = Date.now() + ttl;
				return answer(stored);
			}

			if (!response.ok) {
				return stored && staleIfError && (response.status === 429 || response.status >= 500)
					? answer(stored)
					: response;
			}

			const directives = cacheControl(response);

			if (response.status !== 200 || directives.has('no-store')) {
				answers.delete(url);
				return response;
			}

			const fresh = {
				body: await response.arrayBuffer(),
				headers: new Headers(response.headers),
				revalidateAt: directives.has('no-cache') ? 0 : Date.now() + ttl,
				status: response.status,
				statusText: response.statusText
			};
			// The body is kept as it was read, decoded
			fresh.headers.delete('content-encoding');
			fresh.headers.delete('content-length');
			answers.set(url, fresh);

			return answer(fresh);
		};

		// Wrappers of fetch-extras describe themselves to the wrappers around them
		// through symbols on the function, so these are passed on.
		for (const symbol of Object.getOwnPropertySymbols(fetchFunction)) {
			Object.defineProperty(
				fetchWithCache,
				symbol,
				Object.getOwnPropertyDescriptor(fetchFunction, symbol)!
			);
		}

		return fetchWithCache;
	};
}
