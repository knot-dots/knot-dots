import type { MongoAbility } from '@casl/ability';
import type { Page } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { ViewParams } from '$lib/contexts/viewParams';
import { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	type Container,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	pathnameWithoutContextSegment
} from '$lib/models';
import { organizationHrefFor } from '$lib/organizationURLs';
import {
	getVisibleWorkspaces,
	workspaceFromPathname,
	workspaceOwnerOf,
	workspacesOf
} from '$lib/workspaces';

export interface WorkspaceNavigationInput {
	ability: MongoAbility;
	// The container whose workspaces are offered. A view that shows no
	// container passes the organization or organizational unit.
	container: Container<AnyPayload>;
	data: Page['data'];
	// The URL of the page, which may show the container in an overlay.
	url: URL;
	viewParams: Pick<ViewParams, 'link' | 'pathname'>;
}

export type WorkspaceNavigation = ReturnType<typeof createWorkspaceNavigation>;

// Where a view is among the workspaces of the given container, and how it
// links to them.
export default function createWorkspaceNavigation({
	ability,
	container,
	data,
	url,
	viewParams
}: WorkspaceNavigationInput) {
	const context = data.currentOrganizationalUnit ?? data.currentOrganization;

	const owner = workspaceOwnerOf(container, context);

	// The workspaces of an organization or organizational unit are never shown
	// in the overlay, wherever the menu is shown. Those of a program, measure
	// or goal are shown in the view of that container: its page or the overlay.
	const belongToContext = isOrganizationContainer(owner) || isOrganizationalUnitContainer(owner);

	const workspaces = getVisibleWorkspaces({
		organization: data.currentOrganization,
		organizationalUnit: data.currentOrganizationalUnit,
		features: createFeatureDecisions(data.features),
		ability,
		container
	});

	// The path of the view shown, as the workspaces name their views: without
	// the pathname of their owner.
	const shown = pathnameWithoutContextSegment(
		belongToContext ? url.pathname : viewParams.pathname,
		context
	);
	const path = belongToContext ? shown : shown.replace(new RegExp(`^/${owner.guid}(?=/|$)`), '');

	// The workspace that the view shown belongs to.
	const current = workspaceFromPathname(path, workspacesOf(owner));

	return {
		belongToContext,
		workspaces,
		current,
		// Whether there is another workspace to go to. The page of a program,
		// measure or goal is none of its workspaces, nor is the landing page of
		// an organization or organizational unit one of theirs.
		hasOtherWorkspaces: workspaces.some(({ key }) => key !== current?.key),
		path,
		// Returns the link to the view that a workspace names by the given path,
		// with the given parameters if any, e.g. filters and sort order.
		href(path: string, params?: URLSearchParams) {
			if (belongToContext) {
				return organizationHrefFor(
					`${resolve('/[guid=uuid]', { guid: context.guid })}${path}`,
					context.organization,
					data,
					params
				);
			}

			const pathname = resolve('/[guid=uuid]/[contentGuid=uuid]', {
				guid: context.guid,
				contentGuid: owner.guid
			});

			return viewParams.link(`${pathname}${path}`, params);
		}
	};
}
