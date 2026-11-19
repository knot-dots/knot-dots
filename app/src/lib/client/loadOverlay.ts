import type { Page } from '@sveltejs/kit';
import { preloadData } from '$app/navigation';
import {
	overlayAddressOf,
	overlayKeyForContainer,
	overlayPagePath,
	overlays,
	type OverlayData
} from '$lib/overlays';

// Loads the data of the overlay that the URL fragment (without the leading #)
// points to. Resolves to undefined if it points to no overlay and to null if
// the data could not be loaded.
export default async function loadOverlay(
	fragment: string,
	data: Page['data'],
	signal?: AbortSignal
): Promise<OverlayData | undefined | null> {
	const address = overlayAddressOf(fragment);

	if (!address) {
		return undefined;
	}

	const { key, guid, params } = address;
	const { forwardParams, load } = overlays[key];

	if (load) {
		return load(guid, params, data, signal);
	}

	const path = address.path ?? overlayPagePath(key, guid, data);

	if (!path) {
		return null;
	}

	// a path in the fragment comes with the parameters of its own page
	const result = await preloadData(
		(address.path || forwardParams) && params.size > 0 ? `${path}?${params}` : path
	);

	// if the page fails to load, the result holds the data of the current page
	if (result.type !== 'loaded' || result.status !== 200 || !result.data.container) {
		return null;
	}

	return {
		...result.data,
		key: address.path ? overlayKeyForContainer(key, result.data.container) : key
	} as OverlayData;
}
