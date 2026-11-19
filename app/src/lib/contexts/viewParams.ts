import { createContext } from 'svelte';
import { page } from '$app/state';
import { paramsFromFragment } from '$lib/models';
import { overlayAddressOf } from '$lib/overlays';

// The parameters of the view that a component is rendered in, e.g. filters,
// search terms and sort order. A page keeps them in the query of its URL, the
// overlay in the fragment.
export interface ViewParams {
	readonly current: URLSearchParams;
	// Returns a link to the view with the given parameters in place of the
	// current ones.
	href(params: URLSearchParams): string;
}

export function createPageViewParams(): ViewParams {
	return {
		get current() {
			return page.url.searchParams;
		},
		href(params) {
			return `?${params.toString()}${page.url.hash}`;
		}
	};
}

export function createOverlayViewParams(): ViewParams {
	const address = () => overlayAddressOf(page.url.hash.substring(1));

	return {
		get current() {
			return address()?.params ?? paramsFromFragment(page.url);
		},
		href(params) {
			const query = params.toString();
			const path = address()?.path;
			// a fragment that names the page of the overlay keeps its path
			return path ? `#${path}${query ? `?${query}` : ''}` : `#${query}`;
		}
	};
}

export const [getViewParamsContext, setViewParamsContext] = createContext<ViewParams>();
