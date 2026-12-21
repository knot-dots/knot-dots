import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	privateEnv: {} as Record<string, string | undefined>,
	publicEnv: {} as Record<string, string | undefined>,
	send: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.privateEnv }));
vi.mock('$env/dynamic/public', () => ({ env: mocks.publicEnv }));
// Only sending is mocked: signing needs the real client and needs no network.
vi.mock('@aws-sdk/client-s3', async (importOriginal) => {
	const actual = await importOriginal<typeof import('@aws-sdk/client-s3')>();
	return {
		...actual,
		S3Client: class S3Client extends actual.S3Client {
			send = mocks.send;
		}
	};
});

import { isUploadedFileURL, putPublicObject, signPublicImageUpload } from './s3';

const credentials = {
	SCW_API_ACCESS_KEY: 'access-key',
	SCW_API_SECRET_KEY: 'secret-key',
	SCW_REGION: 'fr-par'
};
const pathStyle = {
	...credentials,
	S3_BUCKET_NAME: 'upload',
	S3_ENDPOINT: 'http://storage:9090',
	S3_FORCE_PATH_STYLE: 't'
};
const virtualHosted = {
	...credentials,
	S3_BUCKET_NAME: 'strategytool-upload',
	S3_ENDPOINT: 'https://s3.fr-par.scw.cloud',
	S3_FORCE_PATH_STYLE: undefined
};

function useEnvironment(
	privateEnv: Record<string, string | undefined>,
	publicEnv: Record<string, string | undefined> = {}
) {
	for (const key of Object.keys(mocks.privateEnv)) delete mocks.privateEnv[key];
	for (const key of Object.keys(mocks.publicEnv)) delete mocks.publicEnv[key];
	Object.assign(mocks.privateEnv, privateEnv);
	Object.assign(mocks.publicEnv, publicEnv);
}

function bytes(...parts: (string | number[])[]) {
	return Uint8Array.from(
		parts.flatMap((part) =>
			typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part
		)
	);
}

beforeEach(() => {
	mocks.send.mockReset();
	useEnvironment(pathStyle);
});

describe('isUploadedFileURL', () => {
	test('accepts files in a bucket addressed by path', () => {
		expect(
			isUploadedFileURL('http://storage:9090/upload/0b9c1d64-6f3a-4c55-9a35-2f0b8c0d6e11')
		).toBe(true);
	});

	test('accepts files in a bucket addressed by host name', () => {
		useEnvironment(virtualHosted);

		expect(
			isUploadedFileURL(
				'https://strategytool-upload.s3.fr-par.scw.cloud/0b9c1d64-6f3a-4c55-9a35-2f0b8c0d6e11'
			)
		).toBe(true);
	});

	test('accepts files served by the CDN', () => {
		useEnvironment(pathStyle, { PUBLIC_CDN_URL: 'http://localhost:8082' });

		expect(isUploadedFileURL('http://localhost:8082/upload/photo')).toBe(true);
	});

	test.each([
		'http://storage:9090/other-bucket/photo',
		'http://storage:9090/uploads/photo',
		'https://storage:9090/upload/photo',
		'http://storage:9091/upload/photo',
		'https://example.org/upload/photo',
		'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg',
		'not a URL'
	])('refuses %s', (url) => {
		useEnvironment(pathStyle, { PUBLIC_CDN_URL: 'http://localhost:8082' });

		expect(isUploadedFileURL(url)).toBe(false);
	});

	test('refuses other buckets on the same storage host', () => {
		useEnvironment(virtualHosted);

		expect(isUploadedFileURL('https://other.s3.fr-par.scw.cloud/photo')).toBe(false);
	});
});

describe('putPublicObject', () => {
	test('stores a public file with its tags and returns its URL', async () => {
		const url = await putPublicObject({
			body: bytes('file'),
			contentType: 'image/png',
			key: 'c0ffee00-0000-4000-8000-000000000001',
			tags: { 'uploaded-by': '00000000-0000-4000-8000-000000000002', 'uploaded-via': 'mcp' }
		});

		expect(url).toBe('http://storage:9090/upload/c0ffee00-0000-4000-8000-000000000001');
		expect(mocks.send).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				input: expect.objectContaining({
					ACL: 'public-read',
					Bucket: 'upload',
					ContentType: 'image/png',
					Key: 'c0ffee00-0000-4000-8000-000000000001',
					Tagging: 'uploaded-by=00000000-0000-4000-8000-000000000002&uploaded-via=mcp'
				})
			})
		);
	});

	test('names files of a bucket addressed by host name', async () => {
		useEnvironment(virtualHosted);

		await expect(
			putPublicObject({ body: bytes('file'), contentType: 'image/png', key: 'photo', tags: {} })
		).resolves.toBe('https://strategytool-upload.s3.fr-par.scw.cloud/photo');
	});
});

describe('signPublicImageUpload', () => {
	const key = 'c0ffee00-0000-4000-8000-000000000001';
	const upload = {
		contentLength: 1234,
		contentType: 'image/png',
		key,
		tags: { 'uploaded-by': '00000000-0000-4000-8000-000000000002', 'uploaded-via': 'mcp' }
	} as const;

	afterEach(() => {
		vi.useRealTimers();
	});

	test('signs the type, the size, the access, the tags and the condition that the key is new', async () => {
		vi.useFakeTimers({ now: new Date('2026-12-21T12:00:00Z'), toFake: ['Date'] });
		useEnvironment(virtualHosted);

		const { expiresAt, headers, uploadUrl, url } = await signPublicImageUpload(upload);
		const { origin, pathname, searchParams } = new URL(uploadUrl);

		expect(`${origin}${pathname}`).toBe(`https://strategytool-upload.s3.fr-par.scw.cloud/${key}`);
		expect(searchParams.get('X-Amz-SignedHeaders')).toBe(
			'content-length;content-type;host;if-none-match;x-amz-acl;x-amz-tagging'
		);
		expect(searchParams.get('X-Amz-Date')).toBe('20261221T120000Z');
		expect(searchParams.get('X-Amz-Expires')).toBe('900');
		expect([...searchParams.keys()].filter((name) => /acl|checksum|tagging/i.test(name))).toEqual(
			[]
		);
		expect(expiresAt).toEqual(new Date('2026-12-21T12:15:00Z'));
		expect(headers).toEqual({
			'Cache-Control': 'public, max-age=31536000, immutable',
			'Content-Type': 'image/png',
			'If-None-Match': '*',
			'x-amz-acl': 'public-read',
			'x-amz-tagging': 'uploaded-by=00000000-0000-4000-8000-000000000002&uploaded-via=mcp'
		});
		expect(url).toBe(`https://strategytool-upload.s3.fr-par.scw.cloud/${key}`);
	});

	test('points the link to the external endpoint of the storage', async () => {
		useEnvironment({ ...pathStyle, S3_EXTERNAL_ENDPOINT: 'http://localhost:8082' });

		const { uploadUrl, url } = await signPublicImageUpload(upload);

		expect(uploadUrl.startsWith(`http://localhost:8082/upload/${key}?`)).toBe(true);
		expect(url).toBe(`http://storage:9090/upload/${key}`);
	});
});
