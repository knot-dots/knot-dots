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

const contentRoute = '/[guid=uuid]/[contentGuid=uuid]' as const;

const teamRoute = '/[guid=uuid]/team' as const;

// The pages that an overlay can show. The URL fragment names the page by its
// path, e.g. #/<organization guid>/<guid>/tasks/status?sort=modified.
const overlayPages = [
	contentRoute,
	`${contentRoute}/all/level`,
	`${contentRoute}/all/members`,
	`${contentRoute}/all/monitoring`,
	`${contentRoute}/all/table`,
	`${contentRoute}/indicators/catalog`,
	`${contentRoute}/iooi/board`,
	`${contentRoute}/measures/status`,
	`${contentRoute}/resources/catalog`,
	`${contentRoute}/tasks/status`,
	`${contentRoute}/templates/catalog`,
	teamRoute
] as const satisfies RouteId[];

// The overlay for the relations of a container is the only one without a
// page. Its route only exists in the fragment.
export const relationsRoute = `${contentRoute}/relations` as const;

export type OverlayRoute = (typeof overlayPages)[number] | typeof relationsRoute;

// The part of the route of an overlay after the container.
export type OverlayWorkspace = OverlayRoute extends infer R
	? R extends `${typeof contentRoute}${infer W}`
		? W
		: never
	: never;

// The data of an overlay, which is the data of its page.
export type OverlayData =
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/all/level';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/all/monitoring';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/measures/status';
			container: Container<AnyPayload>;
			containers: Container<MeasurePayload | SimpleMeasurePayload>[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/all/members';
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
			route: typeof relationsRoute;
			container: Container;
			relatedContainers: Container[];
	  }
	| {
			route: '/[guid=uuid]/team';
			container: Container<OrganizationalUnitPayload>;
			mayManage: boolean;
			parent: { guid: string; name: string };
			users: UserRecord[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/tasks/status';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/iooi/board';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/resources/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
			facets: Map<string, Map<string, number>>;
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/all/table';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog';
			container: Container<AnyPayload>;
			containers: Container[];
			facets: Map<string, Map<string, number>>;
	  }
	| {
			route: '/[guid=uuid]/[contentGuid=uuid]';
			container: Container<AnyPayload>;
			revisions: Container<AnyPayload>[];
			sections: Container[];
	  };

// Where the fragment of a URL points an overlay to. It is shaped like the
// target of a navigation, because an overlay shows a page.
export interface OverlayTarget {
	route: { id: OverlayRoute };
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
		return { route: { id: teamRoute }, guid: first, url };
	}

	if (!isGuid(second)) {
		return undefined;
	}

	const candidate = `${contentRoute}${rest.map((segment) => `/${segment}`).join('')}`;
	const id = [...overlayPages, relationsRoute].find((route) => route === candidate);

	return id ? { route: { id }, guid: second, url } : undefined;
}

// Returns the URL fragment that opens the page at the given path in an
// overlay.
export function overlayFragment(path: string, params?: URLSearchParams | string[][]) {
	const query = new URLSearchParams(params).toString();
	return `#${path}${query ? `?${query}` : ''}`;
}

function contentPath(guid: string, data: Page['data']) {
	return resolve(contentRoute, {
		guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
		contentGuid: guid
	});
}

// Returns the URL fragment that opens the container with the given guid in an
// overlay: the container itself or one of its workspaces. The parameters end
// up in the query of the page shown.
export function overlayURL(
	data: Page['data'],
	guid: string,
	workspace: OverlayWorkspace = '',
	params?: string[][]
) {
	return overlayFragment(`${contentPath(guid, data)}${workspace}`, params);
}

// Returns the URL fragment that opens the team of an organizational unit in
// an overlay. The team page is addressed by the unit itself.
export function teamOverlayURL(guid: string) {
	return overlayFragment(resolve(teamRoute, { guid }));
}

// Links used to name an overlay by a key instead of the path of its page,
// e.g. #view=<guid>. Bookmarks and links in other documents still do. If the
// fragment contains several keys, the first one in this order wins.
const legacyKeys: Record<string, OverlayWorkspace | typeof teamRoute> = {
	view: '',
	members: '/all/members',
	team: teamRoute,
	relations: '/relations',
	chapters: '/all/level',
	table: '/all/table',
	measures: '/measures/status',
	'measure-monitoring': '/all/monitoring',
	'goal-iooi': '/iooi/board',
	'measure-iooi': '/iooi/board',
	tasks: '/tasks/status',
	indicators: '/indicators/catalog',
	resources: '/resources/catalog',
	templates: '/templates/catalog'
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

	const target = legacyKeys[key];
	const query = [...params].filter(([name]) => !(name in legacyKeys));
	const path =
		target === teamRoute ? resolve(teamRoute, { guid }) : `${contentPath(guid, data)}${target}`;

	return overlayFragment(path, query).substring(1);
}
