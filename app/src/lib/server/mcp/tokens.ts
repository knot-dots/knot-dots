import { createHash, randomBytes } from 'node:crypto';

export function generateMcpToken() {
	const secret = randomBytes(32).toString('base64url');
	const token = `mcp_pat_${secret}`;

	return {
		token,
		secretHash: hashMcpToken(token),
		prefix: token.slice(0, 16)
	};
}

export function hashMcpToken(token: string) {
	return createHash('sha256').update(token, 'utf8').digest();
}

export const mcpUploadTokenPattern = /^mcp_upl_[A-Za-z0-9_-]{43}$/;

// The secret of an upload link. Like personal access tokens, only its hash is
// stored.
export function generateMcpUploadToken() {
	const token = `mcp_upl_${randomBytes(32).toString('base64url')}`;

	return { token, secretHash: hashMcpToken(token) };
}
