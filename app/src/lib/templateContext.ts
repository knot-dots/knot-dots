import { page } from '$app/state';
import { createFeatureDecisions } from '$lib/features';
import { type AnyPayload, type Container, isTemplateContainer } from '$lib/models';
import { isTemplateRoot } from '$lib/relations';
import { defaultContext, outgoingContext, templateHomeOf } from '$lib/templateScopes';

// What a view shows: a page, or the page the overlay loads.
export interface ViewData {
	container?: Container<AnyPayload>;
	templateHomes?: string[];
}

/** What the page shows, which is below the overlay while it is open. */
export function pageView(): ViewData {
	return { container: page.data.container, templateHomes: page.data.templateHomes };
}

export function useTemplateWorkspaces() {
	return createFeatureDecisions(page.data.features).useTemplateWorkspaces();
}

/**
 * The context a view is in, see isEditableIn in $lib/templateScopes: the one its URL names, or else
 * the organizational unit or organization shown.
 */
export function contextOf(params: URLSearchParams) {
	return params.get('context') ?? defaultContext(page.data);
}

/**
 * The context that links from the given view hand on, see outgoingContext in $lib/templateScopes.
 * Undefined without template workspaces, which know no contexts.
 */
export function contextHandedOnBy(view: ViewData, params: URLSearchParams) {
	if (!useTemplateWorkspaces()) {
		return undefined;
	}
	const context = contextOf(params);
	return view.container
		? outgoingContext(view.container, view.templateHomes ?? [], context)
		: context;
}

/**
 * The search parameters that open a new container in the context it belongs to: a template root in
 * the context of its home, see templateHomeOf in $lib/templateScopes, since it was created there.
 */
export function openingParamsOf(container: Container<AnyPayload>) {
	return useTemplateWorkspaces() && isTemplateContainer(container) && isTemplateRoot(container)
		? [['context', templateHomeOf(container)]]
		: undefined;
}
