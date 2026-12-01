import type { McpServer } from '@modelcontextprotocol/server';
import { getPayloadSchemaInput, getPayloadSchemaOutput } from '$lib/server/mcp/contracts/payloads';
import { getPayloadJsonSchema } from '$lib/server/mcp/resources/payloadSchemas';
import { toolError } from '$lib/server/mcp/toolAuthorization';

// The payload schemas are resources as well, but MCP leaves it to the client
// whether the model may read resources, and some clients offer it tools only.
// Like the resources, the tool needs no scope: the schemas are the same for
// every user and reveal no content.
export function registerGetPayloadSchemaTool(server: McpServer) {
	server.registerTool(
		'get_payload_schema',
		{
			annotations: {
				idempotentHint: true,
				openWorldHint: false,
				readOnlyHint: true
			},
			description:
				'Get the JSON Schema of a payload type: the fields that create_container, create_containers and update_container accept for it. It is the schema of the resource knotdots://schemas/payloads/{type}. Schema availability does not imply that a creation tool is available.',
			inputSchema: getPayloadSchemaInput,
			outputSchema: getPayloadSchemaOutput,
			title: 'Get payload schema'
		},
		({ type }) => {
			const schema = getPayloadJsonSchema(type);
			if (!schema) {
				return toolError('Unknown payload type.');
			}

			const output = { schema };
			return {
				content: [{ type: 'text', text: JSON.stringify(output) }],
				structuredContent: output
			};
		}
	);
}
