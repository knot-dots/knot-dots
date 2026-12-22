import { expect, test } from 'vitest';
import { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	anyContainer,
	chapterTypes,
	type Container,
	type OrganizationPayload,
	type PayloadType,
	predicates,
	type Relation
} from '$lib/models';
import { mayRelate, relationRules, typesWithSections } from '$lib/relations';
import {
	becomesPartOfProgram,
	initialSectionTypes,
	offeredSections,
	sectionEntries,
	sectionGroups,
	type SectionEntry
} from '$lib/sectionCatalog';

const organization = '00000000-0000-4000-8000-000000000001';
const parentGuid = '00000000-0000-4000-8000-000000000002';
const measureGuid = '00000000-0000-4000-8000-000000000003';

function container(guid: string, payload: Record<string, unknown>, relation: unknown[] = []) {
	return anyContainer.parse({
		guid,
		managed_by: organization,
		organization,
		organizational_unit: null,
		payload: { visibility: 'public', ...payload },
		realm: 'realm',
		relation,
		revision: 1,
		valid_currently: true,
		valid_from: new Date()
	});
}

/** A parent with the given sections, which it lists among its relations like a loaded one. */
function withSections(parent: Container<AnyPayload>, payloads: Record<string, unknown>[]) {
	const sections = payloads.map((payload, index) => {
		const guid = `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
		return container(guid, payload, [
			{ object: parent.guid, position: index, predicate: 'is-section-of', subject: guid }
		]);
	});
	return {
		parent: { ...parent, relation: [...parent.relation, ...sections.flatMap((s) => s.relation)] },
		sections
	};
}

/** The organization of the parents, which chooses its workspaces as its schema does by default. */
const currentOrganization = container(organization, {
	name: 'Organization',
	type: 'organization'
}) as Container<OrganizationPayload>;

/** The offered entries, each as the value that sets it apart: its variant, if any, else its type. */
function offered(
	parent: Container<AnyPayload>,
	sections: Container<AnyPayload>[] = [],
	features: string[] = []
) {
	return offeredSections(
		parent,
		sections,
		createFeatureDecisions(features),
		currentOrganization
	).map(({ payload, type }: SectionEntry) => Object.values(payload ?? {}).at(0) ?? type);
}

test('lists every entry in exactly one group', () => {
	const groupedTypes = sectionGroups.flatMap(({ types }) => types);

	expect(new Set(groupedTypes).size).toBe(groupedTypes.length);
	for (const { type } of sectionEntries) {
		expect(groupedTypes).toContain(type);
	}
	for (const type of groupedTypes) {
		expect(sectionEntries.some((entry) => entry.type === type)).toBe(true);
	}
});

test('gives every entry a label of its own', () => {
	const labels = sectionEntries.map(({ label }) => label);

	expect(new Set(labels).size).toBe(labels.length);
});

// A parent of the type in each state that changes which sections are offered. Unlike
// container(), it skips the validation of the payload, whose required properties differ
// by type.
function parentVariants(type: PayloadType) {
	const parent = (payload: Record<string, unknown>, relation: Relation[] = []) => ({
		...container(parentGuid, { title: 'Title', type: 'text' }),
		payload: {
			chapterType: [],
			title: 'Title',
			type,
			visibility: 'public',
			visibleWorkspaces: [],
			...payload
		} as AnyPayload,
		relation
	});

	return [
		parent({}),
		parent({ chapterType: chapterTypes.options }),
		parent({ geometry: '00000000-0000-4000-8000-0000000000ff', visibleWorkspaces: ['indicators'] }),
		parent({}, [
			{
				object: measureGuid,
				position: 0,
				predicate: predicates.enum['is-part-of-measure'],
				subject: parentGuid
			}
		])
	];
}

test('offers exactly the sections the relation rules allow', () => {
	const offeredPairs = new Set<string>();
	for (const type of typesWithSections) {
		for (const parent of parentVariants(type)) {
			for (const features of [[], ['ResourceV2', 'indicator_dashboard']]) {
				for (const entry of offeredSections(
					parent,
					[],
					createFeatureDecisions(features),
					currentOrganization
				)) {
					offeredPairs.add(`${entry.type} of ${type}`);
				}
			}
		}
	}
	const allowedPairs = new Set(
		relationRules['is-section-of'].types.flatMap(({ objects, subjects }) =>
			subjects.flatMap((subject) => objects.map((object) => `${subject} of ${object}`))
		)
	);

	expect([...offeredPairs].sort()).toEqual([...allowedPairs].sort());
});

test('offers objects as chapters of a program only for its chapter types', () => {
	const program = container(parentGuid, {
		title: 'Title',
		type: 'program',
		chapterType: ['text', 'goal']
	});

	expect(offered(program)).toEqual(expect.arrayContaining(['goal', 'chapter', 'text']));
	for (const type of ['knowledge', 'measure', 'rule', 'simple_measure']) {
		expect(offered(program)).not.toContain(type);
	}
});

test('makes objects of its chapter types part of a program, except texts', () => {
	const program = container(parentGuid, {
		title: 'Title',
		type: 'program',
		chapterType: ['text', 'goal']
	});
	const measure = container(measureGuid, { title: 'Title', type: 'measure' });

	expect(becomesPartOfProgram(program, 'goal')).toBe(true);
	expect(becomesPartOfProgram(program, 'measure')).toBe(false);
	expect(becomesPartOfProgram(program, 'text')).toBe(false);
	expect(becomesPartOfProgram(measure, 'goal')).toBe(false);
});

test('offers a section that a parent has at most once only until it has one', () => {
	const measure = container(parentGuid, { title: 'Title', type: 'measure' });
	const { parent, sections } = withSections(measure, [{ type: 'task_collection', title: '' }]);

	expect(offered(measure)).toContain('task_collection');
	expect(offered(parent, sections)).not.toContain('task_collection');
	expect(offered(parent, sections)).toContain('text');
});

test('offers a list its figures once and its indicators', () => {
	const list = container(parentGuid, { item: [], title: 'Title', type: 'indicator_list' });
	const { parent, sections } = withSections(list, [
		{ title: 'Figure', type: 'indicator_list_figures' }
	]);

	expect(offered(list)).toEqual(
		expect.arrayContaining(['indicator_collection', 'indicator_list_figures'])
	);
	expect(offered(parent, sections)).not.toContain('indicator_list_figures');
	expect(offered(parent, sections)).toContain('indicator_collection');
});

test('starts new containers only with sections they may have', () => {
	for (const [type, sectionTypes] of Object.entries(initialSectionTypes)) {
		for (const sectionType of sectionTypes) {
			expect(
				mayRelate(sectionType, predicates.enum['is-section-of'], {
					payload: { type } as AnyPayload
				})
			).toBe(true);
		}
	}
});

test('offers each kind of resource data once, with resource planning only', () => {
	const measure = container(parentGuid, { title: 'Title', type: 'measure' });
	const { parent, sections } = withSections(measure, [
		{
			title: 'Title',
			type: 'resource_data_collection',
			resourceDataType: 'resource_data_type.actual_resource_allocation'
		}
	]);

	expect(offered(measure)).toContain('resource_collection');
	expect(offered(measure)).not.toContain('resource_data_type.actual_resource_allocation');
	expect(offered(parent, sections, ['ResourceV2'])).toContain(
		'resource_data_type.planned_resource_allocation'
	);
	expect(offered(parent, sections, ['ResourceV2'])).not.toContain(
		'resource_data_type.actual_resource_allocation'
	);
	expect(offered(parent, sections, ['ResourceV2'])).not.toContain('resource_collection');
});

test('offers indicators to an organizational unit that shows their workspace', () => {
	const unit = { name: 'Unit', type: 'organizational_unit' };
	const following = container(parentGuid, unit);
	const hiding = container(parentGuid, { ...unit, visibleWorkspaces: [] });

	expect(offered(following)).toContain('indicator_collection');
	expect(offered(hiding)).not.toContain('indicator_collection');
});

test('offers the indicator dashboard only with its feature', () => {
	const goal = container(parentGuid, { title: 'Title', type: 'goal' });

	expect(offered(goal)).not.toContain('indicator_dashboard');
	expect(offered(goal, [], ['indicator_dashboard'])).toContain('indicator_dashboard');
});

test('offers effects instead of objectives for a goal of a measure', () => {
	const goal = container(parentGuid, { title: 'Title', type: 'goal' });
	const goalOfMeasure = container(parentGuid, { title: 'Title', type: 'goal' }, [
		{
			object: measureGuid,
			position: 0,
			predicate: predicates.enum['is-part-of-measure'],
			subject: parentGuid
		}
	]);

	expect(offered(goal)).toContain('objective_collection');
	expect(offered(goal)).not.toContain('effect_collection');
	expect(offered(goalOfMeasure)).toContain('effect_collection');
	expect(offered(goalOfMeasure)).not.toContain('objective_collection');
});

test('offers demographic data only for an organizational unit with a geometry', () => {
	const unit = container(parentGuid, { type: 'organizational_unit', name: 'Unit' });
	const unitWithGeometry = container(parentGuid, {
		type: 'organizational_unit',
		name: 'Unit',
		geometry: '00000000-0000-4000-8000-0000000000ff'
	});

	expect(offered(unit)).not.toContain('demographic_data');
	expect(offered(unitWithGeometry)).toContain('demographic_data');
});
