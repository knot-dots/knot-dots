import { expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ signPublicImageUpload: vi.fn() }));

vi.mock('$lib/server/s3', () => ({
	agentImageTypes: ['image/avif', 'image/jpeg', 'image/png', 'image/webp'],
	maxImageUploadBytes: 10 * 1024 * 1024,
	signPublicImageUpload: mocks.signPublicImageUpload
}));

import { createMcpImageUpload } from './uploads';

test('signs an upload under a new key, tagged with the user and MCP', async () => {
	const headers = {
		'Cache-Control': 'public, max-age=31536000, immutable',
		'Content-Type': 'image/png',
		'If-None-Match': '*',
		'x-amz-acl': 'public-read',
		'x-amz-tagging': 'uploaded-by=00000000-0000-4000-8000-000000000002&uploaded-via=mcp'
	};
	mocks.signPublicImageUpload.mockResolvedValue({
		expiresAt: new Date('2026-12-21T12:15:00Z'),
		headers,
		uploadUrl: 'https://upload.example.org/c0ffee00?X-Amz-Signature=abc',
		url: 'https://upload.example.org/c0ffee00'
	});

	const output = await createMcpImageUpload({
		mimeType: 'image/png',
		size: 1234,
		userId: '00000000-0000-4000-8000-000000000002'
	});

	expect(mocks.signPublicImageUpload).toHaveBeenCalledExactlyOnceWith({
		contentLength: 1234,
		contentType: 'image/png',
		key: expect.stringMatching(
			/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
		),
		tags: { 'uploaded-by': '00000000-0000-4000-8000-000000000002', 'uploaded-via': 'mcp' }
	});
	expect(output).toEqual({
		expiresAt: '2026-12-21T12:15:00.000Z',
		headers,
		method: 'PUT',
		uploadUrl: 'https://upload.example.org/c0ffee00?X-Amz-Signature=abc',
		url: 'https://upload.example.org/c0ffee00'
	});
});
