import type { AuthInfo, McpServer } from '@modelcontextprotocol/server';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import type { McpAuth } from '$lib/server/mcp/auth';
import {
	addCustomCollectionSectionInput,
	addCustomCollectionSectionToolName,
	customCollectionSectionOutput,
	type AddCustomCollectionSectionInput,
	type CustomCollectionSectionOutput
} from '$lib/server/mcp/contracts/customCollections';
import { mcpSectionParentTypes } from '$lib/server/mcp/contracts/creation';
import { McpCreationError } from '$lib/server/mcp/creation';
import { mcpScopes } from '$lib/server/mcp/scopes';
import { authorizeMcpTool, toolError } from '$lib/server/mcp/toolAuthorization';

export interface AddCustomCollectionSectionDependencies {
	addCustomCollectionSection(
		auth: McpAuth,
		input: AddCustomCollectionSectionInput
	): Promise<CustomCollectionSectionOutput>;
}

export function registerAddCustomCollectionSectionTool(
	server: McpServer,
	authInfo: AuthInfo | undefined,
	dependencies: AddCustomCollectionSectionDependencies
) {
	server.registerTool(
		addCustomCollectionSectionToolName,
		{
			annotations: {
				idempotentHint: false,
				openWorldHint: false,
				readOnlyHint: false
			},
			description: `Append an Embed objects section (custom collection) after the existing sections of a container of type ${mcpSectionParentTypes.join(', ')}, whose order reorder_sections changes; a section of an organizational unit belongs to that unit. The collection either follows a filter (types, optionally categories and includeSubordinateOrganizationalUnits) or shows a fixed selection of containers (items). Category keys come from list_container_categories and values from list_container_category_values; use the value, not the label. Change the section later with update_custom_collection_section, passing the returned revision.`,
			inputSchema: addCustomCollectionSectionInput,
			outputSchema: customCollectionSectionOutput,
			title: 'Add custom collection section'
		},
		async (input) => {
			const authorization = authorizeMcpTool(authInfo, mcpScopes.containersWrite);
			if (!authorization.success) return authorization.result;

			try {
				const output = await dependencies.addCustomCollectionSection(authorization.auth, input);
				return {
					content: [{ type: 'text', text: JSON.stringify(output) }],
					structuredContent: output
				};
			} catch (error) {
				if (error instanceof McpCreationError) return toolError(error.message);
				log.error(
					isErrorLike(error) ? { error: serializeError(error) } : {},
					'Failed to add a custom collection section through MCP'
				);
				return toolError('Unable to add custom collection section.');
			}
		}
	);
}
