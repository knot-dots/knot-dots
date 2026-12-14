import { createContext } from 'svelte';
import type { OverlayData } from '$lib/overlays';

// Provided by the overlay to the components rendered inside of it. Check
// hasOverlayContext() before reading it in components that are also rendered
// outside of the overlay.
export const [getOverlayContext, setOverlayContext, hasOverlayContext] = createContext<{
	readonly data: OverlayData;
	// A template opened from a workspace that includes it, see is-included-in. It
	// is changed where it comes from, so it is shown read-only to everyone.
	readonly includedIn: string | undefined;
	// With includedIn, the edit mode to return to once the template is no longer
	// shown. Edit mode is off meanwhile, and the toggle shows and changes this one
	// instead, see EditModeToggle.
	editModeAfterwards: boolean;
}>();
