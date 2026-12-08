import { z } from 'zod';
import { predicates, type Predicate } from '$lib/models';
import { isStructuralPredicate, relationRules, ruleOf, symmetricPredicates } from '$lib/relations';
import { containerSummary } from '$lib/server/mcp/contracts/containers';
import { nextOffset, paginationInput } from '$lib/server/mcp/contracts/pagination';

export const listContainerRelationsInput = z.strictObject({
	guid: z.uuid().describe('Container whose direct relations should be listed.'),
	...paginationInput('relations'),
	predicates: z
		.array(predicates)
		.default([])
		.describe('Relation predicates to include; empty includes every predicate.')
});

export type ListContainerRelationsInput = z.infer<typeof listContainerRelationsInput>;

const containerRelation = z.strictObject({
	container: containerSummary.describe('The container at the other end of the relation.'),
	direction: z
		.enum(['incoming', 'outgoing'])
		.describe(
			'outgoing: the listed container is the subject ("listed predicate container"); incoming: it is the object ("container predicate listed").'
		),
	position: z
		.number()
		.int()
		.nonnegative()
		.describe(
			'Sort order among the children of the object for structural relations such as is-part-of-program; always 0 for semantic relations.'
		),
	predicate: z.string()
});

export const listContainerRelationsOutput = z.strictObject({
	nextOffset,
	relations: z.array(containerRelation)
});

export type ListContainerRelationsOutput = z.infer<typeof listContainerRelationsOutput>;

export const addContainerRelationToolName = 'add_container_relation';
export const removeContainerRelationToolName = 'remove_container_relation';

// Semantic relations as offered by the relation overlay of the web
// application. Structural relations such as is-part-of move containers and
// change permissions, so they are not changed through these tools.
export const mcpRelationPredicateValues = [
	predicates.enum['contributes-to'],
	predicates.enum['is-concrete-target-of'],
	predicates.enum['is-consistent-with'],
	predicates.enum['is-equivalent-to'],
	predicates.enum['is-inconsistent-with'],
	predicates.enum['is-prerequisite-for'],
	predicates.enum['is-sub-target-of'],
	predicates.enum['is-superordinate-of']
] as const satisfies readonly Predicate[];

function isIndicatorPredicate(predicate: string) {
	return ruleOf(predicate)?.kind === 'measurement';
}

// A rejected predicate is the moment an agent has the wrong idea of the data
// model, so the error points to the tool that does what it is after.
export const mcpRelationPredicates = z.enum(mcpRelationPredicateValues, {
	error: ({ input }) => {
		if (typeof input === 'string' && isIndicatorPredicate(input)) {
			return `${input} cannot be added or removed directly: indicators measure measures and goals through an effect or objective. Use attach_indicator.`;
		}
		if (typeof input === 'string' && isStructuralPredicate(input)) {
			return `${input} is a structural relation, which these tools do not change. Set it with parentRelations of create_container.`;
		}
		return `Only these semantic relations can be changed here: ${mcpRelationPredicateValues.join(', ')}.`;
	}
});

export type McpRelationPredicate = z.infer<typeof mcpRelationPredicates>;

// Relations that hold in both directions; the stored direction is irrelevant.
export const symmetricMcpRelationPredicates: ReadonlySet<string> = new Set<Predicate>(
	symmetricPredicates
);

const directedMcpRelationPredicates = mcpRelationPredicateValues.filter(
	(predicate) => !symmetricMcpRelationPredicates.has(predicate)
);

const symmetricMcpRelationPredicateValues = mcpRelationPredicateValues.filter((predicate) =>
	symmetricMcpRelationPredicates.has(predicate)
);

// "a", "a and b", "a, b and c".
function enumeration(values: readonly string[]) {
	return values.length > 1
		? `${values.slice(0, -1).join(', ')} and ${values.at(-1)}`
		: values.join('');
}

// The meaning of each semantic relation, for the descriptions of the tools.
export const mcpRelationPredicateMeanings = [
	...directedMcpRelationPredicates.map((predicate) => {
		const meaning = relationRules[predicate].meaning.replace(/\.$/, '');
		return `${predicate}: ${meaning.charAt(0).toLowerCase()}${meaning.slice(1)};`;
	}),
	...(symmetricMcpRelationPredicateValues.length > 0
		? [
				`${enumeration(symmetricMcpRelationPredicateValues)} ${symmetricMcpRelationPredicateValues.length > 1 ? 'hold' : 'holds'} in both directions.`
			]
		: [])
];

export const containerRelationChangeInput = z.strictObject({
	objectGuid: z.uuid().describe('Container the relation points to.'),
	predicate: mcpRelationPredicates.describe(
		['The relation reads as "subject predicate object":', ...mcpRelationPredicateMeanings].join(' ')
	),
	subjectGuid: z.uuid().describe('Container the relation starts from.')
});

export type ContainerRelationChangeInput = z.infer<typeof containerRelationChangeInput>;

export const containerRelationChangeOutput = z.strictObject({
	changed: z
		.boolean()
		.describe(
			'False if nothing had to change: the relation already existed or was already absent.'
		),
	relation: z
		.strictObject({ objectGuid: z.uuid(), predicate: z.string(), subjectGuid: z.uuid() })
		.describe('The relation as stored; symmetric relations may be stored in the other direction.')
});

export type ContainerRelationChangeOutput = z.infer<typeof containerRelationChangeOutput>;
