import type { RouteId } from '$app/types';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import 'zod/compile';

const sdgValues = [
	'sdg.01',
	'sdg.02',
	'sdg.03',
	'sdg.04',
	'sdg.05',
	'sdg.06',
	'sdg.07',
	'sdg.08',
	'sdg.09',
	'sdg.10',
	'sdg.11',
	'sdg.12',
	'sdg.13',
	'sdg.14',
	'sdg.15',
	'sdg.16',
	'sdg.17'
] as const;

export const sustainableDevelopmentGoals = z.enum(sdgValues);

const payloadTypeValues = [
	'actual_data',
	'administrative_area_basic_data',
	'binary_indicator',
	'category',
	'chapter',
	'col_content',
	'custom_collection',
	'demographic_data',
	'effect',
	'effect_collection',
	'event',
	'file_collection',
	'goal',
	'goal_collection',
	'help',
	'html',
	'ignite_video',
	'image',
	'indicator',
	'indicator_card',
	'indicator_collection',
	'indicator_dashboard',
	'indicator_list',
	'indicator_list_figures',
	'info_box',
	'knowledge',
	'map',
	'measure',
	'measure_collection',
	'objective',
	'objective_collection',
	'organization',
	'organizational_unit',
	'page',
	'post',
	'program',
	'program_collection',
	'progress',
	'quote',
	'relation_collection',
	'report',
	'resource',
	'resource_collection',
	'resource_v2', // New payload type for resources with temporary v2 suffix
	'resource_data',
	'resource_data_collection',
	'rule',
	'simple_measure',
	'summary',
	'task',
	'task_collection',
	'term',
	'teaser',
	'teaser_collection',
	'teaser_highlight',
	'text'
] as const;

export const payloadTypes = z.enum(payloadTypeValues);

export type PayloadType = z.infer<typeof payloadTypes>;

export function isPayloadType(value: unknown): value is PayloadType {
	return payloadTypeValues.includes(value as PayloadType);
}

// The types a search returns unless a guid or type filter asks for others.
// Sections, actual data and the like are indexed, but only reachable through
// the containers they belong to.
export const searchablePayloadTypes = [
	'binary_indicator',
	'effect',
	'event',
	'goal',
	'help',
	'indicator',
	'indicator_card',
	'indicator_list',
	'knowledge',
	'measure',
	'objective',
	'organization',
	'organizational_unit',
	'page',
	'post',
	'program',
	'report',
	'resource',
	'resource_data',
	'resource_v2',
	'rule',
	'simple_measure',
	'task'
] as const satisfies readonly PayloadType[];

export const hiddenPayloadTypes = payloadTypeValues.filter(
	(type) => !(searchablePayloadTypes as readonly PayloadType[]).includes(type)
);

const helpSlugValues = [
	'all-catalog',
	'all-level',
	'all-table',
	'binary-indicator-view',
	'categories',
	'category-view',
	'effect-view',
	'goal-view',
	'goals-catalog',
	'goals-level',
	'goals-status',
	'goals-table',
	'guides-catalog',
	'guides-table',
	'help-catalog',
	'help-view',
	'import',
	'indicator-card-view',
	'indicator-catalog',
	'indicator-list-view',
	'indicator-view',
	'indicators',
	'indicators-table',
	'iooi',
	'knowledge-catalog',
	'knowledge-level',
	'knowledge-table',
	'knowledge-view',
	'measure-view',
	'measures-catalog',
	'measures-monitoring',
	'measures-status',
	'measures-table',
	'measures-templates',
	'members',
	'objective-view',
	'organization-view',
	'organizational-unit-view',
	'pages-catalog',
	'page-view',
	'profile',
	'program-view',
	'programs-catalog',
	'programs-level',
	'programs-status',
	'programs-table',
	'relations',
	'report-view',
	'reports-catalog',
	'resource-data-view',
	'resource-v2-view',
	'resource-view',
	'resources-catalog',
	'resources-table',
	'rule-view',
	'rules-catalog',
	'rules-status',
	'rules-table',
	'set-of-rules-catalog',
	'set-of-rules-status',
	'set-of-rules-table',
	'simple-measure-view',
	'strategies-catalog',
	'strategies-level',
	'strategies-status',
	'strategies-table',
	'task-view',
	'tasks-catalog',
	'tasks-status',
	'tasks-table',
	'teaser-view',
	'templates-catalog',
	'term-view',
	'text-view',
	'user-management'
] as const;

export const helpSlug = z.enum(helpSlugValues);

export type HelpSlug = z.infer<typeof helpSlug>;

export function isHelpSlug(value: unknown): value is HelpSlug {
	return helpSlug.safeParse(value).success;
}

const detailViewHelpSlugByPayloadType = {
	[payloadTypes.enum.binary_indicator]: helpSlug.enum['binary-indicator-view'],
	[payloadTypes.enum.category]: helpSlug.enum['category-view'],
	[payloadTypes.enum.effect]: helpSlug.enum['effect-view'],
	[payloadTypes.enum.goal]: helpSlug.enum['goal-view'],
	[payloadTypes.enum.help]: helpSlug.enum['help-view'],
	[payloadTypes.enum.indicator]: helpSlug.enum['indicator-view'],
	[payloadTypes.enum.indicator_card]: helpSlug.enum['indicator-card-view'],
	[payloadTypes.enum.indicator_list]: helpSlug.enum['indicator-list-view'],
	[payloadTypes.enum.knowledge]: helpSlug.enum['knowledge-view'],
	[payloadTypes.enum.measure]: helpSlug.enum['measure-view'],
	[payloadTypes.enum.objective]: helpSlug.enum['objective-view'],
	[payloadTypes.enum.organization]: helpSlug.enum['organization-view'],
	[payloadTypes.enum.organizational_unit]: helpSlug.enum['organizational-unit-view'],
	[payloadTypes.enum.page]: helpSlug.enum['page-view'],
	[payloadTypes.enum.program]: helpSlug.enum['program-view'],
	[payloadTypes.enum.report]: helpSlug.enum['report-view'],
	[payloadTypes.enum.resource]: helpSlug.enum['resource-view'],
	[payloadTypes.enum.resource_data]: helpSlug.enum['resource-data-view'],
	[payloadTypes.enum.resource_v2]: helpSlug.enum['resource-v2-view'],
	[payloadTypes.enum.rule]: helpSlug.enum['rule-view'],
	[payloadTypes.enum.simple_measure]: helpSlug.enum['simple-measure-view'],
	[payloadTypes.enum.task]: helpSlug.enum['task-view'],
	[payloadTypes.enum.teaser]: helpSlug.enum['teaser-view'],
	[payloadTypes.enum.term]: helpSlug.enum['term-view'],
	[payloadTypes.enum.text]: helpSlug.enum['text-view']
} as const satisfies Partial<Record<PayloadType, HelpSlug>>;

export function helpSlugForDetailView(payloadType: PayloadType): HelpSlug | undefined {
	return detailViewHelpSlugByPayloadType[
		payloadType as keyof typeof detailViewHelpSlugByPayloadType
	];
}

const categoryObjectTypeValues = [
	payloadTypes.enum.effect,
	payloadTypes.enum.event,
	payloadTypes.enum.goal,
	payloadTypes.enum.help,
	payloadTypes.enum.indicator,
	payloadTypes.enum.knowledge,
	payloadTypes.enum.measure,
	payloadTypes.enum.objective,
	payloadTypes.enum.organizational_unit,
	payloadTypes.enum.post,
	payloadTypes.enum.program,
	payloadTypes.enum.report,
	payloadTypes.enum.rule,
	payloadTypes.enum.simple_measure,
	payloadTypes.enum.task
] as const;

export const categoryObjectTypes = z.enum(categoryObjectTypeValues);

const chapterTypeValues = [
	payloadTypes.enum.goal,
	payloadTypes.enum.knowledge,
	payloadTypes.enum.measure,
	payloadTypes.enum.rule,
	payloadTypes.enum.simple_measure,
	payloadTypes.enum.text
];

export const chapterTypes = z.enum(chapterTypeValues);

const levelValues = [
	'level.global',
	'level.multi_lateral',
	'level.national',
	'level.state',
	'level.regional',
	'level.local'
] as const;

export const levels = z.enum(levelValues);

export type Level = z.infer<typeof levels>;

const listTypeValues = ['carousel', 'wall', 'list', 'accordion'] as const;

export const listTypes = z.enum(listTypeValues);

const teaserColSizeValues = ['0-100', '33-66', '50-50', '66-33', '100-0'] as const;

export const teaserColSizes = z.enum(teaserColSizeValues);

export type TeaserColSize = z.infer<typeof teaserColSizes>;

export const teaserColSizeToNumber: Record<TeaserColSize, number> = {
	'0-100': 0,
	'33-66': 33,
	'50-50': 50,
	'66-33': 66,
	'100-0': 100
};

export const teaserNumberToColSize: Record<number, TeaserColSize> = {
	0: '0-100',
	33: '33-66',
	50: '50-50',
	66: '66-33',
	100: '100-0'
};

const linkStyleValues = ['default', 'external', 'button'] as const;

export const linkStyles = z.enum(linkStyleValues);

const cardStyleValues = ['default', 'highlight'] as const;

export const cardStyles = z.enum(cardStyleValues);

const textTypeValues = ['default', 'inline_help'] as const;

export const textType = z.enum(textTypeValues);

const predicateValues = [
	'contributes-to',
	'is-admin-of',
	'is-adopted-by',
	'is-affected-by',
	'is-collaborator-of',
	'is-concrete-target-of',
	'is-consistent-with',
	'is-copy-of',
	'is-creator-of',
	'is-duplicate-of',
	'is-equivalent-to',
	'implies',
	'is-head-of',
	'is-included-in',
	'is-inconsistent-with',
	'is-individual-profile-of',
	'is-measured-by',
	'is-member-of',
	'is-objective-for',
	'is-part-of',
	'is-part-of-category',
	'is-part-of-measure',
	'is-part-of-program',
	'is-prerequisite-for',
	'is-provided-by',
	'is-section-of',
	'is-sub-target-of',
	'is-superordinate-of'
] as const;

export const predicates = z.enum(predicateValues);

export type Predicate = z.infer<typeof predicates>;

const backgroundColorValues = [
	'color.white',
	'color.blue',
	'color.gray',
	'color.red',
	'color.orange',
	'color.yellow'
] as const;

export const backgroundColor = z.enum(backgroundColorValues);

export type BackgroundColor = z.infer<typeof backgroundColor>;

const statusValues = [
	'status.idea',
	'status.in_planning',
	'status.in_implementation',
	'status.in_operation',
	'status.done',
	'status.rejected'
] as const;

export const status = z.enum(statusValues);

export type Status = z.infer<typeof status>;

const programTypeValues = [
	'program_type.misc',
	'program_type.strategy',
	'program_type.mobility',
	'program_type.sustainability',
	'program_type.smart_city',
	'program_type.isek',
	'program_type.report',
	'program_type.set_of_rules',
	'program_type.package_of_measures',
	'program_type.funding_program',
	'program_type.guide',
	'program_type.publication',
	'program_type.agenda'
] as const;

export const programTypes = z.enum(programTypeValues);

export type ProgramType = z.infer<typeof programTypes>;

const measureTypeValues = [
	'measure_type.activity',
	'measure_type.module',
	'measure_type.partial_measure',
	'measure_type.partial_project',
	'measure_type.project',
	'measure_type.sub_measure',
	'measure_type.sub_project'
] as const;

export const measureTypes = z.enum(measureTypeValues);

export type MeasureType = z.infer<typeof measureTypes>;

const indicatorTypeValues = [
	'indicator_type.impact',
	'indicator_type.key',
	'indicator_type.performance'
] as const;

export const indicatorTypes = z.enum(indicatorTypeValues);

const goalTypeValues = [
	'goal_type.vision',
	'goal_type.model',
	'goal_type.long_term_goal',
	'goal_type.topic_area',
	'goal_type.policy_field',
	'goal_type.strategic_goal',
	'goal_type.objective',
	'goal_type.key_result',
	'goal_type.key_performance_indicator',
	'goal_type.operational_goal',
	'goal_type.set_of_measures',
	'goal_type.profile',
	'goal_type.milestone',
	'goal_type.sprint',
	'goal_type.input',
	'goal_type.output',
	'goal_type.outcome',
	'goal_type.impact'
] as const;

export const goalType = z.enum(goalTypeValues);

export type GoalType = z.infer<typeof goalType>;

const organizationalUnitTypeValues = [
	'organizational_unit_type.administrative_area',
	'organizational_unit_type.team'
] as const;

export const organizationalUnitType = z.enum(organizationalUnitTypeValues);

const topicValues = [
	'topic.citizen_participation',
	'topic.cityscape',
	'topic.civil_protection',
	'topic.climate_change_mitigation_and_adaptation',
	'topic.construction_and_housing',
	'topic.culture',
	'topic.demographics',
	'topic.digital_municipality',
	'topic.digital_urban_planning',
	'topic.economy',
	'topic.education',
	'topic.energy',
	'topic.environment',
	'topic.health',
	'topic.labor_and_social_affairs',
	'topic.leisure',
	'topic.living',
	'topic.mobility',
	'topic.quality_of_life',
	'topic.resilience',
	'topic.security',
	'topic.social_justice',
	'topic.tourism',
	'topic.waste_and_emissions',
	'topic.water'
] as const;

export const topics = z.enum(topicValues);

export type Topic = z.infer<typeof topics>;

const policyFieldBNKValues = [
	'policy_field_bnk.climate',
	'policy_field_bnk.circular_economy',
	'policy_field_bnk.environment',
	'policy_field_bnk.spatial_development',
	'policy_field_bnk.housing',
	'policy_field_bnk.mobility',
	'policy_field_bnk.social_justice',
	'policy_field_bnk.education_and_culture',
	'policy_field_bnk.health',
	'policy_field_bnk.decent_work',
	'policy_field_bnk.global_cooperation'
] as const;

export const policyFieldBNK = z.enum(policyFieldBNKValues);

const taskCategoryValues = [
	'task_category.default',
	'task_category.program_management',
	'task_category.bugfix',
	'task_category.design',
	'task_category.function',
	'task_category.wording',
	'task_category.user_story',
	'task_category.epic'
] as const;

export const taskCategories = z.enum(taskCategoryValues);

export type TaskCategory = z.infer<typeof taskCategories>;

const organizationCategoryValues = [
	'organization_category.business',
	'organization_category.government',
	'organization_category.non_profit',
	'organization_category.political'
] as const;

export const organizationCategories = z.enum(organizationCategoryValues);

const indicatorCategoryValues = [
	'indicator_category.fgk',
	'indicator_category.kpi',
	'indicator_category.mpsc',
	'indicator_category.sdg',
	'indicator_category.sump_mobility',
	'indicator_category.urban_development',
	'indicator_category.wegweiser_kommune',
	'indicator_category.custom'
] as const;

export const indicatorCategories = z.enum(indicatorCategoryValues);

const resourceCategoryValues = [
	'resource_category.money',
	'resource_category.personnel',
	'resource_category.material'
] as const;

export const resourceCategories = z.enum(resourceCategoryValues);

export function fromCounts(options: string[], counts: Record<string, number> = {}) {
	const m = new Map<string, number>(options.map((opt) => [opt, 0]));
	for (const [key, count] of Object.entries(counts)) {
		if (m.has(key)) {
			m.set(key, count);
		}
	}
	return m;
}

const unitValues = [
	'unit.euro',
	'unit.euro_per_capita',
	'unit.euro_per_square_meter',
	'unit.kilogram_per_capita',
	'unit.kilogram_per_hectare',
	'unit.kilowatt',
	'unit.watt_per_capita',
	'unit.kilowatt_hour',
	'unit.megawatt_hour_per_year',
	'unit.meter',
	'unit.kilometer',
	'unit.n',
	'unit.percent',
	'unit.per_1000',
	'unit.per_100000',
	'unit.square_meter',
	'unit.square_meter_per_capita',
	'unit.square_kilometer_per_capita',
	'unit.cubic_meter',
	'unit.liter_per_capita_per_day',
	'unit.microgram_per_cubic_meter',
	'unit.ton',
	'unit.ton_per_capita',
	'unit.minute',
	'unit.year'
] as const;

export const units = z.enum(unitValues);

const resourceUnitValues = ['unit.euro', 'unit.piece', 'unit.personnel_hour'] as const;

export const resourceUnits = z.enum(resourceUnitValues);

export const resourceDataTypes = z.enum([
	'resource_data_type.actual_resource_allocation',
	'resource_data_type.planned_resource_allocation',
	'resource_data_type.budget',
	'resource_data_type.total_budget',
	'resource_data_type.total_budget_forecast'
] as const);

const audienceValues = [
	'audience.administration',
	'audience.citizens',
	'audience.companies',
	'audience.entire_group',
	'audience.science',
	'audience.urban_society',
	'audience.voluntary_work_associations_ngos'
] as const;

export const audience = z.enum(audienceValues);

export type Audience = z.infer<typeof audience>;

const editorialStateValues = [
	'editorial_state.draft',
	'editorial_state.requires_post_qualification',
	'editorial_state.in_post_qualification',
	'editorial_state.approved',
	'editorial_state.rejected'
] as const;

export const editorialState = z.enum(editorialStateValues);

export type EditorialState = z.infer<typeof editorialState>;

export const relation = z.object({
	object: z.uuid(),
	position: z.number().int().nonnegative(),
	predicate: z.string().max(128),
	subject: z.uuid()
});

export type Relation = z.infer<typeof relation>;

const partialRelation = z.union([
	relation.partial({ object: true }),
	relation.partial({ subject: true })
]);

export type PartialRelation = z.infer<typeof partialRelation>;

export const userRelation = z.object({
	predicate: predicates,
	subject: z.uuid()
});

export type UserRelation = z.infer<typeof userRelation>;

export const grantKinds = z.enum(['read', 'update', 'create', 'delete', 'manage-users']);

export type GrantKind = z.infer<typeof grantKinds>;

export const memberRoles = z.enum(['observer', 'collaborator', 'head', 'administrator']);

export type MemberRole = z.infer<typeof memberRoles>;

export const memberRoleAssignment = z.object({
	role: memberRoles.nullable(),
	subject: z.uuid()
});

export type MemberRoleAssignment = z.infer<typeof memberRoleAssignment>;

export const memberRolePredicates: Record<Exclude<MemberRole, 'observer'>, Predicate> = {
	administrator: predicates.enum['is-admin-of'],
	collaborator: predicates.enum['is-collaborator-of'],
	head: predicates.enum['is-head-of']
};

export function userRelationsForMemberRole(
	role: MemberRole,
	subject: string
): Array<z.infer<typeof userRelation>> {
	return [
		{ predicate: predicates.enum['is-member-of'], subject },
		...(role === memberRoles.enum.observer
			? []
			: [{ predicate: memberRolePredicates[role], subject }])
	];
}

const memberRoleRelationPredicates = new Set<Predicate>([
	...Object.values(memberRolePredicates),
	predicates.enum['is-member-of']
]);

// Replaces the member roles of the assigned subjects; a null role removes the
// subject. A container that manages itself goes back to the manager it
// inherits from once no member is left.
export function withMemberRoles<T extends Container<AnyPayload>>(
	container: T,
	assignments: MemberRoleAssignment[]
): T {
	const subjects = new Set(assignments.map(({ subject }) => subject));
	const user = [
		...container.user.filter(
			({ predicate, subject }) =>
				!subjects.has(subject) || !memberRoleRelationPredicates.has(predicate)
		),
		...assignments.flatMap(({ role, subject }) =>
			role === null ? [] : userRelationsForMemberRole(role, subject)
		)
	];
	return {
		...container,
		managed_by:
			container.managed_by[0] == container.guid &&
			user.every(({ predicate }) => predicate == predicates.enum['is-creator-of'])
				? [container.organizational_unit ?? container.organization]
				: container.managed_by,
		user
	};
}

export const grantTargets = z.enum(['self', 'subordinates']);

export type GrantTarget = z.infer<typeof grantTargets>;

// The kinds a target admits: the object itself can be read, updated and have
// its users managed; subordinate objects within it additionally support
// creating and deleting.
export const grantKindsByTarget: Record<GrantTarget, GrantKind[]> = {
	self: [grantKinds.enum.read, grantKinds.enum.update, grantKinds.enum['manage-users']],
	subordinates: grantKinds.options.slice()
};

export const grant = z.object({
	kind: grantKinds,
	object: z.uuid(),
	subject: z.uuid(),
	target: grantTargets
});

export type Grant = z.infer<typeof grant>;

export const grantSet = z.object({
	self: z.array(grantKinds),
	subordinates: z.array(grantKinds)
});

export type GrantSet = z.infer<typeof grantSet>;

// The effective grants of the request user on one container, computed at read
// time from the matrices that govern the container (see computeUserGrants).
// `sources` names the containers whose matrices govern, nearest first — the
// container itself while decoupled, then every decoupled ancestor along the
// hierarchy chains, with the area (the organizational units above with
// matrices of their own, else the organization) standing in only for chains
// without any; their rows apply side by side. `source`
// is the primary entry of `sources`. `subordinates` holds the kinds applying
// within the container and `self` those applying to it (the union of the
// sources' subordinate kinds), while `own` carries the kinds granted on the
// container's own matrix rows. `admin` marks holders of every self kind at a
// source or on one of the container's organization scopes,
// `organization_manager` holders of the manage-users kind on the organization
// object itself, `member` subjects a governing matrix grants read, and
// `scope_sourced` containers governed by nothing beyond their organizational
// unit and organization.
export const userGrants = z.object({
	admin: z.boolean(),
	scope_sourced: z.boolean(),
	member: z.boolean(),
	organization_manager: z.boolean(),
	own: z.array(grantKinds),
	self: z.array(grantKinds),
	source: z.uuid(),
	sources: z.array(z.uuid()),
	subordinates: z.array(grantKinds),
	// the nearest area whose matrix would apply again once a decoupled
	// container inherits: a unit above with a matrix of its own, else the
	// organization — present only where a chain reaches the top without any
	// decoupled ancestor
	dormant: z.uuid().optional()
});

export type UserGrants = z.infer<typeof userGrants>;

// One inherited section of a permission matrix: the governing container,
// reduced to what names it since readers of the child may not read it, with
// the subjects' effective sets materialized as rows on it. A dormant section
// (active false) shows the area that applies again once the container
// inherits.
export type InheritedMatrixSection = {
	active: boolean;
	scope: MatrixSectionScope;
	// the unit a content belongs to while the matrix of an area above governs
	// it in that unit's place: the section then carries the unit's name
	unit?: MatrixSectionScope;
	grants: Grant[];
	teams: TeamWithMembers[];
	users: User[];
};

// A matrix as the sections name it: the container reduced to what readers of
// the child may see of it.
export type MatrixSectionScope = { guid: string; title: string; type: PayloadType };

// A team as the matrices show it: the row names the team and opens its roster.
export type TeamWithMembers = {
	container: Container<OrganizationalUnitPayload>;
	members: User[];
};

export function matrixSectionScope(container: Container<AnyPayload>): MatrixSectionScope {
	return {
		guid: container.guid,
		title:
			'name' in container.payload
				? container.payload.name
				: 'title' in container.payload
					? container.payload.title
					: '',
		type: container.payload.type
	};
}

const fullSelfSet: GrantKind[] = [
	grantKinds.enum.read,
	grantKinds.enum.update,
	grantKinds.enum['manage-users']
];

// Composes the grant of one container from the subject's rows at the
// governing matrices (sources, primary first, at least one) and at the
// container's organization scopes. computeUserGrants resolves the sources and
// collects the rows; the tests share this mapping for their fixtures.
export function composeUserGrants(input: {
	scopeSourced: boolean;
	governsItself: boolean;
	organizationSelf: GrantKind[];
	organizationalUnitSelf: GrantKind[];
	sources: Array<{ guid: string; self: GrantKind[]; subordinates: GrantKind[] }>;
	dormant?: string;
}): UserGrants {
	const canonical = (kinds: Iterable<GrantKind>) =>
		grantKinds.options.filter((kind) => new Set(kinds).has(kind));

	// Holders of every self kind at a source administer everything it governs;
	// administrators of an organization scope keep that hold on its contents
	// regardless of decoupled matrices in between.
	const admin = [
		...input.sources.map(({ self }) => self),
		input.organizationSelf,
		input.organizationalUnitSelf
	].some((kinds) => fullSelfSet.every((kind) => kinds.includes(kind)));

	// The subordinate kinds of the sources apply side by side within the
	// container and, except for creating (which happens within a container,
	// never on it), to the container itself. The container's own self rows
	// count only while its own matrix governs.
	const subordinates = admin
		? grantKinds.options.slice()
		: canonical(input.sources.flatMap((source) => source.subordinates));
	const self = subordinates.filter((kind) => kind !== grantKinds.enum.create);
	const own = input.governsItself ? canonical(input.sources[0].self) : [];

	return {
		admin,
		scope_sourced: input.scopeSourced,
		// A governing matrix granting read makes the subject a member — the
		// mark members-only visibility asks for.
		member: subordinates.includes(grantKinds.enum.read) || own.includes(grantKinds.enum.read),
		organization_manager: input.organizationSelf.includes(grantKinds.enum['manage-users']),
		own,
		self,
		source: input.sources[0].guid,
		sources: input.sources.map(({ guid }) => guid),
		subordinates,
		...(input.dormant ? { dormant: input.dormant } : {})
	};
}

export const grantSetAssignment = grantSet
	.extend({ subject: z.uuid() })
	.refine(
		({ self, subordinates }) =>
			self.every((kind) => grantKindsByTarget.self.includes(kind)) &&
			subordinates.every((kind) => grantKindsByTarget.subordinates.includes(kind)),
		{ message: 'kind not available for target' }
	);

export type GrantSetAssignment = z.infer<typeof grantSetAssignment>;

// The grants stored in container_grant map the member role to kinds per
// target; they express what was GRANTED, not the effective rights on a
// specific container type (those are derived from the authorization rules).
// heads deliberately lack manage-users on the object itself: a subject
// holding every kind on both targets counts as an administrator.
const grantSetsByMemberRole: Record<MemberRole, GrantSet> = {
	observer: { self: [grantKinds.enum.read], subordinates: [grantKinds.enum.read] },
	collaborator: {
		self: [grantKinds.enum.read, grantKinds.enum.update],
		subordinates: [
			grantKinds.enum.read,
			grantKinds.enum.update,
			grantKinds.enum.create,
			grantKinds.enum.delete
		]
	},
	head: {
		self: [grantKinds.enum.read, grantKinds.enum.update],
		subordinates: grantKinds.options.slice()
	},
	administrator: {
		self: grantKindsByTarget.self.slice(),
		subordinates: grantKinds.options.slice()
	}
};

export type GrantRecords = Record<GrantTarget, Record<GrantKind, string[]>>;

function emptyKindRecord(): Record<GrantKind, string[]> {
	return { read: [], update: [], create: [], delete: [], 'manage-users': [] };
}

export function emptyGrantRecords(): GrantRecords {
	return { self: emptyKindRecord(), subordinates: emptyKindRecord() };
}

// Groups a flat grant list into per-target, per-kind guid arrays — the shape
// the session carries and the authorization rules read.
export function grantRecordsFromGrants(grants: ReadonlyArray<Grant>): GrantRecords {
	const records = emptyGrantRecords();
	for (const { kind, object, target } of grants) {
		records[target][kind].push(object);
	}
	return records;
}

export function grantRecordsForRoleOn(role: MemberRole | null, object: string): GrantRecords {
	const records = emptyGrantRecords();
	if (role === null) {
		return records;
	}
	const set = grantSetForRole(role);
	for (const kind of set.self) {
		records.self[kind].push(object);
	}
	for (const kind of set.subordinates) {
		records.subordinates[kind].push(object);
	}
	return records;
}

export function grantSetForSubjectOn(
	grants: ReadonlyArray<Grant>,
	object: string,
	subject: string
): GrantSet {
	return {
		self: grants
			.filter((g) => g.object === object && g.subject === subject && g.target === 'self')
			.map(({ kind }) => kind),
		subordinates: grants
			.filter((g) => g.object === object && g.subject === subject && g.target === 'subordinates')
			.map(({ kind }) => kind)
	};
}

export function grantSetForRole(role: MemberRole): GrantSet {
	return {
		self: [...grantSetsByMemberRole[role].self],
		subordinates: [...grantSetsByMemberRole[role].subordinates]
	};
}

function containsGrantSet(set: GrantSet, other: GrantSet) {
	return (
		other.self.every((kind) => set.self.includes(kind)) &&
		other.subordinates.every((kind) => set.subordinates.includes(kind))
	);
}

// The largest member role whose grants are contained in the set; a subject
// holding every kind on both targets counts as an administrator, an empty set
// as no membership at all. Sets matching no role read as custom and fall back
// to the largest contained role for the stored role relations.
export function memberRoleFromGrantSet(set: GrantSet): MemberRole | null {
	if (set.self.length === 0 && set.subordinates.length === 0) {
		return null;
	}
	for (const role of [
		memberRoles.enum.administrator,
		memberRoles.enum.head,
		memberRoles.enum.collaborator,
		memberRoles.enum.observer
	]) {
		if (containsGrantSet(set, grantSetsByMemberRole[role])) {
			return role;
		}
	}
	return memberRoles.enum.observer;
}

// Whether the set matches a role's grants exactly; custom sets show as
// user-defined in the matrix.
export function memberRoleMatchingGrantSet(set: GrantSet): MemberRole | null {
	for (const role of memberRoles.options) {
		const roleSet = grantSetsByMemberRole[role];
		if (
			set.self.length === roleSet.self.length &&
			set.subordinates.length === roleSet.subordinates.length &&
			containsGrantSet(set, roleSet)
		) {
			return role;
		}
	}
	return null;
}

export function memberRoleFromPredicates(relationPredicates: Predicate[]): MemberRole | null {
	if (relationPredicates.includes(predicates.enum['is-admin-of'])) {
		return memberRoles.enum.administrator;
	}
	if (relationPredicates.includes(predicates.enum['is-head-of'])) {
		return memberRoles.enum.head;
	}
	if (relationPredicates.includes(predicates.enum['is-collaborator-of'])) {
		return memberRoles.enum.collaborator;
	}
	if (relationPredicates.includes(predicates.enum['is-member-of'])) {
		return memberRoles.enum.observer;
	}
	return null;
}

export const taskPriority = z.object({
	priority: z.number().int(),
	task: z.uuid()
});

export type TaskPriority = z.infer<typeof taskPriority>;

export const visibility = z.enum(['creator', 'members', 'organization', 'public']);

export type Visibility = z.infer<typeof visibility>;

export const administrativeTypes = z.enum([
	'administrative_type.country',
	'administrative_type.federal_state',
	'administrative_type.municipality',
	'administrative_type.rural_district',
	'administrative_type.urban_district'
]);

export const benefit = z.enum(['benefit.low', 'benefit.medium', 'benefit.high']);

export const iooiTypes = z.enum(['iooi.input', 'iooi.output', 'iooi.outcome', 'iooi.impact']);

export type IooiType = z.infer<typeof iooiTypes>;

export function slugify(source: string) {
	return source
		.trim()
		.replace(/[^a-zA-Z0-9_.-]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.substring(0, 128);
}

type FirstSegmentOf<T> = T extends `/${infer Segment}/${string}`
	? Segment
	: T extends `/${infer Segment}`
		? Segment
		: never;

// The first segments of the routes of the application, apart from the
// parameter that names an organization context. The type check fails if a
// route is added or removed and this list is not adjusted.
const firstSegmentsOfRoutes: Record<Exclude<FirstSegmentOf<RouteId>, '' | '[guid=uuid]'>, true> = {
	'.well-known': true,
	container: true,
	help: true,
	'knowledge-ai': true,
	mcp: true,
	me: true,
	'rewrite-map': true,
	'spatial-feature': true,
	'task-priority': true,
	upload: true,
	user: true
};

// Whether the given segment is the first one of a route of the application.
// A pathname that starts with it addresses that route, so it cannot be the
// slug of an organization or organizational unit.
export function isFirstSegmentOfRoute(segment: string) {
	return Object.hasOwn(firstSegmentsOfRoutes, segment.toLowerCase());
}

export function deduplicate<T>(v: T[]) {
	return [...new Set(v)];
}

// The workspaces of an organization or organizational unit. The registry in
// workspaces.ts defines what they look like.
export const organizationWorkspaceKey = z.enum([
	'strategies',
	'goals',
	'federal-levels',
	'measures',
	'monitoring',
	'tasks',
	'indicators',
	'reports',
	'resources',
	'help',
	'guides',
	'knowledge',
	'set-of-rules',
	'rules',
	'pages',
	'templates',
	'categories',
	'overview',
	'users'
]);

export type OrganizationWorkspaceKey = z.infer<typeof organizationWorkspaceKey>;

// The workspaces of a program. The registry in workspaces.ts defines what
// they look like.
export const programWorkspaceKey = z.enum([
	'templates',
	'permissions',
	'level',
	'measures',
	'monitoring',
	'indicators',
	'resources'
]);

export type ProgramWorkspaceKey = z.infer<typeof programWorkspaceKey>;

// The workspaces of a measure or simple measure. The registry in
// workspaces.ts defines what they look like.
export const measureWorkspaceKey = z.enum([
	'templates',
	'permissions',
	'tasks',
	'monitoring',
	'iooi'
]);

export type MeasureWorkspaceKey = z.infer<typeof measureWorkspaceKey>;

// The workspaces of a goal. The registry in workspaces.ts defines what they
// look like.
export const goalWorkspaceKey = z.enum(['iooi']);

export type GoalWorkspaceKey = z.infer<typeof goalWorkspaceKey>;

/**
 * The workspaces that the menu of an owner offers besides the fixed ones, see
 * getVisibleWorkspaces. The schema of the owner holds its default choice. The
 * keys of workspaces that no longer exist are dropped, so that the owner can
 * still be read.
 */
function workspaceChoice(keys: readonly string[]) {
	return z
		.array(z.string())
		.transform((choice) => deduplicate(choice.filter((key) => keys.includes(key))));
}

export const payloadRegistry = z.registry<{
	description?: string;
	layout?: { detail: { headerAndPanel: string[]; onlyPanel: string[]; unused: string[] } };
}>();

export const propertyRegistry = z.registry<{
	emptyLabel?: string;
	icon?: string;
	label: string;
}>();

const propertiesConfiguration = z.partialRecord(
	payloadTypes,
	z.object({
		headerAndPanel: z.array(z.string()),
		onlyPanel: z.array(z.string()),
		unused: z.array(z.string())
	})
);

const detailViewStyle = z.object({
	color: backgroundColor.optional(),
	cover: z.url().optional(),
	coverSource: z.string().optional()
});

const sectionStyle = z.object({
	color: backgroundColor.optional()
});

const basePayload = z.object({
	aiContribution: z.number().min(0).max(1).default(0),
	aiSuggestion: z.boolean().default(false),
	category: z
		.record(z.string(), z.array(z.string().trim().min(1)).transform(deduplicate))
		.default({}),
	description: z.string().trim().optional().describe('GitHub-flavored Markdown.'),
	editorialState: editorialState.optional().register(propertyRegistry, {
		label: 'editorial_state'
	}),
	summary: z.string().trim().max(200).optional(),
	template: z.boolean().default(false),
	title: z.string().trim(),
	visibility: visibility
		.default(visibility.enum['organization'])
		.register(propertyRegistry, { label: 'visibility.label' })
});

const measureMonitoringBasePayload = z.object({
	description: z.string().trim().optional().describe('GitHub-flavored Markdown.'),
	title: z.string(),
	visibility: visibility
		.default(visibility.enum['organization'])
		.register(propertyRegistry, { label: 'visibility.label' })
});

const teaserBasePayload = z.object({
	...sectionStyle.shape,
	body: z.string().trim().describe('GitHub-flavored Markdown.').optional(),
	bodyRight: z.string().trim().describe('GitHub-flavored Markdown.').optional(),
	cardStyle: z.string().optional().register(propertyRegistry, { label: 'card_style' }),
	colSize: teaserColSizes.default('33-66'),
	description: z.string().describe('GitHub-flavored Markdown.').optional(),
	doubleWidth: z.boolean().default(false),
	image: z.url().optional().register(propertyRegistry, { label: 'image' }),
	imageAltText: z.string().optional(),
	imageAltTextRight: z.string().optional(),
	imageEnable: z.boolean().default(true),
	imageEnableRight: z.boolean().default(false),
	imageRight: z.url().optional(),
	imageSource: z.string().optional(),
	imageSourceRight: z.string().optional(),
	link: z.string().optional().register(propertyRegistry, { label: 'teaser_link_url' }),
	linkEnable: z.boolean().default(false),
	linkEnableRight: z.boolean().default(false),
	linkRight: z.string().optional(),
	linkCaption: z.string().optional().register(propertyRegistry, { label: 'teaser_link_caption' }),
	linkCaptionRight: z.string().optional(),
	style: z
		.string()
		.optional()
		.default('default')
		.register(propertyRegistry, { label: 'teaser_link_style' }),
	textEnable: z.boolean().default(false),
	textEnableRight: z.boolean().default(true),
	title: z.string().trim(),
	titleEnable: z.boolean().default(false),
	titleEnableRight: z.boolean().default(true),
	titleRight: z.string().trim().optional(),
	visibility: visibility
		.default(visibility.enum['organization'])
		.register(propertyRegistry, { label: 'visibility.label' })
});

export const actualDataPayload = z.strictObject({
	booleanValue: z.boolean().default(false),
	indicator: z.uuid(),
	source: z.string().optional(),
	title: z.string(),
	type: z.literal(payloadTypes.enum.actual_data),
	values: z.array(z.tuple([z.number().int().positive(), z.number()])).default([]),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ActualDataPayload = z.infer<typeof actualDataPayload>;

export function isActualDataContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ActualDataPayload> {
	return container.payload.type === payloadTypes.enum.actual_data;
}

const initialActualDataPayload = actualDataPayload.partial({ indicator: true, title: true });

export const administrativeAreaBasicDataPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('administrative_area.basic_data')),
	type: z.literal(payloadTypes.enum.administrative_area_basic_data),
	visibility: visibility.default(visibility.enum['organization'])
});

export type AdministrativeAreaBasicDataPayload = z.infer<typeof administrativeAreaBasicDataPayload>;

export function isAdministrativeAreaBasicDataContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<AdministrativeAreaBasicDataPayload> {
	return container.payload.type === payloadTypes.enum.administrative_area_basic_data;
}

const initialAdministrativeAreaBasicDataPayload = administrativeAreaBasicDataPayload;

export const binaryIndicatorPayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		indicatorCategory: z
			.array(indicatorCategories)
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'indicator_category' }),
		indicatorType: z
			.array(indicatorTypes)
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'indicator_type' }),
		icon: z.url().optional(),
		type: z
			.literal(payloadTypes.enum.binary_indicator)
			.register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'indicatorCategory',
					'indicatorType',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type BinaryIndicatorPayload = z.infer<typeof binaryIndicatorPayload>;

export function isBinaryIndicatorContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<BinaryIndicatorPayload> {
	return container.payload.type === payloadTypes.enum.binary_indicator;
}

const initialBinaryIndicatorPayload = binaryIndicatorPayload.partial({ title: true });

const unrefinedCategoryPayload = z
	.strictObject({
		description: z.string().trim().optional().describe('GitHub-flavored Markdown.'),
		key: z.string().trim().optional(),
		objectTypes: z
			.array(categoryObjectTypes)
			.transform(deduplicate)
			.default(categoryObjectTypes.options)
			.register(propertyRegistry, { label: 'payload_type' }),
		title: z.string().trim().min(1),
		type: z
			.literal(payloadTypes.enum.category)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['public'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: ['objectTypes', 'organization', 'organizational_unit', 'created', 'modified'],
				unused: ['visibility']
			}
		}
	});

export const categoryPayload = unrefinedCategoryPayload.superRefine((payload) => {
	if (payload.title && !payload.key) {
		payload.key = slugify(payload.title);
	}
});

export type CategoryPayload = z.infer<typeof categoryPayload>;

export function isCategoryContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<CategoryPayload> {
	return container.payload.type === payloadTypes.enum.category;
}

const initialCategoryPayload = unrefinedCategoryPayload.partial({ title: true, key: true });

const chapterPayload = z.strictObject({
	...basePayload.omit({ description: true, summary: true, template: true }).shape,
	...sectionStyle.shape,
	image: z.url().optional(),
	number: z.string(),
	type: z.literal(payloadTypes.enum.chapter)
});

export type ChapterPayload = z.infer<typeof chapterPayload>;

export function isChapterContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ChapterPayload> {
	return container.payload.type === payloadTypes.enum.chapter;
}

const initialChapterPayload = chapterPayload.partial({ number: true, title: true });

const colContentPayload = z.strictObject({
	...teaserBasePayload.shape,
	colSize: teaserColSizes.default('50-50'),
	imageEnable: z.boolean().default(true),
	imageEnableRight: z.boolean().default(true),
	linkEnable: z.boolean().default(false),
	linkEnableRight: z.boolean().default(false),
	textEnable: z.boolean().default(true),
	textEnableRight: z.boolean().default(true),
	titleEnable: z.boolean().default(true),
	titleEnableRight: z.boolean().default(true),
	type: z.literal(payloadTypes.enum.col_content)
});

export type ColContentPayload = z.infer<typeof colContentPayload>;

export function isColContentContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ColContentPayload> {
	return container.payload.type === payloadTypes.enum.col_content;
}

const initialColContentPayload = colContentPayload.partial({ title: true });

export const customCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	allowSearch: z.boolean().default(false),
	allowSort: z.boolean().default(false),
	description: z.string().trim().optional(),
	filter: z.record(z.string(), z.array(z.string()).transform(deduplicate)).default({}),
	item: z.array(z.uuid()).transform(deduplicate).default([]),
	listType: z
		.enum([listTypes.enum.wall, listTypes.enum.carousel, 'timeline'])
		.default(listTypes.enum.wall),
	newItemTemplate: z.array(z.uuid()).default([]),
	showDescription: z.boolean().default(false),
	// Only for listType timeline
	showPreview: z.boolean().default(false),
	sort: z.enum(['alpha', 'date', 'modified', 'relevance']).default('alpha'),
	terms: z.string().default(''),
	title: z.string(),
	type: z.literal(payloadTypes.enum.custom_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type CustomCollectionPayload = z.infer<typeof customCollectionPayload>;

export function isCustomCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<CustomCollectionPayload> {
	return container.payload.type === payloadTypes.enum.custom_collection;
}

const initialCustomCollectionPayload = customCollectionPayload.partial({ title: true });

export const demographicDataPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.trim()
		.default(() => unwrapFunctionStore(_)('demographic_data')),
	type: z.literal(payloadTypes.enum.demographic_data),
	visibility: visibility.default(visibility.enum['organization'])
});

export type DemographicDataPayload = z.infer<typeof demographicDataPayload>;

export function isDemographicDataContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<DemographicDataPayload> {
	return container.payload.type === payloadTypes.enum.demographic_data;
}

const initialDemographicDataPayload = demographicDataPayload.partial({
	title: true
});

export const effectPayload = z
	.strictObject({
		...measureMonitoringBasePayload.shape,
		achievedValues: z.array(z.tuple([z.number().int().positive(), z.number()])).default([]),
		booleanValue: z.boolean().optional(),
		iooiType: iooiTypes
			.default(iooiTypes.enum['iooi.output'])
			.register(propertyRegistry, { label: 'iooi_type' }),
		plannedValues: z.array(z.tuple([z.number().int().positive(), z.number()])).default([]),
		trendValue: z.enum({ 'effect.trend_value_up': 1, 'effect.trend_value_down': -1 }).optional(),
		type: z.literal(payloadTypes.enum.effect).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'iooiType',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type EffectPayload = z.infer<typeof effectPayload>;

export function isEffectContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<EffectPayload> {
	return container.payload.type === payloadTypes.enum.effect;
}

const initialEffectPayload = effectPayload.partial({ title: true });

export type InitialEffectPayload = z.infer<typeof initialEffectPayload>;

const effectCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('effects')),
	type: z.literal(payloadTypes.enum.effect_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type EffectCollectionPayload = z.infer<typeof effectCollectionPayload>;

export function isEffectCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<EffectCollectionPayload> {
	return container.payload.type === payloadTypes.enum.effect_collection;
}

const initialEffectCollectionPayload = effectCollectionPayload;

const eventPayload = z
	.strictObject({
		...basePayload.shape,
		endDate: z.iso.datetime().optional().register(propertyRegistry, { label: 'end_date' }),
		startDate: z.iso.datetime().optional().register(propertyRegistry, { label: 'start_date' }),
		type: z.literal(payloadTypes.enum.event).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'startDate',
					'endDate',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type EventPayload = z.infer<typeof eventPayload>;

export function isEventContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<EventPayload> {
	return container.payload.type === payloadTypes.enum.event;
}

const initialEventPayload = eventPayload.partial({ title: true });

const fileCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	file: z
		.array(
			z.object({
				name: z.string(),
				size: z.number().int().nonnegative(),
				type: z.string(),
				url: z.url()
			})
		)
		.default([]),
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('files')),
	type: z.literal(payloadTypes.enum.file_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type FileCollectionPayload = z.infer<typeof fileCollectionPayload>;

export function isFileCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<FileCollectionPayload> {
	return container.payload.type === payloadTypes.enum.file_collection;
}

const initialFileCollectionPayload = fileCollectionPayload;

const goalPayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		fulfillmentDate: z.iso
			.date()
			.optional()
			.register(propertyRegistry, { label: 'fulfillment_date' }),
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		goalType: goalType
			.optional()
			.register(propertyRegistry, { emptyLabel: 'goal', icon: 'goal', label: 'goal_type' }),
		hierarchyLevel: z
			.number()
			.int()
			.gte(1)
			.lte(6)
			.default(1)
			.register(propertyRegistry, { label: 'goal.hierarchy_level' }),
		progress: z.number().nonnegative().optional(),
		type: z.literal(payloadTypes.enum.goal).register(propertyRegistry, { label: 'payload_type' }),
		visibleWorkspaces: workspaceChoice(goalWorkspaceKey.options).default(
			[] satisfies GoalWorkspaceKey[]
		)
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['goalType', 'status'],
				onlyPanel: [
					'hierarchyLevel',
					'fulfillmentDate',
					'category.*',
					'measure',
					'program',
					'parent',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit'
				],
				unused: ['type']
			}
		}
	});

export type GoalPayload = z.infer<typeof goalPayload>;

export function isGoalContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<GoalPayload> {
	return container.payload.type === payloadTypes.enum.goal;
}

const initialGoalPayload = goalPayload.partial({
	goalType: true,
	title: true
});

const goalCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('goals')),
	type: z.literal(payloadTypes.enum.goal_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type GoalCollectionPayload = z.infer<typeof goalCollectionPayload>;

export function isGoalCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<GoalCollectionPayload> {
	return container.payload.type === payloadTypes.enum.goal_collection;
}

const initialGoalCollectionPayload = goalCollectionPayload;

export const helpPayload = z
	.object({
		...detailViewStyle.shape,
		body: z.string().trim().default(''),
		category: z
			.record(z.string(), z.array(z.string().trim().min(1)).transform(deduplicate))
			.default({}),
		image: z.url().optional().register(propertyRegistry, { label: 'image' }),
		slug: z
			.preprocess((v) => (Array.isArray(v) ? v.filter(isHelpSlug) : []), z.array(helpSlug))
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'help_slug.label' }),
		title: z.string().trim(),
		type: z.literal(payloadTypes.enum.help).register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['public'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'image',
					'slug',
					'category.*',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type HelpPayload = z.infer<typeof helpPayload>;

export function isHelpContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<HelpPayload> {
	return container.payload.type === payloadTypes.enum.help;
}

const initialHelpPayload = helpPayload.partial({ title: true });

const htmlPayload = z.strictObject({
	...sectionStyle.shape,
	body: z.string().trim().default(''),
	title: z.string().trim().default(''),
	type: z.literal(payloadTypes.enum.html),
	visibility: visibility.default(visibility.enum['organization'])
});

export type HtmlPayload = z.infer<typeof htmlPayload>;

export function isHtmlContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<HtmlPayload> {
	return container.payload.type === payloadTypes.enum.html;
}

const initialHtmlPayload = htmlPayload;

const igniteVideoPayload = z.strictObject({
	...sectionStyle.shape,
	iframeUrl: z
		.string()
		.trim()
		.pipe(z.url({ protocol: /^https$/, hostname: /^knotdots\.euvideocdn\.com$/ }))
		.optional(),
	title: z.string().trim(),
	type: z.literal(payloadTypes.enum.ignite_video),
	visibility: visibility.default(visibility.enum['organization'])
});

export type IgniteVideoPayload = z.infer<typeof igniteVideoPayload>;

export function isIgniteVideoContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IgniteVideoPayload> {
	return container.payload.type === payloadTypes.enum.ignite_video;
}

const initialIgniteVideoPayload = igniteVideoPayload.partial({ title: true });

const imagePayload = z.strictObject({
	...sectionStyle.shape,
	body: z.string().trim().optional(),
	image: z.url().optional(),
	imageAltText: z.string().optional(),
	imageSource: z.string().optional(),
	title: z.string().trim(),
	type: z.literal(payloadTypes.enum.image),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ImagePayload = z.infer<typeof imagePayload>;

export function isImageContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ImagePayload> {
	return container.payload.type === payloadTypes.enum.image;
}

const initialImagePayload = imagePayload.partial({ body: true, title: true });

const indicatorCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('indicators')),
	type: z.literal(payloadTypes.enum.indicator_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type IndicatorCollectionPayload = z.infer<typeof indicatorCollectionPayload>;

export function isIndicatorCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorCollectionPayload> {
	return container.payload.type === payloadTypes.enum.indicator_collection;
}

const initialIndicatorCollectionPayload = indicatorCollectionPayload;

const indicatorDashboardHeightValues = ['1/4', '2/4', '4/4'] as const;

export const indicatorDashboardHeights = z.enum(indicatorDashboardHeightValues);

// The data series a card shows: the actual values, the objective and the effects
const indicatorDashboardSeriesValues = ['actual', 'objective', 'effects'] as const;

export const indicatorDashboardSeries = z.enum(indicatorDashboardSeriesValues);

export type IndicatorDashboardSeries = z.infer<typeof indicatorDashboardSeries>;

// Keeps the series in the order of their enum, so that equal choices compare equal.
function orderSeries(series: IndicatorDashboardSeries[]) {
	return indicatorDashboardSeries.options.filter((value) => series.includes(value));
}

// A card of one indicator shows a stat, a chart or, for indicators with a scene, a picture; a card
// of a list shows a tile (stat) or a table.
const indicatorDashboardViewValues = ['stat', 'chart', 'picture', 'table'] as const;

export const indicatorDashboardViews = z.enum(indicatorDashboardViewValues);

const indicatorDashboardPictureStyleValues = ['isometric', 'line'] as const;

export const indicatorDashboardPictureStyles = z.enum(indicatorDashboardPictureStyleValues);

export type IndicatorDashboardPictureStyle = z.infer<typeof indicatorDashboardPictureStyles>;

const indicatorDashboardWidthValues = ['2/6', '3/6', '4/6', '6/6'] as const;

export const indicatorDashboardWidths = z.enum(indicatorDashboardWidthValues);

// A card of indicator dashboards: where and how the dashboard shows an indicator card or list
const indicatorDashboardItem = z.strictObject({
	// A card that fits its height grows to the bottom of its row. Alone in its row, it keeps its
	// height.
	fitHeight: z.boolean().default(false),
	height: indicatorDashboardHeights.default(indicatorDashboardHeights.enum['4/4']),
	// The indicator card or list shown
	object: z.uuid(),
	// The style of the picture. A card without one shows the isometric picture.
	pictureStyle: indicatorDashboardPictureStyles.optional(),
	// One series at least
	series: z
		.array(indicatorDashboardSeries)
		.min(1)
		.transform(orderSeries)
		.default([...indicatorDashboardSeries.options]),
	// A stat shows the icon of its indicator large beside it on cards wide enough.
	showIcon: z.boolean().default(true),
	// A list highlights its first indicator in its head, or shows it as a row like the others.
	showLead: z.boolean().default(true),
	view: indicatorDashboardViews.default(indicatorDashboardViews.enum.chart),
	width: indicatorDashboardWidths.default(indicatorDashboardWidths.enum['2/6'])
});

export type IndicatorDashboardItem = z.infer<typeof indicatorDashboardItem>;

export function indicatorDashboardItemFor(object: string): IndicatorDashboardItem {
	return indicatorDashboardItem.parse({ object });
}

function deduplicateByObject(items: IndicatorDashboardItem[]) {
	const seen = new Set<string>();
	return items.filter(({ object }) => !seen.has(object) && seen.add(object));
}

const indicatorDashboardPayload = z.strictObject({
	...sectionStyle.shape,
	item: z.array(indicatorDashboardItem).transform(deduplicateByObject).default([]),
	title: z.string(),
	type: z.literal(payloadTypes.enum.indicator_dashboard),
	visibility: visibility.default(visibility.enum['organization'])
});

export type IndicatorDashboardPayload = z.infer<typeof indicatorDashboardPayload>;

export function isIndicatorDashboardContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorDashboardPayload> {
	return container.payload.type === payloadTypes.enum.indicator_dashboard;
}

const initialIndicatorDashboardPayload = indicatorDashboardPayload.partial({ title: true });

// One indicator on a card of indicator dashboards. As an object of its own, the card can show in
// several dashboards and get settings apart from its indicator.
export const indicatorCardPayload = z
	.strictObject({
		indicator: z.uuid(),
		title: z.string().trim(),
		type: z
			.literal(payloadTypes.enum.indicator_card)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['organization'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: [],
				onlyPanel: [
					'type',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type IndicatorCardPayload = z.infer<typeof indicatorCardPayload>;

export function isIndicatorCardContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorCardPayload> {
	return container.payload.type === payloadTypes.enum.indicator_card;
}

const initialIndicatorCardPayload = indicatorCardPayload.partial({ indicator: true, title: true });

// Indicators of a topic shown together, on one card of indicator dashboards and as an object with a
// stage of its own
export const indicatorListPayload = z
	.strictObject({
		...detailViewStyle.shape,
		description: z.string().trim().optional().describe('GitHub-flavored Markdown.'),
		// A square image beside the title, a photo or a pictogram
		heroImage: z.url().optional(),
		heroImageSource: z.string().optional(),
		icon: z.url().optional(),
		// The indicators in their order, the first being the lead
		item: z.array(z.uuid()).transform(deduplicate).default([]),
		// The series shown in the object; cards choose their own.
		series: z
			.array(indicatorDashboardSeries)
			.min(1)
			.transform(orderSeries)
			.default([...indicatorDashboardSeries.options]),
		// Whether the object highlights the first indicator; cards choose their own.
		showLead: z.boolean().default(true),
		title: z.string().trim(),
		type: z
			.literal(payloadTypes.enum.indicator_list)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['organization'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: [],
				onlyPanel: [
					'type',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type IndicatorListPayload = z.infer<typeof indicatorListPayload>;

export function isIndicatorListContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorListPayload> {
	return container.payload.type === payloadTypes.enum.indicator_list;
}

const initialIndicatorListPayload = indicatorListPayload.partial({ title: true });

// Shows the indicators of its list as figures or as a table, as the list sets them up.
const indicatorListFiguresPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('indicator_list_figures')),
	type: z.literal(payloadTypes.enum.indicator_list_figures),
	visibility: visibility.default(visibility.enum['organization'])
});

export type IndicatorListFiguresPayload = z.infer<typeof indicatorListFiguresPayload>;

export function isIndicatorListFiguresContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorListFiguresPayload> {
	return container.payload.type === payloadTypes.enum.indicator_list_figures;
}

const initialIndicatorListFiguresPayload = indicatorListFiguresPayload;

// The indicators an indicator card or list shows, the lead first
export function indicatorsOf(
	container: Container<IndicatorCardPayload> | Container<IndicatorListPayload>
) {
	return isIndicatorCardContainer(container)
		? [container.payload.indicator]
		: container.payload.item;
}

export const indicatorPayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		externalReference: z.url().optional(),
		icon: z.url().optional(),
		indicatorCategory: z
			.array(indicatorCategories)
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'indicator_category' }),
		indicatorType: z
			.array(indicatorTypes)
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'indicator_type' }),
		type: z
			.literal(payloadTypes.enum.indicator)
			.register(propertyRegistry, { label: 'payload_type' }),
		unit: z.string().register(propertyRegistry, { label: 'unit' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type', 'unit'],
				onlyPanel: [
					'indicatorType',
					'indicatorCategory',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type IndicatorPayload = z.infer<typeof indicatorPayload>;

export function isIndicatorContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<IndicatorPayload> {
	return container.payload.type === payloadTypes.enum.indicator;
}

const initialIndicatorPayload = indicatorPayload.partial({
	title: true,
	unit: true
});

const infoBoxPayload = z.strictObject({
	...teaserBasePayload.shape,
	colSize: teaserColSizes.default('100-0'),
	imageEnable: z.boolean().default(false),
	imageEnableRight: z.boolean().default(false),
	linkEnable: z.boolean().default(false),
	linkEnableRight: z.boolean().default(false),
	textEnable: z.boolean().default(true),
	textEnableRight: z.boolean().default(false),
	titleEnable: z.boolean().default(true),
	titleEnableRight: z.boolean().default(false),
	type: z.literal(payloadTypes.enum.info_box)
});

export type InfoBoxPayload = z.infer<typeof infoBoxPayload>;

export function isInfoBoxContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<InfoBoxPayload> {
	return container.payload.type === payloadTypes.enum.info_box;
}

const initialInfoBoxPayload = infoBoxPayload.partial({ title: true });

export const knowledgePayload = z
	.strictObject({
		...basePayload.shape,
		type: z
			.literal(payloadTypes.enum.knowledge)
			.register(propertyRegistry, { label: 'payload_type' }),
		aiSuggestionPageReference: z.number().int().positive().optional()
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'program',
					'parent',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type KnowledgePayload = z.infer<typeof knowledgePayload>;

export function isKnowledgeContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<KnowledgePayload> {
	return container.payload.type === payloadTypes.enum.knowledge;
}

const initialKnowledgePayload = knowledgePayload.partial({ title: true });

export const mapPayload = z.strictObject({
	...sectionStyle.shape,
	geometry: z.uuid().optional(),
	title: z
		.string()
		.trim()
		.default(() => unwrapFunctionStore(_)('administrative_area.boundary')),
	type: z.literal(payloadTypes.enum.map),
	visibility: visibility.default(visibility.enum['organization'])
});

export type MapPayload = z.infer<typeof mapPayload>;

export function isMapContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<MapPayload> {
	return container.payload.type === payloadTypes.enum.map;
}

const initialMapPayload = mapPayload;

const measurePayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		annotation: z.string().trim().optional(),
		comment: z.string().trim().optional(),
		endDate: z.iso.date().optional().register(propertyRegistry, { label: 'end_date' }),
		hierarchyLevel: z
			.number()
			.int()
			.gte(1)
			.lte(6)
			.default(1)
			.register(propertyRegistry, { label: 'measure.hierarchy_level' }),
		measureType: measureTypes.optional().register(propertyRegistry, {
			emptyLabel: 'measure',
			icon: 'measure',
			label: 'measure_type'
		}),
		progress: z.number().nonnegative().optional(),
		result: z.string().trim().optional(),
		startDate: z.iso.date().optional().register(propertyRegistry, { label: 'start_date' }),
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		type: z
			.literal(payloadTypes.enum.measure)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibleWorkspaces: workspaceChoice(measureWorkspaceKey.options).default([
			'templates',
			'tasks',
			'monitoring'
		] satisfies MeasureWorkspaceKey[])
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['measureType', 'status'],
				onlyPanel: [
					'startDate',
					'endDate',
					'hierarchyLevel',
					'category.*',
					'program',
					'parent',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: ['type']
			}
		}
	});

export type MeasurePayload = z.infer<typeof measurePayload>;

export function isMeasureContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<MeasurePayload> {
	return container.payload.type === payloadTypes.enum.measure;
}

const initialMeasurePayload = measurePayload.partial({ title: true });

const measureCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('measures')),
	type: z.literal(payloadTypes.enum.measure_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type MeasureCollectionPayload = z.infer<typeof measureCollectionPayload>;

export function isMeasureCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<MeasureCollectionPayload> {
	return container.payload.type === payloadTypes.enum.measure_collection;
}

const initialMeasureCollectionPayload = measureCollectionPayload;

export const objectivePayload = z
	.strictObject({
		...basePayload.omit({ category: true, summary: true }).shape,
		iooiType: iooiTypes
			.default(iooiTypes.enum['iooi.output'])
			.register(propertyRegistry, { label: 'iooi_type' }),
		trendValue: z
			.enum({ 'objective.trend_value_up': 1, 'objective.trend_value_down': -1 })
			.optional(),
		type: z
			.literal(payloadTypes.enum.objective)
			.register(propertyRegistry, { label: 'payload_type' }),
		booleanValue: z.boolean().optional(),
		wantedValues: z.array(z.tuple([z.number().int().positive(), z.number()])).default([])
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'iooiType',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type ObjectivePayload = z.infer<typeof objectivePayload>;

export function isObjectiveContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ObjectivePayload> {
	return container.payload.type === payloadTypes.enum.objective;
}

const initialObjectivePayload = objectivePayload.partial({ title: true });

export type InitialObjectivePayload = z.infer<typeof initialObjectivePayload>;

const objectiveCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('objectives')),
	type: z.literal(payloadTypes.enum.objective_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ObjectiveCollectionPayload = z.infer<typeof objectiveCollectionPayload>;

export function isObjectiveCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ObjectiveCollectionPayload> {
	return container.payload.type === payloadTypes.enum.objective_collection;
}

const initialObjectiveCollectionPayload = objectiveCollectionPayload;

export const favorite = z.object({
	href: z.url({ protocol: /^knotdots$/ }),
	icon: z.url().optional(),
	title: z.string().trim()
});

export type Favorite = z.infer<typeof favorite>;

const organizationWorkspaceChoice = z
	.array(z.string())
	.transform((choice) => choice.map((key) => (key == 'measure-monitoring' ? 'monitoring' : key)))
	.pipe(workspaceChoice(organizationWorkspaceKey.options));

export const organizationPayload = z.strictObject({
	...detailViewStyle.shape,
	cityAndMunicipalityTypeBBSR: z.string().optional(),
	customDomain: z.hostname().optional(),
	customFavicon: z
		.object({
			url: z.url(),
			type: z.string()
		})
		.optional(),
	default: z.boolean().default(false),
	description: z.string().trim().optional(),
	favorite: z.array(favorite).default([]),
	federalState: z.string().optional(),
	geometry: z.uuid().optional(),
	image: z.url().optional(),
	imageReplacesName: z.boolean().default(false),
	name: z.string().trim(),
	officialMunicipalityKey: z.string().length(8).optional(),
	officialRegionalCode: z.string().length(12).optional(),
	organizationCategory: organizationCategories.optional(),
	platformFavorite: z.array(favorite).optional(),
	propertiesConfiguration: propertiesConfiguration.default({}),
	showPlatformFavorite: z.boolean().default(true),
	slug: z
		.string()
		.slugify()
		.refine((value) => !isFirstSegmentOfRoute(value))
		.optional(),
	type: z.literal(payloadTypes.enum.organization),
	useAnalytics: z.boolean().default(true),
	visibility: visibility.default(visibility.enum['organization']),
	// The workspaces that the menu of the organization offers besides the
	// fixed ones, see getVisibleWorkspaces. Unless it chooses otherwise, these
	// are all of them.
	visibleWorkspaces: organizationWorkspaceChoice.default([
		'strategies',
		'goals',
		'federal-levels',
		'measures',
		'monitoring',
		'tasks',
		'indicators',
		'reports',
		'resources',
		'help',
		'guides',
		'knowledge',
		'set-of-rules',
		'rules',
		'pages',
		'templates',
		'categories',
		'overview'
	] satisfies OrganizationWorkspaceKey[])
});

export type OrganizationPayload = z.infer<typeof organizationPayload>;

export function isOrganizationContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<OrganizationPayload> {
	return container.payload.type === payloadTypes.enum.organization;
}

const initialOrganizationPayload = organizationPayload.partial({ name: true });

export const organizationalUnitPayload = z.strictObject({
	...detailViewStyle.shape,
	administrativeType: z.array(administrativeTypes).default([]),
	category: z
		.record(z.string(), z.array(z.string().trim().min(1)).transform(deduplicate))
		.default({}),
	cityAndMunicipalityTypeBBSR: z.string().optional(),
	description: z.string().trim().optional(),
	favorite: z.array(favorite).default([]),
	federalState: z.string().optional(),
	geometry: z.uuid().optional(),
	image: z.url().optional(),
	imageReplacesName: z.boolean().default(false),
	level: z.number().int().positive().default(1),
	name: z.string().trim(),
	officialMunicipalityKey: z.string().length(8).optional(),
	officialRegionalCode: z.string().length(12).optional(),
	organizationalUnitType: organizationalUnitType.optional(),
	slug: z
		.string()
		.slugify()
		.refine((value) => !isFirstSegmentOfRoute(value))
		.optional(),
	type: z.literal(payloadTypes.enum.organizational_unit),
	visibility: visibility.default(visibility.enum['organization']),
	// The workspaces that the menu of the organizational unit offers besides
	// the fixed ones, see getVisibleWorkspaces. Unless it chooses for itself,
	// it follows its organization.
	visibleWorkspaces: organizationWorkspaceChoice.optional()
});

export type OrganizationalUnitPayload = z.infer<typeof organizationalUnitPayload>;

export function isOrganizationalUnitContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<OrganizationalUnitPayload> {
	return container.payload.type === payloadTypes.enum.organizational_unit;
}

// A team is an organizational unit marked as such: a permission matrix can
// grant rights to it like to a user, and the subjects listed on the team's
// own matrix hold whatever the team holds there. The team's matrix governs
// only what lies within the team unit, as with any unit.
export function isTeamContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<OrganizationalUnitPayload> {
	return (
		isOrganizationalUnitContainer(container) &&
		container.payload.organizationalUnitType ===
			organizationalUnitType.enum['organizational_unit_type.team']
	);
}

const initialOrganizationalUnitPayload = organizationalUnitPayload.partial({ name: true });

export type InitialOrganizationalUnitPayload = z.infer<typeof initialOrganizationalUnitPayload>;

const pagePayload = z
	.strictObject({
		...detailViewStyle.shape,
		body: z.string().trim().default('').describe('GitHub-flavored Markdown.'),
		showCompare: z
			.boolean()
			.default(false)
			.describe('Offers comparing the indicators on the page with those of other municipalities.'),
		showReview: z
			.boolean()
			.default(false)
			.describe('Offers reviewing the indicators on the page against the objectives of programs.'),
		template: z.boolean().default(false),
		title: z.string().trim(),
		type: z.literal(payloadTypes.enum.page).register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['organization'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: [],
				onlyPanel: [
					'type',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type PagePayload = z.infer<typeof pagePayload>;

export function isPageContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<PagePayload> {
	return container.payload.type === payloadTypes.enum.page;
}

const initialPagePayload = pagePayload.partial({ body: true, title: true });

const postPayload = z
	.strictObject({
		...basePayload.omit({ description: true, summary: true }).shape,
		body: z.string().trim().optional(),
		publicationDate: z.iso
			.datetime()
			.optional()
			.register(propertyRegistry, { label: 'publication_date' }),
		type: z.literal(payloadTypes.enum.post).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'publicationDate',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type PostPayload = z.infer<typeof postPayload>;

export function isPostContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<PostPayload> {
	return container.payload.type === payloadTypes.enum.post;
}

const initialPostPayload = postPayload.partial({ title: true });

const programPayload = z
	.strictObject({
		...basePayload.omit({
			description: true,
			summary: true
		}).shape,
		...detailViewStyle.shape,
		chapterType: z
			.array(chapterTypes)
			.transform(deduplicate)
			.default(chapterTypes.options)
			.register(propertyRegistry, { label: 'chapter_type' }),
		image: z.url().optional().register(propertyRegistry, { label: 'cover' }),
		level: levels
			.default(levels.enum['level.local'])
			.register(propertyRegistry, { label: 'level.label' }),
		pdf: z
			.array(z.tuple([z.url(), z.string()]))
			.default([])
			.register(propertyRegistry, { label: 'pdf' }),
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		programType: programTypes
			.default(programTypes.enum['program_type.misc'])
			.register(propertyRegistry, {
				emptyLabel: 'program',
				icon: 'program',
				label: 'program_type'
			}),
		type: z
			.literal(payloadTypes.enum.program)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibleWorkspaces: workspaceChoice(programWorkspaceKey.options).default([
			'templates',
			'level',
			'measures',
			'monitoring',
			'indicators',
			'resources'
		] satisfies ProgramWorkspaceKey[])
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['programType', 'status'],
				onlyPanel: [
					'image',
					'pdf',
					'chapterType',
					'level',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: ['type']
			}
		}
	});

export type ProgramPayload = z.infer<typeof programPayload>;

export function isProgramContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ProgramPayload> {
	return container.payload.type === payloadTypes.enum.program;
}

const initialProgramPayload = programPayload.partial({
	title: true
});

const programCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('programs')),
	type: z.literal(payloadTypes.enum.program_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ProgramCollectionPayload = z.infer<typeof programCollectionPayload>;

export function isProgramCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ProgramCollectionPayload> {
	return container.payload.type === payloadTypes.enum.program_collection;
}

const initialProgramCollectionPayload = programCollectionPayload;

export const progressMeasurement = z.enum(['manual', 'subordinateObjects']);

export type ProgressMeasurement = z.infer<typeof progressMeasurement>;

export const progressObjectType = z.enum([
	payloadTypes.enum.task,
	payloadTypes.enum.measure,
	payloadTypes.enum.goal
]);

export type ProgressObjectType = z.infer<typeof progressObjectType>;

const progressPayload = z.strictObject({
	...sectionStyle.shape,
	measurement: progressMeasurement.default(progressMeasurement.enum.manual),
	objectType: progressObjectType.default(payloadTypes.enum.task),
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('progress')),
	type: z.literal(payloadTypes.enum.progress),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ProgressPayload = z.infer<typeof progressPayload>;

export function isProgressContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ProgressPayload> {
	return container.payload.type === payloadTypes.enum.progress;
}

const initialProgressPayload = progressPayload;

const quotePayload = z.strictObject({
	...teaserBasePayload.shape,
	colSize: teaserColSizes.default('100-0'),
	imageEnable: z.boolean().default(false),
	imageEnableRight: z.boolean().default(false),
	linkEnable: z.boolean().default(false),
	linkEnableRight: z.boolean().default(false),
	textEnable: z.boolean().default(true),
	textEnableRight: z.boolean().default(false),
	titleEnable: z.boolean().default(true),
	titleEnableRight: z.boolean().default(false),
	type: z.literal(payloadTypes.enum.quote)
});

export type QuotePayload = z.infer<typeof quotePayload>;

export function isQuoteContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<QuotePayload> {
	return container.payload.type === payloadTypes.enum.quote;
}

const initialQuotePayload = quotePayload.partial({ title: true });

export const relationCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	item: z.array(z.uuid()).transform(deduplicate).default([]),
	listType: z.enum([listTypes.enum.carousel, listTypes.enum.wall]).default(listTypes.enum.carousel),
	payloadType: payloadTypes,
	predicate: predicates,
	title: z.string(),
	type: z.literal(payloadTypes.enum.relation_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type RelationCollectionPayload = z.infer<typeof relationCollectionPayload>;

export function isRelationCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<RelationCollectionPayload> {
	return container.payload.type === payloadTypes.enum.relation_collection;
}

const initialRelationCollectionPayload = relationCollectionPayload.partial({
	payloadType: true,
	predicate: true,
	title: true
});

const reportPayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		image: z.url().optional().register(propertyRegistry, { label: 'image' }),
		type: z.literal(payloadTypes.enum.report).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'image',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type ReportPayload = z.infer<typeof reportPayload>;

export function isReportContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ReportPayload> {
	return container.payload.type === payloadTypes.enum.report;
}

const initialReportPayload = reportPayload.partial({ title: true });

const resourcePayload = z
	.strictObject({
		...measureMonitoringBasePayload.omit({ description: true }).shape,
		amount: z.coerce.number().optional().register(propertyRegistry, { label: 'amount' }),
		fulfillmentDate: z.iso
			.date()
			.optional()
			.register(propertyRegistry, { label: 'fulfillment_date' }),
		type: z
			.literal(payloadTypes.enum.resource)
			.register(propertyRegistry, { label: 'payload_type' }),
		unit: z.string().optional().register(propertyRegistry, { label: 'unit' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'amount',
					'unit',
					'fulfillmentDate',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type ResourcePayload = z.infer<typeof resourcePayload>;

export function isResourceContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourcePayload> {
	return container.payload.type === payloadTypes.enum.resource;
}

const initialResourcePayload = resourcePayload.partial({
	amount: true,
	fulfillmentDate: true,
	title: true,
	unit: true
});

const resourceCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('resources')),
	type: z.literal(payloadTypes.enum.resource_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ResourceCollectionPayload = z.infer<typeof resourceCollectionPayload>;

export function isResourceCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceCollectionPayload> {
	return container.payload.type === payloadTypes.enum.resource_collection;
}

const initialResourceCollectionPayload = resourceCollectionPayload;

const resourceDataPayload = z
	.strictObject({
		description: z.string().trim().optional(),
		entries: z
			.array(
				z.object({
					year: z.number().int().positive(),
					amount: z.coerce.number()
				})
			)
			.default([]),
		resource: z.uuid().register(propertyRegistry, { label: 'resource' }),
		resourceDataType: resourceDataTypes,
		title: z.string().trim(),
		type: z
			.literal(payloadTypes.enum.resource_data)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['organization'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type', 'resource'],
				onlyPanel: ['visibility', 'organization', 'organizational_unit', 'created', 'modified'],
				unused: []
			}
		}
	});

export type ResourceDataPayload = z.infer<typeof resourceDataPayload>;

export function isResourceDataContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return container.payload.type === payloadTypes.enum.resource_data;
}

export function isResourceDataActualResourceAllocationContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return (
		isResourceDataContainer(container) &&
		container.payload.resourceDataType ===
			resourceDataTypes.enum['resource_data_type.actual_resource_allocation']
	);
}

export function isResourceDataPlannedResourceAllocationContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return (
		isResourceDataContainer(container) &&
		container.payload.resourceDataType ===
			resourceDataTypes.enum['resource_data_type.planned_resource_allocation']
	);
}

export function isResourceDataBudgetContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return (
		isResourceDataContainer(container) &&
		container.payload.resourceDataType === resourceDataTypes.enum['resource_data_type.budget']
	);
}

export function isResourceDataTotalBudgetContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return (
		isResourceDataContainer(container) &&
		container.payload.resourceDataType === resourceDataTypes.enum['resource_data_type.total_budget']
	);
}

export function isResourceDataTotalBudgetForecastContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataPayload> {
	return (
		isResourceDataContainer(container) &&
		container.payload.resourceDataType ===
			resourceDataTypes.enum['resource_data_type.total_budget_forecast']
	);
}

const initialResourceDataPayload = resourceDataPayload.partial({
	resource: true,
	resourceDataType: true,
	title: true
});

const resourceDataCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	resourceDataType: resourceDataTypes,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('resource_data')),
	type: z.literal(payloadTypes.enum.resource_data_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type ResourceDataCollectionPayload = z.infer<typeof resourceDataCollectionPayload>;

export function isResourceDataCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceDataCollectionPayload> {
	return container.payload.type === payloadTypes.enum.resource_data_collection;
}

const initialResourceDataCollectionPayload = resourceDataCollectionPayload.partial({
	resourceDataType: true
});

const resourceV2Payload = z
	.strictObject({
		...basePayload.omit({ category: true, summary: true }).shape,
		type: z
			.literal(payloadTypes.enum.resource_v2)
			.register(propertyRegistry, { label: 'payload_type' }),
		resourceCategory: resourceCategories
			.default(resourceCategories.enum['resource_category.money'])
			.register(propertyRegistry, { label: 'resource_category' }),
		resourceUnit: resourceUnits
			.default(resourceUnits.enum['unit.euro'])
			.register(propertyRegistry, { label: 'unit' }),
		visibility: visibility
			.default(visibility.enum['public'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'resourceCategory',
					'resourceUnit',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type ResourceV2Payload = z.infer<typeof resourceV2Payload>;

export function isResourceV2Container(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<ResourceV2Payload> {
	return container.payload.type === payloadTypes.enum.resource_v2;
}

const initialResourceV2Payload = resourceV2Payload.partial({ title: true });

export const rulePayload = z
	.strictObject({
		...basePayload.shape,
		...detailViewStyle.shape,
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		type: z.literal(payloadTypes.enum.rule).register(propertyRegistry, { label: 'payload_type' }),
		validFrom: z.iso.date().optional().register(propertyRegistry, { label: 'valid_from' }),
		validUntil: z.iso.date().optional().register(propertyRegistry, { label: 'valid_until' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type', 'status', 'validFrom', 'validUntil'],
				onlyPanel: [
					'category.*',
					'program',
					'parent',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type RulePayload = z.infer<typeof rulePayload>;

export function isRuleContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<RulePayload> {
	return container.payload.type === payloadTypes.enum.rule;
}

const initialRulePayload = rulePayload.partial({ title: true });

export type InitialRulePayload = z.infer<typeof initialRulePayload>;

const simpleMeasurePayload = z
	.strictObject({
		...basePayload.omit({ summary: true }).shape,
		...detailViewStyle.shape,
		annotation: z.string().trim().optional(),
		endDate: z.iso.date().optional().register(propertyRegistry, { label: 'end_date' }),
		file: z.array(z.tuple([z.url(), z.string()])).default([]),
		measureType: measureTypes.optional().register(propertyRegistry, {
			emptyLabel: 'simple_measure',
			icon: 'measure',
			label: 'measure_type'
		}),
		progress: z.number().nonnegative().default(0),
		startDate: z.iso.date().optional().register(propertyRegistry, { label: 'start_date' }),
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		type: z
			.literal(payloadTypes.enum.simple_measure)
			.register(propertyRegistry, { label: 'payload_type' }),
		visibleWorkspaces: workspaceChoice(measureWorkspaceKey.options).default([
			'templates',
			'tasks',
			'monitoring'
		] satisfies MeasureWorkspaceKey[])
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['measureType', 'status'],
				onlyPanel: [
					'startDate',
					'endDate',
					'program',
					'parent',
					'category.*',
					'editorialState',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: ['type']
			}
		}
	});

export type SimpleMeasurePayload = z.infer<typeof simpleMeasurePayload>;

export function isSimpleMeasureContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<SimpleMeasurePayload> {
	return container.payload.type === payloadTypes.enum.simple_measure;
}

const initialSimpleMeasurePayload = simpleMeasurePayload.partial({ title: true });

const summaryPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('summary')),
	type: z.literal(payloadTypes.enum.summary),
	visibility: visibility.default(visibility.enum['organization'])
});

export type SummaryPayload = z.infer<typeof summaryPayload>;

export function isSummaryContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<SummaryPayload> {
	return container.payload.type === payloadTypes.enum.summary;
}

const initialSummaryPayload = summaryPayload;

const taskPayload = z
	.strictObject({
		...measureMonitoringBasePayload.shape,
		...detailViewStyle.shape,
		assignee: z
			.array(z.uuid())
			.transform(deduplicate)
			.default([])
			.register(propertyRegistry, { label: 'assignee' }),
		benefit: benefit.optional().register(propertyRegistry, { label: 'benefit' }),
		category: z
			.record(z.string(), z.array(z.string().trim().min(1)).transform(deduplicate))
			.default({}),
		effort: z.string().optional().register(propertyRegistry, { label: 'effort' }),
		fulfillmentDate: z.iso
			.date()
			.optional()
			.register(propertyRegistry, { label: 'fulfillment_date' }),
		taskCategory: taskCategories
			.default(taskCategories.enum['task_category.default'])
			.register(propertyRegistry, { icon: 'task', label: 'task_category.label' }),
		status: status
			.default(status.enum['status.idea'])
			.register(propertyRegistry, { label: 'status' }),
		type: z.literal(payloadTypes.enum.task).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['taskCategory', 'status'],
				onlyPanel: [
					'benefit',
					'effort',
					'fulfillmentDate',
					'assignee',
					'measure',
					'parent',
					'category.*',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: ['type']
			}
		}
	});

export type TaskPayload = z.infer<typeof taskPayload>;

export function isTaskContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TaskPayload> {
	return container.payload.type === payloadTypes.enum.task;
}

const initialTaskPayload = taskPayload.partial({ title: true });

const taskCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('tasks')),
	type: z.literal(payloadTypes.enum.task_collection),
	visibility: visibility.default(visibility.enum['organization'])
});

export type TaskCollectionPayload = z.infer<typeof taskCollectionPayload>;

export function isTaskCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TaskCollectionPayload> {
	return container.payload.type === payloadTypes.enum.task_collection;
}

const initialTaskCollectionPayload = taskCollectionPayload;

const teaserPayload = z
	.strictObject({
		...teaserBasePayload.shape,
		type: z.literal(payloadTypes.enum.teaser).register(propertyRegistry, { label: 'payload_type' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: [
					'link',
					'linkCaption',
					'style',
					'cardStyle',
					'image',
					'visibility',
					'created',
					'modified'
				],
				unused: []
			}
		}
	});

export type TeaserPayload = z.infer<typeof teaserPayload>;

export function isTeaserContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TeaserPayload> {
	return container.payload.type === payloadTypes.enum.teaser;
}

const initialTeaserPayload = teaserPayload.partial({ title: true });

const teaserCollectionPayload = z.strictObject({
	...sectionStyle.shape,
	title: z
		.string()
		.readonly()
		.default(() => unwrapFunctionStore(_)('teasers')),
	type: z.literal(payloadTypes.enum.teaser_collection),
	listType: listTypes.default(listTypes.enum.accordion),
	visibility: visibility.default(visibility.enum['organization'])
});

export type TeaserCollectionPayload = z.infer<typeof teaserCollectionPayload>;

export function isTeaserCollectionContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TeaserCollectionPayload> {
	return container.payload.type === payloadTypes.enum.teaser_collection;
}

const initialTeaserCollectionPayload = teaserCollectionPayload;

const teaserHighlightPayload = z.strictObject({
	...teaserBasePayload.shape,
	colSize: teaserColSizes.default('100-0'),
	imageEnable: z.boolean().default(false),
	imageEnableRight: z.boolean().default(false),
	linkEnable: z.boolean().default(false),
	linkEnableRight: z.boolean().default(false),
	textEnable: z.boolean().default(true),
	textEnableRight: z.boolean().default(false),
	titleEnable: z.boolean().default(true),
	titleEnableRight: z.boolean().default(false),
	type: z.literal(payloadTypes.enum.teaser_highlight)
});

export type TeaserHighlightPayload = z.infer<typeof teaserHighlightPayload>;

export function isTeaserHighlightContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TeaserHighlightPayload> {
	return container.payload.type === payloadTypes.enum.teaser_highlight;
}

const initialTeaserHighlightPayload = teaserHighlightPayload.partial({ title: true });

const unrefinedTermPayload = z
	.strictObject({
		description: z.string().trim().optional().describe('GitHub-flavored Markdown.'),
		filterLabel: z
			.string()
			.trim()
			.max(256)
			.optional()
			.register(propertyRegistry, { label: 'filter_label' }),
		title: z.string().trim().min(1),
		value: z.string().trim().optional(),
		icon: z.string().trim().optional(),
		type: z.literal(payloadTypes.enum.term).register(propertyRegistry, { label: 'payload_type' }),
		visibility: visibility
			.default(visibility.enum['public'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: ['type'],
				onlyPanel: ['filterLabel', 'organization', 'organizational_unit', 'created', 'modified'],
				unused: ['visibility']
			}
		}
	});

export const termPayload = unrefinedTermPayload.superRefine((payload) => {
	if (payload.title && !payload.value) {
		payload.value = slugify(payload.title);
	}
});

export type TermPayload = z.infer<typeof termPayload>;

export function isTermContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TermPayload> {
	return container.payload.type === payloadTypes.enum.term;
}

const initialTermPayload = unrefinedTermPayload.partial({ title: true, value: true });

const textPayload = z
	.strictObject({
		...sectionStyle.shape,
		body: z.string().trim().describe('GitHub-flavored Markdown.').optional(),
		title: z.string().trim(),
		type: z.literal(payloadTypes.enum.text).register(propertyRegistry, { label: 'payload_type' }),
		textType: textType
			.default(textType.enum.default)
			.register(propertyRegistry, { label: 'text_type' }),
		visibility: visibility
			.default(visibility.enum['organization'])
			.register(propertyRegistry, { label: 'visibility.label' })
	})
	.register(payloadRegistry, {
		layout: {
			detail: {
				headerAndPanel: [],
				onlyPanel: [
					'textType',
					'visibility',
					'organization',
					'organizational_unit',
					'created',
					'modified'
				],
				unused: ['type']
			}
		}
	});

export type TextPayload = z.infer<typeof textPayload>;

export function isTextContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TextPayload> {
	return container.payload.type === payloadTypes.enum.text;
}

export function isInlineHelpTextContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<TextPayload> {
	return isTextContainer(container) && container.payload.textType === textType.enum.inline_help;
}

const initialTextPayload = textPayload.partial({ body: true, title: true });

const payload = z.discriminatedUnion('type', [
	actualDataPayload,
	administrativeAreaBasicDataPayload,
	binaryIndicatorPayload,
	categoryPayload,
	chapterPayload,
	colContentPayload,
	customCollectionPayload,
	demographicDataPayload,
	effectCollectionPayload,
	effectPayload,
	eventPayload,
	fileCollectionPayload,
	goalCollectionPayload,
	goalPayload,
	helpPayload,
	htmlPayload,
	igniteVideoPayload,
	imagePayload,
	indicatorCardPayload,
	indicatorCollectionPayload,
	indicatorDashboardPayload,
	indicatorListFiguresPayload,
	indicatorListPayload,
	indicatorPayload,
	infoBoxPayload,
	knowledgePayload,
	mapPayload,
	measureCollectionPayload,
	measurePayload,
	objectiveCollectionPayload,
	objectivePayload,
	pagePayload,
	postPayload,
	programCollectionPayload,
	programPayload,
	progressPayload,
	quotePayload,
	relationCollectionPayload,
	reportPayload,
	resourceCollectionPayload,
	resourceDataCollectionPayload,
	resourceDataPayload,
	resourcePayload,
	resourceV2Payload,
	rulePayload,
	simpleMeasurePayload,
	summaryPayload,
	taskCollectionPayload,
	taskPayload,
	teaserCollectionPayload,
	teaserHighlightPayload,
	teaserPayload,
	termPayload,
	textPayload
]);

export type Payload = z.infer<typeof payload>;

export const templatablePayloadTypes = payload.options
	.filter(({ shape }) => 'template' in shape)
	.map(({ shape }) => shape.type.value);

export const anyPayload = z.discriminatedUnion('type', [
	...payload.options,
	organizationPayload,
	organizationalUnitPayload
]);

export type AnyPayload = z.infer<typeof anyPayload>;

const payloadSchemaByType = new Map(
	anyPayload.options.map((schema) => [schema.shape.type.value, schema] as const)
);

export function getPayloadSchema(payloadType: PayloadType) {
	const schema = payloadSchemaByType.get(payloadType);
	if (!schema) throw new Error(`Payload schema not found: ${payloadType}`);
	return schema;
}

export type TemplatablePayload = Extract<AnyPayload, { template: boolean }>;

export type TemplatePayload = TemplatablePayload & { template: true };

export const anyInitialPayload = z.discriminatedUnion('type', [
	initialActualDataPayload,
	initialAdministrativeAreaBasicDataPayload,
	initialBinaryIndicatorPayload,
	initialCategoryPayload,
	initialChapterPayload,
	initialColContentPayload,
	initialCustomCollectionPayload,
	initialDemographicDataPayload,
	initialEffectCollectionPayload,
	initialEffectPayload,
	initialEventPayload,
	initialFileCollectionPayload,
	initialGoalCollectionPayload,
	initialGoalPayload,
	initialHelpPayload,
	initialHtmlPayload,
	initialIgniteVideoPayload,
	initialImagePayload,
	initialIndicatorCardPayload,
	initialIndicatorCollectionPayload,
	initialIndicatorDashboardPayload,
	initialIndicatorListFiguresPayload,
	initialIndicatorListPayload,
	initialIndicatorPayload,
	initialInfoBoxPayload,
	initialKnowledgePayload,
	initialMapPayload,
	initialMeasureCollectionPayload,
	initialMeasurePayload,
	initialObjectiveCollectionPayload,
	initialObjectivePayload,
	initialOrganizationPayload,
	initialOrganizationalUnitPayload,
	initialPagePayload,
	initialPostPayload,
	initialProgramCollectionPayload,
	initialProgramPayload,
	initialProgressPayload,
	initialQuotePayload,
	initialRelationCollectionPayload,
	initialReportPayload,
	initialResourceCollectionPayload,
	initialResourceDataCollectionPayload,
	initialResourceDataPayload,
	initialResourcePayload,
	initialResourceV2Payload,
	initialRulePayload,
	initialSimpleMeasurePayload,
	initialSummaryPayload,
	initialTaskCollectionPayload,
	initialTaskPayload,
	initialTeaserCollectionPayload,
	initialTeaserHighlightPayload,
	initialTeaserPayload,
	initialTermPayload,
	initialTextPayload
]);

export type AnyInitialPayload = z.infer<typeof anyInitialPayload>;

// Multi-valued by type, but currently carrying exactly one value: the stored
// managed_by column remains a single uuid until computed_managed_by takes its
// place. The union wraps single values so that database rows and requests from
// older clients stay valid during the transition.
const managedBy = z.union([z.uuid().transform((value) => [value]), z.array(z.uuid()).nonempty()]);

export function createContainerSchema<P extends z.ZodType>(payloadSchema: P) {
	return z.object({
		guid: z.uuid(),
		managed_by: managedBy,
		// Read-time computed counterpart of managed_by; only present when the
		// ComputedManagedBy feature flag is enabled. Carries all teams along the
		// hierarchy, nearest first. See computeManagedBy.ts.
		computed_managed_by: z.array(z.uuid()).optional(),
		// Read-time computed grants of the authenticated user on this container,
		// never stored; grants of other subjects do not leave the server. See
		// computeUserGrants.ts.
		user_grant: userGrants.optional(),
		organization: z.uuid(),
		organizational_unit: z.uuid().nullable(),
		// Whether the grant inheritance restarts at this container: with a matrix
		// of its own it does not follow the surrounding scope's matrix but
		// governs itself and everything below it.
		own_matrix: z.boolean().default(false),
		payload: payloadSchema,
		realm: z.string().max(1024),
		relation: z.array(relation).default([]),
		revision: z.number().int().positive(),
		user: z.array(userRelation).default([]),
		valid_currently: z.boolean(),
		valid_from: z.coerce.date()
	});
}

export type Container<P = Payload> = z.infer<
	ReturnType<typeof createContainerSchema<z.ZodType<P>>>
>;

export const container = createContainerSchema(payload);

export const anyContainer = createContainerSchema(anyPayload);

export function createModifiedContainerSchema<P extends z.ZodType>(payloadSchema: P) {
	return z.object({
		guid: z.uuid(),
		managed_by: managedBy,
		organization: z.uuid(),
		organizational_unit: z.uuid().nullable(),
		payload: payloadSchema,
		realm: z.string().max(1024),
		relation: z.array(relation).default([]),
		user: z.array(userRelation).default([]),
		valid_currently: z.boolean(),
		valid_from: z.coerce.date()
	});
}

export type ModifiedContainer<P extends AnyPayload = AnyPayload> = z.infer<
	ReturnType<typeof createModifiedContainerSchema<z.ZodType<P>>>
>;

export const modifiedContainer = createModifiedContainerSchema(anyPayload);

export function createNewContainerSchema<P extends z.ZodType>(payloadSchema: P) {
	return z.object({
		guid: z.uuid().optional(),
		managed_by: managedBy,
		organization: z.uuid(),
		organizational_unit: z.uuid().nullable(),
		payload: payloadSchema,
		realm: z.string().max(1024),
		relation: z.array(partialRelation).default([]),
		user: z.array(userRelation).default([])
	});
}

export type NewContainer<P extends AnyPayload | AnyInitialPayload = AnyPayload> = z.infer<
	ReturnType<typeof createNewContainerSchema<z.ZodType<P>>>
>;

export const newContainer = createNewContainerSchema(anyPayload);

export function isContainerWithObjective(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<GoalPayload> {
	return isGoalContainer(container);
}

export function isContainerWithEffect(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<MeasurePayload | SimpleMeasurePayload> {
	return isMeasureContainer(container) || isSimpleMeasureContainer(container);
}

export function isMeasureMonitoringContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container<EffectPayload> | Container<GoalPayload> | Container<TaskPayload> {
	return isEffectContainer(container) || isGoalContainer(container) || isTaskContainer(container);
}

export function isTeaserLikeContainer(
	container: Container<AnyPayload>
): container is Container<
	ColContentPayload | InfoBoxPayload | QuotePayload | TeaserHighlightPayload | TeaserPayload
> {
	return (
		[
			payloadTypes.enum.teaser,
			payloadTypes.enum.info_box,
			payloadTypes.enum.teaser_highlight,
			payloadTypes.enum.quote,
			payloadTypes.enum.col_content
		] as PayloadType[]
	).includes(container.payload.type);
}

export function isContainer(
	container: Container<AnyPayload> | NewContainer<AnyInitialPayload>
): container is Container {
	return (
		container.payload.type !== payloadTypes.enum.organization &&
		container.payload.type !== payloadTypes.enum.organizational_unit
	);
}

export function isTemplateContainer(
	container: Container<AnyPayload>
): container is Container<TemplatePayload> {
	return 'template' in container.payload && container.payload.template === true;
}

function hasProperty(
	payload: AnyPayload | AnyInitialPayload,
	key: PropertyKey
): key is keyof AnyPayload {
	return (
		key in (anyPayload.options.map((o) => o.shape).find((s) => s.type.value == payload.type) ?? {})
	);
}

export type ContainerWithBody = Container<AnyPayload & { body: string | undefined }>;

export function isContainerWithBody(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithBody {
	return hasProperty(container.payload, 'body');
}

export type ContainerWithCategory = Container<AnyPayload & { category: Record<string, string[]> }>;

export function isContainerWithCategory(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithCategory {
	return hasProperty(container.payload, 'category');
}

export type ContainerWithColor<P extends AnyPayload = Payload> = Container<
	P & { color: BackgroundColor | undefined }
>;

export function isContainerWithColor<P extends AnyPayload = Payload>(
	container: Container<P> | NewContainer
): container is ContainerWithColor<P> {
	return hasProperty(container.payload, 'color');
}

export type ContainerWithCover<P extends AnyPayload = Payload> = Container<
	P & { cover: string | undefined }
>;

export function isContainerWithCover<P extends AnyPayload = Payload>(
	container: Container<P> | NewContainer
): container is ContainerWithCover<P> {
	return hasProperty(container.payload, 'cover');
}

export type ContainerWithDescription = Container<AnyPayload & { description: string | undefined }>;

export function isContainerWithDescription(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithDescription {
	return hasProperty(container.payload, 'description');
}

export type ContainerWithDuration = Container<AnyPayload & { startDate: string; endDate: string }>;

export function isContainerWithDuration(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithDuration {
	return hasProperty(container.payload, 'startDate') && hasProperty(container.payload, 'endDate');
}

export type ContainerWithEditorialState = Container<
	AnyPayload & { editorialState: EditorialState | undefined }
>;

export function isContainerWithEditorialState(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithEditorialState {
	return hasProperty(container.payload, 'editorialState');
}

export type ContainerWithFulfillmentDate = Container<
	AnyPayload & { fulfillmentDate: string | undefined }
>;

export function isContainerWithFulfillmentDate(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithFulfillmentDate {
	return hasProperty(container.payload, 'fulfillmentDate');
}

export type ContainerWithHierarchyLevel = Container<AnyPayload & { hierarchyLevel: number }>;

export function isContainerWithHierarchyLevel(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithHierarchyLevel {
	return hasProperty(container.payload, 'hierarchyLevel');
}

export type ContainerWithImage = Container<AnyPayload & { image: string | undefined }>;

export function isContainerWithImage(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithImage {
	return hasProperty(container.payload, 'image');
}

export type ContainerWithIcon = Container<AnyPayload & { icon: string | undefined }>;

const payloadTypesWithIcon = new Set<string>(
	anyPayload.options.filter((o) => 'icon' in o.shape).map((o) => o.shape.type.value)
);

export function isContainerWithIcon(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithIcon {
	return payloadTypesWithIcon.has(container.payload.type);
}

export type ContainerWithName = Container<AnyPayload & { name: string | undefined }>;

export function isContainerWithName(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithName {
	return hasProperty(container.payload, 'name');
}

export type ContainerWithProgress = Container<AnyPayload & { progress: number | undefined }>;

export function isContainerWithProgress(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithProgress {
	return hasProperty(container.payload, 'progress');
}

export type ContainerWithStatus = Container<AnyPayload & { status: Status }>;

export function isContainerWithStatus(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithStatus {
	return hasProperty(container.payload, 'status');
}

export type ContainerWithSummary = Container<AnyPayload & { summary: string | undefined }>;

export function isContainerWithSummary(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithSummary {
	return hasProperty(container.payload, 'summary');
}

export type ContainerWithTitle = Container<AnyPayload & { title: string | undefined }>;

export function isContainerWithTitle(
	container: Container<AnyPayload> | NewContainer
): container is ContainerWithTitle {
	return hasProperty(container.payload, 'title');
}

export const user = z.object({
	email: z.email().optional(),
	family_name: z.string().max(32).default(''),
	given_name: z.string().max(32).default(''),
	guid: z.uuid(),
	realm: z.string().max(1024),
	settings: z.object({
		favorite: z.array(favorite).default([]).optional(),
		features: z.array(z.string()).transform(deduplicate).optional()
	})
});

export type User = z.infer<typeof user>;

export const mcpToken = z.object({
	created_at: z.coerce.date(),
	expires_at: z.coerce.date(),
	id: z.uuid(),
	last_used_at: z.coerce.date().nullable(),
	name: z.string(),
	prefix: z.string().max(16),
	revoked_at: z.coerce.date().nullable(),
	scopes: z.array(z.string())
});

export type McpToken = z.infer<typeof mcpToken>;

export const authenticatedMcpToken = mcpToken
	.pick({ expires_at: true, id: true, scopes: true })
	.extend({ user_id: z.uuid() });

export type AuthenticatedMcpToken = z.infer<typeof authenticatedMcpToken>;

export function displayName(user: User) {
	if (user.given_name != '' && user.family_name != '') {
		return `${user.given_name} ${user.family_name}`;
	} else {
		return user.email ?? user.guid;
	}
}

export const keycloakUser = z.object({
	email: z.email(),
	emailVerified: z.boolean(),
	enabled: z.boolean(),
	firstName: z.string().optional(),
	id: z.uuid(),
	lastName: z.string().optional()
});

export type KeycloakUser = z.infer<typeof keycloakUser>;

export const newUser = z.object({
	email: z.email(),
	container: anyContainer,
	role: memberRoles.optional()
});

export type NewUser = z.infer<typeof newUser>;

export function getTemplateProviderGuids(container: Container<AnyPayload>) {
	return container.relation
		.filter(
			({ predicate, subject }) =>
				predicate === predicates.enum['is-provided-by'] && subject === container.guid
		)
		.map(({ object }) => object);
}

/** The organizations, organizational units, programs and measures in which the template is included. */
export function getIncludingScopeGuids(
	container: Pick<Container<AnyPayload>, 'guid' | 'relation'>
) {
	return container.relation
		.filter(
			({ predicate, subject }) =>
				predicate === predicates.enum['is-included-in'] && subject === container.guid
		)
		.map(({ object }) => object);
}

export function getDirectProgramGuids(container: NewContainer) {
	return [
		...new Set(
			container.relation.flatMap(({ object, predicate, subject }) =>
				predicate === predicates.enum['is-part-of-program'] &&
				object !== undefined &&
				(subject === undefined || subject === container.guid)
					? [object]
					: []
			)
		)
	];
}

export function isRelatedTo(container: Container<AnyPayload>) {
	return function (candidate: Container<AnyPayload>) {
		return (
			container.relation.findIndex(
				({ object, subject }) =>
					(candidate.guid === object || candidate.guid === subject) &&
					candidate.guid !== container.guid
			) > -1
		);
	};
}

export function hasMember(user: { guid: string }) {
	return (container: Container<AnyPayload>) =>
		container.user.find(
			({ predicate, subject }) =>
				subject === user.guid && predicate === predicates.enum['is-member-of']
		);
}

export function etag(container: Container<AnyPayload>) {
	return `"${container.revision}"`;
}

export function isAdminOf(user: { guid: string }, container: Container<AnyPayload>) {
	return (
		container.user.findIndex(
			({ predicate, subject }) =>
				user.guid == subject && predicate == predicates.enum['is-admin-of']
		) > -1
	);
}

export function isCollaboratorOf(user: { guid: string }, container: Container<AnyPayload>) {
	return (
		container.user.findIndex(
			({ predicate, subject }) =>
				user.guid == subject && predicate == predicates.enum['is-collaborator-of']
		) > -1
	);
}

export function isHeadOf(user: { guid: string }, container: Container<AnyPayload>) {
	return (
		container.user.findIndex(
			({ predicate, subject }) => user.guid == subject && predicate == predicates.enum['is-head-of']
		) > -1
	);
}

export function isMemberOf(user: { guid: string }, container: Container<AnyPayload>) {
	return (
		container.user.findIndex(
			({ predicate, subject }) =>
				user.guid == subject && predicate == predicates.enum['is-member-of']
		) > -1
	);
}

export function isObserverOf(user: { guid: string }, container: Container<AnyPayload>) {
	return (
		container.user.findIndex(
			({ predicate, subject }) =>
				user.guid == subject && predicate == predicates.enum['is-member-of']
		) > -1 &&
		!isAdminOf(user, container) &&
		!isCollaboratorOf(user, container) &&
		!isHeadOf(user, container)
	);
}

export function memberRoleOf(
	user: { guid: string },
	container: Container<AnyPayload>
): MemberRole | null {
	if (isAdminOf(user, container)) {
		return memberRoles.enum.administrator;
	}
	if (isHeadOf(user, container)) {
		return memberRoles.enum.head;
	}
	if (isCollaboratorOf(user, container)) {
		return memberRoles.enum.collaborator;
	}
	if (isMemberOf(user, container)) {
		return memberRoles.enum.observer;
	}
	return null;
}

// Whether the user holds a row on the container: a member role of their own,
// or a row of one of their teams on the container's own matrix (user_grant.own
// is computed for the request user with the teams expanded). A team row lying
// dormant — the container inherits again — grants nothing and does not count.
export function isMemberOrTeamMemberOf(user: { guid: string }, container: Container<AnyPayload>) {
	return isMemberOf(user, container) || (container.user_grant?.own.length ?? 0) > 0;
}

export function isAssignedTo(user: { guid: string }) {
	return (container: Container<TaskPayload>) => container.payload.assignee.includes(user.guid);
}

// Computes the grant field of a new container from its direct scope — the
// JavaScript equivalent of the read-time database derivation, which needs no
// ancestry walk here: the scope's computed grant already names the governing
// matrix (`source`; the scope itself when decoupled) and carries its kinds.
// The child inherits that matrix: the subordinate kinds act within it and,
// except for creating, on the child itself; it has no rows of its own yet.
// The permission matrix feature toggle is part of the scope's server-computed
// grant (the server derives it from member roles while the matrix is off), so
// the derivation holds in both modes.
export function grantForNewContainer(scope: Container<AnyPayload>): UserGrants | undefined {
	if (scope.user_grant === undefined) {
		return undefined;
	}
	const organizationalUnit = isOrganizationalUnitContainer(scope)
		? scope.guid
		: scope.organizational_unit;
	const subordinates = scope.user_grant.subordinates;
	return {
		admin: scope.user_grant.admin,
		// conservative with several sources: moving between units stays reserved
		// for grants coming from the organization scopes alone
		scope_sourced: scope.user_grant.sources.every(
			(source) => source === scope.organization || source === organizationalUnit
		),
		member: subordinates.includes(grantKinds.enum.read),
		organization_manager: scope.user_grant.organization_manager,
		own: [],
		self: subordinates.filter((kind) => kind !== grantKinds.enum.create),
		source: scope.user_grant.source,
		sources: scope.user_grant.sources,
		subordinates
	};
}

const anyInitialContainer = createNewContainerSchema(anyInitialPayload);

// A new container of the given type within the given scope: it lives in the
// scope's organization and organizational unit, is managed by and related to the scope, and
// carries the grants the request user would hold on it (grantForNewContainer),
// so the create rules judge it like any loaded container.
export function containerOfType(payloadType: PayloadType, scope: Container<AnyPayload>) {
	const isArea = isOrganizationContainer(scope) || isOrganizationalUnitContainer(scope);
	const organizationalUnit = isOrganizationalUnitContainer(scope)
		? scope.guid
		: scope.organizational_unit;
	return {
		...(anyInitialContainer.parse({
			managed_by: isArea ? scope.guid : scope.managed_by,
			organization: scope.organization,
			organizational_unit:
				payloadType == payloadTypes.enum.organizational_unit ? null : organizationalUnit,
			payload: { type: payloadType },
			realm: scope.realm,
			relation: isArea
				? []
				: [{ object: scope.guid, position: 0, predicate: predicates.enum['is-part-of'] }]
		}) as NewContainer<AnyInitialPayload>),
		user_grant: grantForNewContainer(scope)
	};
}

export function findConnected<T extends Container<AnyPayload>>(
	container: T,
	containers: T[],
	predicates: Predicate[]
) {
	const found = new Set([container]);

	const recurse = (container: T, containers: T[]) => {
		for (const { object, predicate, subject } of container.relation) {
			if (!predicates.includes(predicate as Predicate)) {
				continue;
			}
			const related = containers
				.filter(({ guid }) => guid != container.guid)
				.find(({ guid }) => guid == object || guid == subject);
			if (related && !found.has(related)) {
				found.add(related);
				recurse(related, containers);
			}
		}
	};

	recurse(container, containers);

	return found;
}

export function findAncestors<T extends Container<AnyPayload>>(
	container: T,
	containers: T[],
	predicate: Predicate[]
): T[] {
	const ancestors = new Map<string, T>();

	function traverse(container: T) {
		const parentGuid = container.relation.find(
			(r) => predicate.some((p) => p == r.predicate) && r.subject == container.guid
		)?.object;

		if (!parentGuid) {
			return;
		}

		if (ancestors.has(parentGuid)) {
			return;
		}

		const parent = containers.find(({ guid }) => guid == parentGuid);
		if (parent) {
			ancestors.set(parent.guid, parent);
			traverse(parent);
		}
	}

	traverse(container);
	return Array.from(ancestors.values());
}

// The types whose grant inheritance may restart at the container itself;
// organizations govern by their nature instead.
export const typesWithOwnMatrix: PayloadType[] = [
	payloadTypes.enum.measure,
	payloadTypes.enum.organizational_unit,
	payloadTypes.enum.program,
	payloadTypes.enum.simple_measure
];

// Assigning roles or rows to an inheriting container gives it a matrix of
// its own: the write paths decouple it so the assigned rights act
// immediately, exactly as the inheritance toggle would. Rows keep resting
// (they are never deleted) when the container starts inheriting again.
export function withOwnMatrix<
	T extends Pick<
		Container<AnyPayload>,
		'guid' | 'managed_by' | 'organization' | 'organizational_unit' | 'own_matrix' | 'payload'
	>
>(container: T): T {
	if (
		!(typesWithOwnMatrix as PayloadType[]).includes(container.payload.type) ||
		container.own_matrix
	) {
		return container;
	}
	return {
		...container,
		managed_by:
			container.managed_by[0] === grantSourceOf(container)
				? [container.guid]
				: container.managed_by,
		own_matrix: true
	};
}

// The source a container inherits its grant matrix from: the nearest manager
// that is not the container itself — for contents of a program that is the
// program, otherwise the organizational unit or organization.
export function grantSourceOf(
	container: Pick<
		Container<AnyPayload>,
		'guid' | 'managed_by' | 'organization' | 'organizational_unit'
	>
): string {
	return (
		container.managed_by.find((guid) => guid !== container.guid) ??
		container.organizational_unit ??
		container.organization
	);
}

function hasMultipleParents(container: Container<AnyPayload>, predicate: Predicate): boolean {
	let parentCount = 0;
	for (const rel of container.relation) {
		if (
			rel.subject === container.guid &&
			rel.predicate === predicate &&
			rel.object !== container.guid
		) {
			parentCount++;
			if (parentCount > 1) {
				return true;
			}
		}
	}
	return false;
}

function buildChildrenIndex<T extends Container<AnyPayload>>(
	containers: readonly T[],
	predicateSet: ReadonlySet<Predicate>
): Map<string, T[]> {
	const childrenByParent = new Map<string, T[]>();

	for (const candidate of containers) {
		const parentGuids = new Set<string>();
		for (const rel of candidate.relation) {
			if (rel.object !== candidate.guid && predicateSet.has(rel.predicate as Predicate)) {
				parentGuids.add(rel.object);
			}
		}

		for (const parentGuid of parentGuids) {
			const existing = childrenByParent.get(parentGuid);
			if (existing) {
				existing.push(candidate);
			} else {
				childrenByParent.set(parentGuid, [candidate]);
			}
		}
	}

	return childrenByParent;
}

function collectDescendants<T extends Container<AnyPayload>>(
	root: T,
	childrenByParent: Map<string, T[]>
): Map<string, T> {
	const descendants = new Map<string, T>();
	// Depth first, so that the descendants of a node directly follow it.
	const stack: T[] = (childrenByParent.get(root.guid) ?? []).toReversed();

	while (stack.length > 0) {
		const current = stack.pop()!;
		if (descendants.has(current.guid)) continue;
		descendants.set(current.guid, current);

		const children = childrenByParent.get(current.guid);
		if (!children) continue;

		for (let i = children.length - 1; i >= 0; i--) {
			if (!descendants.has(children[i].guid)) {
				stack.push(children[i]);
			}
		}
	}

	return descendants;
}

// With ignoreMultiParentNodes, descendants that have several parents via that
// predicate are left out together with everything below them, e.g. so that
// deleting one program does not take along what still belongs to another one.
export function findDescendants<T extends Container<AnyPayload>>(
	container: T,
	containers: T[],
	predicate: Predicate[],
	ignoreMultiParentNodes?: Predicate
): T[] {
	const predicateSet = new Set(predicate);
	const childrenByParent = buildChildrenIndex(containers, predicateSet);
	const descendants = collectDescendants(container, childrenByParent);

	if (!ignoreMultiParentNodes) {
		return Array.from(descendants.values());
	}

	const multiParentNodes = Array.from(descendants.values()).filter((node) =>
		hasMultipleParents(node, ignoreMultiParentNodes)
	);

	if (multiParentNodes.length === 0) {
		return Array.from(descendants.values());
	}

	const excludedGuids = new Set<string>();
	for (const node of multiParentNodes) {
		if (excludedGuids.has(node.guid)) continue;
		excludedGuids.add(node.guid);

		const subtree = collectDescendants(node, childrenByParent);
		for (const guid of subtree.keys()) {
			excludedGuids.add(guid);
		}
	}

	return Array.from(descendants.values()).filter(({ guid }) => !excludedGuids.has(guid));
}

export function computeProgressSegments(
	parentContainer: Container<AnyPayload>,
	containers: Container<AnyPayload>[],
	objectType: ProgressObjectType
): ContainerWithStatus[] {
	return findDescendants(parentContainer, containers, [predicates.enum['is-part-of']])
		.filter(({ payload }) =>
			objectType === payloadTypes.enum.measure
				? payload.type === payloadTypes.enum.measure ||
					payload.type === payloadTypes.enum.simple_measure
				: payload.type === objectType
		)
		.filter(isContainerWithStatus)
		.sort(
			(a, b) => status.options.indexOf(a.payload.status) - status.options.indexOf(b.payload.status)
		);
}

export function findLeafObjectives(
	containers: Container<ObjectivePayload>[]
): Container<ObjectivePayload>[] {
	return containers.filter(
		({ relation, guid }) =>
			relation.findIndex(
				({ predicate, object }) =>
					predicate == predicates.enum['is-sub-target-of'] && object == guid
			) == -1
	);
}

export function findOverallObjective(
	container: Container<IndicatorPayload>,
	containers: Container[]
) {
	return containers
		.filter(isObjectiveContainer)
		.find(
			({ relation }) =>
				relation.some(
					({ object, predicate }) =>
						predicate == predicates.enum['is-objective-for'] && object == container.guid
				) && relation.findIndex(({ predicate }) => predicate == predicates.enum['is-part-of']) == -1
		);
}

export function paramsFromFragment(url: URL) {
	return new URLSearchParams(url.hash.substring(1) ?? '');
}

export function filterOrganizationalUnits<T extends Container<AnyPayload>>(
	containers: Array<T>,
	url: URL,
	subordinateOrganizationalUnits: string[],
	currentOrganizationalUnit?: Container<OrganizationalUnitPayload>
): Array<T> {
	return url.searchParams.has('related-to')
		? containers
		: containers.filter((c) => {
				const included = url.searchParams.has('includedChanged')
					? url.searchParams.getAll('included')
					: ['subordinate_organizational_units'];

				if (c.organizational_unit == currentOrganizationalUnit?.guid) {
					return true;
				}

				if (included.includes('subordinate_organizational_units') && !currentOrganizationalUnit) {
					return true;
				}

				if (
					included.includes('subordinate_organizational_units') &&
					c.organizational_unit != null &&
					subordinateOrganizationalUnits.includes(c.organizational_unit)
				) {
					return true;
				}

				return false;
			});
}

export function filterMembers<T extends Container<AnyPayload>>(containers: T[], members: string[]) {
	return members.length == 0
		? containers
		: containers.filter((container) => members.some((guid) => hasMember({ guid })(container)));
}

export function getCreator(revision: Container<AnyPayload>) {
	return revision.user
		.filter(({ predicate }) => predicate == predicates.enum['is-creator-of'])
		.map(({ subject }) => subject);
}

export function getManagedBy(
	container: Container<AnyPayload>,
	candidates: Container<AnyPayload>[]
) {
	return candidates.find(({ guid }) => container.managed_by.includes(guid));
}

// Resolves every entry of managed_by, preserving its order (nearest team first).
export function getManagedByAll(
	container: Container<AnyPayload>,
	candidates: Container<AnyPayload>[]
) {
	return container.managed_by
		.map((managedBy) => candidates.find(({ guid }) => guid === managedBy))
		.filter((candidate) => candidate !== undefined);
}

const visibilityRestrictiveness = {
	[visibility.enum.creator]: 0,
	[visibility.enum.members]: 1,
	[visibility.enum.organization]: 2,
	[visibility.enum.public]: 3
} satisfies Record<Visibility, number>;

function moreRestrictiveVisibility(a: Visibility, b: Visibility) {
	return visibilityRestrictiveness[a] <= visibilityRestrictiveness[b] ? a : b;
}

export function createCopyOf(
	container: Container<AnyPayload>,
	organization: string,
	organizationalUnit: string | null
): NewContainer<AnyPayload> {
	const isOrganizationalUnit = isOrganizationalUnitContainer(container);
	const copy = newContainer.parse({
		managed_by: isOrganizationalUnit ? organization : (organizationalUnit ?? organization),
		organization,
		organizational_unit: isOrganizationalUnit ? null : organizationalUnit,
		payload: container.payload,
		realm: container.realm,
		relation: [
			{
				object: container.guid,
				predicate: predicates.enum['is-copy-of'],
				position: 0
			}
		]
	});

	return copy;
}

export function createRootCopyOf(
	container: Container<AnyPayload>,
	organization: string,
	organizationalUnit: string | null,
	rootVisibility: Visibility
): NewContainer<AnyPayload> {
	const copy = createCopyOf(container, organization, organizationalUnit);

	if (copy.payload.type === payloadTypes.enum.category) {
		const { key, ...payload } = copy.payload;
		return { ...copy, payload: { ...payload, visibility: rootVisibility } };
	} else if (copy.payload.type === payloadTypes.enum.term) {
		const { value, ...payload } = copy.payload;
		return { ...copy, payload: { ...payload, visibility: rootVisibility } };
	}

	return { ...copy, payload: { ...copy.payload, visibility: rootVisibility } };
}

export function createDescendantCopyOf(
	container: Container<AnyPayload>,
	organization: string,
	organizationalUnit: string | null,
	rootVisibility: Visibility
): NewContainer<AnyPayload> {
	const copy = createCopyOf(container, organization, organizationalUnit);

	return {
		...copy,
		payload: {
			...copy.payload,
			visibility: moreRestrictiveVisibility(container.payload.visibility, rootVisibility)
		}
	};
}

export function createTemplateInstanceOf(
	template: Container<TemplatePayload>,
	organization: string,
	organizationalUnit: string | null
): NewContainer<AnyPayload> {
	const copy = createRootCopyOf(
		template,
		organization,
		organizationalUnit,
		template.payload.visibility
	);

	if (!('template' in copy.payload)) {
		throw new Error('Expected a templatable payload');
	}

	return newContainer.parse({
		...copy,
		payload: { ...copy.payload, template: false }
	});
}

export function createIndividualProfileCopyOf(
	container: Container<OrganizationalUnitPayload>
): NewContainer<OrganizationalUnitPayload> {
	const copy = createRootCopyOf(
		container,
		container.organization,
		null,
		container.payload.visibility
	);

	if (copy.payload.type !== payloadTypes.enum.organizational_unit) {
		throw new Error('Expected an organizational unit payload');
	}

	const { organizationalUnitType, slug, ...payload } = copy.payload;

	return createNewContainerSchema(organizationalUnitPayload).parse({
		...copy,
		payload,
		relation: [
			...copy.relation,
			{
				object: container.guid,
				position: 0,
				predicate: predicates.enum['is-individual-profile-of']
			}
		]
	});
}

/**
 * This function is used for creating columns for goals and measures based on
 * their hierarchy level. Objects without a hierarchy level like rules
 * might be mixed with measures in some boards. Those are assigned level 1.
 */
export function containersByHierarchyLevel<T extends Container>(containers: T[]) {
	const containersByHierarchyLevel = new Map<number, T[]>([[1, []]]);

	for (const container of containers) {
		const hierarchyLevel = isContainerWithHierarchyLevel(container)
			? container.payload.hierarchyLevel
			: 1;

		if (containersByHierarchyLevel.has(hierarchyLevel)) {
			containersByHierarchyLevel.set(hierarchyLevel, [
				...(containersByHierarchyLevel.get(hierarchyLevel) as T[]),
				container
			]);
		} else {
			containersByHierarchyLevel.set(hierarchyLevel, [container]);
		}
	}

	return containersByHierarchyLevel;
}

export function titleForProgramCollection(containers: Container<ProgramPayload>[]) {
	const programTypes = new Set(containers.map(({ payload }) => payload.programType));

	if (programTypes.size == 1) {
		const programType = programTypes.values().next().value;
		if (programType === undefined) {
			return unwrapFunctionStore(_)('programs');
		} else {
			return unwrapFunctionStore(_)(`${programType}.plural`);
		}
	} else {
		return unwrapFunctionStore(_)('programs');
	}
}

export function titleForGoalCollection(
	containers: Container<GoalPayload>[],
	hierarchyLevel: number
) {
	const goalTypes = new Set(containers.map((c) => c.payload.goalType));

	if (goalTypes.size == 1) {
		const goalType = goalTypes.values().next().value;
		if (goalType === undefined) {
			if (hierarchyLevel) {
				return unwrapFunctionStore(_)('goals_by_hierarchy_level', {
					values: { level: hierarchyLevel }
				});
			} else {
				return unwrapFunctionStore(_)('goals');
			}
		} else {
			return unwrapFunctionStore(_)(goalType ? `${goalType}.plural` : 'goals');
		}
	} else if (hierarchyLevel) {
		return unwrapFunctionStore(_)('goals_by_hierarchy_level', {
			values: { level: hierarchyLevel }
		});
	} else {
		return unwrapFunctionStore(_)('goals');
	}
}

export function titleForMeasureCollection(
	containers: Container<MeasurePayload>[],
	hierarchyLevel: number
) {
	const measureTypes = new Set(containers.map(({ payload }) => payload.measureType));

	if (measureTypes.size == 1) {
		const measureType = measureTypes.values().next().value;
		if (measureType === undefined) {
			if (hierarchyLevel) {
				return unwrapFunctionStore(_)('measure_by_hierarchy_level', {
					values: { level: hierarchyLevel }
				});
			} else {
				return unwrapFunctionStore(_)('measures');
			}
		} else {
			return unwrapFunctionStore(_)(`${measureType}.plural`);
		}
	} else if (hierarchyLevel) {
		return unwrapFunctionStore(_)('measure_by_hierarchy_level', {
			values: { level: hierarchyLevel }
		});
	} else {
		return unwrapFunctionStore(_)('payload_group.implementation');
	}
}

export function computeFacetCount(
	facets: Map<string, Map<string, number>>,
	containers: Container<AnyPayload>[]
) {
	for (const container of containers) {
		for (const key of facets.keys()) {
			const categoryPayload =
				'category' in container.payload ? container.payload.category : undefined;
			const hasCategoryValue = categoryPayload && key in categoryPayload;
			const hasPayloadValue = key in container.payload;
			const valueSource = hasCategoryValue
				? categoryPayload?.[key]
				: hasPayloadValue
					? container.payload[key as keyof typeof container.payload]
					: undefined;
			if (valueSource !== undefined) {
				const foci = facets.get(key) as Map<string, number>;
				if (Array.isArray(valueSource)) {
					for (const value of valueSource) {
						foci.set(value, ((foci.get(value) as number) ?? 0) + 1);
					}
				} else {
					foci.set(valueSource, ((foci.get(valueSource) as number) ?? 0) + 1);
				}
			}
		}
	}
	return facets;
}

function computeRelevanceScore(
	indicator: Container<BinaryIndicatorPayload | IndicatorPayload>,
	containersRelatedToIndicator: Container[],
	container: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>
): number {
	const containerHasParentUsingIndicator = containersRelatedToIndicator.some(({ relation }) =>
		relation.find(
			({ predicate, subject }) =>
				predicate == predicates.enum['is-part-of'] && subject == container.guid
		)
	);

	const containerIsPartOfProgramUsingIndicator = containersRelatedToIndicator.some(({ relation }) =>
		relation.find(
			({ predicate, subject }) =>
				predicate == predicates.enum['is-part-of-program'] && subject == container.guid
		)
	);

	const containerIsInOrganizationUsingIndicator = containersRelatedToIndicator
		.filter(({ guid }) => guid != indicator.guid)
		.some(({ organization }) => container.organization == organization);

	let score = 0;

	if (containerHasParentUsingIndicator) {
		score += 2;
	} else if (containerIsPartOfProgramUsingIndicator) {
		score += 0.5;
	} else if (containerIsInOrganizationUsingIndicator) {
		score += 0.25;
	}

	const indicatorCategory = new Set(Object.values(indicator.payload.category).flatMap((v) => v));
	const containerCategory = new Set(Object.values(container.payload.category).flatMap((v) => v));

	if (indicatorCategory.union(containerCategory).size > 0) {
		const jaccardSimilarity =
			indicatorCategory.intersection(containerCategory).size /
			indicatorCategory.union(containerCategory).size;
		score += jaccardSimilarity;
	}

	return score;
}

export function scoreIndicatorsByRelevanceForGoalOrMeasure(
	indicators: Array<Container<BinaryIndicatorPayload | IndicatorPayload>>,
	containersRelatedToIndicators: Container[],
	container: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>
): Array<{ indicator: Container<BinaryIndicatorPayload | IndicatorPayload>; relevance: number }> {
	return indicators
		.map((i) => ({
			indicator: i,
			relevance: computeRelevanceScore(
				i,
				[
					...findConnected(i, containersRelatedToIndicators, [
						predicates.enum['is-measured-by'],
						predicates.enum['is-part-of'],
						predicates.enum['is-part-of-program']
					])
				],
				container
			)
		}))
		.toSorted((a, b) => b.relevance - a.relevance);
}

// Relevance scores can exceed 1, but are displayed capped at 1 with one
// decimal. The color is derived from the displayed value, so that a displayed
// 0.8 is never shown in a different color than another 0.8.
export function relevanceLevel(score: number): {
	value: number;
	color: 'green' | 'orange' | 'gray';
} {
	const value = Math.round(Math.min(Math.max(score, 0), 1) * 10) / 10;

	if (value >= 0.8) {
		return { value, color: 'green' };
	} else if (value >= 0.5) {
		return { value, color: 'orange' };
	} else {
		return { value, color: 'gray' };
	}
}

// Slope of the least-squares regression line through [year, value] points,
// e.g. wanted values of objectives or values of actual data, in value units
// per year. Undefined if there are fewer than two distinct years.
export function linearRegressionSlope(points: Array<[number, number]>): number | undefined {
	if (points.length < 2) {
		return undefined;
	}

	const meanX = points.reduce((sum, [x]) => sum + x, 0) / points.length;
	const meanY = points.reduce((sum, [, y]) => sum + y, 0) / points.length;

	let numerator = 0;
	let denominator = 0;
	for (const [x, y] of points) {
		numerator += (x - meanX) * (y - meanY);
		denominator += (x - meanX) ** 2;
	}

	return denominator === 0 ? undefined : numerator / denominator;
}

export type TrendDirection = -1 | 0 | 1;

// Direction of the regression line through [year, value] points. Undefined
// if no trend can be determined, which is different from a flat trend.
export function trendDirection(points: Array<[number, number]>): TrendDirection | undefined {
	const slope = linearRegressionSlope(points);
	return slope === undefined ? undefined : (Math.sign(slope) as TrendDirection);
}
