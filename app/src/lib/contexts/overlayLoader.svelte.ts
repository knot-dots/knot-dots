import { resource } from 'runed';
import { createContext, untrack } from 'svelte';
import { page } from '$app/state';
import loadOverlay from '$lib/client/loadOverlay';
import { overlayKey } from '$lib/models';
import { type OverlayAddress, overlayAddressOf, type OverlayData } from '$lib/overlays';

export interface OverlayLoaderContext {
	// Where the fragment of the page URL points the overlay to.
	readonly address: OverlayAddress | undefined;
	readonly current: OverlayData | undefined;
	// The URL fragments (without the leading #) visited since an overlay was
	// opened.
	history: string[];
}

// Holds the data of the overlay addressed by the fragment of the page URL and
// the fragments visited since an overlay was opened.
// Must be created during component initialization.
export function createOverlayLoaderContext(): OverlayLoaderContext {
	const fragment = $derived(page.url.hash.substring(1));

	const address = $derived(overlayAddressOf(fragment));

	// the members and team overlays reload after invalidateAll, so their
	// rosters follow the edits made inside them
	const reloadTrigger = $derived(
		address?.key === overlayKey.enum.members || address?.key === overlayKey.enum.team
			? page.data
			: undefined
	);

	const overlay = resource(
		[() => fragment, () => reloadTrigger],
		async ([fragment], _, { data: previous, signal }) => {
			const data = await loadOverlay(fragment, page.data, signal);
			// resource() keeps the result of a superseded request unless it rejects
			signal.throwIfAborted();
			// an overlay that fails to load leaves the previous one in place
			return data === null ? previous : data;
		}
	);

	let history = $state.raw<string[]>([]);

	$effect(() => {
		const visited = fragment;
		untrack(() => {
			if (visited === '') {
				history = [];
			} else if (visited !== history[history.length - 1]) {
				history = [...history, visited];
			}
		});
	});

	return {
		get address() {
			return address;
		},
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
