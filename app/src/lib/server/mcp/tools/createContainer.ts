import type { AuthInfo, McpServer } from '@modelcontextprotocol/server';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import type { AnyPayload, Container } from '$lib/models';
import type { McpAuth } from '$lib/server/mcp/auth';
import {
	createContainerInput,
	createContainerOutput,
	createContainerToolName,
	type CreateContainerInput
} from '$lib/server/mcp/contracts/creation';
import { serializeMcpContainer } from '$lib/server/mcp/containers';
import { McpCreationError } from '$lib/server/mcp/creation';
import { mcpScopes } from '$lib/server/mcp/scopes';
import { authorizeMcpTool, toolError } from '$lib/server/mcp/toolAuthorization';

export interface CreateContainerDependencies {
	createContainer(auth: McpAuth, input: CreateContainerInput): Promise<Container<AnyPayload>>;
}

export function registerCreateContainerTool(
	server: McpServer,
	authInfo: AuthInfo | undefined,
	dependencies: CreateContainerDependencies
) {
	server.registerTool(
		createContainerToolName,
		{
			annotations: {
				idempotentHint: false,
				openWorldHint: false,
				readOnlyHint: false
			},
			description:
				'Create a container that is not marked as a template (template: true). Get the payload schema with get_payload_schema before supplying the complete payload. Parents must be visible to you and belong to the same organization; create permission is checked for the new container itself, not for its parents. The container is appended after the existing children of each parent; to place a section elsewhere, reorder the sections with reorder_sections afterwards. A measure created below a measure gets the hierarchy level below its parent. The container is marked as AI-generated (aiContribution 1). Sections with content of their own, such as text, teasers, quotes or images, are added with an is-section-of parent relation, their only parent, also to a program; sections that show related data, such as the goals or progress of a measure, are added with add_section. Images (image, imageRight) must be files uploaded to knot-dots, with create_image_upload or as other containers show them; other image URLs are rejected. Sections built like teasers (col_content, info_box, quote, teaser, teaser_highlight) have a left and a right column: titleEnable, textEnable, imageEnable and linkEnable show title, body, image and link in the left one, and the fields ending in Right do the same in the right one. Their defaults differ by type, so a teaser shows only image, titleRight and bodyRight unless you change them. Links (link, linkRight) are the targets of buttons, labelled linkCaption and linkCaptionRight, and must lead to a web page (https:// or http://) or a path in knot-dots (/). Only a goal, measure, simple measure, knowledge or rule can be part of a program (is-part-of-program); it also becomes a section of the program and is shown in it, after its existing sections. Categories and their values are containers too: a category takes no parent, and each value is a term that is part of its category (is-part-of-category) or below such a term (is-part-of). Only administrators of the organization may create them. To measure a measure or goal with an indicator, use attach_indicator instead of creating an effect or objective here: it also links the indicator. Category values: category keys come from list_container_categories and values from list_container_category_values; use the value, not the label. Each value is chosen on its own, as in the web application: a sub-value neither requires nor implies its parent value. Unknown keys and values are rejected.',
			inputSchema: createContainerInput,
			outputSchema: createContainerOutput,
			title: 'Create container'
		},
		async (input) => {
			const authorization = authorizeMcpTool(authInfo, mcpScopes.containersWrite);
			if (!authorization.success) return authorization.result;

			try {
				const container = await dependencies.createContainer(authorization.auth, input);
				const output = serializeMcpContainer(container);
				return {
					content: [{ type: 'text', text: JSON.stringify(output) }],
					structuredContent: output
				};
			} catch (error) {
				if (error instanceof McpCreationError) return toolError(error.message);
				log.error(
					isErrorLike(error) ? { error: serializeError(error) } : {},
					'Failed to create a container through MCP'
				);
				return toolError('Unable to create container.');
			}
		}
	);
}
