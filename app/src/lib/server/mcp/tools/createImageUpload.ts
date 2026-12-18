import type { AuthInfo, McpServer } from '@modelcontextprotocol/server';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import type { McpAuth } from '$lib/server/mcp/auth';
import {
	createImageUploadInput,
	createImageUploadOutput,
	createImageUploadToolName,
	type CreateImageUploadInput,
	type CreateImageUploadOutput
} from '$lib/server/mcp/contracts/uploads';
import { mcpScopes } from '$lib/server/mcp/scopes';
import { authorizeMcpTool, toolError } from '$lib/server/mcp/toolAuthorization';

export interface CreateImageUploadDependencies {
	createImageUpload(auth: McpAuth, input: CreateImageUploadInput): Promise<CreateImageUploadOutput>;
}

export function registerCreateImageUploadTool(
	server: McpServer,
	authInfo: AuthInfo | undefined,
	dependencies: CreateImageUploadDependencies
) {
	server.registerTool(
		createImageUploadToolName,
		{
			annotations: {
				idempotentHint: false,
				openWorldHint: false,
				readOnlyHint: false
			},
			description:
				"Get a link for uploading an image file, such as the image of an image section or a teaser. Send the file to uploadUrl in a PUT request with the headers returned, as the request body and not as a form, for example with curl --fail-with-body --upload-file photo.png -H 'Content-Type: image/png' '<uploadUrl>'. Sending the file needs a way to make HTTP requests to this server, such as a shell. The response to the upload is JSON with the url of the image: put it into an image field, such as image or imageRight, with create_container or update_container. Describe the image in imageAltText (imageAltTextRight) and name its source or rights holder in imageSource (imageSourceRight). A link takes one file of at most 10 MB and expires after 15 minutes; get a new link for each file. PNG, JPEG, WebP and AVIF images are accepted.",
			inputSchema: createImageUploadInput,
			outputSchema: createImageUploadOutput,
			title: 'Create image upload'
		},
		async (input) => {
			const authorization = authorizeMcpTool(authInfo, mcpScopes.containersWrite);
			if (!authorization.success) return authorization.result;

			try {
				const output = await dependencies.createImageUpload(authorization.auth, input);
				return {
					content: [{ type: 'text', text: JSON.stringify(output) }],
					structuredContent: output
				};
			} catch (error) {
				log.error(
					isErrorLike(error) ? { error: serializeError(error) } : {},
					'Failed to create an image upload link through MCP'
				);
				return toolError('Unable to create an upload link.');
			}
		}
	);
}
