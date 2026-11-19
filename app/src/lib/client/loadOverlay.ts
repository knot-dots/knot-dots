import { preloadData } from '$app/navigation';
import fetchContainerRevisions from '$lib/client/fetchContainerRevisions';
import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
import { type Container, predicates } from '$lib/models';
import { type OverlayAddress, type OverlayData, relationsRoute } from '$lib/overlays';

// The relations of a container have no page to load them from.
async function loadRelations(guid: string, signal?: AbortSignal): Promise<OverlayData> {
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
	return { route: relationsRoute, container, relatedContainers };
}

// Loads the data of the overlay at the given address. Resolves to null if
// the data could not be loaded.
export default async function loadOverlay(
	{ route, guid, path, params }: OverlayAddress,
	signal?: AbortSignal
): Promise<OverlayData | null> {
	if (route === relationsRoute) {
		return loadRelations(guid, signal);
	}

	const result = await preloadData(params.size > 0 ? `${path}?${params}` : path);

	// if the page fails to load, the result holds the data of the current page
	if (result.type !== 'loaded' || result.status !== 200 || !result.data.container) {
		return null;
	}

	return { ...result.data, route } as OverlayData;
}
