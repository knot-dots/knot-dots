import type { Page } from '@sveltejs/kit';
import { preloadData } from '$app/navigation';
import { resolve } from '$app/paths';
import fetchContainerRevisions from '$lib/client/fetchContainerRevisions';
import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
import {
	type AnyPayload,
	type Container,
	type Grant,
	type InheritedMatrixSection,
	type MeasurePayload,
	type OrganizationalUnitPayload,
	overlayKey,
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

// Loads the data of the overlay addressed by the parameters of the URL
// fragment. Resolves to undefined if they address no overlay and to null if
// the data could not be loaded.
export default async function loadOverlay(
	hashParams: URLSearchParams,
	data: Page['data'],
	signal?: AbortSignal
): Promise<OverlayData | undefined | null> {
	if (hashParams.has(overlayKey.enum.view)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.view) as string
			})
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		const { container, revisions, sections } = result.data;
		return {
			key: overlayKey.enum.view,
			container,
			revisions,
			sections
		};
	} else if (hashParams.has(overlayKey.enum.members)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/all/members', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.members) as string
			})
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.members,
			admins: result.data.admins,
			adminTeams: result.data.adminTeams,
			container: result.data.container,
			grants: result.data.grants,
			inheritedSections: result.data.inheritedSections,
			mayManageOrganizationUsers: result.data.mayManageOrganizationUsers,
			teams: result.data.teams,
			users: result.data.users
		};
	} else if (hashParams.has(overlayKey.enum.team)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/team', {
				guid: hashParams.get(overlayKey.enum.team) as string
			})
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.team,
			container: result.data.container,
			mayManage: result.data.mayManage,
			parent: result.data.parent,
			users: result.data.users
		};
	} else if (hashParams.has(overlayKey.enum.relations)) {
		const revisions = (await fetchContainerRevisions(
			hashParams.get(overlayKey.enum.relations) as string,
			signal
		)) as Container[];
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
		return {
			key: overlayKey.enum.relations,
			container,
			relatedContainers
		};
	} else if (hashParams.has(overlayKey.enum.chapters)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/all/level', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.chapters) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.chapters,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.table)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/all/table', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.table) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.table,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.measures)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/measures/status', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.measures) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.measures,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum['measure-monitoring'])) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/all/monitoring', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum['measure-monitoring']) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum['measure-monitoring'],
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum['goal-iooi'])) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/iooi/board', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum['goal-iooi']) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum['goal-iooi'],
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum['measure-iooi'])) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/iooi/board', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum['measure-iooi']) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum['measure-iooi'],
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.tasks)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/tasks/status', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.tasks) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.tasks,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.indicators)) {
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/indicators/catalog', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: hashParams.get(overlayKey.enum.indicators) as string
			}) +
				'?' +
				hashParams.toString()
		);
		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}
		return {
			key: overlayKey.enum.indicators,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.resources)) {
		const programGuid = hashParams.get(overlayKey.enum.resources) as string;

		// Preload for fullscreen and overlay is the same for resources, so we can use the same logic
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/resources/catalog', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: programGuid
			}) +
				'?' +
				hashParams.toString()
		);

		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}

		return {
			key: overlayKey.enum.resources,
			container: result.data.container,
			containers: result.data.containers
		};
	} else if (hashParams.has(overlayKey.enum.templates)) {
		const programGuid = hashParams.get(overlayKey.enum.templates) as string;

		// Preload for fullscreen and overlay is the same for templates, so we can use the same logic
		const result = await preloadData(
			resolve('/[guid=uuid]/[contentGuid=uuid]/templates/catalog', {
				guid: (data.currentOrganizationalUnit ?? data.currentOrganization).guid,
				contentGuid: programGuid
			}) +
				'?' +
				hashParams.toString()
		);

		if (result.type !== 'loaded' || result.status !== 200) {
			return null;
		}

		return {
			key: overlayKey.enum.templates,
			container: result.data.container,
			containers: result.data.containers,
			facets: result.data.facets
		};
	} else {
		return undefined;
	}
}
