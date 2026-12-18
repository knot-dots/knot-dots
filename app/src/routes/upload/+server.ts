import { PutObjectCommand } from '@aws-sdk/client-s3';
import { error, json } from '@sveltejs/kit';
import { v4 as uuidv4 } from 'uuid';
import { env } from '$env/dynamic/private';
import { s3Client } from '$lib/server/s3';
import type { RequestHandler } from './$types';
import { _, unwrapFunctionStore } from 'svelte-i18n';

function objectURL(endpoint: string, forcePathStyle: boolean, bucket: string, key: string) {
	const url = new URL(endpoint);

	if (forcePathStyle) {
		url.pathname = `/${bucket}/${key}`;
	} else {
		url.hostname = `${bucket}.${url.hostname}`;
		url.pathname = `/${key}`;
	}

	return url.toString();
}

export const POST = (async ({ request, locals }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	const client = s3Client();

	const data = Object.fromEntries(await request.formData());

	const putCommand = new PutObjectCommand({
		Bucket: env.S3_BUCKET_NAME,
		Key: uuidv4(),
		ACL: 'public-read',
		Body: Buffer.from(await (data.upload as Blob).arrayBuffer()),
		ContentType: (data.upload as File).type,
		CacheControl: 'public, max-age=31536000, immutable',
		Tagging: `uploaded-by=${locals.user.guid}`
	});

	await client.send(putCommand);

	return json({
		url: objectURL(
			env.S3_ENDPOINT ?? '',
			client.config.forcePathStyle,
			putCommand.input.Bucket as string,
			putCommand.input.Key as string
		)
	});
}) satisfies RequestHandler;
