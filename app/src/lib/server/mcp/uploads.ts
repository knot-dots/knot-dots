import { v4 as uuidv4 } from 'uuid';
import type { McpAuth } from '$lib/server/mcp/auth';
import type {
	CreateImageUploadInput,
	CreateImageUploadOutput
} from '$lib/server/mcp/contracts/uploads';
import { signPublicImageUpload } from '$lib/server/s3';

// Creates a link for uploading one image file straight to the storage, so
// that its content passes neither through the model nor through this
// application.
export async function createMcpImageUpload({
	mimeType,
	size,
	userId
}: CreateImageUploadInput & Pick<McpAuth, 'userId'>): Promise<CreateImageUploadOutput> {
	const { expiresAt, headers, uploadUrl, url } = await signPublicImageUpload({
		contentLength: size,
		contentType: mimeType,
		key: uuidv4(),
		tags: { 'uploaded-by': userId, 'uploaded-via': 'mcp' }
	});

	return { expiresAt: expiresAt.toISOString(), headers, method: 'PUT', uploadUrl, url };
}
