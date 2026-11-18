import { resource } from 'runed';
import { createContext } from 'svelte';
import { page } from '$app/state';
import loadOverlay, { type OverlayData } from '$lib/client/loadOverlay';
import { overlayKey, paramsFromFragment } from '$lib/models';

export interface OverlayContext {
	readonly current: OverlayData | undefined;
}

// Holds the data of the overlay addressed by the fragment of the page URL.
// Must be created during component initialization.
export function createOverlayContext(): OverlayContext {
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

	return {
		get current() {
			return overlay.current;
		}
	};
}

export const [getOverlayContext, setOverlayContext] = createContext<OverlayContext>();
