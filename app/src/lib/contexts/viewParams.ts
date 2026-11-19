import { createContext } from 'svelte';
import { page } from '$app/state';
import { paramsFromFragment } from '$lib/models';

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
	return {
		get current() {
			return paramsFromFragment(page.url);
		},
		href(params) {
			return `#${params.toString()}`;
		}
	};
}

export const [getViewParamsContext, setViewParamsContext] = createContext<ViewParams>();
