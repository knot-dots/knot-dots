import { describe, expect, test } from 'vitest';
import {
	anyContainer,
	type AnyPayload,
	type Container,
	type PayloadType,
	payloadTypes,
	type Predicate,
	predicates
} from '$lib/models';
import {
	hasMeasurePart,
	hasPart,
	hierarchyPredicates,
	isProtectedContainerRelationPredicate,
	isServerOwnedCopyRelationPredicate,
	mayHaveStructuralParent,
	mayRelate,
	membershipPredicates,
	type Node,
	objectTypesOf,
	parentTypesOf,
	partOf,
	relatedObjectNodesByPredicate,
	relatedSubjectNodesByPredicate,
	ruleOf,
	structuralPredicates,
	symmetricPredicates,
	typesWithSections
} from '$lib/relations';

const containers = new Map<
	string,
	Node & { payload: Pick<Container<AnyPayload>['payload'], 'type'> }
>([
	[
		'304bd9e4-55d9-410f-93fb-38a152635b64',
		{
			guid: '304bd9e4-55d9-410f-93fb-38a152635b64',
			payload: {
				type: payloadTypes.enum.effect
			},
			relation: [
				{
					object: '306617a4-32fe-4fb7-9fef-089518a585fa',
					position: 0,
					predicate: 'is-part-of',
					subject: '304bd9e4-55d9-410f-93fb-38a152635b64'
				}
			]
		}
	],
	[
		'306617a4-32fe-4fb7-9fef-089518a585fa',
		{
			guid: '306617a4-32fe-4fb7-9fef-089518a585fa',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: '81ccb970-fc62-435f-84a4-dec205730108',
					position: 0,
					predicate: 'is-part-of',
					subject: '306617a4-32fe-4fb7-9fef-089518a585fa'
				},
				{
					object: '81ccb970-fc62-435f-84a4-dec205730108',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '306617a4-32fe-4fb7-9fef-089518a585fa'
				}
			]
		}
	],
	[
		'f88cd1df-e930-410d-8274-f900c83a4b16',
		{
			guid: 'f88cd1df-e930-410d-8274-f900c83a4b16',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: 'c4c09b96-1cb3-4fd4-aeba-af4dd4c9cd67',
					position: 0,
					predicate: 'is-part-of',
					subject: 'f88cd1df-e930-410d-8274-f900c83a4b16'
				},
				{
					object: 'c4c09b96-1cb3-4fd4-aeba-af4dd4c9cd67',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: 'f88cd1df-e930-410d-8274-f900c83a4b16'
				}
			]
		}
	],
	[
		'7da47ade-128c-4c55-aea4-bc11502b16ca',
		{
			guid: '7da47ade-128c-4c55-aea4-bc11502b16ca',
			payload: {
				type: payloadTypes.enum.effect
			},
			relation: [
				{
					object: 'c4c09b96-1cb3-4fd4-aeba-af4dd4c9cd67',
					position: 0,
					predicate: 'is-part-of',
					subject: '7da47ade-128c-4c55-aea4-bc11502b16ca'
				}
			]
		}
	],
	[
		'899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
		{
			guid: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
			payload: {
				type: payloadTypes.enum.measure
			},
			relation: [
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '706fa151-c541-45bd-ab2d-f0391665bda8'
				},
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '39b750a6-8afd-4be5-a832-fc8325808a6c'
				},
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3'
				},
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '88615c8b-ffc4-45d7-be1c-16ba32068eb5'
				},
				{
					object: '707d816d-6ee0-46f6-aee2-bca2d295566a',
					position: 0,
					predicate: 'is-part-of',
					subject: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4'
				},
				{
					object: 'f27b7194-1669-444a-ac0d-6380ed80e619',
					position: 0,
					predicate: 'is-part-of-program',
					subject: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4'
				}
			]
		}
	],
	[
		'706fa151-c541-45bd-ab2d-f0391665bda8',
		{
			guid: '706fa151-c541-45bd-ab2d-f0391665bda8',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '706fa151-c541-45bd-ab2d-f0391665bda8'
				}
			]
		}
	],
	[
		'39b750a6-8afd-4be5-a832-fc8325808a6c',
		{
			guid: '39b750a6-8afd-4be5-a832-fc8325808a6c',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '39b750a6-8afd-4be5-a832-fc8325808a6c'
				}
			]
		}
	],
	[
		'1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3',
		{
			guid: '1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3'
				}
			]
		}
	],
	[
		'88615c8b-ffc4-45d7-be1c-16ba32068eb5',
		{
			guid: '88615c8b-ffc4-45d7-be1c-16ba32068eb5',
			payload: {
				type: payloadTypes.enum.resource
			},
			relation: [
				{
					object: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4',
					position: 0,
					predicate: 'is-part-of-measure',
					subject: '88615c8b-ffc4-45d7-be1c-16ba32068eb5'
				}
			]
		}
	],
	[
		'707d816d-6ee0-46f6-aee2-bca2d295566a',
		{
			guid: '707d816d-6ee0-46f6-aee2-bca2d295566a',
			payload: {
				type: payloadTypes.enum.goal
			},
			relation: [
				{
					object: '707d816d-6ee0-46f6-aee2-bca2d295566a',
					position: 0,
					predicate: 'is-part-of',
					subject: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4'
				}
			]
		}
	],
	[
		'f27b7194-1669-444a-ac0d-6380ed80e619',
		{
			guid: 'f27b7194-1669-444a-ac0d-6380ed80e619',
			payload: {
				type: payloadTypes.enum.program
			},
			relation: [
				{
					object: 'f27b7194-1669-444a-ac0d-6380ed80e619',
					position: 0,
					predicate: 'is-part-of-program',
					subject: '899c59c1-d2fa-47b1-a87e-465c1ff7fec4'
				}
			]
		}
	]
]);

describe('relatedObjectNodesByPredicate', () => {
	test('899c59c1-d2fa-47b1-a87e-465c1ff7fec4 is part of 707d816d-6ee0-46f6-aee2-bca2d295566a', () => {
		const relatedContainers = relatedObjectNodesByPredicate(
			containers.get('899c59c1-d2fa-47b1-a87e-465c1ff7fec4') as Node,
			predicates.enum['is-part-of'],
			containers.values().toArray()
		);

		expect(relatedContainers).toMatchObject([
			expect.objectContaining({ guid: '707d816d-6ee0-46f6-aee2-bca2d295566a' })
		]);
	});

	test('899c59c1-d2fa-47b1-a87e-465c1ff7fec4 is part of program f27b7194-1669-444a-ac0d-6380ed80e619', () => {
		const relatedContainers = relatedObjectNodesByPredicate(
			containers.get('899c59c1-d2fa-47b1-a87e-465c1ff7fec4') as Node,
			predicates.enum['is-part-of-program'],
			containers.values().toArray()
		);

		expect(relatedContainers).toMatchObject([
			expect.objectContaining({ guid: 'f27b7194-1669-444a-ac0d-6380ed80e619' })
		]);
	});
});

describe('relatedSubjectNodesByPredicate', () => {
	test('899c59c1-d2fa-47b1-a87e-465c1ff7fec4 has parts ', () => {
		const relatedContainers = relatedSubjectNodesByPredicate(
			containers.get('899c59c1-d2fa-47b1-a87e-465c1ff7fec4') as Node,
			predicates.enum['is-part-of-measure'],
			containers.values().toArray()
		);

		expect(relatedContainers).toMatchObject([
			expect.objectContaining({ guid: '706fa151-c541-45bd-ab2d-f0391665bda8' }),
			expect.objectContaining({ guid: '39b750a6-8afd-4be5-a832-fc8325808a6c' }),
			expect.objectContaining({ guid: '1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3' }),
			expect.objectContaining({ guid: '88615c8b-ffc4-45d7-be1c-16ba32068eb5' })
		]);
	});
});

describe('relationRules', () => {
	test('places subjects below objects through the structural relations', () => {
		expect(structuralPredicates).toEqual([
			'is-part-of',
			'is-part-of-program',
			'is-part-of-measure',
			'is-part-of-category',
			'is-section-of'
		]);
	});

	test('inherits grants along the structural relations except to categories', () => {
		expect(hierarchyPredicates).toEqual([
			'is-part-of',
			'is-part-of-program',
			'is-part-of-measure',
			'is-section-of'
		]);
	});

	test('makes a team of an object through the relations of its members', () => {
		expect(membershipPredicates).toEqual([
			'is-admin-of',
			'is-collaborator-of',
			'is-head-of',
			'is-member-of'
		]);
	});

	test('holds the symmetric relations in both directions', () => {
		expect(symmetricPredicates).toEqual([
			'is-consistent-with',
			'is-equivalent-to',
			'is-inconsistent-with'
		]);
	});

	test('protects the relations that only the server sets', () => {
		const protectedPredicates = predicates.options.filter(isProtectedContainerRelationPredicate);
		const copyPredicates = predicates.options.filter(isServerOwnedCopyRelationPredicate);

		expect(protectedPredicates).toEqual([
			'is-copy-of',
			'is-included-in',
			'is-individual-profile-of',
			'is-provided-by'
		]);
		expect(copyPredicates).toEqual(['is-copy-of', 'is-individual-profile-of']);
	});

	test.each<[PayloadType, Predicate, PayloadType[]]>([
		['effect', 'is-part-of', ['goal', 'measure', 'simple_measure']],
		['goal', 'is-part-of', ['goal', 'measure', 'simple_measure']],
		['knowledge', 'is-part-of', ['knowledge']],
		['measure', 'is-part-of', ['goal', 'measure']],
		['objective', 'is-part-of', ['goal']],
		['organizational_unit', 'is-part-of', ['organizational_unit']],
		['program', 'is-part-of', []],
		['resource', 'is-part-of', ['measure', 'simple_measure']],
		[
			'resource_data',
			'is-part-of',
			['goal', 'measure', 'organization', 'organizational_unit', 'simple_measure']
		],
		['rule', 'is-part-of', ['goal']],
		['simple_measure', 'is-part-of', ['goal', 'measure']],
		['task', 'is-part-of', ['goal', 'measure', 'task']],
		['teaser', 'is-part-of', ['teaser_collection']],
		['term', 'is-part-of', ['term']],
		['term', 'is-part-of-category', ['category']],
		['goal', 'is-part-of-category', []],
		['goal', 'is-part-of-measure', ['measure', 'simple_measure']],
		['category', 'is-part-of-measure', []],
		['term', 'is-part-of-measure', []],
		['goal', 'is-part-of-program', ['program']],
		['text', 'is-part-of-program', []],
		[
			'chapter',
			'is-section-of',
			['goal', 'knowledge', 'measure', 'program', 'report', 'rule', 'simple_measure']
		],
		['goal', 'is-section-of', ['program']],
		['ignite_video', 'is-section-of', ['event', 'help', 'post']],
		['effect', 'is-measured-by', ['binary_indicator', 'indicator']],
		['program', 'is-adopted-by', ['organization', 'organizational_unit']]
	])('lets a %s have the relation %s to %j', (type, predicate, parentTypes) => {
		expect(parentTypesOf(type, predicate)).toEqual(parentTypes);
	});

	test('gives indicators no structural parent', () => {
		for (const type of payloadTypes.options.filter((type) => !mayHaveStructuralParent(type))) {
			for (const predicate of structuralPredicates) {
				expect(parentTypesOf(type, predicate)).toEqual([]);
			}
		}
	});

	test('adds sections only to types with sections', () => {
		expect(typesWithSections).toEqual(
			expect.arrayContaining(objectTypesOf(predicates.enum['is-section-of']))
		);
	});

	test('offers templates in programs and measures', () => {
		expect(objectTypesOf(predicates.enum['is-provided-by'])).toEqual([
			'program',
			'measure',
			'simple_measure'
		]);
	});

	test('includes templates in organizations, organizational units, programs and measures', () => {
		expect(objectTypesOf(predicates.enum['is-included-in'])).toEqual([
			'organization',
			'organizational_unit',
			'program',
			'measure',
			'simple_measure'
		]);
		expect(ruleOf(predicates.enum['is-included-in'])?.protected).toBe('inclusion');
	});

	test('makes objects part of a program only for its chapter types', () => {
		const container = (guid: string, payload: Record<string, unknown>) =>
			anyContainer.parse({
				guid,
				managed_by: guid,
				organization: guid,
				organizational_unit: null,
				payload: { title: 'Title', visibility: 'public', ...payload },
				realm: 'realm',
				relation: [],
				revision: 1,
				valid_currently: true,
				valid_from: new Date()
			});
		const program = container('00000000-0000-4000-8000-000000000001', {
			chapterType: ['text', 'goal'],
			type: 'program'
		});
		const measure = container('00000000-0000-4000-8000-000000000002', { type: 'measure' });

		expect(mayRelate('goal', predicates.enum['is-part-of-program'], program)).toBe(true);
		expect(mayRelate('measure', predicates.enum['is-part-of-program'], program)).toBe(false);
		expect(mayRelate('text', predicates.enum['is-part-of-program'], program)).toBe(false);
		expect(mayRelate('goal', predicates.enum['is-part-of-program'], measure)).toBe(false);
		expect(mayRelate('goal', predicates.enum['contributes-to'], measure)).toBe(true);
	});
});

describe('parts', () => {
	const measure = '899c59c1-d2fa-47b1-a87e-465c1ff7fec4';
	const goal = '707d816d-6ee0-46f6-aee2-bca2d295566a';
	const all = containers.values().toArray() as Container<AnyPayload>[];
	const node = (guid: string) => containers.get(guid) as Node;

	test('hasPart lists the containers that are part of the container', () => {
		expect(hasPart(node(goal), all)).toMatchObject([{ guid: measure }]);
		expect(hasPart(node(measure), all)).toEqual([]);
	});

	test('hasMeasurePart lists the containers that belong to the measure', () => {
		expect(hasMeasurePart(node(measure), all)).toMatchObject([
			{ guid: '706fa151-c541-45bd-ab2d-f0391665bda8' },
			{ guid: '39b750a6-8afd-4be5-a832-fc8325808a6c' },
			{ guid: '1e0e1c5a-449c-4c08-aaf5-d3745ae42cd3' },
			{ guid: '88615c8b-ffc4-45d7-be1c-16ba32068eb5' }
		]);
	});

	test('partOf finds the container the container is part of', () => {
		expect(partOf(node(measure), all)).toMatchObject({ guid: goal });
		expect(partOf(node(goal), all)).toBeUndefined();
	});
});
