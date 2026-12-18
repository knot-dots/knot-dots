import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { env } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';

// The image types agents may upload: those of the web application's image
// upload without SVG, which can carry scripts.
export const agentImageTypes = ['image/avif', 'image/jpeg', 'image/png', 'image/webp'] as const;

export type AgentImageType = (typeof agentImageTypes)[number];

export const maxImageUploadBytes = 10 * 1024 * 1024;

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

function ascii(bytes: Uint8Array, start: number, end: number) {
	return String.fromCharCode(...bytes.subarray(start, end));
}

function startsWithBytes(bytes: Uint8Array, signature: number[]) {
	return signature.every((byte, index) => bytes[index] === byte);
}

// AVIF files are ISO media files: they start with a file type box whose major
// or compatible brands name AVIF.
function isAvif(bytes: Uint8Array) {
	if (bytes.length < 16 || ascii(bytes, 4, 8) !== 'ftyp') {
		return false;
	}

	const boxSize = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
	const end = Math.min(boxSize, bytes.length);
	const brands = [ascii(bytes, 8, 12)];
	for (let offset = 16; offset + 4 <= end; offset += 4) {
		brands.push(ascii(bytes, offset, offset + 4));
	}

	return brands.some((brand) => brand === 'avif' || brand === 'avis');
}

// The type of an image file of one of the types agents may upload, recognized
// by its first bytes rather than by the type its sender claims.
export function detectImageType(bytes: Uint8Array): AgentImageType | undefined {
	if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
		return 'image/png';
	}
	if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
		return 'image/jpeg';
	}
	if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
		return 'image/webp';
	}
	if (isAvif(bytes)) {
		return 'image/avif';
	}
	return undefined;
}
