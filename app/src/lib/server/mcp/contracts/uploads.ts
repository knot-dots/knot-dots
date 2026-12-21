import { z } from 'zod';
import { agentImageTypes, maxImageUploadBytes } from '$lib/server/s3';

export const createImageUploadToolName = 'create_image_upload';

const imageType = z.enum(agentImageTypes);

export const createImageUploadInput = z.strictObject({
	mimeType: imageType.describe(
		'Type of the image file to upload. Convert images of other types, such as SVG, HEIC or GIF, to PNG, JPEG or WebP first.'
	),
	size: z
		.number()
		.int()
		.positive()
		.max(maxImageUploadBytes)
		.describe(
			'Exact size of the file in bytes, for example from wc -c < photo.png; at most 10 MB (10485760 bytes).'
		)
});

export type CreateImageUploadInput = z.infer<typeof createImageUploadInput>;

export const createImageUploadOutput = z.strictObject({
	expiresAt: z.iso.datetime().describe('When the upload link expires.'),
	headers: z
		.strictObject({
			'Cache-Control': z.string(),
			'Content-Type': imageType,
			'If-None-Match': z.literal('*'),
			'x-amz-acl': z.literal('public-read'),
			'x-amz-tagging': z.string()
		})
		.describe('Headers to send with the file, all of them.'),
	method: z.literal('PUT').describe('HTTP method to send the file with.'),
	uploadUrl: z.url().describe('Where to send the file, as the request body.'),
	url: z
		.url()
		.describe(
			'URL of the image once the file is uploaded, for image fields such as image or imageRight.'
		)
});

export type CreateImageUploadOutput = z.infer<typeof createImageUploadOutput>;
