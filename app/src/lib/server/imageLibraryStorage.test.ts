import { describe, expect, it, vi } from 'vitest';
import { directoryFixture } from '$lib/imageLibrary.fixture';
import { createImageLibraryStorage } from '$lib/server/imageLibraryStorage';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const directoryKey = 'image-library/2026.12.1/verzeichnis.json';

function storageWith(objects: Record<string, string>, budget?: number) {
	const read = vi.fn(async (key: string) => objects[key]);
	return { read, storage: createImageLibraryStorage(read, budget) };
}

describe('the directory of a version', () => {
	it('is read from image-library/<version>/, once', async () => {
		const { read, storage } = storageWith({ [directoryKey]: JSON.stringify(directoryFixture) });
		expect((await storage.directory('2026.12.1'))?.version).toBe('2026.12.1');
		await storage.directory('2026.12.1');
		expect(read).toHaveBeenCalledTimes(1);
		expect(read).toHaveBeenCalledWith(directoryKey);
	});

	it('is not looked for under a malformed version', async () => {
		const { read, storage } = storageWith({});
		expect(await storage.directory('../2026.12.1')).toBeUndefined();
		expect(read).not.toHaveBeenCalled();
	});

	it('is looked for again while it is missing, in case it has been uploaded since', async () => {
		const objects: Record<string, string> = {};
		const { read, storage } = storageWith(objects);
		expect(await storage.directory('2026.12.1')).toBeUndefined();
		objects[directoryKey] = JSON.stringify(directoryFixture);
		expect((await storage.directory('2026.12.1'))?.version).toBe('2026.12.1');
		expect(read).toHaveBeenCalledTimes(2);
	});
	it('is read once for requests at the same time', async () => {
		const { read, storage } = storageWith({ [directoryKey]: JSON.stringify(directoryFixture) });
		await Promise.all([storage.directory('2026.12.1'), storage.directory('2026.12.1')]);
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('is read again after the bucket failed', async () => {
		const { read, storage } = storageWith({ [directoryKey]: JSON.stringify(directoryFixture) });
		read.mockRejectedValueOnce(new Error('The bucket is not there.'));
		await expect(storage.directory('2026.12.1')).rejects.toThrow();
		expect((await storage.directory('2026.12.1'))?.version).toBe('2026.12.1');
	});

	it('stays refused when the schema refuses it, as a package never changes', async () => {
		const { read, storage } = storageWith({ [directoryKey]: '{"version":"2026.12.1"}' });
		await expect(storage.directory('2026.12.1')).rejects.toThrow();
		await expect(storage.directory('2026.12.1')).rejects.toThrow();
		expect(read).toHaveBeenCalledTimes(1);
	});
});

describe('the files of a version', () => {
	const picture = (n: number) => `<svg>${'x'.repeat(n)}</svg>`;

	it('are read by their path within the version', async () => {
		const { storage } = storageWith({
			'image-library/2026.12.1/minimal/windkraft/quadrat.svg': '<svg/>'
		});
		expect(await storage.file('2026.12.1', 'minimal/windkraft/quadrat.svg')).toBe('<svg/>');
		expect(await storage.file('2026.12.1', 'minimal/mond/quadrat.svg')).toBeUndefined();
	});

	it('are kept in memory', async () => {
		const { read, storage } = storageWith({ 'image-library/2026.12.1/a.svg': picture(10) });
		await storage.file('2026.12.1', 'a.svg');
		expect(await storage.file('2026.12.1', 'a.svg')).toBe(picture(10));
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('give way to newer ones beyond the budget, the least recently used first', async () => {
		const objects = Object.fromEntries(
			['a', 'b', 'c'].map((name) => [`image-library/2026.12.1/${name}.svg`, picture(39)])
		);
		// Each file has 50 characters; the budget holds two.
		const { read, storage } = storageWith(objects, 100);
		await storage.file('2026.12.1', 'a.svg');
		await storage.file('2026.12.1', 'b.svg');
		await storage.file('2026.12.1', 'a.svg');
		await storage.file('2026.12.1', 'c.svg');
		read.mockClear();

		await storage.file('2026.12.1', 'a.svg');
		await storage.file('2026.12.1', 'c.svg');
		expect(read).not.toHaveBeenCalled();
		await storage.file('2026.12.1', 'b.svg');
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('are not kept when one alone exceeds the budget', async () => {
		const { read, storage } = storageWith({ 'image-library/2026.12.1/a.svg': picture(200) }, 100);
		await storage.file('2026.12.1', 'a.svg');
		await storage.file('2026.12.1', 'a.svg');
		expect(read).toHaveBeenCalledTimes(2);
	});
});
