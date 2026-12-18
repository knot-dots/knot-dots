import { error, json } from '@sveltejs/kit';
import { v4 as uuidv4 } from 'uuid';
import { putPublicObject } from '$lib/server/upload';
import type { RequestHandler } from './$types';
import { _, unwrapFunctionStore } from 'svelte-i18n';

export const POST = (async ({ request, locals }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	const data = Object.fromEntries(await request.formData());

	const url = await putPublicObject({
		body: Buffer.from(await (data.upload as Blob).arrayBuffer()),
		contentType: (data.upload as File).type,
		key: uuidv4(),
		tags: { 'uploaded-by': locals.user.guid }
	});

	return json({ url });
}) satisfies RequestHandler;
