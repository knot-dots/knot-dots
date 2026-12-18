import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	privateEnv: {} as Record<string, string | undefined>,
	send: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.privateEnv }));
vi.mock('@aws-sdk/client-s3', () => ({
	PutObjectCommand: class PutObjectCommand {
		constructor(readonly input: unknown) {}
	},
	S3Client: class S3Client {
		send = mocks.send;
	}
}));

import { putPublicObject } from './upload';

const pathStyle = {
	S3_BUCKET_NAME: 'upload',
	S3_ENDPOINT: 'http://storage:9090',
	S3_FORCE_PATH_STYLE: 't'
};
const virtualHosted = {
	S3_BUCKET_NAME: 'strategytool-upload',
	S3_ENDPOINT: 'https://s3.fr-par.scw.cloud',
	S3_FORCE_PATH_STYLE: undefined
};

function useEnvironment(privateEnv: Record<string, string | undefined>) {
	for (const key of Object.keys(mocks.privateEnv)) delete mocks.privateEnv[key];
	Object.assign(mocks.privateEnv, privateEnv);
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
