import { createContext } from 'svelte';
import type { OverlayData } from '$lib/client/loadOverlay';

// Provided by the overlay to the components rendered inside of it. Check
// hasOverlayContext() before reading it in components that are also rendered
// outside of the overlay.
export const [getOverlayContext, setOverlayContext, hasOverlayContext] = createContext<{
	readonly data: OverlayData;
}>();
