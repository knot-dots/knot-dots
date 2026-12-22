import { HttpError, pipeline, withHttpError, withJsonResponse, withRateLimit } from 'fetch-extras';
import { z } from 'zod';
import { env as privateEnv } from '$env/dynamic/private';
import {
	catalogEntry,
	type CatalogEntry,
	kommunalAtlasApiUrl,
	series,
	type Series,
	seriesByIndicator,
	statistics,
	type Statistics
} from '$lib/kommunalAtlas';
import { withRevalidatingCache } from '$lib/server/withRevalidatingCache';

// Our token may be used 60 times a minute and 5,000 times a day, for all
// administrative areas together, so answers are kept in memory, for all
// requests to this server. After an hour the API is asked whether an answer
// still holds; that takes one of the calls of the minute but none of the day.
// Where it cannot be asked, for the limit or a failure, the stored answer
// serves. Every request carries the same token, so the URL is enough to tell
// answers apart.
//
// Requests beyond those of the minute wait for the next free call, so that
// none is refused. Answers taken from memory do not count. Only the call itself
// has a time limit: the one of fetch-extras would run while a request waits.
const apiFetch = pipeline(
	(input: RequestInfo | URL, init?: RequestInit) =>
		fetch(input, { ...init, signal: AbortSignal.timeout(10_000) }),
	withRateLimit({ requestsPerInterval: 60, interval: 60_000 }),
	withRevalidatingCache({ staleIfError: true, ttl: 60 * 60_000 }),
	withHttpError()
);

const meta = z.object({ pages: z.number().int() });

const fetchCatalogPage = withJsonResponse({
	schema: z.object({ data: z.array(catalogEntry), meta })
})(apiFetch);

const fetchSeriesPage = withJsonResponse({
	schema: z.object({ meta, series: z.array(series) })
})(apiFetch);

const fetchStatisticsPage = withJsonResponse({
	schema: statistics.extend({ meta })
})(apiFetch);

export interface FetchOptions {
	// Ask the API whether a stored answer still holds even if it is not an hour old
	revalidate?: boolean;
}

// The API answers in pages and says with each how many there are
async function fetchAllPages<Page extends { meta: { pages: number } }>(
	fetchPage: (input: URL, init: RequestInit) => Promise<Page>,
	communeKey: string,
	path: string,
	params: Record<string, string>,
	{ revalidate = false }: FetchOptions
): Promise<Page[]> {
	const base = privateEnv.KOMMUNAL_ATLAS_API_URL ?? kommunalAtlasApiUrl;
	// The operator of the atlas issues one token for the published data of all
	// administrative areas
	const token = privateEnv.KOMMUNAL_ATLAS_API_TOKEN;
	if (!token) {
		throw new Error('KOMMUNAL_ATLAS_API_TOKEN is not set');
	}
	const pages: Page[] = [];

	for (let number = 1, last = 1; number <= last; number++) {
		const url = new URL(`${base}/communes/${encodeURIComponent(communeKey)}${path}`);
		url.search = new URLSearchParams({ ...params, page: String(number) }).toString();

		const page = await fetchPage(url, {
			cache: revalidate ? 'no-cache' : 'default',
			headers: { Accept: 'application/json', Authorization: `Bearer ${token}` }
		});
		pages.push(page);
		last = page.meta.pages;
	}

	return pages;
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
			const pages = await fetchAllPages(fetchCatalogPage, communeKey, '/indicators', {}, options);
			return { catalog: pages.flatMap(({ data }) => data), communeKey };
		} catch (e: unknown) {
			if (!(e instanceof HttpError) || ![403, 404].includes(e.response.status)) {
				throw e;
			}
			if (e.response.status === 403) {
				return undefined;
			}
		}
	}
	return undefined;
}

// A page holds value rows, so a series may continue on the next page.
export async function fetchSeries(
	communeKey: string,
	indicatorKey: string,
	options: FetchOptions = {}
): Promise<Series[]> {
	const pages = await fetchAllPages(
		fetchSeriesPage,
		communeKey,
		`/indicators/${encodeURIComponent(indicatorKey)}`,
		{ forecast: 'exclude' },
		options
	);
	return pages.flatMap(({ series }) => series);
}

// The series of many indicators at one spatial level, by indicator. The API
// takes a hundred indicators a call, so an import of any size needs few calls.
export async function fetchStatistics(
	communeKey: string,
	indicatorKeys: string[],
	spatialLevel: string,
	options: FetchOptions = {}
): Promise<Map<string, Series[]>> {
	const pages: Statistics[] = [];

	for (let start = 0; start < indicatorKeys.length; start += 100) {
		pages.push(
			...(await fetchAllPages(
				fetchStatisticsPage,
				communeKey,
				'/statistics',
				{
					forecast: 'exclude',
					indicator: indicatorKeys.slice(start, start + 100).join(','),
					spatialLevel
				},
				options
			))
		);
	}

	return seriesByIndicator(pages);
}
