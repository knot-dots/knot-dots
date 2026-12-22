import {
	type AnyPayload,
	type Container,
	type PayloadType,
	type Predicate,
	type ProgramPayload,
	isTemplateContainer,
	payloadTypes,
	predicates,
	templatablePayloadTypes
} from './models.ts';

export type Node = Pick<Container<AnyPayload>, 'guid' | 'relation'>;

/** Types whose detail view shows sections, where sections can be added. */
export const typesWithSections = [
	payloadTypes.enum.binary_indicator,
	payloadTypes.enum.event,
	payloadTypes.enum.goal,
	payloadTypes.enum.help,
	payloadTypes.enum.indicator,
	payloadTypes.enum.indicator_list,
	payloadTypes.enum.knowledge,
	payloadTypes.enum.measure,
	payloadTypes.enum.organization,
	payloadTypes.enum.organizational_unit,
	payloadTypes.enum.page,
	payloadTypes.enum.post,
	payloadTypes.enum.program,
	payloadTypes.enum.report,
	payloadTypes.enum.resource_data,
	payloadTypes.enum.resource_v2,
	payloadTypes.enum.rule,
	payloadTypes.enum.simple_measure,
	payloadTypes.enum.task,
	payloadTypes.enum.teaser
] as const satisfies readonly PayloadType[];

// Indicators are shared: goals and measures reach them through objectives and
// effects, so they never belong to a hierarchy themselves. Neither do the cards
// and lists of indicators, which dashboards share.
const typesWithoutStructuralParent: readonly PayloadType[] = [
	payloadTypes.enum.binary_indicator,
	payloadTypes.enum.indicator,
	payloadTypes.enum.indicator_card,
	payloadTypes.enum.indicator_list
];

export function mayHaveStructuralParent(payloadType: PayloadType) {
	return !typesWithoutStructuralParent.includes(payloadType);
}

/** What a relation connects, and what it does. */
type RelationKind =
	/** Places the subject below the object. */
	| 'hierarchy'
	/** Shows the subject as a section of the object. */
	| 'section'
	/** States how the contents of two objects relate. */
	| 'semantic'
	/** Links an objective or effect to the indicator that measures it. */
	| 'measurement'
	/** Offers a template for the objects created in a scope. */
	| 'scope'
	/** Takes over a program in another organization or organizational unit. */
	| 'adoption'
	/** Records what a copy was made from. */
	| 'provenance'
	/** Relates a user to an object as a member; stored apart from relations between containers. */
	| 'membership'
	/** Relates a user to an object they created; stored apart from relations between containers. */
	| 'authorship';

/** Subjects of one set of types may have objects of another. */
interface TypePairs {
	subjects: readonly PayloadType[];
	objects: readonly PayloadType[];
}

export interface RelationRule {
	kind: RelationKind;
	/** What "subject predicate object" states. */
	meaning: string;
	/** The types a subject and its object may have. Without it, their types are not restricted. */
	types?: readonly TypePairs[];
	/** Conditions on the object beyond its type. */
	when?: (subjectType: PayloadType, object: Pick<Container<AnyPayload>, 'payload'>) => boolean;
	/** Holds in both directions, whichever is stored. */
	symmetric?: true;
	/** Places the subject below the object: it is copied along with the object, ordered by position. */
	structural?: {
		/** Whether the grants of the object govern the subject. */
		governsPermissions: boolean;
	};
	/**
	 * Set only by the server: when the subject is created or copied, or, for an inclusion, through
	 * the relation endpoint or by copying the including scope, under the rules for including
	 * templates. A new revision cannot change it, and the relation endpoint only an inclusion.
	 */
	protected?: 'creation' | 'copy' | 'inclusion';
}

/**
 * Which relations exist, between which types and under which conditions.
 *
 * The rules describe the relations the application creates today. The creation of containers
 * through MCP checks the types of parents against them, and the section catalog offers sections
 * only to the parents they allow and decides with them which sections become part of a program.
 */
export const relationRules = {
	[predicates.enum['is-part-of']]: {
		kind: 'hierarchy',
		meaning: 'The subject is below the object in its hierarchy.',
		types: [
			{
				// Effects of a goal only if the goal belongs to a measure, see $lib/sectionCatalog.
				subjects: [payloadTypes.enum.effect],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			},
			{
				subjects: [payloadTypes.enum.goal],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			},
			{ subjects: [payloadTypes.enum.knowledge], objects: [payloadTypes.enum.knowledge] },
			{
				subjects: [payloadTypes.enum.measure, payloadTypes.enum.simple_measure],
				objects: [payloadTypes.enum.goal, payloadTypes.enum.measure]
			},
			{ subjects: [payloadTypes.enum.objective], objects: [payloadTypes.enum.goal] },
			// Units below a unit, and teams.
			{
				subjects: [payloadTypes.enum.organizational_unit],
				objects: [payloadTypes.enum.organizational_unit]
			},
			{
				subjects: [payloadTypes.enum.resource],
				objects: [payloadTypes.enum.measure, payloadTypes.enum.simple_measure]
			},
			{
				// Budgets of goals, allocations of measures and the total budgets of an organization
				// or unit.
				subjects: [payloadTypes.enum.resource_data],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.measure,
					payloadTypes.enum.organization,
					payloadTypes.enum.organizational_unit,
					payloadTypes.enum.simple_measure
				]
			},
			{ subjects: [payloadTypes.enum.rule], objects: [payloadTypes.enum.goal] },
			{
				subjects: [payloadTypes.enum.task],
				objects: [payloadTypes.enum.goal, payloadTypes.enum.measure, payloadTypes.enum.task]
			},
			{ subjects: [payloadTypes.enum.teaser], objects: [payloadTypes.enum.teaser_collection] },
			{ subjects: [payloadTypes.enum.term], objects: [payloadTypes.enum.term] }
		],
		structural: { governsPermissions: true }
	},
	[predicates.enum['is-part-of-program']]: {
		kind: 'hierarchy',
		meaning:
			'The subject is part of the program, and also a section of it, which shows it in the program.',
		types: [
			{
				subjects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.knowledge,
					payloadTypes.enum.measure,
					payloadTypes.enum.rule,
					payloadTypes.enum.simple_measure
				],
				objects: [payloadTypes.enum.program]
			}
		],
		// Only of the chapter types the program is set up with.
		when: (subjectType, object) =>
			(object.payload as ProgramPayload).chapterType.some((type) => type === subjectType),
		structural: { governsPermissions: true }
	},
	[predicates.enum['is-part-of-measure']]: {
		kind: 'hierarchy',
		meaning: 'The subject belongs to the measure, such as its goals, tasks and resources.',
		types: [
			{
				// Terms and categories have a hierarchy of their own.
				subjects: payloadTypes.options.filter(
					(type) =>
						mayHaveStructuralParent(type) &&
						type !== payloadTypes.enum.category &&
						type !== payloadTypes.enum.term
				),
				objects: [payloadTypes.enum.measure, payloadTypes.enum.simple_measure]
			}
		],
		structural: { governsPermissions: true }
	},
	[predicates.enum['is-part-of-category']]: {
		kind: 'hierarchy',
		meaning: 'The term is a value of the category.',
		types: [{ subjects: [payloadTypes.enum.term], objects: [payloadTypes.enum.category] }],
		// Categories belong to their organization, not to a team.
		structural: { governsPermissions: false }
	},
	[predicates.enum['is-section-of']]: {
		kind: 'section',
		meaning: 'The subject is shown as a section of the object, at its position.',
		// The "Add section" menu offers no other sections, see $lib/sectionCatalog.
		types: [
			{
				subjects: [
					payloadTypes.enum.col_content,
					payloadTypes.enum.custom_collection,
					payloadTypes.enum.file_collection,
					payloadTypes.enum.html,
					payloadTypes.enum.image,
					payloadTypes.enum.indicator_dashboard,
					payloadTypes.enum.info_box,
					payloadTypes.enum.quote,
					payloadTypes.enum.teaser,
					payloadTypes.enum.teaser_highlight,
					payloadTypes.enum.text
				],
				objects: typesWithSections
			},
			{
				subjects: [
					payloadTypes.enum.administrative_area_basic_data,
					payloadTypes.enum.indicator_collection,
					payloadTypes.enum.map,
					payloadTypes.enum.program_collection
				],
				objects: [payloadTypes.enum.organization, payloadTypes.enum.organizational_unit]
			},
			{
				subjects: [payloadTypes.enum.chapter],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.knowledge,
					payloadTypes.enum.measure,
					payloadTypes.enum.program,
					payloadTypes.enum.report,
					payloadTypes.enum.rule,
					payloadTypes.enum.simple_measure
				]
			},
			{
				subjects: [payloadTypes.enum.demographic_data],
				objects: [payloadTypes.enum.organizational_unit]
			},
			// The indicators of a list, as figures or a table and as cards.
			{
				subjects: [
					payloadTypes.enum.indicator_collection,
					payloadTypes.enum.indicator_list_figures
				],
				objects: [payloadTypes.enum.indicator_list]
			},
			{
				subjects: [payloadTypes.enum.effect_collection],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			},
			{
				subjects: [payloadTypes.enum.goal_collection, payloadTypes.enum.resource_collection],
				objects: [payloadTypes.enum.measure, payloadTypes.enum.simple_measure]
			},
			{
				subjects: [payloadTypes.enum.ignite_video],
				objects: [payloadTypes.enum.event, payloadTypes.enum.help, payloadTypes.enum.post]
			},
			{
				subjects: [payloadTypes.enum.measure_collection],
				objects: [
					payloadTypes.enum.measure,
					payloadTypes.enum.organization,
					payloadTypes.enum.organizational_unit
				]
			},
			{ subjects: [payloadTypes.enum.objective_collection], objects: [payloadTypes.enum.goal] },
			{
				subjects: [payloadTypes.enum.progress],
				objects: [payloadTypes.enum.goal, payloadTypes.enum.measure]
			},
			{
				subjects: [payloadTypes.enum.resource_data_collection],
				objects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			},
			{
				subjects: [payloadTypes.enum.summary],
				objects: [
					payloadTypes.enum.event,
					payloadTypes.enum.goal,
					payloadTypes.enum.indicator,
					payloadTypes.enum.knowledge,
					payloadTypes.enum.measure,
					payloadTypes.enum.report,
					payloadTypes.enum.rule
				]
			},
			{
				subjects: [payloadTypes.enum.task_collection],
				objects: [payloadTypes.enum.goal, payloadTypes.enum.measure, payloadTypes.enum.task]
			},
			{
				subjects: [payloadTypes.enum.teaser_collection],
				objects: [
					payloadTypes.enum.organization,
					payloadTypes.enum.organizational_unit,
					payloadTypes.enum.page
				]
			},
			// The parts of a program, see is-part-of-program.
			{
				subjects: [
					payloadTypes.enum.goal,
					payloadTypes.enum.knowledge,
					payloadTypes.enum.measure,
					payloadTypes.enum.rule,
					payloadTypes.enum.simple_measure
				],
				objects: [payloadTypes.enum.program]
			}
		],
		structural: { governsPermissions: true }
	},
	[predicates.enum['contributes-to']]: {
		kind: 'semantic',
		meaning: 'The subject contributes to the object.'
	},
	[predicates.enum['implies']]: {
		kind: 'semantic',
		meaning: 'The subject implies the object.'
	},
	[predicates.enum['is-affected-by']]: {
		kind: 'semantic',
		meaning: 'The subject is affected by the object.'
	},
	[predicates.enum['is-concrete-target-of']]: {
		kind: 'semantic',
		meaning: 'The subject is a concrete target of the object.'
	},
	[predicates.enum['is-consistent-with']]: {
		kind: 'semantic',
		meaning: 'The subject is consistent with the object.',
		symmetric: true
	},
	[predicates.enum['is-duplicate-of']]: {
		kind: 'semantic',
		meaning: 'The subject is a duplicate of the object.'
	},
	[predicates.enum['is-equivalent-to']]: {
		kind: 'semantic',
		meaning: 'The subject is equivalent to the object.',
		symmetric: true
	},
	[predicates.enum['is-inconsistent-with']]: {
		kind: 'semantic',
		meaning: 'The subject is inconsistent with the object.',
		symmetric: true
	},
	[predicates.enum['is-prerequisite-for']]: {
		kind: 'semantic',
		meaning: 'The subject is a prerequisite for the object.'
	},
	[predicates.enum['is-sub-target-of']]: {
		kind: 'semantic',
		meaning: 'The subject is a sub-target of the object.'
	},
	[predicates.enum['is-superordinate-of']]: {
		kind: 'semantic',
		meaning: 'The subject is superordinate to the object.'
	},
	[predicates.enum['is-measured-by']]: {
		kind: 'measurement',
		meaning: 'The effect is measured by the indicator.',
		types: [
			{
				subjects: [payloadTypes.enum.effect],
				objects: [payloadTypes.enum.binary_indicator, payloadTypes.enum.indicator]
			}
		]
	},
	[predicates.enum['is-objective-for']]: {
		kind: 'measurement',
		meaning: 'The objective is an objective for the indicator.',
		types: [
			{
				subjects: [payloadTypes.enum.objective],
				objects: [payloadTypes.enum.binary_indicator, payloadTypes.enum.indicator]
			}
		]
	},
	[predicates.enum['is-provided-by']]: {
		kind: 'scope',
		meaning: 'The template is provided by the program or measure, for the objects created there.',
		types: [
			{
				subjects: templatablePayloadTypes,
				objects: [
					payloadTypes.enum.program,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			}
		],
		protected: 'creation'
	},
	[predicates.enum['is-included-in']]: {
		kind: 'scope',
		meaning:
			'The template, maintained elsewhere, is included in the scope: offered read-only for the objects created there.',
		types: [
			{
				subjects: templatablePayloadTypes,
				objects: [
					payloadTypes.enum.organization,
					payloadTypes.enum.organizational_unit,
					payloadTypes.enum.program,
					payloadTypes.enum.measure,
					payloadTypes.enum.simple_measure
				]
			}
		],
		protected: 'inclusion'
	},
	[predicates.enum['is-adopted-by']]: {
		kind: 'adoption',
		meaning: 'The program is adopted by the organization or organizational unit.',
		types: [
			{
				subjects: [payloadTypes.enum.program],
				objects: [payloadTypes.enum.organization, payloadTypes.enum.organizational_unit]
			}
		]
	},
	[predicates.enum['is-copy-of']]: {
		kind: 'provenance',
		meaning: 'The subject is a copy of the object.',
		protected: 'copy'
	},
	[predicates.enum['is-individual-profile-of']]: {
		kind: 'provenance',
		meaning: 'The organizational unit is the individual profile copied from the object.',
		types: [
			{
				subjects: [payloadTypes.enum.organizational_unit],
				objects: [payloadTypes.enum.organizational_unit]
			}
		],
		protected: 'copy'
	},
	[predicates.enum['is-admin-of']]: {
		kind: 'membership',
		meaning: 'The user administers the object.'
	},
	[predicates.enum['is-collaborator-of']]: {
		kind: 'membership',
		meaning: 'The user collaborates on the object.'
	},
	[predicates.enum['is-head-of']]: {
		kind: 'membership',
		meaning: 'The user heads the object.'
	},
	[predicates.enum['is-member-of']]: {
		kind: 'membership',
		meaning: 'The user is a member of the object.'
	},
	[predicates.enum['is-creator-of']]: {
		kind: 'authorship',
		meaning: 'The user created the object.'
	}
} as const satisfies Record<Predicate, RelationRule>;

const rules: Record<Predicate, RelationRule> = relationRules;

/** The rule of a predicate, if it is one. */
export function ruleOf(predicate: string): RelationRule | undefined {
	return Object.hasOwn(rules, predicate) ? rules[predicate as Predicate] : undefined;
}

// Frozen, since the lists are shared by every request on the server.
function predicatesWhere(test: (rule: RelationRule) => boolean): readonly Predicate[] {
	return Object.freeze(
		(Object.keys(rules) as Predicate[]).filter((predicate) => test(rules[predicate]))
	);
}

export type StructuralPredicate = {
	[P in Predicate]: (typeof relationRules)[P] extends { structural: object } ? P : never;
}[Predicate];

/** Relations that place the subject below the object. */
export const structuralPredicates = predicatesWhere(
	({ structural }) => structural !== undefined
) as readonly StructuralPredicate[];

export function isStructuralPredicate(predicate: string): predicate is StructuralPredicate {
	return (structuralPredicates as readonly string[]).includes(predicate);
}

/** Whether the container is a template that is not placed below another container. */
export function isTemplateRoot(container: Container<AnyPayload>) {
	return (
		isTemplateContainer(container) &&
		!container.relation.some(
			({ predicate, subject }) => subject === container.guid && isStructuralPredicate(predicate)
		)
	);
}

/** Relations to a parent whose grants govern the subject, along which grants are inherited. */
export const hierarchyPredicates = predicatesWhere(
	({ structural }) => structural?.governsPermissions === true
);

export function isHierarchyPredicate(predicate: string) {
	return (hierarchyPredicates as readonly string[]).includes(predicate);
}

/** Relations of users that make an object a team of its own. */
export const membershipPredicates = predicatesWhere(({ kind }) => kind === 'membership');

export const symmetricPredicates = predicatesWhere(({ symmetric }) => symmetric === true);

/** Relations that only the server sets, see RelationRule.protected. */
export function isProtectedContainerRelationPredicate(predicate: string) {
	return ruleOf(predicate)?.protected !== undefined;
}

/** Relations that only the copying of containers sets. */
export const serverOwnedCopyRelationPredicates = predicatesWhere(
	(rule) => rule.protected === 'copy'
);

export function isServerOwnedCopyRelationPredicate(predicate: string) {
	return (serverOwnedCopyRelationPredicates as readonly string[]).includes(predicate);
}

/** Relations that include templates, set through the relation endpoint under their own rules. */
export function isInclusionRelationPredicate(predicate: string) {
	return ruleOf(predicate)?.protected === 'inclusion';
}

/** The types the object of a relation may have when its subject has the given type. */
export function parentTypesOf(type: PayloadType, predicate: Predicate): PayloadType[] {
	return [
		...new Set(
			(rules[predicate].types ?? [])
				.filter(({ subjects }) => subjects.includes(type))
				.flatMap(({ objects }) => objects)
		)
	];
}

/** The types the object of a relation may have, by the type of its subject. */
export function parentTypesByType<T extends PayloadType>(
	types: readonly T[],
	predicate: Predicate
) {
	return Object.fromEntries(types.map((type) => [type, parentTypesOf(type, predicate)])) as Record<
		T,
		PayloadType[]
	>;
}

/** The types the object of a relation may have, whatever its subject. */
export function objectTypesOf(predicate: Predicate): PayloadType[] {
	return [...new Set((rules[predicate].types ?? []).flatMap(({ objects }) => objects))];
}

/** Whether an object of the type may have the relation to the object, by type and condition. */
export function mayRelate(
	subjectType: PayloadType,
	predicate: Predicate,
	object: Pick<Container<AnyPayload>, 'payload'>
) {
	const { types, when } = rules[predicate];
	return (
		(types === undefined || parentTypesOf(subjectType, predicate).includes(object.payload.type)) &&
		(when?.(subjectType, object) ?? true)
	);
}

export function relatedSubjectNodesByPredicate<T extends Node>(
	container: Node,
	predicate: Predicate,
	containers: Array<T>
) {
	const subjects = new Set(
		container.relation
			.filter((relation) => relation.predicate === predicate)
			.map(({ subject }) => subject)
	);
	return containers.filter(({ guid }) => guid !== container.guid && subjects.has(guid));
}

export function relatedObjectNodesByPredicate<T extends Node>(
	container: Node,
	predicate: Predicate,
	containers: Array<T>
) {
	const objects = new Set(
		container.relation
			.filter((relation) => relation.predicate === predicate)
			.map(({ object }) => object)
	);
	return containers.filter(({ guid }) => guid !== container.guid && objects.has(guid));
}

export function hasSection<T extends Container<AnyPayload>>(container: Node, containers: T[]): T[] {
	return relatedSubjectNodesByPredicate(container, predicates.enum['is-section-of'], containers);
}

export function sectionOf<T extends Container<AnyPayload>>(
	container: Node,
	containers: T[]
): T | undefined {
	return relatedObjectNodesByPredicate(container, predicates.enum['is-section-of'], containers)[0];
}

/** The containers that are part of the container, in the order they are given. */
export function hasPart<T extends Container<AnyPayload>>(container: Node, containers: T[]): T[] {
	return relatedSubjectNodesByPredicate(container, predicates.enum['is-part-of'], containers);
}

/** The containers that belong to the measure, such as its goals, in the order they are given. */
export function hasMeasurePart<T extends Container<AnyPayload>>(
	container: Node,
	containers: T[]
): T[] {
	return relatedSubjectNodesByPredicate(
		container,
		predicates.enum['is-part-of-measure'],
		containers
	);
}

/** The container the container is part of, if any. */
export function partOf<T extends Container<AnyPayload>>(
	container: Node,
	containers: T[]
): T | undefined {
	return relatedObjectNodesByPredicate(container, predicates.enum['is-part-of'], containers)[0];
}

export function addRelation(subject: Node, predicate: Predicate, object: Node) {
	const position =
		(subject.relation.findLast((r) => r.predicate === predicate && r.object === object.guid)
			?.position ?? -1) + 1;
	subject.relation = [
		...subject.relation,
		{ subject: subject.guid, predicate, object: object.guid, position }
	];
	object.relation = [
		...object.relation,
		{ subject: subject.guid, predicate, object: object.guid, position }
	];
}
