import { error } from '@sveltejs/kit';
import { cacheForAYear, deliverImage, resolveImage } from '$lib/imageLibrary';
import { imageLibraryStorage } from '$lib/server/imageLibraryStorage';
import type { RequestHandler } from './$types';

// A picture of the image library, such as
// /image-library/2026.12.1/minimal/windkraft/quadrat.svg?tone=sdg-7 Version, image set ("standard"
// for the default of the package), motif and format are in the path; colorGroup, tone, motion (0 or
// 1) and sdg (the numbers for the automatic tone, such as 7,13) are optional parameters.
//
// The version in the path makes every answer immutable, so browsers keep it for a year. A change of
// the rules in resolveImage therefore needs a new address, such as a new version of the package.
// The request passes neither authentication nor the database (see hooks.server.ts), which is also
// why it answers 404 without a translated message: a picture has no reader for it.
export const GET = (async ({ params, url }) => {
	const storage = imageLibraryStorage();
	const directory = await storage.directory(params.version);
	if (!directory) {
		error(404);
	}

	// The path of the file is built from names the directory knows, never from the request itself.
	const image = resolveImage(directory, {
		colorGroup: url.searchParams.get('colorGroup'),
		format: params.format,
		imageSet: params.imageSet,
		motif: params.motif,
		motion: url.searchParams.get('motion'),
		sdg: url.searchParams.get('sdg'),
		tone: url.searchParams.get('tone')
	});
	if (!image) {
		error(404);
	}

	const svg = await storage.file(params.version, image.path);
	if (svg === undefined) {
		error(404);
	}

	return new Response(deliverImage(svg, image.tone, image.motion), {
		headers: {
			'Cache-Control': cacheForAYear,
			// Opened on its own, the picture runs no script and loads nothing.
			'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
			'Content-Type': 'image/svg+xml; charset=utf-8',
			'X-Content-Type-Options': 'nosniff'
		}
	});
}) satisfies RequestHandler;
