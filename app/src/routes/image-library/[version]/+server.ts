import { error, json } from '@sveltejs/kit';
import { cacheForAYear, pickerDirectory, pickerSchema } from '$lib/imageLibrary';
import { imageLibraryStorage } from '$lib/server/imageLibraryStorage';
import type { RequestHandler } from './$types';

// What choosing a picture needs from the directory of a package version, such as
// /image-library/2026.12.1?schema=1. The version makes the answer immutable, and schema names the
// shape the code expects: the route answers only the current one, so that no cache keeps an answer
// of another shape under its address. Like the pictures, the request passes neither authentication
// nor the database (see hooks.server.ts).
export const GET = (async ({ params, url }) => {
	if (url.searchParams.get('schema') !== String(pickerSchema)) {
		error(404);
	}

	const directory = await imageLibraryStorage().directory(params.version);
	if (!directory) {
		error(404);
	}

	return json(pickerDirectory(directory), {
		headers: { 'Cache-Control': cacheForAYear }
	});
}) satisfies RequestHandler;
