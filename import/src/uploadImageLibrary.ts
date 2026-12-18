import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import {
	directoryFile,
	imageFiles,
	imageLibraryDirectory,
	imageLibraryKey,
	svgOpeningTag
} from '@knot-dots/app/src/lib/imageLibrary.ts';

// Uploads a package of the image library (built with werkzeug/paket.js in the repository
// knotdots-bildbibliothek) to the bucket under image-library/<version>/. The folder holds
// verzeichnis.json and the SVG files.
//
//   npm run image-library --workspace import -- <folder of the package>
//
// A version is immutable once uploaded, because the application lets browsers keep its pictures for
// a year. Only the files the application may read go up, and they are not public: the application
// delivers them. verzeichnis.json goes up last, so the application only sees a version when all of
// its files are there; a run that stops halfway can be repeated.

const envSchema = z.object({
	S3_BUCKET_NAME: z.string().min(1),
	S3_ENDPOINT: z.string().min(1),
	S3_FORCE_PATH_STYLE: z.string().optional(),
	SCW_API_ACCESS_KEY: z.string().default(''),
	SCW_API_SECRET_KEY: z.string().default(''),
	SCW_REGION: z.string().optional()
});

const parallelUploads = 16;

(async function main() {
	const env = envSchema.parse(process.env);
	const folder = process.argv[2];
	if (!folder) {
		throw new Error('Name the folder of the package, for example ausgabe/paket/2026.12.1.');
	}

	// The package is checked as the application reads it, so that none goes up that it would refuse or
	// answer with 404.
	const directoryText = await readFile(join(folder, directoryFile), 'utf-8');
	const directory = imageLibraryDirectory.parse(JSON.parse(directoryText));
	const files = imageFiles(directory);
	const present = await Promise.all(
		files.map((path) =>
			access(join(folder, path)).then(
				() => true,
				() => false
			)
		)
	);
	const missing = files.filter((_, i) => !present[i]);
	if (missing.length > 0) {
		throw new Error(
			`The package lacks ${missing.length} of its files, such as ${missing.slice(0, 5).join(', ')}.`
		);
	}

	const client = new S3Client({
		credentials: { accessKeyId: env.SCW_API_ACCESS_KEY, secretAccessKey: env.SCW_API_SECRET_KEY },
		endpoint: env.S3_ENDPOINT,
		forcePathStyle: Boolean(env.S3_FORCE_PATH_STYLE),
		region: env.SCW_REGION
	});
	const key = (path: string) => imageLibraryKey(directory.version, path);

	const uploaded = await client
		.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key(directoryFile) }))
		.then(
			() => true,
			(e: { name?: string }) => {
				if (e.name === 'NotFound') {
					return false;
				}
				throw e;
			}
		);
	if (uploaded) {
		throw new Error(
			`Version ${directory.version} is uploaded already. Build the package with a new version.`
		);
	}

	const put = (path: string, body: string, contentType: string) =>
		client.send(
			new PutObjectCommand({
				Body: body,
				Bucket: env.S3_BUCKET_NAME,
				ContentType: contentType,
				Key: key(path)
			})
		);

	for (let i = 0; i < files.length; i += parallelUploads) {
		await Promise.all(
			files.slice(i, i + parallelUploads).map(async (path) => {
				const svg = await readFile(join(folder, path), 'utf-8');
				// The application writes the tone right behind the opening tag.
				if (!svgOpeningTag(svg)) {
					throw new Error(`${path} does not start with an <svg> element.`);
				}
				return put(path, svg, 'image/svg+xml');
			})
		);
	}
	await put(directoryFile, directoryText, 'application/json');

	console.log(`Uploaded image library ${directory.version}: ${files.length} files to ${key('')}`);
})().catch((e) => {
	console.error(e instanceof z.ZodError ? z.prettifyError(e) : e instanceof Error ? e.message : e);
	process.exit(1);
});
