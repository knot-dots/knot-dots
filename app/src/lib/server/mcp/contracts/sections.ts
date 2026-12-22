import { z } from 'zod';
import {
	backgroundColor,
	payloadTypes,
	progressMeasurement,
	progressObjectType,
	resourceDataTypes,
	predicates,
	visibility,
	type PayloadType
} from '$lib/models';
import { parentTypesByType } from '$lib/relations';
import { containerSummary } from '$lib/server/mcp/contracts/containers';
import { contentSectionTypes } from '$lib/server/mcp/contracts/creation';

export const addSectionToolName = 'add_section';

// Sections that show data related to their parent instead of content of
// their own, and the parents the web application offers them for.
export const dataViewSectionParentTypes = parentTypesByType(
	[
		payloadTypes.enum.administrative_area_basic_data,
		payloadTypes.enum.demographic_data,
		payloadTypes.enum.effect_collection,
		payloadTypes.enum.goal_collection,
		payloadTypes.enum.indicator_collection,
		payloadTypes.enum.indicator_list_figures,
		payloadTypes.enum.map,
		payloadTypes.enum.measure_collection,
		payloadTypes.enum.objective_collection,
		payloadTypes.enum.program_collection,
		payloadTypes.enum.progress,
		payloadTypes.enum.resource_collection,
		payloadTypes.enum.resource_data_collection,
		payloadTypes.enum.summary,
		payloadTypes.enum.task_collection
	],
	predicates.enum['is-section-of']
);

export type McpDataViewSectionType = keyof typeof dataViewSectionParentTypes;

// Sections with content of their own have their own tools.
const otherSectionTools = new Map<string, string>([
	...contentSectionTypes.map((type) => [type, 'create_container'] as const),
	[payloadTypes.enum.custom_collection, 'add_custom_collection_section']
]);

export const mcpDataViewSectionTypes = z.enum(
	Object.keys(dataViewSectionParentTypes) as [McpDataViewSectionType, ...McpDataViewSectionType[]],
	{
		error: ({ input }) => {
			const tool = typeof input === 'string' ? otherSectionTools.get(input) : undefined;
			return tool ? `Add ${input} sections with ${tool}.` : undefined;
		}
	}
);

export function isMcpDataViewSectionType(type: PayloadType): type is McpDataViewSectionType {
	return type in dataViewSectionParentTypes;
}

// The resource data a collection shows, as the web application offers it.
const sectionResourceDataTypes = resourceDataTypes.extract([
	'resource_data_type.actual_resource_allocation',
	'resource_data_type.planned_resource_allocation',
	'resource_data_type.budget'
]);

// The settings that add_section and update_section share.
const sectionSettings = {
	color: backgroundColor
		.optional()
		.describe('Background color of the section; not available for effect_collection.'),
	measurement: progressMeasurement
		.optional()
		.describe(
			'For progress: manual lets people set the progress of the parent by hand (the default); subordinateObjects computes it from the status of the containers of objectType that are part of the parent.'
		),
	objectType: progressObjectType
		.optional()
		.describe(
			'For progress with measurement subordinateObjects: the type of the containers it counts. Defaults to task.'
		),
	visibility: visibility
		.exclude([visibility.enum.public])
		.optional()
		.describe(
			'Who can see the section: its creator, the members of its team or the organization (the default). Only a person can make it public, in the web application.'
		)
};

type SectionSettings = {
	[Key in keyof typeof sectionSettings]?: z.infer<(typeof sectionSettings)[Key]>;
};

// Why the settings do not fit a section of the type, if they do not.
export function sectionSettingsIssue(
	type: PayloadType,
	{ color, measurement, objectType }: SectionSettings
) {
	if (
		type !== payloadTypes.enum.progress &&
		(measurement !== undefined || objectType !== undefined)
	) {
		return {
			message: 'measurement and objectType apply only to a progress section.',
			path: measurement !== undefined ? 'measurement' : 'objectType'
		};
	}
	if (type === payloadTypes.enum.effect_collection && color !== undefined) {
		return { message: 'An effect_collection has no background color.', path: 'color' };
	}
	return undefined;
}

export const addSectionInput = z
	.strictObject({
		...sectionSettings,
		parentGuid: z.uuid().describe('Container whose sections the new section is appended to.'),
		resourceDataType: sectionResourceDataTypes
			.optional()
			.describe(
				'Required for resource_data_collection: the actual or planned resource allocation of a measure or a simple measure, or the budget of a goal.'
			),
		type: mcpDataViewSectionTypes.describe('Type of the section.')
	})
	.superRefine((input, context) => {
		const issue = sectionSettingsIssue(input.type, input);
		if (issue) {
			context.addIssue({ code: 'custom', message: issue.message, path: [issue.path] });
		}
		if (
			(input.type === payloadTypes.enum.resource_data_collection) !==
			(input.resourceDataType !== undefined)
		) {
			context.addIssue({
				code: 'custom',
				message: 'resourceDataType is required for a resource_data_collection, and only for it.',
				path: ['resourceDataType']
			});
		}
	});

export type AddSectionInput = z.infer<typeof addSectionInput>;

export const updateSectionToolName = 'update_section';

export const updateSectionInput = z
	.strictObject({
		...sectionSettings,
		expectedRevision: z
			.number()
			.int()
			.positive()
			.describe(
				'Revision from the latest add_section, update_section or get_container response; the update fails if the section changed since.'
			),
		guid: z.uuid().describe('GUID of the section to change.')
	})
	.refine(
		(input) =>
			Object.keys(sectionSettings).some(
				(key) => input[key as keyof typeof sectionSettings] !== undefined
			),
		'Change at least one setting.'
	);

export type UpdateSectionInput = z.infer<typeof updateSectionInput>;

export const sectionOutput = containerSummary.extend({
	revision: z.number().int().positive().describe('Pass as expectedRevision to update_section.')
});

export type SectionOutput = z.infer<typeof sectionOutput>;

export const reorderSectionsToolName = 'reorder_sections';

export const reorderSectionsInput = z
	.strictObject({
		parentGuid: z.uuid().describe('Container whose sections are reordered.'),
		sectionGuids: z
			.array(z.uuid())
			.min(1)
			.describe(
				'Every section of the container that you can see, each once, in the order they should appear.'
			)
	})
	.refine((input) => new Set(input.sectionGuids).size === input.sectionGuids.length, {
		message: 'List each section once.',
		path: ['sectionGuids']
	});

export type ReorderSectionsInput = z.infer<typeof reorderSectionsInput>;

export const reorderSectionsOutput = z.strictObject({
	changed: z.boolean().describe('False if the sections were in this order already.'),
	sections: z.array(containerSummary).describe('The sections you can see, in their new order.')
});

export type ReorderSectionsOutput = z.infer<typeof reorderSectionsOutput>;
