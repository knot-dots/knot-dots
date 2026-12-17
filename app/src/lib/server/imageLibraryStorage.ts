import {
	directoryFile,
	type ImageLibraryDirectory,
	imageLibraryDirectory,
	imageLibraryKey,
	imageLibraryVersion
} from '$lib/imageLibrary';
import { readObject } from '$lib/server/s3';

// A package never changes once uploaded (the import command "npm run image-library --workspace
// import" puts it into the bucket), so the server keeps the files it delivered last in memory, up to
// this many characters of SVG text in all, some 500 pictures of cards.
const fileCacheBudget = 8_000_000;

export function createImageLibraryStorage(
	read: (key: string) => Promise<string | undefined>,
	budget = fileCacheBudget
) {
	// One entry per version. A version that is missing is looked up again, as it may have been
	// uploaded since, and so is one the bucket failed to deliver. A directory the schema refuses stays
	// refused, as a package never changes.
	const directories = new Map<string, Promise<ImageLibraryDirectory | undefined>>();

	// Least recently used first: Map keeps the order of insertion, and a hit moves its entry to the
	// end.
	const files = new Map<string, string>();
	let cached = 0;

	// The directory of a version, or undefined for a version that is malformed or not uploaded
	function directory(version: string) {
		if (!imageLibraryVersion.safeParse(version).success) {
			return Promise.resolve(undefined);
		}
		let pending = directories.get(version);
		if (!pending) {
			pending = read(imageLibraryKey(version, directoryFile)).then(
				(text) => {
					if (text === undefined) {
						directories.delete(version);
						return undefined;
					}
					return imageLibraryDirectory.parse(JSON.parse(text));
				},
				(e) => {
					directories.delete(version);
					throw e;
				}
			);
			directories.set(version, pending);
		}
		return pending;
	}

	async function file(version: string, path: string) {
		const key = imageLibraryKey(version, path);
		const hit = files.get(key);
		if (hit !== undefined) {
			files.delete(key);
			files.set(key, hit);
			return hit;
		}

		const text = await read(key);
		if (text !== undefined && text.length <= budget && !files.has(key)) {
			files.set(key, text);
			cached += text.length;
			for (const [oldest, old] of files) {
				if (cached <= budget) {
					break;
				}
				files.delete(oldest);
				cached -= old.length;
			}
		}
		return text;
	}

	return { directory, file };
}

let storage: ReturnType<typeof createImageLibraryStorage> | undefined;

export function imageLibraryStorage() {
	storage ??= createImageLibraryStorage(readObject);
	return storage;
}
