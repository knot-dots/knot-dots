import { resource } from 'runed';
import { createContext, untrack } from 'svelte';
import { page } from '$app/state';
import loadOverlay from '$lib/client/loadOverlay';
import type { OverlayData } from '$lib/overlays';
import { overlayKey, paramsFromFragment } from '$lib/models';

export interface OverlayLoaderContext {
	readonly current: OverlayData | undefined;
	history: URLSearchParams[];
}

// Holds the data of the overlay addressed by the fragment of the page URL and
// the fragments visited since an overlay was opened.
// Must be created during component initialization.
export function createOverlayLoaderContext(): OverlayLoaderContext {
	const hash = $derived(paramsFromFragment(page.url).toString());

	// the members and team overlays reload after invalidateAll, so their
	// rosters follow the edits made inside them
	const reloadTrigger = $derived.by(() => {
		const hashParams = new URLSearchParams(hash);
		return hashParams.has(overlayKey.enum.members) || hashParams.has(overlayKey.enum.team)
			? page.data
			: undefined;
	});

	const overlay = resource(
		[() => hash, () => reloadTrigger],
		async ([hash], _, { data: previous, signal }) => {
			const data = await loadOverlay(new URLSearchParams(hash), page.data, signal);
			// resource() keeps the result of a superseded request unless it rejects
			signal.throwIfAborted();
			// an overlay that fails to load leaves the previous one in place
			return data === null ? previous : data;
		}
	);

	let history = $state.raw<URLSearchParams[]>([]);

	$effect(() => {
		const hashParams = new URLSearchParams(hash);
		untrack(() => {
			if (hashParams.size == 0) {
				history = [];
			} else if (hashParams.toString() != (history[history.length - 1]?.toString() ?? '')) {
				history = [...history, hashParams];
			}
		});
	});

	return {
		get current() {
			return overlay.current;
		},
		get history() {
			return history;
		},
		set history(value) {
			history = value;
		}
	};
}

export const [getOverlayLoaderContext, setOverlayLoaderContext] =
	createContext<OverlayLoaderContext>();
