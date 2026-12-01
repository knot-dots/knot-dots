import {
	type Container,
	containerOfType,
	type MeasurePayload,
	payloadTypes,
	predicates,
	type ProgramPayload,
	type TaskPayload
} from '$lib/models';
import { createContainer, createMeasure, deleteContainer, test as base } from './fixtures';

export interface ProgramWithMeasures {
	program: Container<ProgramPayload>;
	// The measures in the order of their creation. Sorted alphabetically the
	// order is cyclePaths, solarPanels, urbanTrees. Sorted by modification it is
	// solarPanels, cyclePaths, urbanTrees.
	urbanTrees: Container<MeasurePayload>;
	cyclePaths: Container<MeasurePayload>;
	solarPanels: Container<MeasurePayload>;
	// A task of the measure for solar panels.
	task: Container<TaskPayload>;
}

// A program with three measures and a task, for tests that compare what
// workspaces show. The measures are named as a municipality names what it
// does for the SDGs life on land, sustainable cities and communities, and
// affordable clean energy.
export const test = base.extend<{ programWithMeasures: ProgramWithMeasures }>({
	programWithMeasures: async ({ adminContext, testProgram }, use) => {
		const urbanTrees = await createMeasure(adminContext, testProgram, 'Urban tree planting');
		const cyclePaths = await createMeasure(adminContext, testProgram, 'Cycle paths to schools');
		const solarPanels = await createMeasure(
			adminContext,
			testProgram,
			'Solar panels on the town hall'
		);

		const newTask = containerOfType(payloadTypes.enum.task, solarPanels) as Container<TaskPayload>;
		const task = await createContainer(adminContext, {
			...newTask,
			payload: { ...newTask.payload, title: 'Request quotes for the solar panels' },
			relation: [
				{ position: 0, predicate: predicates.enum['is-part-of-measure'], object: solarPanels.guid }
			]
		});

		await use({ program: testProgram, urbanTrees, cyclePaths, solarPanels, task });

		for (const container of [task, solarPanels, cyclePaths, urbanTrees]) {
			await deleteContainer(adminContext, container);
		}
	}
});

export { expect } from './fixtures';
