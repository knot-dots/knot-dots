import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '$env/dynamic/private';

function storage() {
	return {
		bucket: env.S3_BUCKET_NAME ?? '',
		endpoint: env.S3_ENDPOINT ?? '',
		forcePathStyle: Boolean(env.S3_FORCE_PATH_STYLE)
	};
}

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

// Stores a file that anyone may read and returns its URL. The tags record who
// uploaded it, and how.
export async function putPublicObject({
	body,
	contentType,
	key,
	tags
}: {
	body: Uint8Array;
	contentType: string;
	key: string;
	tags: Record<string, string>;
}) {
	const { bucket, endpoint, forcePathStyle } = storage();
	const client = new S3Client({
		credentials: {
			accessKeyId: env.SCW_API_ACCESS_KEY ?? '',
			secretAccessKey: env.SCW_API_SECRET_KEY ?? ''
		},
		endpoint,
		forcePathStyle,
		region: env.SCW_REGION
	});

	await client.send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: key,
			ACL: 'public-read',
			Body: body,
			ContentType: contentType,
			CacheControl: 'public, max-age=31536000, immutable',
			Tagging: new URLSearchParams(tags).toString()
		})
	);

	return objectURL(endpoint, forcePathStyle, bucket, key);
}
