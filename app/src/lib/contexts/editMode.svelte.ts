import { createContext } from 'svelte';
import { getOverlayContext, hasOverlayContext } from '$lib/contexts/overlay';
import { getViewParamsContext } from '$lib/contexts/viewParams';
import { contextOf, pageView, useTemplateWorkspaces } from '$lib/templateContext';
import { isEditableIn, isIncludedTemplate } from '$lib/templateScopes';

// The toggle changes one preference shared by the page and the overlay, even
// when the view showing the toggle is read-only.
export const [getEditModePreference, setEditModePreference] = createContext<{ enabled: boolean }>();

// Each view applies its own restrictions to the preference. Both views stay
// mounted while the overlay is open, but only one has a toggle.
export function createEditModeContext() {
	const preference = getEditModePreference();
	const overlay = hasOverlayContext() ? getOverlayContext() : undefined;
	const viewParams = getViewParamsContext();

	const view = $derived(overlay ? overlay.data : pageView());
	const context = $derived(contextOf(viewParams.current));
	const readOnly = $derived(
		viewParams.routeId === '/[guid=uuid]/[contentGuid=uuid]/embed' ||
			(useTemplateWorkspaces() &&
				view.container !== undefined &&
				!isEditableIn(view.container, view.templateHomes ?? [], context))
	);

	return {
		get editable() {
			return preference.enabled && !readOnly;
		},
		get readOnly() {
			return readOnly;
		},
		get includedIn() {
			return useTemplateWorkspaces() &&
				view.container !== undefined &&
				isIncludedTemplate(view.container, context)
				? context
				: undefined;
		}
	};
}

export const [getEditModeContext, setEditModeContext] =
	createContext<ReturnType<typeof createEditModeContext>>();
