import { beforeEach, expect, test, vi } from 'vitest';
import { hashMcpToken } from '$lib/server/mcp/tokens';

const mocks = vi.hoisted(() => ({
	claimMcpUpload: vi.fn(),
	findMcpUpload: vi.fn(),
	putPublicObject: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	claimMcpUpload: (id: string) => async () => mocks.claimMcpUpload(id),
	findMcpUpload: (secretHash: Buffer) => async () => mocks.findMcpUpload(secretHash)
}));
vi.mock('$lib/server/upload', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/server/upload')>()),
	putPublicObject: mocks.putPublicObject
}));

import { PUT } from './+server';

const token = `mcp_upl_${'c'.repeat(43)}`;
const upload = {
	expires_at: new Date('2026-12-18T12:15:00.000Z'),
	id: '00000000-0000-4000-8000-000000000001',
	object_key: '00000000-0000-4000-8000-000000000003',
	user_id: '00000000-0000-4000-8000-000000000002'
};
const objectURL = `http://storage:9090/upload/${upload.object_key}`;
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const maxSize = 10 * 1024 * 1024;

function put(
	body: BodyInit,
	{
		features = ['McpServer'],
		headers = { 'Content-Type': 'image/png' },
		linkToken = token
	}: { features?: string[]; headers?: HeadersInit; linkToken?: string } = {}
) {
	const request = new Request(`http://localhost:5173/mcp/uploads/${linkToken}`, {
		body,
		duplex: 'half',
		headers,
		method: 'PUT'
	} as RequestInit);
	const pool = { connect: (query: () => Promise<unknown>) => query() };

	return PUT({ locals: { features, pool }, params: { token: linkToken }, request } as never);
}

// A body of unknown length, as a client sends it in chunks.
function streamOf(size: number) {
	const chunk = new Uint8Array(1024 * 1024);
	let sent = 0;
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			if (sent >= size) {
				controller.close();
				return;
			}
			const next = chunk.subarray(0, Math.min(chunk.length, size - sent));
			sent += next.length;
			controller.enqueue(next);
		}
	});
}

beforeEach(() => {
	vi.resetAllMocks();
	mocks.findMcpUpload.mockResolvedValue(upload);
	mocks.claimMcpUpload.mockResolvedValue(upload);
	mocks.putPublicObject.mockResolvedValue(objectURL);
});

test('stores the image of an upload link once and returns its URL', async () => {
	const response = await put(png);

	expect(response.status).toBe(201);
	await expect(response.json()).resolves.toEqual({ url: objectURL });
	expect(mocks.findMcpUpload).toHaveBeenCalledExactlyOnceWith(hashMcpToken(token));
	expect(mocks.claimMcpUpload).toHaveBeenCalledExactlyOnceWith(upload.id);
	expect(mocks.putPublicObject).toHaveBeenCalledExactlyOnceWith({
		body: Buffer.from(png),
		contentType: 'image/png',
		key: upload.object_key,
		tags: { 'uploaded-by': upload.user_id, 'uploaded-via': 'mcp' }
	});
});

test('stores an image with the type its content shows', async () => {
	const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);

	await put(jpeg, { headers: { 'Content-Type': 'image/png' } });

	expect(mocks.putPublicObject).toHaveBeenCalledWith(
		expect.objectContaining({ contentType: 'image/jpeg' })
	);
});

test('is not found without the MCP server', async () => {
	const response = await put(png, { features: [] });

	expect(response.status).toBe(404);
	expect(mocks.findMcpUpload).not.toHaveBeenCalled();
});

test('does not look up malformed links', async () => {
	const response = await put(png, { linkToken: 'mcp_upl_short' });

	expect(response.status).toBe(404);
	expect(mocks.findMcpUpload).not.toHaveBeenCalled();
});

test('refuses unknown, expired or used links', async () => {
	mocks.findMcpUpload.mockResolvedValue(null);

	const response = await put(png);

	expect(response.status).toBe(404);
	await expect(response.json()).resolves.toEqual({
		message:
			'This upload link is unknown, has expired or was used already. Get a new one with create_image_upload.'
	});
	expect(mocks.putPublicObject).not.toHaveBeenCalled();
});

test('refuses a link that another upload used in the meantime', async () => {
	mocks.claimMcpUpload.mockResolvedValue(null);

	const response = await put(png);

	expect(response.status).toBe(404);
	expect(mocks.putPublicObject).not.toHaveBeenCalled();
});

test('refuses files that announce a size above the limit', async () => {
	const response = await put(png, {
		headers: { 'Content-Length': String(maxSize + 1), 'Content-Type': 'image/png' }
	});

	expect(response.status).toBe(413);
	expect(mocks.claimMcpUpload).not.toHaveBeenCalled();
});

test('stops reading files above the limit', async () => {
	const response = await put(streamOf(maxSize + 1));

	expect(response.status).toBe(413);
	expect(mocks.claimMcpUpload).not.toHaveBeenCalled();
});

test('accepts files of exactly the limit', async () => {
	const body = new Uint8Array(maxSize);
	body.set(png);

	const response = await put(body);

	expect(response.status).toBe(201);
});

test.each([
	['an SVG image', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
	['a text file', 'hello'],
	['an empty file', new Uint8Array()]
])('refuses %s without using up the link', async (_, body) => {
	const response = await put(body);

	expect(response.status).toBe(415);
	expect(mocks.claimMcpUpload).not.toHaveBeenCalled();
	expect(mocks.putPublicObject).not.toHaveBeenCalled();
});
