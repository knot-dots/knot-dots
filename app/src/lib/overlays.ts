import type { Page } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RouteId } from '$app/types';
import { z } from 'zod';
import {
	type AnyPayload,
	type Container,
	type Grant,
	type InheritedMatrixSection,
	type MeasurePayload,
	type OrganizationalUnitPayload,
	type SimpleMeasurePayload,
	type TeamWithMembers,
	type User as UserRecord
} from '$lib/models';

const contentRouteId = '/[guid=uuid]/[contentGuid=uuid]' as const;

const teamRouteId = '/[guid=uuid]/team' as const;

// The route IDs of the pages that an overlay can show. The URL fragment names
// the page by its path, e.g.
// #/<organization guid>/<guid>/tasks/status?sort=modified.
const pageRouteIds = [
	contentRouteId,
	`${contentRouteId}/all/level`,
	`${contentRouteId}/all/members`,
	`${contentRouteId}/all/monitoring`,
	`${contentRouteId}/all/table`,
	`${contentRouteId}/indicators/catalog`,
	`${contentRouteId}/iooi/board`,
	`${contentRouteId}/measures/status`,
	`${contentRouteId}/resources/catalog`,
	`${contentRouteId}/tasks/status`,
	`${contentRouteId}/templates/catalog`,
	teamRouteId
] as const satisfies RouteId[];

// The overlay for the relations of a container is the only one without a
// page, so this is not the ID of a route of the application. The path it
// stands for only exists in the fragment.
export const relationsRouteId = `${contentRouteId}/relations` as const;

export type OverlayRouteId = (typeof pageRouteIds)[number] | typeof relationsRouteId;

// The data of an overlay: the data of its page, tagged with the ID of the
// route of that page.
export type OverlayData =
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/all/level';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/all/monitoring';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/measures/status';
			container: Container<AnyPayload>;
			containers: Container<MeasurePayload | SimpleMeasurePayload>[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/all/members';
			admins?: UserRecord[];
			adminTeams?: TeamWithMembers[];
			container: Container<AnyPayload>;
			grants: Grant[];
			inheritedSections?: InheritedMatrixSection[];
			mayManageOrganizationUsers?: boolean;
			teams: TeamWithMembers[];
			users: UserRecord[];
	  }
	| {
			routeId: typeof relationsRouteId;
			container: Container;
			relatedContainers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/team';
			container: Container<OrganizationalUnitPayload>;
			mayManage: boolean;
			parent: { guid: string; name: string };
			users: UserRecord[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/tasks/status';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/iooi/board';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/resources/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
			facets: Map<string, Map<string, number>>;
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/all/table';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
			facets: Map<string, Map<string, number>>;
	  }
	| {
			routeId: '/[guid=uuid]/[contentGuid=uuid]';
			container: Container<AnyPayload>;
			revisions: Container<AnyPayload>[];
			sections: Container[];
	  };

// Where the fragment of a URL points an overlay to. It is shaped like the
// target of a navigation, because an overlay shows a page.
export interface OverlayTarget {
	route: { id: OverlayRouteId };
	// The container shown in the overlay.
	guid: string;
	// The URL of the page shown, with its parameters, e.g. filters, search
	// terms and sort order. The relations have no page, so their URL only
	// exists in the fragment.
	url: URL;
}

function isGuid(s: string | undefined): s is string {
	return z.uuid().safeParse(s).success;
}

// Returns the target of the overlay that the fragment of the given URL points
// to.
export function overlayTargetOf(pageURL: URL): OverlayTarget | undefined {
	const fragment = pageURL.hash.substring(1);

	if (!fragment.startsWith('/')) {
		return undefined;
	}

	// The fragment holds a path and a query. The page they name has the origin
	// of the page below the overlay, whatever else the fragment says.
	const url = new URL(`${pageURL.origin}${fragment}`);
	const [first, second, ...rest] = url.pathname.split('/').slice(1);

	if (!isGuid(first)) {
		return undefined;
	}

	if (second === 'team' && rest.length == 0) {
		return { route: { id: teamRouteId }, guid: first, url };
	}

	if (!isGuid(second)) {
		return undefined;
	}

	const candidate = `${contentRouteId}${rest.map((segment) => `/${segment}`).join('')}`;
	const id = [...pageRouteIds, relationsRouteId].find((id) => id === candidate);

	return id ? { route: { id }, guid: second, url } : undefined;
}

// Returns the URL fragment that opens the page at the given path in an
// overlay.
export function overlayFragment(path: string, params?: URLSearchParams | string[][]) {
	const query = new URLSearchParams(params).toString();
	return `#${path}${query ? `?${query}` : ''}`;
}

// The route IDs of the overlays for a container: the container itself, one of
// its workspaces, its members or its relations.
type ContentOverlayRouteId = Exclude<OverlayRouteId, typeof teamRouteId>;

// Each of these route IDs continues the one of the container with fixed
// segments, and so does the path.
function contentPath(guid: string, data: Page['data'], routeId: ContentOverlayRouteId) {
	const path = resolve(contentRouteId, {
		guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
		contentGuid: guid
	});
	return `${path}${routeId.slice(contentRouteId.length)}`;
}

// Returns the URL fragment that opens the container with the given guid in an
// overlay. The route ID names the page of the container to show, by default
// the container itself. The parameters end up in the query of that page.
export function overlayURL(
	data: Page['data'],
	guid: string,
	routeId: ContentOverlayRouteId = contentRouteId,
	params?: string[][]
) {
	return overlayFragment(contentPath(guid, data, routeId), params);
}

// Returns the URL fragment that opens the team of an organizational unit in
// an overlay. The team page is addressed by the unit itself.
export function teamOverlayURL(guid: string) {
	return overlayFragment(resolve(teamRouteId, { guid }));
}

// Links used to name an overlay by a key instead of the path of its page,
// e.g. #view=<guid>. Bookmarks and links in other documents still do. If the
// fragment contains several keys, the first one in this order wins.
const legacyKeys: Record<string, OverlayRouteId> = {
	view: contentRouteId,
	members: `${contentRouteId}/all/members`,
	team: teamRouteId,
	relations: relationsRouteId,
	chapters: `${contentRouteId}/all/level`,
	table: `${contentRouteId}/all/table`,
	measures: `${contentRouteId}/measures/status`,
	'measure-monitoring': `${contentRouteId}/all/monitoring`,
	'goal-iooi': `${contentRouteId}/iooi/board`,
	'measure-iooi': `${contentRouteId}/iooi/board`,
	tasks: `${contentRouteId}/tasks/status`,
	indicators: `${contentRouteId}/indicators/catalog`,
	resources: `${contentRouteId}/resources/catalog`,
	templates: `${contentRouteId}/templates/catalog`
};

// Translates a URL fragment (without the leading #) that names an overlay by
// a key into one that names the path of its page. The other parameters
// become the query of the page. Returns undefined for other fragments.
export function translateLegacyFragment(fragment: string, data: Page['data']) {
	if (fragment.startsWith('/')) {
		return undefined;
	}

	const params = new URLSearchParams(fragment);
	const key = Object.keys(legacyKeys).find((key) => params.has(key));

	if (!key) {
		return undefined;
	}

	const guid = params.get(key) as string;

	if (!isGuid(guid)) {
		return undefined;
	}

	const routeId = legacyKeys[key];
	const query = [...params].filter(([name]) => !(name in legacyKeys));
	const path =
		routeId === teamRouteId ? resolve(teamRouteId, { guid }) : contentPath(guid, data, routeId);

	return overlayFragment(path, query).substring(1);
}
