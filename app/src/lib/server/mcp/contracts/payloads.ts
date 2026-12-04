import { z } from 'zod';
import { payloadTypes, type PayloadType } from '$lib/models';

// Sections with content of their own other than text, created and changed
// like other containers. HTML sections are left out: their scripts run in the
// browser of every viewer, so only a person adds them. Chapters wait until the
// server numbers them like the web application does.
export const mcpSectionPayloadTypeValues = [
	payloadTypes.enum.col_content,
	payloadTypes.enum.ignite_video,
	payloadTypes.enum.image,
	payloadTypes.enum.info_box,
	payloadTypes.enum.quote,
	payloadTypes.enum.teaser,
	payloadTypes.enum.teaser_highlight
] as const satisfies readonly PayloadType[];

export const mcpPayloadTypeValues = [
	payloadTypes.enum.page,
	payloadTypes.enum.program,
	payloadTypes.enum.goal,
	payloadTypes.enum.measure,
	payloadTypes.enum.simple_measure,
	payloadTypes.enum.task,
	payloadTypes.enum.knowledge,
	payloadTypes.enum.indicator,
	payloadTypes.enum.resource_v2,
	payloadTypes.enum.binary_indicator,
	payloadTypes.enum.effect,
	payloadTypes.enum.objective,
	payloadTypes.enum.rule,
	payloadTypes.enum.text,
	...mcpSectionPayloadTypeValues,
	payloadTypes.enum.category,
	payloadTypes.enum.term
] as const satisfies readonly PayloadType[];

export const mcpPayloadTypes = z.enum(mcpPayloadTypeValues);

export type McpPayloadType = z.infer<typeof mcpPayloadTypes>;

export const getPayloadSchemaInput = z.strictObject({
	type: mcpPayloadTypes.describe('Payload type whose schema should be returned.')
});

export const getPayloadSchemaOutput = z.strictObject({
	schema: z.record(z.string(), z.unknown()).describe('JSON Schema (draft 2020-12) of the payload.')
});

// Categories and their terms classify other containers rather than relate to
// them, and sections other than text only appear within their parent, so like
// the web application the relation tools leave them out.
export function isMcpRelatableType(type: PayloadType) {
	return (
		mcpPayloadTypes.safeParse(type).success &&
		type !== payloadTypes.enum.category &&
		type !== payloadTypes.enum.term &&
		!(mcpSectionPayloadTypeValues as readonly PayloadType[]).includes(type)
	);
}

// Fields that nothing reads, so MCP neither shows nor takes them: the slugs
// that identified categories and terms before their GUIDs did, which the
// server still derives from the title, and the body of an image section,
// which the web application does not show.
const legacyPayloadFields: Partial<Record<PayloadType, readonly string[]>> = {
	[payloadTypes.enum.category]: ['key'],
	[payloadTypes.enum.image]: ['body'],
	[payloadTypes.enum.term]: ['value']
};

// The fields of a payload, or of its JSON Schema properties, without the
// legacy fields of its type.
export function withoutLegacyFields<T extends object>(type: PayloadType, fields: T): T {
	const legacy = legacyPayloadFields[type] ?? [];
	return Object.fromEntries(
		Object.entries(fields).filter(([field]) => !legacy.includes(field))
	) as T;
}
