import type { Page } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RouteId } from '$app/types';
import { z } from 'zod';
import fetchContainerRevisions from '$lib/client/fetchContainerRevisions';
import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
import {
	type AnyPayload,
	type Container,
	type Grant,
	type InheritedMatrixSection,
	isGoalContainer,
	type MeasurePayload,
	type OrganizationalUnitPayload,
	type OverlayKey,
	predicates,
	type TeamWithMembers,
	type User as UserRecord
} from '$lib/models';

export type OverlayData =
	| {
			key: 'chapters';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'indicators';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'measure-monitoring';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'measures';
			container: Container<AnyPayload>;
			containers: Container<MeasurePayload>[];
	  }
	| {
			key: 'members';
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
			key: 'relations';
			container: Container;
			relatedContainers: Container[];
	  }
	| {
			key: 'team';
			container: Container<OrganizationalUnitPayload>;
			mayManage: boolean;
			parent: { guid: string; name: string };
			users: UserRecord[];
	  }
	| {
			key: 'tasks';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'goal-iooi';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'measure-iooi';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'resources';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'table';
			container: Container<AnyPayload>;
			containers: Container[];
	  }
	| {
			key: 'templates';
			container: Container<AnyPayload>;
			containers: Container[];
			facets: Map<string, Map<string, number>>;
	  }
	| {
			key: 'view';
			container: Container<AnyPayload>;
			revisions: Container<AnyPayload>[];
			sections: Container[];
	  };

type ContentRoute = Extract<RouteId, `/[guid=uuid]/[contentGuid=uuid]${string}`>;

type OverlayRoute = ContentRoute | '/[guid=uuid]/team';

interface OverlayDefinition<K extends OverlayKey> {
	// The page that shows the same content as the overlay. Overlays without
	// such a page have no route.
	route?: OverlayRoute;
	// Whether the page takes the parameters of the URL fragment as query,
	// e.g. filters, search terms and sort order.
	forwardParams?: boolean;
	// Loads the data of the overlay. Overlays without it load the data of
	// the page at their route.
	load?: (
		guid: string,
		hashParams: URLSearchParams,
		data: Page['data'],
		signal?: AbortSignal
	) => Promise<Extract<OverlayData, { key: K }>>;
}

// Every overlay with the page it corresponds to. The URL fragment addresses
// an overlay by its key, e.g. #view=<guid>. If the fragment contains several
// keys, the first one in this order wins.
export const overlays: { [K in OverlayKey]: OverlayDefinition<K> } = {
	view: {
		route: '/[guid=uuid]/[contentGuid=uuid]'
	},
	members: {
		route: '/[guid=uuid]/[contentGuid=uuid]/all/members'
	},
	team: {
		route: '/[guid=uuid]/team'
	},
	relations: {
		async load(guid, _hashParams, _data, signal) {
			const revisions = (await fetchContainerRevisions(guid, signal)) as Container[];
			const container = revisions[revisions.length - 1];
			const relatedContainers = (await fetchRelatedContainers(
				container.guid,
				{
					relationType: [
						predicates.enum['contributes-to'],
						predicates.enum['is-affected-by'],
						predicates.enum['is-concrete-target-of'],
						predicates.enum['is-consistent-with'],
						predicates.enum['is-duplicate-of'],
						predicates.enum['is-equivalent-to'],
						predicates.enum['implies'],
						predicates.enum['is-inconsistent-with'],
						predicates.enum['is-prerequisite-for'],
						predicates.enum['is-sub-target-of'],
						predicates.enum['is-superordinate-of']
					]
				},
				undefined,
				{ signal }
			)) as Container[];
			return { key: 'relations', container, relatedContainers };
		}
	},
	chapters: {
		route: '/[guid=uuid]/[contentGuid=uuid]/all/level',
		forwardParams: true
	},
	table: {
		route: '/[guid=uuid]/[contentGuid=uuid]/all/table',
		forwardParams: true
	},
	measures: {
		route: '/[guid=uuid]/[contentGuid=uuid]/measures/status',
		forwardParams: true
	},
	'measure-monitoring': {
		route: '/[guid=uuid]/[contentGuid=uuid]/all/monitoring',
		forwardParams: true
	},
	'goal-iooi': {
		route: '/[guid=uuid]/[contentGuid=uuid]/iooi/board',
		forwardParams: true
	},
	'measure-iooi': {
		route: '/[guid=uuid]/[contentGuid=uuid]/iooi/board',
		forwardParams: true
	},
	tasks: {
		route: '/[guid=uuid]/[contentGuid=uuid]/tasks/status',
		forwardParams: true
	},
	indicators: {
		route: '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog',
		forwardParams: true
	},
	resources: {
		route: '/[guid=uuid]/[contentGuid=uuid]/resources/catalog',
		forwardParams: true
	},
	templates: {
		route: '/[guid=uuid]/[contentGuid=uuid]/templates/catalog',
		forwardParams: true
	}
};

const overlayKeys = Object.keys(overlays) as OverlayKey[];

// Returns the key of the overlay addressed by the parameters of the URL
// fragment.
export function overlayKeyOf(hashParams: URLSearchParams) {
	return overlayKeys.find((key) => hashParams.has(key));
}

// Where the URL fragment points an overlay to.
export interface OverlayAddress {
	key: OverlayKey;
	// The container shown in the overlay.
	guid: string;
	// The parameters of the view in the overlay, e.g. filters, search terms
	// and sort order.
	params: URLSearchParams;
	// The path of the page shown in the overlay, if the fragment names it.
	path?: string;
}

const contentRoute = '/[guid=uuid]/[contentGuid=uuid]';

// The overlay for relations has no page. This path only exists in the
// fragment.
const relationsPath = '/relations';

function isGuid(s: string | undefined): s is string {
	return z.uuid().safeParse(s).success;
}

// Returns the address of the overlay that a URL fragment (without the leading
// #) points to. The fragment either names the overlay by its key, e.g.
// view=<guid>&sort=modified, or by the path of its page, e.g.
// /<organization guid>/<guid>/tasks/status?sort=modified.
export function overlayAddressOf(fragment: string): OverlayAddress | undefined {
	if (!fragment.startsWith('/')) {
		const params = new URLSearchParams(fragment);
		const key = overlayKeyOf(params);
		return key ? { key, guid: params.get(key) as string, params } : undefined;
	}

	const separator = fragment.indexOf('?');
	const path = separator < 0 ? fragment : fragment.slice(0, separator);
	const params = new URLSearchParams(separator < 0 ? '' : fragment.slice(separator + 1));
	const [first, second, ...rest] = path.split('/').slice(1);

	if (!isGuid(first)) {
		return undefined;
	}

	if (second === 'team' && rest.length == 0) {
		return { key: 'team', guid: first, params, path };
	}

	if (!isGuid(second)) {
		return undefined;
	}

	const suffix = rest.map((segment) => `/${segment}`).join('');
	const key =
		suffix === relationsPath
			? 'relations'
			: overlayKeys.find((key) => overlays[key].route === `${contentRoute}${suffix}`);

	return key ? { key, guid: second, params, path } : undefined;
}

// Goals and measures share the page of the IOOI board, but each has an
// overlay of its own. Returns the key of the overlay for the given
// container.
export function overlayKeyForContainer(
	key: OverlayKey,
	container: Container<AnyPayload>
): OverlayKey {
	if (key === 'goal-iooi' || key === 'measure-iooi') {
		return isGoalContainer(container) ? 'goal-iooi' : 'measure-iooi';
	}
	return key;
}

// Returns the path of the page that shows the same content as an overlay and
// that most overlays load their data from.
export function overlayPagePath(key: OverlayKey, guid: string, data: Page['data']) {
	const { route } = overlays[key];

	if (!route) {
		return undefined;
	}

	// the team page of an organizational unit is addressed by the unit itself
	return route === '/[guid=uuid]/team'
		? resolve(route, { guid })
		: resolve(route, {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: guid
			});
}

// Returns the path that names an overlay in the URL fragment: the path of
// its page or, for the relations, a path that only exists in the fragment.
export function overlayPath(key: OverlayKey, guid: string, data: Page['data']) {
	return (
		overlayPagePath(key, guid, data) ?? `${overlayPagePath('view', guid, data)}${relationsPath}`
	);
}

// Returns the URL fragment that opens the page at the given path in an
// overlay.
export function overlayFragment(path: string, params?: URLSearchParams | string[][]) {
	const query = new URLSearchParams(params).toString();
	return `#${path}${query ? `?${query}` : ''}`;
}

// The part of the path of an overlay after the container: nothing for the
// container itself, otherwise one of its workspaces.
export type OverlayWorkspace =
	| (ContentRoute extends infer R
			? R extends `${typeof contentRoute}${infer W}`
				? W
				: never
			: never)
	| typeof relationsPath;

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
	return overlayFragment(resolve('/[guid=uuid]/team', { guid }));
}

// Translates the address of an overlay named by its key into a URL fragment
// (without the leading #) that names the path of its page. Links used to
// name overlays by key. The other parameters become the query of the page.
export function overlayPathFragment(address: OverlayAddress, data: Page['data']) {
	const params = [...address.params].filter(([name]) => !overlayKeys.includes(name as OverlayKey));
	return overlayFragment(overlayPath(address.key, address.guid, data), params).substring(1);
}
