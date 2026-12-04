import type { Component } from 'svelte';
import type { SvelteHTMLElements } from 'svelte/elements';
import BookOpen from '~icons/flowbite/book-open-outline';
import Cash from '~icons/flowbite/cash-outline';
import Code from '~icons/flowbite/file-code-solid';
import ExclamationCircle from '~icons/flowbite/exclamation-circle-solid';
import File from '~icons/flowbite/file-solid';
import Star from '~icons/flowbite/star-solid';
import BasicData from '~icons/knotdots/basic-data';
import Chapter from '~icons/knotdots/chapter';
import ChartBar from '~icons/knotdots/chart-bar';
import ChartMixed from '~icons/knotdots/chart-mixed';
import Clipboard from '~icons/knotdots/clipboard-simple';
import ClipboardCheck from '~icons/knotdots/clipboard-check';
import Collection from '~icons/knotdots/collection';
import Gavel from '~icons/knotdots/gavel';
import Goal from '~icons/knotdots/goal';
import Grid from '~icons/knotdots/grid';
import Image from '~icons/knotdots/placeholder-image';
import InlineHelp from '~icons/knotdots/inline-help';
import MapIcon from '~icons/knotdots/map';
import Objective from '~icons/knotdots/objective';
import Program from '~icons/knotdots/program';
import Progress from '~icons/knotdots/progress';
import Quote from '~icons/knotdots/quote';
import Summary from '~icons/knotdots/summary';
import Teaser from '~icons/knotdots/teaser';
import Text from '~icons/knotdots/text';
import TwoCol from '~icons/knotdots/two-column';
import Video from '~icons/knotdots/video';
import type { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	type Container,
	isContainerWithProgress,
	isContainerWithSummary,
	isEventContainer,
	isGoalContainer,
	isHelpContainer,
	isMeasureContainer,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	isPageContainer,
	isPostContainer,
	isProgramContainer,
	isReportContainer,
	isSimpleMeasureContainer,
	isTaskContainer,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	type PayloadType,
	payloadTypes,
	predicates,
	resourceDataTypes,
	type TemplatePayload,
	textType
} from '$lib/models';
import { hasSection } from '$lib/relations';
import { workspaceChoiceOf, type WorkspaceModuleKey } from '$lib/workspaces';

type FeatureDecisions = ReturnType<typeof createFeatureDecisions>;

export type SectionGroupKey =
	WorkspaceModuleKey | 'text_layout' | 'media' | 'geo' | 'existing_objects';

/** The groups of the add-section menu in display order, with the payload types each offers. */
export const sectionGroups: ReadonlyArray<{ key: SectionGroupKey; types: readonly PayloadType[] }> =
	[
		{
			key: 'goal_setting',
			types: [
				payloadTypes.enum.program_collection,
				payloadTypes.enum.goal,
				payloadTypes.enum.goal_collection
			]
		},
		{
			key: 'implementation_planning',
			types: [
				payloadTypes.enum.measure,
				payloadTypes.enum.simple_measure,
				payloadTypes.enum.measure_collection,
				payloadTypes.enum.task_collection,
				payloadTypes.enum.progress
			]
		},
		{
			key: 'impact_measurement',
			types: [
				payloadTypes.enum.indicator_collection,
				payloadTypes.enum.objective_collection,
				payloadTypes.enum.effect_collection
			]
		},
		{
			key: 'resource_planning',
			types: [payloadTypes.enum.resource_collection, payloadTypes.enum.resource_data_collection]
		},
		{ key: 'knowledge_transfer', types: [payloadTypes.enum.knowledge] },
		{ key: 'rules', types: [payloadTypes.enum.rule] },
		{
			key: 'text_layout',
			types: [
				payloadTypes.enum.text,
				payloadTypes.enum.html,
				payloadTypes.enum.summary,
				payloadTypes.enum.chapter,
				payloadTypes.enum.col_content,
				payloadTypes.enum.teaser,
				payloadTypes.enum.teaser_highlight,
				payloadTypes.enum.info_box,
				payloadTypes.enum.quote
			]
		},
		{
			key: 'media',
			types: [
				payloadTypes.enum.image,
				payloadTypes.enum.file_collection,
				payloadTypes.enum.ignite_video
			]
		},
		{
			key: 'geo',
			types: [
				payloadTypes.enum.administrative_area_basic_data,
				payloadTypes.enum.demographic_data,
				payloadTypes.enum.map
			]
		},
		{
			key: 'existing_objects',
			types: [
				payloadTypes.enum.custom_collection,
				payloadTypes.enum.indicator_dashboard,
				payloadTypes.enum.teaser_collection
			]
		}
	];

/** An entry of the add-section menu: a payload type, for some types in one of several variants. */
export interface SectionEntry {
	group: SectionGroupKey;
	icon: Component<SvelteHTMLElements['svg']>;
	/** The translation key of its label, which no other entry has. */
	label: string;
	/** For a variant, the properties that set the payload of its sections apart. */
	payload?: Partial<AnyPayload>;
	type: PayloadType;
}

/** What is chosen in the add-section menu: an object of a type, or a copy of a template. */
export type SectionChoice =
	| { kind: 'type'; payload?: Partial<AnyPayload>; type: PayloadType }
	| { kind: 'template'; template: Container<TemplatePayload> };

interface SectionEntryDefinition extends Omit<SectionEntry, 'group'> {
	/** A parent has at most one section of this entry. */
	once?: boolean;
	/** Whether the parent may have a section of this entry, if it does not have one yet. */
	when?: (
		parent: Container<AnyPayload>,
		features: FeatureDecisions,
		organization: Container<OrganizationPayload>
	) => boolean;
}

const isOrganizationOrUnit = (
	parent: Container<AnyPayload>
): parent is Container<OrganizationPayload | OrganizationalUnitPayload> =>
	isOrganizationContainer(parent) || isOrganizationalUnitContainer(parent);

const isMeasureOrSimpleMeasure = (parent: Container<AnyPayload>) =>
	isMeasureContainer(parent) || isSimpleMeasureContainer(parent);

const isPartOfMeasure = (parent: Container<AnyPayload>) =>
	parent.relation.some(({ predicate }) => predicate == predicates.enum['is-part-of-measure']);

/** The chapter types whose objects become part of a program; texts remain sections only. */
const programPartTypes: readonly PayloadType[] = [
	payloadTypes.enum.goal,
	payloadTypes.enum.knowledge,
	payloadTypes.enum.measure,
	payloadTypes.enum.rule,
	payloadTypes.enum.simple_measure
];

/**
 * Whether an object of the type, added as a section to the parent, becomes part of it: only
 * a program has parts, and only of the chapter types it is set up with.
 */
export function becomesPartOfProgram(parent: Container<AnyPayload>, type: PayloadType) {
	return (
		isProgramContainer(parent) &&
		programPartTypes.includes(type) &&
		(parent.payload.chapterType as readonly PayloadType[]).includes(type)
	);
}

/** The entries of the add-section menu and when each of them is offered. */
export const sectionEntries: readonly SectionEntryDefinition[] = [
	{ icon: Text, label: 'text', type: payloadTypes.enum.text },
	{
		icon: InlineHelp,
		label: 'inline_help',
		payload: { textType: textType.enum.inline_help },
		type: payloadTypes.enum.text
	},
	{ icon: Code, label: 'html', type: payloadTypes.enum.html },
	{
		icon: Summary,
		label: 'summary',
		once: true,
		type: payloadTypes.enum.summary,
		when: isContainerWithSummary
	},
	{
		icon: Chapter,
		label: 'chapter',
		type: payloadTypes.enum.chapter,
		when: (parent) => isReportContainer(parent) || isProgramContainer(parent)
	},
	{ icon: TwoCol, label: 'col_content', type: payloadTypes.enum.col_content },
	{ icon: Teaser, label: 'teaser', type: payloadTypes.enum.teaser },
	{ icon: Star, label: 'teaser_highlight', type: payloadTypes.enum.teaser_highlight },
	{ icon: ExclamationCircle, label: 'info_box', type: payloadTypes.enum.info_box },
	{ icon: Quote, label: 'quote', type: payloadTypes.enum.quote },
	{ icon: Image, label: 'image', type: payloadTypes.enum.image },
	{ icon: File, label: 'files', type: payloadTypes.enum.file_collection },
	{
		icon: Video,
		label: 'ignite_video',
		type: payloadTypes.enum.ignite_video,
		when: (parent) => isHelpContainer(parent) || isEventContainer(parent) || isPostContainer(parent)
	},
	{
		icon: BasicData,
		label: 'administrative_area.basic_data',
		once: true,
		type: payloadTypes.enum.administrative_area_basic_data,
		when: isOrganizationOrUnit
	},
	{
		icon: BasicData,
		label: 'demographic_data',
		once: true,
		type: payloadTypes.enum.demographic_data,
		when: (parent) => isOrganizationalUnitContainer(parent) && Boolean(parent.payload.geometry)
	},
	{
		icon: MapIcon,
		label: 'administrative_area.boundary',
		once: true,
		type: payloadTypes.enum.map,
		when: isOrganizationOrUnit
	},
	{
		icon: Grid,
		label: 'custom_collection.settings.embed_objects',
		type: payloadTypes.enum.custom_collection
	},
	{
		icon: ChartMixed,
		label: 'indicator_dashboard',
		type: payloadTypes.enum.indicator_dashboard,
		when: (_, features) => features.useIndicatorDashboard()
	},
	{
		icon: Collection,
		label: 'teasers',
		type: payloadTypes.enum.teaser_collection,
		when: (parent) => isOrganizationOrUnit(parent) || isPageContainer(parent)
	},
	{
		icon: Program,
		label: 'programs',
		once: true,
		type: payloadTypes.enum.program_collection,
		when: isOrganizationOrUnit
	},
	{
		icon: Goal,
		label: 'goal',
		type: payloadTypes.enum.goal,
		when: (parent) => becomesPartOfProgram(parent, payloadTypes.enum.goal)
	},
	{
		icon: Goal,
		label: 'goals',
		once: true,
		type: payloadTypes.enum.goal_collection,
		when: isMeasureOrSimpleMeasure
	},
	{
		icon: Clipboard,
		label: 'measure',
		type: payloadTypes.enum.measure,
		when: (parent) => becomesPartOfProgram(parent, payloadTypes.enum.measure)
	},
	{
		icon: Clipboard,
		label: 'simple_measure',
		type: payloadTypes.enum.simple_measure,
		when: (parent) => becomesPartOfProgram(parent, payloadTypes.enum.simple_measure)
	},
	{
		icon: Clipboard,
		label: 'measures',
		once: true,
		type: payloadTypes.enum.measure_collection,
		when: (parent) => isOrganizationOrUnit(parent) || isMeasureContainer(parent)
	},
	{
		icon: ClipboardCheck,
		label: 'tasks',
		once: true,
		type: payloadTypes.enum.task_collection,
		when: (parent) =>
			isGoalContainer(parent) || isMeasureContainer(parent) || isTaskContainer(parent)
	},
	{
		icon: Progress,
		label: 'progress',
		once: true,
		type: payloadTypes.enum.progress,
		when: (parent) => isContainerWithProgress(parent) && !isSimpleMeasureContainer(parent)
	},
	{
		icon: ChartMixed,
		label: 'indicators',
		once: true,
		type: payloadTypes.enum.indicator_collection,
		when: (parent, _features, organization) =>
			isOrganizationOrUnit(parent) && workspaceChoiceOf(parent, organization).includes('indicators')
	},
	{
		icon: Objective,
		label: 'objectives',
		once: true,
		type: payloadTypes.enum.objective_collection,
		when: (parent) => isGoalContainer(parent) && !isPartOfMeasure(parent)
	},
	{
		icon: ChartBar,
		label: 'effect',
		once: true,
		type: payloadTypes.enum.effect_collection,
		when: (parent) =>
			isMeasureOrSimpleMeasure(parent) || (isGoalContainer(parent) && isPartOfMeasure(parent))
	},
	{
		icon: Cash,
		label: 'resources',
		once: true,
		type: payloadTypes.enum.resource_collection,
		when: (parent, features) => !features.useResourcePlanning() && isMeasureOrSimpleMeasure(parent)
	},
	{
		icon: Cash,
		label: 'resource_data_type.actual_resource_allocation',
		once: true,
		payload: {
			resourceDataType: resourceDataTypes.enum['resource_data_type.actual_resource_allocation']
		},
		type: payloadTypes.enum.resource_data_collection,
		when: (parent, features) => features.useResourcePlanning() && isMeasureOrSimpleMeasure(parent)
	},
	{
		icon: Cash,
		label: 'resource_data_type.planned_resource_allocation',
		once: true,
		payload: {
			resourceDataType: resourceDataTypes.enum['resource_data_type.planned_resource_allocation']
		},
		type: payloadTypes.enum.resource_data_collection,
		when: (parent, features) => features.useResourcePlanning() && isMeasureOrSimpleMeasure(parent)
	},
	{
		icon: Cash,
		label: 'resource_data_type.budget',
		once: true,
		payload: { resourceDataType: resourceDataTypes.enum['resource_data_type.budget'] },
		type: payloadTypes.enum.resource_data_collection,
		when: (parent, features) => features.useResourcePlanning() && isGoalContainer(parent)
	},
	{
		icon: BookOpen,
		label: 'knowledge',
		type: payloadTypes.enum.knowledge,
		when: (parent) => becomesPartOfProgram(parent, payloadTypes.enum.knowledge)
	},
	{
		icon: Gavel,
		label: 'rule',
		type: payloadTypes.enum.rule,
		when: (parent) => becomesPartOfProgram(parent, payloadTypes.enum.rule)
	}
];

/** Whether the section is one of the entry: of its type and, for a variant, with its payload. */
function isSectionOf(entry: SectionEntryDefinition, section: Container<AnyPayload>) {
	return (
		section.payload.type === entry.type &&
		Object.entries(entry.payload ?? {}).every(
			([key, value]) => (section.payload as Record<string, unknown>)[key] === value
		)
	);
}

/**
 * The entries of the add-section menu that may be added to the parent, in menu order. An
 * organizational unit may follow the workspace choice of the given organization.
 */
export function offeredSections(
	parent: Container<AnyPayload>,
	relatedContainers: Container<AnyPayload>[],
	features: FeatureDecisions,
	organization: Container<OrganizationPayload>
): SectionEntry[] {
	const sections = hasSection(parent, relatedContainers);
	return sectionGroups.flatMap(({ key, types }) =>
		sectionEntries
			.filter(
				(entry) =>
					types.includes(entry.type) &&
					(entry.when?.(parent, features, organization) ?? true) &&
					!(entry.once && sections.some((section) => isSectionOf(entry, section)))
			)
			.map(({ icon, label, payload, type }) => ({ group: key, icon, label, payload, type }))
	);
}
