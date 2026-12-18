import { json } from '@sveltejs/kit';
import { createFeatureDecisions } from '$lib/features';
import { claimMcpUpload, findMcpUpload } from '$lib/server/db';
import { hashMcpToken, mcpUploadTokenPattern } from '$lib/server/mcp/tokens';
import { detectImageType, maxImageUploadBytes, putPublicObject } from '$lib/server/upload';
import type { RequestHandler } from './$types';

function unavailable() {
	return json(
		{
			message:
				'This upload link is unknown, has expired or was used already. Get a new one with create_image_upload.'
		},
		{ status: 404 }
	);
}

function tooLarge() {
	return json(
		{ message: `Images may be at most ${maxImageUploadBytes / 1024 / 1024} MB.` },
		{ status: 413 }
	);
}

// The body up to the limit, or undefined if it is larger. The adapter limits
// the size of request bodies in production, but the dev server does not.
async function readBody(body: ReadableStream<Uint8Array> | null, limit: number) {
	if (!body) {
		return new Uint8Array();
	}

	const reader = body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) {
			return Buffer.concat(chunks);
		}
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return undefined;
		}
		chunks.push(value);
	}
}

// Receives the file of an upload link that create_image_upload returned. The
// link is the credential: the program that sends the file, such as curl, may
// not hold the access token of the MCP connection. It takes the file as the
// request body, not as a form, which SvelteKit refuses from other origins.
export const PUT = (async ({ locals, params, request }) => {
	if (!createFeatureDecisions(locals.features).useMcpServer()) {
		return new Response(null, { status: 404 });
	}

	if (!mcpUploadTokenPattern.test(params.token)) {
		return unavailable();
	}

	const upload = await locals.pool.connect(findMcpUpload(hashMcpToken(params.token)));
	if (!upload) {
		return unavailable();
	}

	if (Number(request.headers.get('content-length')) > maxImageUploadBytes) {
		return tooLarge();
	}

	const body = await readBody(request.body, maxImageUploadBytes);
	if (!body) {
		return tooLarge();
	}

	const type = detectImageType(body);
	if (!type) {
		return json({ message: 'The file is not a PNG, JPEG, WebP or AVIF image.' }, { status: 415 });
	}

	// Only now is the link used up, so that a file that was refused can be
	// replaced with another one.
	const claimed = await locals.pool.connect(claimMcpUpload(upload.id));
	if (!claimed) {
		return unavailable();
	}

	const url = await putPublicObject({
		body,
		contentType: type,
		key: claimed.object_key,
		tags: { 'uploaded-by': claimed.user_id, 'uploaded-via': 'mcp' }
	});

	return json({ url }, { status: 201 });
}) satisfies RequestHandler;
