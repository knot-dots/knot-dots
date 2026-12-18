import { z } from 'zod';
import { agentImageTypes } from '$lib/server/upload';

export const createImageUploadToolName = 'create_image_upload';

const imageType = z.enum(agentImageTypes);

export const createImageUploadInput = z.strictObject({
	mimeType: imageType.describe(
		'Type of the image file to upload. Convert images of other types, such as SVG, HEIC or GIF, to PNG, JPEG or WebP first.'
	)
});

export type CreateImageUploadInput = z.infer<typeof createImageUploadInput>;

export const createImageUploadOutput = z.strictObject({
	expiresAt: z.iso.datetime().describe('When the upload link expires.'),
	headers: z.strictObject({ 'Content-Type': imageType }).describe('Headers to send with the file.'),
	maxSize: z.number().int().positive().describe('Largest file accepted, in bytes.'),
	method: z.literal('PUT').describe('HTTP method to send the file with.'),
	uploadUrl: z.url().describe('Where to send the file, as the request body.')
});

export type CreateImageUploadOutput = z.infer<typeof createImageUploadOutput>;
