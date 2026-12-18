import { randomBytes } from 'node:crypto';
import { expect } from 'vitest';
import { v4 as uuid } from 'uuid';
import { type Fixtures, test } from '$lib/fixtures';
import {
	claimMcpUpload,
	createMcpToken,
	createMcpUpload,
	createOrUpdateUser,
	findMcpUpload,
	revokeMcpToken,
	sql
} from '$lib/server/db';
import { hashMcpToken, mcpUploadTokenPattern } from '$lib/server/mcp/tokens';
import { createMcpImageUpload } from '$lib/server/mcp/uploads';
import { maxImageUploadBytes } from '$lib/server/upload';

async function createTestUser(connection: Fixtures['connection']) {
	const guid = uuid();
	await createOrUpdateUser({ family_name: '', given_name: '', guid, realm: 'test', settings: {} })(
		connection
	);
	return guid;
}

test('finds an upload link until it is used once', async ({ connection }: Fixtures) => {
	const userId = await createTestUser(connection);
	const secretHash = randomBytes(32);

	const created = await createMcpUpload({ clientId: 'knot-dots-mcp', secretHash, userId })(
		connection
	);

	// Upload links expire 15 minutes after their creation.
	expect(Math.round((created.expires_at.getTime() - Date.now()) / 60_000)).toBe(15);
	const found = await findMcpUpload(secretHash)(connection);
	expect(found).toMatchObject({ id: created.id, user_id: userId });
	expect(await findMcpUpload(randomBytes(32))(connection)).toBeNull();

	expect(await claimMcpUpload(created.id)(connection)).toEqual(found);
	expect(await claimMcpUpload(created.id)(connection)).toBeNull();
	expect(await findMcpUpload(secretHash)(connection)).toBeNull();
});

test('neither finds nor claims an expired upload link', async ({ connection }: Fixtures) => {
	const userId = await createTestUser(connection);
	const secretHash = randomBytes(32);
	const { id } = await createMcpUpload({ clientId: 'knot-dots-mcp', secretHash, userId })(
		connection
	);
	await connection.query(sql.typeAlias('void')`
		UPDATE mcp_upload
		SET expires_at = now() - interval '1 minute',
			created_at = now() - interval '16 minutes'
		WHERE id = ${id}
	`);

	expect(await findMcpUpload(secretHash)(connection)).toBeNull();
	expect(await claimMcpUpload(id)(connection)).toBeNull();
});

test('does not find upload links of a revoked personal access token', async ({
	connection
}: Fixtures) => {
	const userId = await createTestUser(connection);
	const token = await createMcpToken({
		name: 'MCP upload client',
		prefix: 'mcp_pat_upload12',
		scopes: ['containers:write'],
		secretHash: randomBytes(32),
		userId
	})(connection);
	const secretHash = randomBytes(32);
	await createMcpUpload({ secretHash, tokenId: token.id, userId })(connection);

	expect(await findMcpUpload(secretHash)(connection)).not.toBeNull();

	await revokeMcpToken(token.id, userId)(connection);

	expect(await findMcpUpload(secretHash)(connection)).toBeNull();
});

test('creates an upload link that is found by the hash of its secret', async ({
	connection
}: Fixtures) => {
	const userId = await createTestUser(connection);

	const output = await createMcpImageUpload({
		clientId: 'knot-dots-mcp',
		mimeType: 'image/webp',
		userId
	})(connection);

	expect(output).toMatchObject({
		headers: { 'Content-Type': 'image/webp' },
		maxSize: maxImageUploadBytes,
		method: 'PUT'
	});
	const uploadUrl = new URL(output.uploadUrl);
	const [, mcp, uploads, linkToken] = uploadUrl.pathname.split('/');
	expect([mcp, uploads]).toEqual(['mcp', 'uploads']);
	expect(linkToken).toMatch(mcpUploadTokenPattern);
	expect(await findMcpUpload(hashMcpToken(linkToken))(connection)).toMatchObject({
		user_id: userId
	});
});
