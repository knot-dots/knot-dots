import type { AuthInfo, McpServer } from '@modelcontextprotocol/server';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import type { McpAuth } from '$lib/server/mcp/auth';
import {
	reorderSectionsInput,
	reorderSectionsOutput,
	reorderSectionsToolName,
	type ReorderSectionsInput,
	type ReorderSectionsOutput
} from '$lib/server/mcp/contracts/sections';
import { mcpScopes } from '$lib/server/mcp/scopes';
import { authorizeMcpTool, toolError } from '$lib/server/mcp/toolAuthorization';
import { McpUpdateError } from '$lib/server/mcp/update';

export interface ReorderSectionsDependencies {
	reorderSections(auth: McpAuth, input: ReorderSectionsInput): Promise<ReorderSectionsOutput>;
}

export function registerReorderSectionsTool(
	server: McpServer,
	authInfo: AuthInfo | undefined,
	dependencies: ReorderSectionsDependencies
) {
	server.registerTool(
		reorderSectionsToolName,
		{
			annotations: {
				idempotentHint: true,
				openWorldHint: false,
				readOnlyHint: false
			},
			description:
				'Change the order of the sections of a container, such as a program, a measure or an organizational unit. New sections are appended after the existing ones; to put one elsewhere, add it and then reorder the sections. Pass every section of the container that you can see, each once, in the new order: list them with list_container_relations and the predicate is-section-of, whose positions give their current order. Sections you cannot see keep their places. Update permission on the container is required. Passing the current order changes nothing.',
			inputSchema: reorderSectionsInput,
			outputSchema: reorderSectionsOutput,
			title: 'Reorder sections'
		},
		async (input) => {
			const authorization = authorizeMcpTool(authInfo, mcpScopes.containersWrite);
			if (!authorization.success) return authorization.result;

			try {
				const output = await dependencies.reorderSections(authorization.auth, input);
				return {
					content: [{ type: 'text', text: JSON.stringify(output) }],
					structuredContent: output
				};
			} catch (error) {
				if (error instanceof McpUpdateError) return toolError(error.message);
				log.error(
					isErrorLike(error) ? { error: serializeError(error) } : {},
					'Failed to reorder sections through MCP'
				);
				return toolError('Unable to reorder the sections.');
			}
		}
	);
}
