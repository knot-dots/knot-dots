import fetchContainerPage from '$lib/client/fetchContainerPage';
import withRequestCoalescing from '$lib/client/withRequestCoalescing';
import { isTemplateContainer } from '$lib/models';
import { MAX_PAGE_SIZE } from '$lib/pagination';

// Callers asking for the same scope at the same time share one response, so each
// of them reads the body of its own clone.
const sharedFetch: typeof fetch = async (input, init) =>
	(await withRequestCoalescing(fetch)(input as string | URL, init)).clone();

/**
 * Returns the template roots available in a scope: those it provides and those included in it.
 *
 * The query does not depend on the payload types asked for, so that all callers in a
 * scope share a single request.
 */
export default async function fetchScopedTemplates(
	{ availableIn, organization }: { availableIn: string; organization: string },
	init?: { signal?: AbortSignal }
) {
	const query = new URLSearchParams({
		availableIn,
		facets: 'false',
		includedIn: availableIn,
		organization,
		template: 'true',
		templateRoot: 'true'
	});

	// The signal of one caller must not abort the request shared with the others.
	const { containers } = await fetchContainerPage({
		fetch: sharedFetch,
		limit: MAX_PAGE_SIZE,
		offset: 0,
		query
	});

	init?.signal?.throwIfAborted();

	return containers.filter(isTemplateContainer);
}
