import { expect, test } from 'vitest';
import { z } from 'zod';
import {
	type AnyPayload,
	type Container,
	container,
	type EffectPayload,
	findDescendants,
	getTemplateProviderGuids,
	getPayloadSchema,
	grantSetForRole,
	isMemberOrTeamMemberOf,
	memberRoleFromGrantSet,
	memberRoleMatchingGrantSet,
	type IndicatorDashboardPayload,
	type IndicatorPayload,
	linearRegressionSlope,
	type MeasurePayload,
	memberRoleFromPredicates,
	memberRoleOf,
	memberRoles,
	organizationPayload,
	type PayloadType,
	payloadTypes,
	predicates,
	type ProgramPayload,
	type Relation,
	relevanceLevel,
	scoreIndicatorsByRelevanceForGoalOrMeasure,
	trendDirection,
	units,
	type UserGrants,
	userRelationsForMemberRole
} from '$lib/models';
import { addRelation, isTemplateRoot } from '$lib/relations';

test('resolves the canonical schema for every payload type', () => {
	for (const payloadType of payloadTypes.options) {
		expect(getPayloadSchema(payloadType).shape.type.value).toBe(payloadType);
	}
});

const organizationOne = '1d048b81-780a-41ad-813e-5111a23099fb';

const organizationTwo = 'f6709c05-a072-4f6b-ab35-ec26eeb9dfc6';

const testContainer = container.extend({
	organizational_unit: z.uuid().nullable().default(null),
	realm: z.string().default(''),
	revision: z.number().default(0),
	valid_currently: z.boolean().default(true),
	valid_from: z.date().default(new Date())
});

const indicatorOne = testContainer.parse({
	guid: 'a94a926f-d156-45d2-961f-f55f5bcdb004',
	managed_by: organizationOne,
	organization: organizationOne,
	payload: {
		category: {},
		title: 'Water Consumption',
		type: payloadTypes.enum.indicator,
		unit: units.enum['unit.cubic_meter']
	}
}) as Container<IndicatorPayload>;

const indicatorTwo = testContainer.parse({
	guid: '69e732e4-fb80-44e8-a465-00b593843764',
	managed_by: organizationOne,
	organization: organizationOne,
	payload: {
		category: {},
		title: 'Waste',
		type: payloadTypes.enum.indicator,
		unit: units.enum['unit.kilogram_per_capita']
	}
}) as Container<IndicatorPayload>;

const indicatorThree = testContainer.parse({
	guid: '108e39e2-a139-4744-8f37-3203eb9ef3c6',
	organization: organizationTwo,
	managed_by: organizationTwo,
	payload: {
		category: {
			sdg: ['sdg.01'],
			topic: ['topic.resilience']
		},
		title: 'Resilience Index',
		type: payloadTypes.enum.indicator,
		unit: units.enum['unit.percent']
	}
}) as Container<IndicatorPayload>;

const program = testContainer.parse({
	guid: 'f27b7194-1669-444a-ac0d-6380ed80e619',
	managed_by: organizationOne,
	organization: organizationOne,
	payload: {
		category: {},
		title: 'Sustainability Strategy',
		type: payloadTypes.enum.program
	}
}) as Container<ProgramPayload>;

const measure = testContainer.parse({
	guid: '306617a4-32fe-4fb7-9fef-089518a585fa',
	managed_by: organizationOne,
	organization: organizationOne,
	payload: {
		category: {},
		title: 'Reduce water consumption',
		type: payloadTypes.enum.measure
	}
}) as Container<MeasurePayload>;

const effect = testContainer.parse({
	guid: '304bd9e4-55d9-410f-93fb-38a152635b64',
	managed_by: organizationOne,
	organization: organizationOne,
	payload: {
		title: indicatorOne.payload.title,
		type: payloadTypes.enum.effect
	}
}) as Container<EffectPayload>;

addRelation(effect, predicates.enum['is-part-of'], measure);
addRelation(effect, predicates.enum['is-measured-by'], indicatorOne);
addRelation(measure, predicates.enum['is-part-of-program'], program);

test('indicator suggested for sub-measure', () => {
	const subMeasure = testContainer.parse({
		guid: '0bcd6298-aa19-4d2f-9e0e-7d9e54ee48aa',
		managed_by: organizationOne,
		organization: organizationOne,
		payload: {
			category: {
				sdg: ['sdg.01', 'sdg.06'],
				topic: ['topic.resilience', 'topic.water']
			},
			title: 'Reduce water consumption in public households',
			type: payloadTypes.enum.measure
		}
	}) as Container<MeasurePayload>;

	addRelation(subMeasure, predicates.enum['is-part-of'], measure);
	addRelation(subMeasure, predicates.enum['is-part-of-program'], program);

	// The expected order of suggestions is:
	// 1. indicatorOne due to the parent of the measure using the same indicator (score: 2)
	// 2. indicatorThree due to the indicator and the measure having 2 out of 4 categories in common (score: 0.5)
	// 3. indicatorTwo due to the indicator having nothing in common with the measure (score: 0)
	const expectedSuggestions = [indicatorOne, indicatorThree, indicatorTwo];

	const actualSuggestions = scoreIndicatorsByRelevanceForGoalOrMeasure(
		[indicatorTwo, indicatorThree, indicatorOne],
		[program, measure, effect],
		subMeasure
	);

	expect(actualSuggestions.map(({ indicator }) => indicator.guid)).toEqual(
		expectedSuggestions.map(({ guid }) => guid)
	);
	expect(actualSuggestions.map(({ relevance }) => relevance)).toEqual([2, 0.5, 0]);
});

test('indicator suggested for measure in program using indicator', () => {
	const anotherMeasure = testContainer.parse({
		guid: '09237e4f-0150-493f-a572-815ebe2c363a',
		managed_by: organizationOne,
		organization: organizationOne,
		payload: {
			category: {
				sdg: ['sdg.01', 'sdg.06', 'sdg.14'],
				topic: ['topic.resilience', 'topic.water']
			},
			title: 'Rewild the local river',
			type: payloadTypes.enum.measure
		}
	}) as Container<MeasurePayload>;

	addRelation(anotherMeasure, predicates.enum['is-part-of-program'], program);

	// The expected order of suggestions is:
	// 1. indicatorOne due to the program of the measure using the same indicator (score: 0.5)
	// 2. indicatorThree due to the indicator and the measure having 2 out of 5 categories in common (score: 0.4)
	// 3. indicatorTwo due to the indicator having nothing in common with the measure (score: 0)
	const expectedSuggestions = [indicatorOne, indicatorThree, indicatorTwo];

	const actualSuggestions = scoreIndicatorsByRelevanceForGoalOrMeasure(
		[indicatorTwo, indicatorThree, indicatorOne],
		[program, measure, effect],
		anotherMeasure
	);

	expect(actualSuggestions.map(({ indicator }) => indicator.guid)).toEqual(
		expectedSuggestions.map(({ guid }) => guid)
	);
	expect(actualSuggestions.map(({ relevance }) => relevance)).toEqual([0.5, 0.4, 0]);
});

test.each([
	[3, 1, 'green'],
	[0.8, 0.8, 'green'],
	[0.79, 0.8, 'green'],
	[0.74, 0.7, 'orange'],
	[0.5, 0.5, 'orange'],
	[0.44, 0.4, 'gray'],
	[0, 0, 'gray']
])('relevance score %s is displayed as %s in %s', (score, value, color) => {
	expect(relevanceLevel(score)).toEqual({ value, color });
});

test('memberRoleOf picks the highest role from the user relations', () => {
	const observer = '7db24631-935d-4e35-a6d5-5db07f0f4d75';
	const collaborator = '0a4b09c1-92a9-4fa3-8912-1e37c8f38fd5';
	const admin = 'c2b0f442-e0d7-4826-9b17-6ba1e60d8cf9';
	const outsider = 'e9a1bfe4-0000-4000-8000-000000000000';

	const scope = testContainer.parse({
		guid: '52b28d20-2a11-4c1c-9b45-ffae9ac9f2a8',
		managed_by: organizationOne,
		organization: organizationOne,
		payload: { title: 'Scope', type: payloadTypes.enum.measure },
		user: [
			{ predicate: predicates.enum['is-member-of'], subject: observer },
			{ predicate: predicates.enum['is-member-of'], subject: collaborator },
			{ predicate: predicates.enum['is-collaborator-of'], subject: collaborator },
			{ predicate: predicates.enum['is-member-of'], subject: admin },
			{ predicate: predicates.enum['is-head-of'], subject: admin },
			{ predicate: predicates.enum['is-admin-of'], subject: admin }
		]
	}) as Container<MeasurePayload>;

	expect(memberRoleOf({ guid: observer }, scope)).toBe(memberRoles.enum.observer);
	expect(memberRoleOf({ guid: collaborator }, scope)).toBe(memberRoles.enum.collaborator);
	expect(memberRoleOf({ guid: admin }, scope)).toBe(memberRoles.enum.administrator);
	expect(memberRoleOf({ guid: outsider }, scope)).toBeNull();
});

test('userRelationsForMemberRole builds the role relations of a subject', () => {
	const subject = '7db24631-935d-4e35-a6d5-5db07f0f4d75';
	expect(userRelationsForMemberRole(memberRoles.enum.observer, subject)).toEqual([
		{ predicate: predicates.enum['is-member-of'], subject }
	]);
	expect(userRelationsForMemberRole(memberRoles.enum.collaborator, subject)).toEqual([
		{ predicate: predicates.enum['is-member-of'], subject },
		{ predicate: predicates.enum['is-collaborator-of'], subject }
	]);
	expect(userRelationsForMemberRole(memberRoles.enum.administrator, subject)).toEqual([
		{ predicate: predicates.enum['is-member-of'], subject },
		{ predicate: predicates.enum['is-admin-of'], subject }
	]);
});

test('grantSetForRole maps each role to its grants per target', () => {
	expect(grantSetForRole(memberRoles.enum.observer)).toEqual({
		self: ['read'],
		subordinates: ['read']
	});
	expect(grantSetForRole(memberRoles.enum.collaborator)).toEqual({
		self: ['read', 'update'],
		subordinates: ['read', 'update', 'create', 'delete']
	});
	// heads deliberately lack manage-users on the object itself
	expect(grantSetForRole(memberRoles.enum.head)).toEqual({
		self: ['read', 'update'],
		subordinates: ['read', 'update', 'create', 'delete', 'manage-users']
	});
	expect(grantSetForRole(memberRoles.enum.administrator)).toEqual({
		self: ['read', 'update', 'manage-users'],
		subordinates: ['read', 'update', 'create', 'delete', 'manage-users']
	});
});

test('memberRoleFromGrantSet derives the largest contained role', () => {
	expect(memberRoleFromGrantSet({ self: [], subordinates: [] })).toBeNull();
	expect(memberRoleFromGrantSet(grantSetForRole(memberRoles.enum.observer))).toBe(
		memberRoles.enum.observer
	);
	expect(memberRoleFromGrantSet(grantSetForRole(memberRoles.enum.head))).toBe(
		memberRoles.enum.head
	);
	// every kind on both targets counts as an administrator
	expect(memberRoleFromGrantSet(grantSetForRole(memberRoles.enum.administrator))).toBe(
		memberRoles.enum.administrator
	);
	// a custom set falls back to the largest contained role
	expect(
		memberRoleFromGrantSet({ self: ['read', 'update'], subordinates: ['read', 'delete'] })
	).toBe(memberRoles.enum.observer);
	expect(memberRoleFromGrantSet({ self: [], subordinates: ['delete'] })).toBe(
		memberRoles.enum.observer
	);
});

test('memberRoleMatchingGrantSet recognizes exact role sets only', () => {
	expect(memberRoleMatchingGrantSet(grantSetForRole(memberRoles.enum.collaborator))).toBe(
		memberRoles.enum.collaborator
	);
	expect(memberRoleMatchingGrantSet(grantSetForRole(memberRoles.enum.administrator))).toBe(
		memberRoles.enum.administrator
	);
	// custom sets show as user-defined
	expect(
		memberRoleMatchingGrantSet({ self: ['read'], subordinates: ['read', 'delete'] })
	).toBeNull();
});

test('memberRoleFromPredicates picks the highest role', () => {
	expect(memberRoleFromPredicates([])).toBeNull();
	expect(memberRoleFromPredicates([predicates.enum['is-member-of']])).toBe(
		memberRoles.enum.observer
	);
	expect(
		memberRoleFromPredicates([
			predicates.enum['is-member-of'],
			predicates.enum['is-collaborator-of']
		])
	).toBe(memberRoles.enum.collaborator);
	expect(
		memberRoleFromPredicates([predicates.enum['is-head-of'], predicates.enum['is-member-of']])
	).toBe(memberRoles.enum.head);
	expect(
		memberRoleFromPredicates([
			predicates.enum['is-admin-of'],
			predicates.enum['is-head-of'],
			predicates.enum['is-member-of']
		])
	).toBe(memberRoles.enum.administrator);
});

const templateRootGuid = 'cf20d9df-b4dc-43ce-bee1-625c065be97e';
const templateParentGuid = 'e155f737-e2f8-48bd-bf13-4c71fd8939e5';
const templateChildGuid = 'e9844538-491d-44cf-8cae-3095b5525127';

function templateRelation(
	subject: string,
	predicate: Relation['predicate'],
	object: string
): Relation {
	return { object, position: 0, predicate, subject };
}

test('recognizes a template without an outgoing structural relation as a root', () => {
	expect(
		isTemplateRoot({
			...measure,
			guid: templateRootGuid,
			payload: { ...measure.payload, template: true },
			relation: [
				templateRelation(
					templateChildGuid,
					predicates.enum['is-part-of-program'],
					templateRootGuid
				),
				templateRelation(templateRootGuid, predicates.enum['is-copy-of'], templateParentGuid),
				templateRelation(templateRootGuid, predicates.enum['is-provided-by'], templateParentGuid)
			]
		})
	).toBe(true);
});

test('rejects a template with an outgoing structural relation as a root', () => {
	expect(
		isTemplateRoot({
			...measure,
			guid: templateRootGuid,
			payload: { ...measure.payload, template: true },
			relation: [
				templateRelation(templateRootGuid, predicates.enum['is-section-of'], templateParentGuid)
			]
		})
	).toBe(false);
});

test('rejects a non-template without a structural parent as a template root', () => {
	expect(
		isTemplateRoot({
			...measure,
			guid: templateRootGuid,
			payload: { ...measure.payload, template: false },
			relation: []
		})
	).toBe(false);
});

test('returns only programs targeted by outgoing availability relations', () => {
	expect(
		getTemplateProviderGuids({
			...measure,
			guid: templateRootGuid,
			relation: [
				templateRelation(templateRootGuid, predicates.enum['is-provided-by'], templateParentGuid),
				templateRelation(templateChildGuid, predicates.enum['is-provided-by'], templateRootGuid),
				templateRelation(templateRootGuid, predicates.enum['is-copy-of'], templateChildGuid)
			]
		})
	).toEqual([templateParentGuid]);
});

const programOneGuid = '5a6d4c4e-0f3a-4d2b-9a3c-1c2d3e4f5a6b';
const programTwoGuid = '6b7e5d5f-1a4b-4e3c-8b4d-2d3e4f5a6b7c';
const sharedGoalGuid = '7c8f6e60-2b5c-4f4d-9c5e-3e4f5a6b7c8d';
const exclusiveGoalGuid = '8d907f71-3c6d-4a5e-8d6f-4f5a6b7c8d9e';
const childOfSharedGuid = '9ea18082-4d7e-4b6f-9e70-5a6b7c8d9eaf';
const grandchildOfSharedGuid = '59be656a-6c52-4a0b-acc3-44d3b8e5bd96';
const childOfExclusiveGuid = 'c463f243-9e82-4d0a-8569-4d2b8fc2fbb0';
const twoGoalsMeasureGuid = 'af2b9193-5e8f-4c70-8f81-6b7c8d9eafb0';
const twoProgramsMeasureGuid = '2f60d1ab-05a9-499b-85d5-46ee6c99290b';

function makeContainer(guid: string, type: PayloadType, relation: Relation[]) {
	return testContainer.parse({
		guid,
		managed_by: organizationOne,
		organization: organizationOne,
		payload:
			type == payloadTypes.enum.category || type == payloadTypes.enum.term
				? { title: guid, type }
				: { category: {}, title: guid, type },
		relation
	}) as Container;
}

const programOne = makeContainer(programOneGuid, payloadTypes.enum.program, []);
// Belongs to both programs.
const sharedGoal = makeContainer(sharedGoalGuid, payloadTypes.enum.goal, [
	templateRelation(sharedGoalGuid, predicates.enum['is-part-of-program'], programOneGuid),
	templateRelation(sharedGoalGuid, predicates.enum['is-part-of-program'], programTwoGuid)
]);
const exclusiveGoal = makeContainer(exclusiveGoalGuid, payloadTypes.enum.goal, [
	templateRelation(exclusiveGoalGuid, predicates.enum['is-part-of-program'], programOneGuid)
]);
// Hangs below the shared goal but is only assigned to program one.
const childOfShared = makeContainer(childOfSharedGuid, payloadTypes.enum.measure, [
	templateRelation(childOfSharedGuid, predicates.enum['is-part-of'], sharedGoalGuid),
	templateRelation(childOfSharedGuid, predicates.enum['is-part-of-program'], programOneGuid)
]);
const grandchildOfShared = makeContainer(grandchildOfSharedGuid, payloadTypes.enum.measure, [
	templateRelation(grandchildOfSharedGuid, predicates.enum['is-part-of'], childOfSharedGuid),
	templateRelation(grandchildOfSharedGuid, predicates.enum['is-part-of-program'], programOneGuid)
]);
const childOfExclusive = makeContainer(childOfExclusiveGuid, payloadTypes.enum.measure, [
	templateRelation(childOfExclusiveGuid, predicates.enum['is-part-of'], exclusiveGoalGuid),
	templateRelation(childOfExclusiveGuid, predicates.enum['is-part-of-program'], programOneGuid)
]);
// Two parents via is-part-of, one of them shared with program two.
const twoGoalsMeasure = makeContainer(twoGoalsMeasureGuid, payloadTypes.enum.measure, [
	templateRelation(twoGoalsMeasureGuid, predicates.enum['is-part-of'], exclusiveGoalGuid),
	templateRelation(twoGoalsMeasureGuid, predicates.enum['is-part-of'], sharedGoalGuid),
	templateRelation(twoGoalsMeasureGuid, predicates.enum['is-part-of-program'], programOneGuid)
]);
// Below the exclusive goal, but assigned to both programs.
const twoProgramsMeasure = makeContainer(twoProgramsMeasureGuid, payloadTypes.enum.measure, [
	templateRelation(twoProgramsMeasureGuid, predicates.enum['is-part-of'], exclusiveGoalGuid),
	templateRelation(twoProgramsMeasureGuid, predicates.enum['is-part-of-program'], programOneGuid),
	templateRelation(twoProgramsMeasureGuid, predicates.enum['is-part-of-program'], programTwoGuid)
]);
const programOneMembers = [
	programOne,
	sharedGoal,
	exclusiveGoal,
	childOfShared,
	grandchildOfShared,
	childOfExclusive,
	twoGoalsMeasure,
	twoProgramsMeasure
];

const guidsOf = (containers: Container<AnyPayload>[]) => containers.map(({ guid }) => guid).sort();

test('findDescendants without the flag still returns every descendant', () => {
	expect(
		guidsOf(
			findDescendants(programOne, programOneMembers, [
				predicates.enum['is-part-of'],
				predicates.enum['is-part-of-program']
			])
		)
	).toEqual(
		[
			sharedGoalGuid,
			exclusiveGoalGuid,
			childOfSharedGuid,
			grandchildOfSharedGuid,
			childOfExclusiveGuid,
			twoGoalsMeasureGuid,
			twoProgramsMeasureGuid
		].sort()
	);
});

test('findDescendants returns the descendants depth first, siblings in the order of the candidates', () => {
	const rootGuid = '0d7e1a00-0000-4000-8000-000000000001';
	const otherProgramGuid = '0d7e1a00-0000-4000-8000-000000000002';
	const firstGuid = '0d7e1a00-0000-4000-8000-000000000003';
	const secondGuid = '0d7e1a00-0000-4000-8000-000000000004';
	const firstChildOfFirstGuid = '0d7e1a00-0000-4000-8000-000000000005';
	const secondChildOfFirstGuid = '0d7e1a00-0000-4000-8000-000000000006';
	const childOfSecondGuid = '0d7e1a00-0000-4000-8000-000000000007';
	const grandchildOfFirstGuid = '0d7e1a00-0000-4000-8000-000000000008';

	const root = makeContainer(rootGuid, payloadTypes.enum.program, []);
	const first = makeContainer(firstGuid, payloadTypes.enum.goal, [
		templateRelation(firstGuid, predicates.enum['is-part-of'], rootGuid)
	]);
	const second = makeContainer(secondGuid, payloadTypes.enum.goal, [
		templateRelation(secondGuid, predicates.enum['is-part-of'], rootGuid)
	]);
	// Belongs to two programs.
	const firstChildOfFirst = makeContainer(firstChildOfFirstGuid, payloadTypes.enum.measure, [
		templateRelation(firstChildOfFirstGuid, predicates.enum['is-part-of'], firstGuid),
		templateRelation(firstChildOfFirstGuid, predicates.enum['is-part-of-program'], rootGuid),
		templateRelation(firstChildOfFirstGuid, predicates.enum['is-part-of-program'], otherProgramGuid)
	]);
	const secondChildOfFirst = makeContainer(secondChildOfFirstGuid, payloadTypes.enum.measure, [
		templateRelation(secondChildOfFirstGuid, predicates.enum['is-part-of'], firstGuid)
	]);
	const childOfSecond = makeContainer(childOfSecondGuid, payloadTypes.enum.measure, [
		templateRelation(childOfSecondGuid, predicates.enum['is-part-of'], secondGuid)
	]);
	const grandchildOfFirst = makeContainer(grandchildOfFirstGuid, payloadTypes.enum.measure, [
		templateRelation(grandchildOfFirstGuid, predicates.enum['is-part-of'], firstChildOfFirstGuid)
	]);
	// Level by level, so that a breadth-first traversal would return them as is.
	const candidates = [
		root,
		first,
		second,
		firstChildOfFirst,
		secondChildOfFirst,
		childOfSecond,
		grandchildOfFirst
	];

	expect(
		findDescendants(root, candidates, [predicates.enum['is-part-of']]).map(({ guid }) => guid)
	).toEqual([
		firstGuid,
		firstChildOfFirstGuid,
		grandchildOfFirstGuid,
		secondChildOfFirstGuid,
		secondGuid,
		childOfSecondGuid
	]);
	expect(
		findDescendants(
			root,
			candidates,
			[predicates.enum['is-part-of']],
			predicates.enum['is-part-of-program']
		).map(({ guid }) => guid)
	).toEqual([firstGuid, secondChildOfFirstGuid, secondGuid, childOfSecondGuid]);
	expect(
		findDescendants(root, [...candidates].reverse(), [predicates.enum['is-part-of']]).map(
			({ guid }) => guid
		)
	).toEqual([
		secondGuid,
		childOfSecondGuid,
		firstGuid,
		secondChildOfFirstGuid,
		firstChildOfFirstGuid,
		grandchildOfFirstGuid
	]);
});

test('deleting a program spares what still hangs elsewhere, including the subtree below it', () => {
	expect(
		guidsOf(
			findDescendants(
				programOne,
				programOneMembers,
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([exclusiveGoalGuid, childOfExclusiveGuid].sort());
});

test('the result does not depend on the order of the candidates', () => {
	expect(
		guidsOf(
			findDescendants(
				programOne,
				[...programOneMembers].reverse(),
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([exclusiveGoalGuid, childOfExclusiveGuid].sort());
});

test('deleting a goal takes its measures along unless they belong to several programs', () => {
	expect(
		guidsOf(
			findDescendants(
				exclusiveGoal,
				programOneMembers,
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([childOfExclusiveGuid, twoGoalsMeasureGuid].sort());
});

test('deleting a node with several parents itself still takes its subtree along', () => {
	expect(
		guidsOf(
			findDescendants(
				sharedGoal,
				programOneMembers,
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([childOfSharedGuid, grandchildOfSharedGuid, twoGoalsMeasureGuid].sort());
});

test('deleting a child of a node with several parents takes the subtree of the child along', () => {
	expect(
		guidsOf(
			findDescendants(
				childOfShared,
				programOneMembers,
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([grandchildOfSharedGuid]);
});

test('any predicate can be watched for several parents, e.g. terms in several categories', () => {
	const firstCategoryGuid = '08790153-599a-4832-a9a7-27d8a7853934';
	const secondCategoryGuid = '5b4ab097-2876-46ab-b26e-3378360b1779';
	const sharedTermGuid = 'fa67809b-7ae3-403e-b395-b8de628a4319';
	const exclusiveTermGuid = '6ae5f87f-3bb7-4550-a76e-88b6fe123500';
	const firstCategory = makeContainer(firstCategoryGuid, payloadTypes.enum.category, []);
	const sharedTerm = makeContainer(sharedTermGuid, payloadTypes.enum.term, [
		templateRelation(sharedTermGuid, predicates.enum['is-part-of-category'], firstCategoryGuid),
		templateRelation(sharedTermGuid, predicates.enum['is-part-of-category'], secondCategoryGuid)
	]);
	const exclusiveTerm = makeContainer(exclusiveTermGuid, payloadTypes.enum.term, [
		templateRelation(exclusiveTermGuid, predicates.enum['is-part-of-category'], firstCategoryGuid)
	]);

	expect(
		guidsOf(
			findDescendants(
				firstCategory,
				[sharedTerm, exclusiveTerm],
				[predicates.enum['is-part-of-category']],
				predicates.enum['is-part-of-category']
			)
		)
	).toEqual([exclusiveTermGuid]);
	expect(
		guidsOf(
			findDescendants(
				firstCategory,
				[sharedTerm, exclusiveTerm],
				[predicates.enum['is-part-of-category']]
			)
		)
	).toEqual([sharedTermGuid, exclusiveTermGuid].sort());
});

test('cyclic relations do not trap the traversal when ignoring multi-parent nodes', () => {
	const programGuid = '2c68bdc4-9df1-47f4-88a9-7a0b5aae1766';
	const firstGuid = '7cb7e038-b50c-4c9d-984f-527ed36479b2';
	const secondGuid = 'b85f684a-e611-4116-b467-b9948d8fe058';
	const program = makeContainer(programGuid, payloadTypes.enum.program, []);
	const first = makeContainer(firstGuid, payloadTypes.enum.goal, [
		templateRelation(firstGuid, predicates.enum['is-part-of'], secondGuid),
		templateRelation(firstGuid, predicates.enum['is-part-of-program'], programGuid)
	]);
	const second = makeContainer(secondGuid, payloadTypes.enum.goal, [
		templateRelation(secondGuid, predicates.enum['is-part-of'], firstGuid),
		templateRelation(secondGuid, predicates.enum['is-part-of-program'], programGuid)
	]);

	expect(
		guidsOf(
			findDescendants(
				program,
				[program, first, second],
				[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']],
				predicates.enum['is-part-of-program']
			)
		)
	).toEqual([firstGuid, secondGuid].sort());
});

test('empty candidates array returns empty descendants list', () => {
	expect(
		findDescendants(
			programOne,
			[],
			[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']]
		)
	).toEqual([]);
});

test('root with no children returns empty descendants list', () => {
	const isolatedGuid = 'e57849e7-e16e-4f05-89db-dfdc2db19001';
	const otherGuid = 'e57849e7-e16e-4f05-89db-dfdc2db19002';
	const otherRootGuid = 'e57849e7-e16e-4f05-89db-dfdc2db19003';
	const isolated = makeContainer(isolatedGuid, payloadTypes.enum.program, []);
	const other = makeContainer(otherGuid, payloadTypes.enum.goal, [
		templateRelation(otherGuid, predicates.enum['is-part-of'], otherRootGuid)
	]);
	expect(findDescendants(isolated, [isolated, other], [predicates.enum['is-part-of']])).toEqual([]);
});

test('diamond hierarchy without multi-parents returns all descendants without duplicates', () => {
	const rootGuid = 'd1a00000-0000-4000-8000-000000000001';
	const leftGuid = 'd1a00000-0000-4000-8000-000000000002';
	const rightGuid = 'd1a00000-0000-4000-8000-000000000003';
	const bottomGuid = 'd1a00000-0000-4000-8000-000000000004';

	const root = makeContainer(rootGuid, payloadTypes.enum.program, []);
	const left = makeContainer(leftGuid, payloadTypes.enum.goal, [
		templateRelation(leftGuid, predicates.enum['is-part-of'], rootGuid)
	]);
	const right = makeContainer(rightGuid, payloadTypes.enum.goal, [
		templateRelation(rightGuid, predicates.enum['is-part-of'], rootGuid)
	]);
	const bottom = makeContainer(bottomGuid, payloadTypes.enum.measure, [
		templateRelation(bottomGuid, predicates.enum['is-part-of'], leftGuid),
		templateRelation(bottomGuid, predicates.enum['is-part-of'], rightGuid)
	]);

	const result = findDescendants(
		root,
		[root, left, right, bottom],
		[predicates.enum['is-part-of']],
		predicates.enum['is-part-of-program']
	);

	expect(guidsOf(result)).toEqual([leftGuid, rightGuid, bottomGuid].sort());
});

test('duplicate relations pointing to the same parent do not cause duplicates', () => {
	const rootGuid = 'd2a00000-0000-4000-8000-000000000001';
	const childGuid = 'd2a00000-0000-4000-8000-000000000002';

	const root = makeContainer(rootGuid, payloadTypes.enum.program, []);
	const child = makeContainer(childGuid, payloadTypes.enum.goal, [
		templateRelation(childGuid, predicates.enum['is-part-of'], rootGuid),
		templateRelation(childGuid, predicates.enum['is-part-of-program'], rootGuid)
	]);

	const result = findDescendants(
		root,
		[root, child],
		[predicates.enum['is-part-of'], predicates.enum['is-part-of-program']]
	);

	expect(result.map((c) => c.guid)).toEqual([childGuid]);
});

test.each([
	[
		'a rising line',
		[
			[2020, 10],
			[2021, 12],
			[2022, 14]
		],
		2
	],
	[
		'a falling line',
		[
			[2020, 100],
			[2025, 50]
		],
		-10
	],
	[
		'a flat line',
		[
			[2020, 5],
			[2021, 5],
			[2022, 5]
		],
		0
	],
	[
		'unsorted, unevenly spaced years',
		[
			[2030, 40],
			[2020, 20],
			[2022, 24]
		],
		2
	],
	[
		'scattered points',
		[
			[2020, 1],
			[2021, 3],
			[2022, 2],
			[2023, 4]
		],
		0.8
	]
] as Array<[string, Array<[number, number]>, number]>)(
	'linearRegressionSlope computes the slope of %s',
	(_, points, slope) => {
		expect(linearRegressionSlope(points)).toBeCloseTo(slope);
	}
);

test.each([
	['no points', []],
	['a single point', [[2020, 10]]],
	[
		'points within the same year',
		[
			[2020, 10],
			[2020, 20]
		]
	]
] as Array<[string, Array<[number, number]>]>)(
	'linearRegressionSlope is undefined for %s',
	(_, points) => {
		expect(linearRegressionSlope(points)).toBeUndefined();
	}
);

test.each([
	[
		'rising',
		[
			[2020, 1],
			[2021, 2]
		],
		1
	],
	[
		'falling',
		[
			[2020, 2],
			[2021, 1]
		],
		-1
	],
	[
		'flat',
		[
			[2020, 1],
			[2021, 1]
		],
		0
	],
	['undetermined', [[2020, 1]], undefined]
] as Array<[string, Array<[number, number]>, number | undefined]>)(
	'trendDirection of %s points',
	(_, points, direction) => {
		expect(trendDirection(points)).toBe(direction);
	}
);

test('isMemberOrTeamMemberOf accepts a row of the user or of one of their teams', () => {
	const member = '7db24631-935d-4e35-a6d5-5db07f0f4d75';
	const teamMember = '0a4b09c1-92a9-4fa3-8912-1e37c8f38fd5';
	const grants: Omit<UserGrants, 'own'> = {
		admin: false,
		scope_sourced: false,
		member: true,
		organization_manager: false,
		self: ['read'],
		source: '52b28d20-2a11-4c1c-9b45-ffae9ac9f2a8',
		sources: ['52b28d20-2a11-4c1c-9b45-ffae9ac9f2a8'],
		subordinates: ['read']
	};
	const measure = testContainer.parse({
		guid: '52b28d20-2a11-4c1c-9b45-ffae9ac9f2a8',
		managed_by: organizationOne,
		organization: organizationOne,
		payload: { title: 'Scope', type: payloadTypes.enum.measure },
		user: [{ predicate: predicates.enum['is-member-of'], subject: member }]
	}) as Container<MeasurePayload>;

	expect(isMemberOrTeamMemberOf({ guid: member }, measure)).toBe(true);
	expect(isMemberOrTeamMemberOf({ guid: teamMember }, measure)).toBe(false);
	// the request user's grants carry the team row on the container's own matrix
	expect(
		isMemberOrTeamMemberOf(
			{ guid: teamMember },
			{ ...measure, user_grant: { ...grants, own: ['read'] } }
		)
	).toBe(true);
	// a dormant row grants nothing
	expect(
		isMemberOrTeamMemberOf({ guid: teamMember }, { ...measure, user_grant: { ...grants, own: [] } })
	).toBe(false);
});

const indicatorDashboard = getPayloadSchema(payloadTypes.enum.indicator_dashboard);

const dashboardIndicatorOne = '0b6b5b8e-1d5e-4c50-9a2c-1f4f7f3f6a01';

const dashboardIndicatorTwo = '0b6b5b8e-1d5e-4c50-9a2c-1f4f7f3f6a02';

const dashboardCardOne = '5c1f0b7e-8a2d-4e3f-9b6c-7d8e9f0a1b01';

const dashboardIndicatorList = '0b6b5b8e-1d5e-4c50-9a2c-1f4f7f3f6a03';

test('an indicator dashboard shows an indicator without settings as a large chart of all series two columns wide, with an icon', () => {
	expect(
		indicatorDashboard.parse({
			item: [
				{
					fitHeight: true,
					height: '1/4',
					id: dashboardCardOne,
					indicator: dashboardIndicatorOne,
					series: ['objective', 'actual'],
					showIcon: false,
					view: 'stat',
					width: '3/6'
				},
				{ indicator: dashboardIndicatorTwo }
			],
			title: 'Dashboard',
			type: payloadTypes.enum.indicator_dashboard
		})
	).toMatchObject({
		item: [
			{
				fitHeight: true,
				height: '1/4',
				id: dashboardCardOne,
				indicator: dashboardIndicatorOne,
				series: ['actual', 'objective'],
				showIcon: false,
				view: 'stat',
				width: '3/6'
			},
			{
				fitHeight: false,
				height: '4/4',
				id: expect.any(String),
				indicator: dashboardIndicatorTwo,
				series: ['actual', 'objective', 'effects'],
				showIcon: true,
				showLead: true,
				view: 'chart',
				width: '2/6'
			}
		]
	});
});

test('an indicator dashboard may show an indicator in more than one card, but each card once', () => {
	const { item } = indicatorDashboard.parse({
		item: [
			{ id: dashboardCardOne, indicator: dashboardIndicatorOne },
			{ id: dashboardCardOne, indicator: dashboardIndicatorOne, width: '6/6' },
			{ indicator: dashboardIndicatorOne }
		],
		title: 'Dashboard',
		type: payloadTypes.enum.indicator_dashboard
	}) as IndicatorDashboardPayload;
	expect(item).toHaveLength(2);
	expect(item[0]).toMatchObject({ id: dashboardCardOne, width: '2/6' });
	expect(item[1].id).not.toBe(dashboardCardOne);
});

test('a card of an indicator dashboard shows either an indicator or an indicator list', () => {
	const parse = (item: object) =>
		indicatorDashboard.safeParse({
			item: [item],
			title: 'Dashboard',
			type: payloadTypes.enum.indicator_dashboard
		}).success;
	expect(parse({ indicatorList: dashboardIndicatorList, view: 'table' })).toBe(true);
	expect(parse({ indicator: dashboardIndicatorOne, indicatorList: dashboardIndicatorList })).toBe(
		false
	);
	expect(parse({ width: '2/6' })).toBe(false);
});

test('a card of an indicator dashboard shows one series at least', () => {
	expect(
		indicatorDashboard.safeParse({
			item: [{ indicator: dashboardIndicatorOne, series: [] }],
			title: 'Dashboard',
			type: payloadTypes.enum.indicator_dashboard
		}).success
	).toBe(false);
});

function payloadOf(payload: object) {
	return testContainer.parse({
		guid: '6f3c2a3e-5d1b-4c58-9a8e-2b7d0c4e1f90',
		managed_by: organizationOne,
		organization: organizationOne,
		payload
	}).payload;
}

test('drops the keys of workspaces that no longer exist from the choice of a program', () => {
	expect(
		payloadOf({
			title: 'Plan',
			type: payloadTypes.enum.program,
			visibleWorkspaces: ['measures', 'gone']
		})
	).toMatchObject({ visibleWorkspaces: ['measures'] });
});

test('drops the keys of workspaces that no longer exist from the choice of an organization', () => {
	expect(
		organizationPayload.parse({
			name: 'Anytown',
			type: payloadTypes.enum.organization,
			visibleWorkspaces: ['measure-monitoring', 'gone']
		})
	).toMatchObject({ visibleWorkspaces: ['monitoring'] });
});
