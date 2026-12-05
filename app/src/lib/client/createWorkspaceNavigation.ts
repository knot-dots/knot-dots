import type { MongoAbility } from '@casl/ability';
import type { Page } from '@sveltejs/kit';
import type { RouteId } from '$app/types';
import type { ViewParams } from '$lib/contexts/viewParams';
import { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	type Container,
	isOrganizationalUnitContainer,
	isOrganizationContainer
} from '$lib/models';
import {
	isOrganizationContextRouteId,
	organizationHrefFor,
	resolveOrganizationContextRoute
} from '$lib/organizationURLs';
import { contentPathname } from '$lib/overlays';
import {
	getVisibleWorkspaces,
	workspaceFromRouteId,
	workspaceOwnerOf,
	workspacesOf,
	type WorkspaceRouteId
} from '$lib/workspaces';

export interface WorkspaceNavigationInput {
	ability: MongoAbility;
	// The container whose workspaces are offered. A view that shows no
	// container passes the organization or organizational unit.
	container: Container<AnyPayload>;
	data: Page['data'];
	// The route ID of the page, which may show the container in an overlay.
	routeId: RouteId | null;
	viewParams: Pick<ViewParams, 'link' | 'routeId'>;
}

export type WorkspaceNavigation = ReturnType<typeof createWorkspaceNavigation>;

// Where a view is among the workspaces of the given container, and how it
// links to them.
export default function createWorkspaceNavigation({
	ability,
	container,
	data,
	routeId: pageRouteId,
	viewParams
}: WorkspaceNavigationInput) {
	const organizationContext = data.currentOrganizationalUnit ?? data.currentOrganization;

	const owner = workspaceOwnerOf(container, organizationContext);

	// The workspaces of an organization or organizational unit are never shown
	// in the overlay, wherever the menu is shown. Those of a program, measure
	// or goal are shown in the view of that container: its page or the overlay.
	const belongToOrganizationContext =
		isOrganizationContainer(owner) || isOrganizationalUnitContainer(owner);

	const workspaces = getVisibleWorkspaces({
		organization: data.currentOrganization,
		organizationalUnit: data.currentOrganizationalUnit,
		features: createFeatureDecisions(data.features),
		ability,
		container
	});

	// The route ID of the view shown.
	const routeId = belongToOrganizationContext ? pageRouteId : viewParams.routeId;

	// The workspace that the view shown belongs to.
	const current = workspaceFromRouteId(routeId, workspacesOf(owner));

	return {
		belongToOrganizationContext,
		workspaces,
		current,
		// Whether there is another workspace to go to. The page of a program,
		// measure or goal is none of its workspaces, nor is the landing page of
		// an organization or organizational unit one of theirs.
		hasOtherWorkspaces: workspaces.some(({ key }) => key !== current?.key),
		routeId,
		// Returns the link to the view of a workspace with the given route ID,
		// with the given parameters if any, e.g. filters and sort order.
		href(routeId: WorkspaceRouteId, params?: URLSearchParams) {
			return isOrganizationContextRouteId(routeId)
				? organizationHrefFor(
						resolveOrganizationContextRoute(routeId, { guid: organizationContext.guid }),
						organizationContext.organization,
						data,
						params
					)
				: viewParams.link(contentPathname(owner.guid, data, routeId), params);
		}
	};
}
