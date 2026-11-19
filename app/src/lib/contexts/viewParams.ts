import { createContext } from 'svelte';
import { page } from '$app/state';
import { paramsFromFragment } from '$lib/models';
import { overlayAddressOf, overlayFragment, overlayPath } from '$lib/overlays';

// The location of the view that a component is rendered in: the path of its
// page and its parameters, e.g. filters, search terms and sort order. A page
// keeps them in its URL, the overlay in the fragment.
export interface ViewParams {
	readonly current: URLSearchParams;
	// The path of the page that the view shows.
	readonly pathname: string;
	// Returns a link to the view with the given parameters in place of the
	// current ones.
	href(params: URLSearchParams): string;
	// Returns a link that shows the page at the given path in the view.
	link(pathname: string): string;
}

export function createPageViewParams(): ViewParams {
	return {
		get current() {
			return page.url.searchParams;
		},
		get pathname() {
			return page.url.pathname;
		},
		href(params) {
			return `?${params.toString()}${page.url.hash}`;
		},
		link(pathname) {
			return pathname;
		}
	};
}

export function createOverlayViewParams(): ViewParams {
	const address = () => overlayAddressOf(page.url.hash.substring(1));

	return {
		get current() {
			return address()?.params ?? paramsFromFragment(page.url);
		},
		get pathname() {
			const current = address();
			// a fragment that names the overlay by its key has no path
			return current ? (current.path ?? overlayPath(current.key, current.guid, page.data)) : '';
		},
		href(params) {
			const path = address()?.path;
			return path ? overlayFragment(path, params) : `#${params.toString()}`;
		},
		link(pathname) {
			return overlayFragment(pathname);
		}
	};
}

export const [getViewParamsContext, setViewParamsContext] = createContext<ViewParams>();
