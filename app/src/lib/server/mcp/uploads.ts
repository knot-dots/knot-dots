import type { DatabaseConnection } from 'slonik';
import { env } from '$env/dynamic/public';
import { createMcpUpload } from '$lib/server/db';
import type { McpAuth } from '$lib/server/mcp/auth';
import type {
	CreateImageUploadInput,
	CreateImageUploadOutput
} from '$lib/server/mcp/contracts/uploads';
import { generateMcpUploadToken } from '$lib/server/mcp/tokens';
import { maxImageUploadBytes } from '$lib/server/upload';

// Creates a link for uploading one image file. The client sends the file to
// the link itself, so that its content never passes through the model.
export function createMcpImageUpload({
	clientId,
	mimeType,
	tokenId,
	userId
}: CreateImageUploadInput & McpAuth) {
	return async (connection: DatabaseConnection): Promise<CreateImageUploadOutput> => {
		const { secretHash, token } = generateMcpUploadToken();
		const upload = await createMcpUpload({ clientId, secretHash, tokenId, userId })(connection);

		return {
			expiresAt: upload.expires_at.toISOString(),
			headers: { 'Content-Type': mimeType },
			maxSize: maxImageUploadBytes,
			method: 'PUT',
			uploadUrl: new URL(`/mcp/uploads/${token}`, env.PUBLIC_BASE_URL).href
		};
	};
}
