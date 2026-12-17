import { env } from '$env/dynamic/public';
import { type CategoryContext, findCategoryGuid, findTermLabels } from '$lib/categoryOptions';
import { createFeatureDecisions } from '$lib/features';
import {
	type ImageLibraryFormat,
	imageLibraryVersion,
	type LibraryPicture,
	libraryImageURL
} from '$lib/imageLibrary';
import { type AnyPayload, type Container, isContainerWithIcon } from '$lib/models';
import transformFileURL from '$lib/transformFileURL';

// The package version of the image library whose pictures a user sees: the one the installation
// names in PUBLIC_IMAGE_LIBRARY_VERSION, for those with the feature flag image_library. Everyone
// else sees uploaded covers and icons as before, until the flag is released.
export function shownImageLibraryVersion(features: string[]) {
	const version = env.PUBLIC_IMAGE_LIBRARY_VERSION;
	return createFeatureDecisions(features).useImageLibrary() &&
		imageLibraryVersion.safeParse(version).success
		? version
		: undefined;
}

// The number of the SDG at the start of the label of its term, as in "7 - Bezahlbare und saubere
// Energie" or, for a target, "7.2 …"; numbers outside 1 to 17 are no SDG.
export function sdgNumberOfLabel(label: string) {
	const match = /^\s*(?:sdg\s*)?0*(\d{1,2})(?=[\s.:–-]|$)/i.exec(label);
	const number = match ? Number(match[1]) : undefined;
	return number !== undefined && number >= 1 && number <= 17 ? number : undefined;
}

// The SDG numbers of an indicator, in the order its terms of the SDG category are stored, each once,
// for the automatic tone of its picture. They come from the categories the page knows, so no request
// is needed; a target without a number of its own counts for its goal.
export function sdgNumbers(
	category: Record<string, string[]> | undefined,
	context: CategoryContext
) {
	const key = findCategoryGuid('sdg', context);
	if (!key) {
		return [];
	}
	const numbers = new Set<number>();
	for (const term of category?.[key] ?? []) {
		const number = findTermLabels(context.options[key] ?? [], term)
			.map(sdgNumberOfLabel)
			.find((n) => n !== undefined);
		if (number !== undefined) {
			numbers.add(number);
		}
	}
	return [...numbers];
}

// The address of the library picture of an indicator, or undefined where it has none or no package
// version is shown (shownImageLibraryVersion).
export function indicatorImageURL(
	payload: { category?: Record<string, string[]>; libraryImage?: LibraryPicture },
	format: ImageLibraryFormat,
	context: CategoryContext,
	version: string | undefined
) {
	if (!payload.libraryImage || !version) {
		return undefined;
	}
	return libraryImageURL(payload.libraryImage, format, {
		sdg: sdgNumbers(payload.category, context),
		version
	});
}

// What a card shows as the icon of a container: the miniature of its library picture, and the
// uploaded icon, which takes its place where the library cannot deliver it
export function iconSources(
	container: Container<AnyPayload>,
	context: CategoryContext,
	version: string | undefined
) {
	const payload = container.payload;
	return {
		library:
			'libraryImage' in payload ? indicatorImageURL(payload, 'icon', context, version) : undefined,
		upload:
			isContainerWithIcon(container) && container.payload.icon
				? transformFileURL(container.payload.icon)
				: undefined
	};
}
