import { createContext } from 'svelte';
import { page } from '$app/state';
import type { RouteId } from '$app/types';
import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
import { paramsFromFragment } from '$lib/models';
import { organizationHrefFor } from '$lib/organizationURLs';
import { overlayURLFor, relationsRouteId } from '$lib/overlays';

// The location of the view that a component is rendered in: the route of its
// page and its parameters, e.g. filters, search terms and sort order. A page
// keeps them in its URL, the overlay in the fragment.
export interface ViewParams {
	readonly current: URLSearchParams;
	// The route ID of the page that the view shows.
	readonly routeId: RouteId | null;
	// Returns a link to the view with the given parameters in place of the
	// current ones.
	href(params: URLSearchParams): string;
	// Returns a link that shows the page at the given pathname in the view,
	// with the given parameters if any. The pathname is the one resolve()
	// returns, with guids.
	link(pathname: string, params?: URLSearchParams): string;
}

export function createPageViewParams(): ViewParams {
	return {
		get current() {
			return page.url.searchParams;
		},
		get routeId() {
			return page.route.id;
		},
		href(params) {
			return `?${params.toString()}${page.url.hash}`;
		},
		link(pathname, params) {
			return organizationHrefFor(pathname, page.data.currentOrganization.guid, page.data, params);
		}
	};
}

// Must be called during component initialization.
export function createOverlayViewParams(): ViewParams {
	const overlayLoader = getOverlayLoaderContext();

	return {
		get current() {
			return overlayLoader.target?.url.searchParams ?? paramsFromFragment(page.url);
		},
		get routeId() {
			const id = overlayLoader.target?.route.id;
			// The relations have no page.
			return id === undefined || id === relationsRouteId ? null : id;
		},
		href(params) {
			const pathname = overlayLoader.target?.url.pathname;
			return pathname ? overlayURLFor(pathname, params) : `#${params.toString()}`;
		},
		link(pathname, params) {
			return overlayURLFor(pathname, params);
		}
	};
}

export const [getViewParamsContext, setViewParamsContext] = createContext<ViewParams>();
