import { z } from 'zod';
import { env as privateEnv } from '$env/dynamic/private';
import {
	catalogEntry,
	type CatalogEntry,
	kommunalAtlasApiUrl,
	series,
	type Series
} from '$lib/kommunalAtlas';
import { withRevalidatingCache } from '$lib/server/withRevalidatingCache';

// An answer of the API other than a success
export class KommunalAtlasError extends Error {
	constructor(
		readonly status: number,
		path: string
	) {
		super(`Kommunal-Atlas answered ${status} for ${path}`);
		this.name = 'KommunalAtlasError';
	}
}

// Our token may be used 60 times a minute and 5,000 times a day, for all
// administrative areas together, so answers are kept in memory, for all
// requests to this server. After an hour the API is asked whether an answer
// still holds; that takes one of the calls of the minute but none of the day.
// Where it cannot be asked, for the limit or a failure, the stored answer
// serves. Every request carries the same token, so the URL is enough to tell
// answers apart.
const cachedFetch = withRevalidatingCache({ staleIfError: true, ttl: 60 * 60_000 })((input, init) =>
	fetch(input, init)
);

export interface FetchOptions {
	// Ask the API whether a stored answer still holds even if it is not an hour old
	revalidate?: boolean;
}

const page = z.looseObject({ meta: z.object({ pages: z.number().int() }) });

async function fetchAllPages<T extends z.ZodType>(
	communeKey: string,
	path: string,
	key: 'data' | 'series',
	item: T,
	params: Record<string, string>,
	{ revalidate = false }: FetchOptions
): Promise<z.infer<T>[]> {
	const base = privateEnv.KOMMUNAL_ATLAS_API_URL ?? kommunalAtlasApiUrl;
	// The operator of the atlas issues one token for the published data of all
	// administrative areas
	const token = privateEnv.KOMMUNAL_ATLAS_API_TOKEN;
	if (!token) {
		throw new Error('KOMMUNAL_ATLAS_API_TOKEN is not set');
	}
	const items: z.infer<T>[] = [];

	for (let number = 1, pages = 1; number <= pages; number++) {
		const url = new URL(`${base}/communes/${encodeURIComponent(communeKey)}${path}`);
		url.search = new URLSearchParams({ ...params, page: String(number) }).toString();

		const response = await cachedFetch(url, {
			cache: revalidate ? 'no-cache' : 'default',
			headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
			signal: AbortSignal.timeout(10_000)
		});
		if (!response.ok) {
			throw new KommunalAtlasError(response.status, url.pathname);
		}

		const body = page.parse(await response.json());
		items.push(...z.array(item).parse(body[key]));
		pages = body.meta.pages;
	}

	return items;
}

export interface CommuneCatalog {
	catalog: CatalogEntry[];
	// The key the API knows the administrative area by
	communeKey: string;
}

// The API does not know an administrative area by every key we have for it, so
// the catalog is asked for under each in turn, and the first it knows is the
// one. Where the data of an administrative area is closed to others, the API
// says so under any of them.
export async function fetchCatalog(
	communeKeys: string[],
	options: FetchOptions = {}
): Promise<CommuneCatalog | undefined> {
	for (const communeKey of communeKeys) {
		try {
			return {
				catalog: await fetchAllPages(communeKey, '/indicators', 'data', catalogEntry, {}, options),
				communeKey
			};
		} catch (e: unknown) {
			if (!(e instanceof KommunalAtlasError) || ![403, 404].includes(e.status)) {
				throw e;
			}
			if (e.status === 403) {
				return undefined;
			}
		}
	}
	return undefined;
}

// A page holds value rows, so a series may continue on the next page.
export function fetchSeries(
	communeKey: string,
	indicatorKey: string,
	options: FetchOptions = {}
): Promise<Series[]> {
	return fetchAllPages(
		communeKey,
		`/indicators/${encodeURIComponent(indicatorKey)}`,
		'series',
		series,
		{ forecast: 'exclude' },
		options
	);
}
