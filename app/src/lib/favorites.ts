import type { Page } from '@sveltejs/kit';
import { organizationHrefFor, resolvedPathnameOf } from '$lib/organizationURLs';

/**
 * Returns a URL to store as favorite of the given page.
 *
 * The returned URL uses a format independent of slugs and domains:
 *
 *   knotdots://<organization guid>/<organization or organizational unit guid>/…?<query>
 *
 * The query is normalized so that equal queries compare equal. The hash is dropped, as it
 * holds the state of overlays.
 */
export function createFavoriteURL(page: Page) {
	const search = page.url.searchParams.toString();

	return `knotdots://${page.data.currentOrganization.guid}${resolvedPathnameOf(page)}${search ? `?${search}` : ''}`;
}

/**
 * Resolves the URL returned by createFavoriteURL to the href that links the
 * page, see organizationHrefFor. Hrefs in another form are returned unchanged.
 */
export function resolveFavoriteURL(href: string, data: Page['data']) {
	if (!URL.canParse(href) || new URL(href).protocol !== 'knotdots:') {
		return href;
	}

	const { hostname, pathname, searchParams } = new URL(href);

	return organizationHrefFor(pathname, hostname, data, searchParams);
}
