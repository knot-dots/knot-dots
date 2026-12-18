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

import { detectImageType, putPublicObject } from './upload';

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

function ftyp(majorBrand: string, compatibleBrands: string[]) {
	const size = 16 + compatibleBrands.length * 4;
	return bytes([0, 0, 0, size], 'ftyp', majorBrand, [0, 0, 0, 0], ...compatibleBrands);
}

beforeEach(() => {
	mocks.send.mockReset();
	useEnvironment(pathStyle);
});

describe('detectImageType', () => {
	test.each([
		['PNG', bytes([0x89], 'PNG', [0x0d, 0x0a, 0x1a, 0x0a, 0, 0]), 'image/png'],
		['JPEG', bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10], 'JFIF'), 'image/jpeg'],
		['WebP', bytes('RIFF', [0x24, 0, 0, 0], 'WEBPVP8 '), 'image/webp'],
		['AVIF', ftyp('avif', ['mif1', 'miaf']), 'image/avif'],
		['an AVIF sequence', ftyp('avis', ['avif', 'msf1']), 'image/avif'],
		['AVIF named among the compatible brands', ftyp('mif1', ['miaf', 'avif']), 'image/avif']
	])('recognizes %s', (_, file, type) => {
		expect(detectImageType(file)).toBe(type);
	});

	test.each([
		['an SVG image', bytes('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>')],
		['a GIF image', bytes('GIF89a', [1, 0, 1, 0])],
		['a HEIC image', ftyp('heic', ['mif1', 'heic'])],
		['a truncated PNG image', bytes([0x89], 'PNG')],
		['a truncated file type box', bytes([0, 0, 0, 24], 'ftyp', 'av')],
		['random bytes', Uint8Array.from({ length: 64 }, (_, index) => (index * 37) % 256)],
		['an empty file', new Uint8Array()]
	])('refuses %s', (_, file) => {
		expect(detectImageType(file)).toBeUndefined();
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
