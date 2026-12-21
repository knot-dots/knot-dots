import { preloadData } from '$app/navigation';
import fetchContainerRevisions from '$lib/client/fetchContainerRevisions';
import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
import fetchTemplateHomes from '$lib/client/fetchTemplateHomes';
import { type Container, predicates } from '$lib/models';
import { type OverlayData, type OverlayTarget, relationsRouteId } from '$lib/overlays';

// The relations of a container have no page to load them from, nor the homes of
// a template from, which the pages of the container load.
async function loadRelations(guid: string, signal?: AbortSignal): Promise<OverlayData> {
	const revisions = (await fetchContainerRevisions(guid, signal)) as Container[];
	const container = revisions[revisions.length - 1];
	const [relatedContainers, templateHomes] = await Promise.all([
		fetchRelatedContainers(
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
		) as Promise<Container[]>,
		fetchTemplateHomes(container.guid, signal)
	]);
	return { routeId: relationsRouteId, container, relatedContainers, templateHomes };
}

// Loads the data of the overlay for the given target. Resolves to null if
// the data could not be loaded.
export default async function loadOverlay(
	{ route, guid, url }: OverlayTarget,
	signal?: AbortSignal
): Promise<OverlayData | null> {
	if (route.id === relationsRouteId) {
		return loadRelations(guid, signal);
	}

	const result = await preloadData(`${url.pathname}${url.search}`);

	// if the page fails to load, the result holds the data of the current page
	if (result.type !== 'loaded' || result.status !== 200 || !result.data.container) {
		return null;
	}

	return { ...result.data, routeId: route.id } as OverlayData;
}
