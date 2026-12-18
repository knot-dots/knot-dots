import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imageLibraryDirectory } from '$lib/imageLibrary';
import { directoryFixture } from '$lib/imageLibrary.fixture';

const storage = vi.hoisted(() => ({ directory: vi.fn(), file: vi.fn() }));

vi.mock('$lib/server/imageLibraryStorage', () => ({ imageLibraryStorage: () => storage }));

import { GET } from './+server';

const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';

function get(path: string) {
	const url = new URL(path, 'http://localhost:5173');
	// SvelteKit hands the route its parameters decoded.
	const [version, imageSet, motif, file] = url.pathname.split('/').slice(2).map(decodeURIComponent);
	const params = { format: file.replace(/\.svg$/, ''), imageSet, motif, version };
	return GET({ params, url } as never);
}

async function status(path: string) {
	try {
		return (await get(path)).status;
	} catch (e) {
		return (e as { status: number }).status;
	}
}

beforeEach(() => {
	vi.resetAllMocks();
	storage.directory.mockImplementation(async (version: string) =>
		version === '2026.12.1' ? imageLibraryDirectory.parse(directoryFixture) : undefined
	);
	storage.file.mockImplementation(async (_: string, path: string) =>
		path === 'minimal/windkraft/quadrat.svg' ? svg : undefined
	);
});

describe('GET /image-library/<version>/<image set>/<motif>/<format>.svg', () => {
	it('delivers the picture in its tone, to be kept for a year', async () => {
		const response = await get('/image-library/2026.12.1/standard/windkraft/quadrat.svg?sdg=7');
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('--kd-grund:#C0A66C');
		expect(response.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
		expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
	});

	it('forbids scripts and sniffing, in case the picture is opened on its own', async () => {
		const response = await get('/image-library/2026.12.1/minimal/windkraft/quadrat.svg');
		expect(response.headers.get('Content-Security-Policy')).toBe(
			"default-src 'none'; style-src 'unsafe-inline'"
		);
		expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
	});

	it.each([
		'/image-library/latest/minimal/windkraft/quadrat.svg',
		'/image-library/2026.12.2/minimal/windkraft/quadrat.svg',
		'/image-library/2026.12.1/minimal/mond/quadrat.svg',
		'/image-library/2026.12.1/minimal/windkraft/quadrat.svg?tone=sdg-99',
		'/image-library/2026.12.1/kreidetafel/windkraft/quadrat.svg'
	])('answers %s with 404', async (path) => {
		expect(await status(path)).toBe(404);
	});

	it('reads only files the directory names', async () => {
		await status('/image-library/2026.12.1/minimal/%2E%2E%2F%2E%2E/quadrat.svg');
		expect(storage.file).not.toHaveBeenCalled();
	});
});
