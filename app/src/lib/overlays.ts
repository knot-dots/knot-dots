import type { Page } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RouteId } from '$app/types';
import fetchContainerRevisions from '$lib/client/fetchContainerRevisions';
import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
import {
	type AnyPayload,
	type Container,
	type Grant,
	type InheritedMatrixSection,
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

// Returns the key of the overlay addressed by the parameters of the URL
// fragment.
export function overlayKeyOf(hashParams: URLSearchParams) {
	return (Object.keys(overlays) as OverlayKey[]).find((key) => hashParams.has(key));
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
