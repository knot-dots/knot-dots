import { getOverlayContext, hasOverlayContext } from '$lib/contexts/overlay';
import { getViewParamsContext } from '$lib/contexts/viewParams';
import { contextOf, pageView, useTemplateWorkspaces, type ViewData } from '$lib/templateContext';
import { isEditableIn, isIncludedTemplate } from '$lib/templateScopes';

/**
 * Whether templates can be edited in the view a component is rendered in, the page or the overlay,
 * see isEditableIn in $lib/templateScopes. Its URL names the context and its data has the homes of
 * the container it shows. Must be called during component initialization.
 */
export function getTemplateEditing() {
	const overlay = hasOverlayContext() ? getOverlayContext() : undefined;
	const viewParams = getViewParamsContext();

	function view(): ViewData {
		return overlay ? overlay.data : pageView();
	}

	return {
		// Whether the view shows a template that is edited in another context.
		get readOnly() {
			const { container, templateHomes = [] } = view();
			return (
				useTemplateWorkspaces() &&
				container !== undefined &&
				!isEditableIn(container, templateHomes, contextOf(viewParams.current))
			);
		},
		// The scope that includes the template the view shows, if the view is in its context.
		get includedIn() {
			const { container } = view();
			const context = contextOf(viewParams.current);
			return useTemplateWorkspaces() &&
				container !== undefined &&
				isIncludedTemplate(container, context)
				? context
				: undefined;
		}
	};
}
