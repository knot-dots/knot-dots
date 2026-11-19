import { resource } from 'runed';
import { createContext, untrack } from 'svelte';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import loadOverlay from '$lib/client/loadOverlay';
import {
	type OverlayAddress,
	overlayAddressOf,
	type OverlayData,
	translateLegacyFragment
} from '$lib/overlays';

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
	// Links used to name overlays by a key, e.g. #view=<guid>. Such a fragment
	// is treated as the one that names the page of the overlay and replaced by
	// it in the address bar.
	const fragment = $derived.by(() => {
		const given = page.url.hash.substring(1);
		return translateLegacyFragment(given, page.data) ?? given;
	});

	const address = $derived(overlayAddressOf(fragment));

	// the members and team overlays reload after invalidateAll, so their
	// rosters follow the edits made inside them
	const reloadTrigger = $derived(
		address?.route === '/[guid=uuid]/[contentGuid=uuid]/all/members' ||
			address?.route === '/[guid=uuid]/team'
			? page.data
			: undefined
	);

	const overlay = resource(
		[() => fragment, () => reloadTrigger],
		async ([fragment], _, { data: previous, signal }) => {
			const address = overlayAddressOf(fragment);
			const data = address ? await loadOverlay(address, signal) : undefined;
			// resource() keeps the result of a superseded request unless it rejects
			signal.throwIfAborted();
			// an overlay that fails to load leaves the previous one in place
			return data === null ? previous : data;
		}
	);

	// replace a fragment that names the overlay by a key in the address bar
	$effect(() => {
		if (fragment !== page.url.hash.substring(1)) {
			goto(`#${fragment}`, { keepFocus: true, noScroll: true, replaceState: true });
		}
	});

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
