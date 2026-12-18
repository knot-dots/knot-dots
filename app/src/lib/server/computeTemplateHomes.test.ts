import { v4 as uuid } from 'uuid';
import { expect, vi } from 'vitest';
import { test } from '$lib/fixtures';
import { payloadTypes, predicates } from '$lib/models';
import { computeTemplateHomes } from '$lib/server/computeTemplateHomes';
import { getAllContainerRevisionsByGuid, getContainerByGuid } from '$lib/server/db';

// The homes are attached on the read paths only with template workspaces.
const mocks = vi.hoisted(() => ({ features: ['Templating'] }));

vi.mock('$lib/server/features', () => ({
	getFeatures: () => mocks.features
}));

test('the homes of a template are what it lies below and the provider of its topmost template', async ({
	connection,
	containers,
	organization,
	relations
}) => {
	const organizationalUnit = uuid();
	const inUnit = { organizational_unit: organizationalUnit };
	const program = containers.add({ title: 'Program', type: payloadTypes.enum.program });
	const programTemplate = containers.add(
		{ template: true, title: 'Program template', type: payloadTypes.enum.program },
		inUnit
	);
	const goal = containers.add(
		{ template: true, title: 'Goal', type: payloadTypes.enum.goal },
		inUnit
	);
	const subGoal = containers.add(
		{ template: true, title: 'Sub-goal', type: payloadTypes.enum.goal },
		inUnit
	);
	const measureTemplate = containers.add(
		{ template: true, title: 'Measure template', type: payloadTypes.enum.measure },
		inUnit
	);
	const goalOfMeasure = containers.add(
		{ template: true, title: 'Goal of the measure', type: payloadTypes.enum.goal },
		inUnit
	);
	const provided = containers.add({
		template: true,
		title: 'Provided by a program',
		type: payloadTypes.enum.goal
	});
	const organizationTemplate = containers.add({
		template: true,
		title: 'Organization template',
		type: payloadTypes.enum.report
	});
	const notATemplate = containers.add({ title: 'Goal', type: payloadTypes.enum.goal });
	relations.add(goal, predicates.enum['is-part-of-program'], programTemplate);
	relations.add(subGoal, predicates.enum['is-part-of'], goal);
	relations.add(measureTemplate, predicates.enum['is-provided-by'], programTemplate);
	relations.add(goalOfMeasure, predicates.enum['is-part-of-measure'], measureTemplate);
	relations.add(provided, predicates.enum['is-provided-by'], program);
	relations.add(organizationTemplate, predicates.enum['is-included-in'], program);
	await containers.persist();
	await relations.persist();

	const homes = await computeTemplateHomes(
		connection,
		[
			programTemplate,
			subGoal,
			measureTemplate,
			goalOfMeasure,
			provided,
			organizationTemplate,
			notATemplate
		].map(({ guid }) => guid)
	);
	const homesOf = ({ guid }: { guid: string }) => homes.get(guid)?.toSorted();

	expect(homesOf(programTemplate)).toEqual([organizationalUnit]);
	expect(homesOf(subGoal)).toEqual(
		[goal.guid, programTemplate.guid, organizationalUnit].toSorted()
	);
	expect(homesOf(measureTemplate)).toEqual([programTemplate.guid]);
	expect(homesOf(goalOfMeasure)).toEqual([measureTemplate.guid, programTemplate.guid].toSorted());
	expect(homesOf(provided)).toEqual([program.guid]);
	expect(homesOf(organizationTemplate)).toEqual([organization]);
	expect(homesOf(notATemplate)).toBeUndefined();
});

test('the homes of a template end where its hierarchy runs in a circle', async ({
	connection,
	containers,
	organization,
	relations
}) => {
	const first = containers.add({ template: true, title: 'First', type: payloadTypes.enum.goal });
	const second = containers.add({ template: true, title: 'Second', type: payloadTypes.enum.goal });
	relations.add(first, predicates.enum['is-part-of'], second);
	relations.add(second, predicates.enum['is-part-of'], first);
	await containers.persist();
	await relations.persist();

	const homes = await computeTemplateHomes(connection, [first.guid]);
	expect(homes.get(first.guid)?.toSorted()).toEqual([second.guid, organization].toSorted());
});

test('templates are read with their homes, other containers and reads without template workspaces without', async ({
	connection,
	containers,
	relations
}) => {
	const programTemplate = containers.add({
		template: true,
		title: 'Program template',
		type: payloadTypes.enum.program
	});
	const goal = containers.add({ template: true, title: 'Goal', type: payloadTypes.enum.goal });
	const notATemplate = containers.add({ title: 'Goal', type: payloadTypes.enum.goal });
	relations.add(goal, predicates.enum['is-part-of-program'], programTemplate);
	await containers.persist();
	await relations.persist();

	const read = await getContainerByGuid(goal.guid)(connection);
	expect(read.template_homes?.toSorted()).toEqual(
		[programTemplate.guid, programTemplate.organization].toSorted()
	);
	for (const revision of await getAllContainerRevisionsByGuid(goal.guid)(connection)) {
		expect(revision.template_homes?.toSorted()).toEqual(read.template_homes?.toSorted());
	}
	expect((await getContainerByGuid(notATemplate.guid)(connection)).template_homes).toBeUndefined();

	mocks.features = [];
	try {
		expect((await getContainerByGuid(goal.guid)(connection)).template_homes).toBeUndefined();
	} finally {
		mocks.features = ['Templating'];
	}
});
