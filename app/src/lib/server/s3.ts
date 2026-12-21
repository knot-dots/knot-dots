import { PutObjectCommand, S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';

// The image types agents may upload: those of the web application's image
// upload without SVG, which can carry scripts.
export const agentImageTypes = ['image/avif', 'image/jpeg', 'image/png', 'image/webp'] as const;

export type AgentImageType = (typeof agentImageTypes)[number];

export const maxImageUploadBytes = 10 * 1024 * 1024;

const imageUploadExpiresInSeconds = 15 * 60;

const cacheControl = 'public, max-age=31536000, immutable';

function storage() {
	return {
		bucket: env.S3_BUCKET_NAME ?? '',
		endpoint: env.S3_ENDPOINT ?? '',
		forcePathStyle: Boolean(env.S3_FORCE_PATH_STYLE)
	};
}

function client(config: S3ClientConfig) {
	return new S3Client({
		credentials: {
			accessKeyId: env.SCW_API_ACCESS_KEY ?? '',
			secretAccessKey: env.SCW_API_SECRET_KEY ?? ''
		},
		region: env.SCW_REGION,
		...config
	});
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

	await client({ endpoint, forcePathStyle }).send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: key,
			ACL: 'public-read',
			Body: body,
			ContentType: contentType,
			CacheControl: cacheControl,
			Tagging: new URLSearchParams(tags).toString()
		})
	);

	return objectURL(endpoint, forcePathStyle, bucket, key);
}

// Signs a link for sending one image file straight to the storage, which
// stores it like putPublicObject. The signature covers the file's type and
// size, its public access and tags, and the condition that no file has the
// key yet, so that the link cannot replace the file once it is stored. Returns
// the link, the headers to send with the file and the URL the file will have.
export async function signPublicImageUpload({
	contentLength,
	contentType,
	key,
	tags
}: {
	contentLength: number;
	contentType: AgentImageType;
	key: string;
	tags: Record<string, string>;
}) {
	const { bucket, endpoint, forcePathStyle } = storage();
	const signingDate = new Date();
	const tagging = new URLSearchParams(tags).toString();

	const uploadUrl = await getSignedUrl(
		client({
			// Where clients outside the cluster reach the storage, if not at the
			// address the application uses.
			endpoint: env.S3_EXTERNAL_ENDPOINT || endpoint,
			forcePathStyle,
			// Otherwise the SDK adds the checksum of an empty body to the link, and
			// the storage refuses any file sent to it.
			requestChecksumCalculation: 'WHEN_REQUIRED'
		}),
		new PutObjectCommand({
			ACL: 'public-read',
			Bucket: bucket,
			ContentLength: contentLength,
			ContentType: contentType,
			IfNoneMatch: '*',
			Key: key,
			Tagging: tagging
		}),
		{
			expiresIn: imageUploadExpiresInSeconds,
			// The presigner leaves the type out of the signature unless told to sign it.
			signableHeaders: new Set(['content-type']),
			signingDate,
			// The presigner moves these into the link by default, where the storage
			// ignores the tags; as headers, the file sent along must carry them.
			unhoistableHeaders: new Set(['x-amz-acl', 'x-amz-tagging'])
		}
	);

	return {
		expiresAt: new Date(signingDate.getTime() + imageUploadExpiresInSeconds * 1000),
		// Cache-Control cannot be signed; it only makes the file cacheable like
		// those of putPublicObject.
		headers: {
			'Cache-Control': cacheControl,
			'Content-Type': contentType,
			'If-None-Match': '*',
			'x-amz-acl': 'public-read',
			'x-amz-tagging': tagging
		},
		uploadUrl,
		url: objectURL(endpoint, forcePathStyle, bucket, key)
	} as const;
}

function parseURL(value: string) {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}

// Whether a URL names an uploaded file, as putPublicObject returns it or as
// the CDN serves it.
export function isUploadedFileURL(value: string) {
	const url = parseURL(value);
	if (!url) {
		return false;
	}

	const { bucket, endpoint, forcePathStyle } = storage();
	const bases = [
		endpoint && bucket ? parseURL(objectURL(endpoint, forcePathStyle, bucket, '')) : undefined,
		publicEnv.PUBLIC_CDN_URL ? parseURL(publicEnv.PUBLIC_CDN_URL) : undefined
	];

	return bases.some(
		(base) =>
			base !== undefined &&
			url.origin === base.origin &&
			url.pathname.startsWith(base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`)
	);
}
