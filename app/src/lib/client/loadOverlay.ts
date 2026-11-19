import type { Page } from '@sveltejs/kit';
import { preloadData } from '$app/navigation';
import { overlayKeyOf, overlayPagePath, overlays, type OverlayData } from '$lib/overlays';

// Loads the data of the overlay addressed by the parameters of the URL
// fragment. Resolves to undefined if they address no overlay and to null if
// the data could not be loaded.
export default async function loadOverlay(
	hashParams: URLSearchParams,
	data: Page['data'],
	signal?: AbortSignal
): Promise<OverlayData | undefined | null> {
	const key = overlayKeyOf(hashParams);

	if (!key) {
		return undefined;
	}

	const guid = hashParams.get(key) as string;
	const { forwardParams, load } = overlays[key];

	if (load) {
		return load(guid, hashParams, data, signal);
	}

	const path = overlayPagePath(key, guid, data);

	if (!path) {
		return null;
	}

	const result = await preloadData(forwardParams ? `${path}?${hashParams}` : path);

	// if the page fails to load, the result holds the data of the current page
	if (result.type !== 'loaded' || result.status !== 200 || !result.data.container) {
		return null;
	}

	return { ...result.data, key } as OverlayData;
}
