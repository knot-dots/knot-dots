import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imageLibraryDirectory, pickerSchema } from '$lib/imageLibrary';
import { directoryFixture } from '$lib/imageLibrary.fixture';

const storage = vi.hoisted(() => ({ directory: vi.fn(), file: vi.fn() }));

vi.mock('$lib/server/imageLibraryStorage', () => ({ imageLibraryStorage: () => storage }));

import { GET } from './+server';

async function get(path: string) {
	const url = new URL(path, 'http://localhost:5173');
	try {
		return await GET({ params: { version: url.pathname.split('/')[2] }, url } as never);
	} catch (e) {
		return new Response(null, { status: (e as { status: number }).status });
	}
}

beforeEach(() => {
	vi.resetAllMocks();
	storage.directory.mockImplementation(async (version: string) =>
		version === '2026.12.1' ? imageLibraryDirectory.parse(directoryFixture) : undefined
	);
});

describe('GET /image-library/<version>', () => {
	it('lists what choosing a picture needs, to be kept for a year', async () => {
		const response = await get(`/image-library/2026.12.1?schema=${pickerSchema}`);
		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
		const picker = await response.json();
		expect(picker.defaultImageSet).toBe('minimal');
		expect(picker.motifs.map((m: { id: string }) => m.id)).toEqual(['windkraft', 'solar']);
	});

	it.each([
		'/image-library/2026.12.1',
		`/image-library/2026.12.1?schema=${pickerSchema + 1}`,
		`/image-library/2026.12.2?schema=${pickerSchema}`,
		`/image-library/latest?schema=${pickerSchema}`
	])('answers %s with 404', async (path) => {
		expect((await get(path)).status).toBe(404);
	});
});
