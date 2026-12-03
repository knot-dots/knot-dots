import { expect, test } from './fixtures';

test.use({ suiteId: 'iooi' });

test.describe('Goal IOOI Board', () => {
	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('can navigate to goal IOOI board from overlay', async ({
		dotsBoard,
		isMobile,
		testGoal
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open goal overlay
		await dotsBoard.goto(`/${testGoal.organization}`);
		await dotsBoard.card(testGoal.payload.title).click();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify IOOI board columns are visible
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Input' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Output' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Outcome' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Impact' })).toBeVisible();
	});

	test('displays existing objective in correct IOOI column', async ({
		dotsBoard,
		isMobile,
		testGoal,
		testObjective
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open goal overlay
		await dotsBoard.goto(`/${testGoal.organization}`);
		await dotsBoard.card(testGoal.payload.title).click();
		await expect(dotsBoard.overlay.title).toHaveText(testGoal.payload.title);

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify objective appears in the Output column (default iooiType)
		const outputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Output' });
		await expect(outputColumn.getByTitle(testObjective.payload.title)).toBeVisible();
	});

	['Output', 'Outcome', 'Impact'].forEach((iooiType) => {
		test(`can create objective in ${iooiType} column`, async ({
			dotsBoard,
			isMobile,
			testGoal,
			testIndicator
		}) => {
			test.skip(isMobile, 'Workspace menu is not visible on mobile');

			// Open goal overlay and enable edit mode
			await dotsBoard.goto(`/${testGoal.organization}`);
			await dotsBoard.card(testGoal.payload.title).click();
			await dotsBoard.overlay.editModeToggle.check();

			// Navigate to IOOI workspace
			await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
			await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();
			await expect(dotsBoard.overlay.locator.getByText('Output')).toBeVisible();
			await dotsBoard.overlay.fullScreenButton.click();

			// Create a new objective in the column
			const column = dotsBoard.column(iooiType);
			await column.addItemButton.click();

			// Verify the dialog for creating objectives opens
			const dialog = dotsBoard.page.getByRole('dialog');
			await expect(
				dialog.getByRole('heading', {
					name: 'Choose an existing indicator for the objective or create a new one'
				})
			).toBeVisible();

			// Select an indicator and define the objective; other indicators may fill
			// the first page of suggestions.
			await dialog.getByRole('searchbox', { name: 'Search' }).fill(testIndicator.payload.title);
			await dialog.getByRole('article').getByText(testIndicator.payload.title).click();
			await expect(
				dialog.getByRole('heading', { name: 'Create a new objective with an existing indicator' })
			).toBeVisible();
			await dialog.getByRole('textbox', { name: 'Description' }).fill(`Objective in ${iooiType}`);
			await dialog
				.getByRole('group', { name: 'Data type' })
				.getByText('Tendency', { exact: true })
				.click();
			await dialog.getByText('An increasing trend is desired', { exact: true }).click();
			await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();

			// Verify the dialog closes and the objective is in the column
			await expect(dialog).toBeHidden();
			await expect(column.card(testIndicator.payload.title)).toBeVisible();

			// Delete the created objective
			await column.card(testIndicator.payload.title).click();
			await expect(dotsBoard.overlay.title).toHaveText(testIndicator.payload.title);
			await dotsBoard.overlay.editModeToggle.check();
			await dotsBoard.overlay.delete();
		});
	});

	test('Input column shows add button for budget in goal IOOI board', async ({
		dotsBoard,
		isMobile,
		testGoal
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open goal overlay and enable edit mode
		await dotsBoard.goto(`/${testGoal.organization}`);
		await dotsBoard.card(testGoal.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify Input column has add item button (not dropdown since goals only have one option)
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await expect(inputColumn.getByRole('button', { name: 'Add item' }).first()).toBeVisible();
	});

	test('can create budget resource data in Input column for goal', async ({
		dotsBoard,
		isMobile,
		testGoal,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open goal overlay and enable edit mode
		await dotsBoard.goto(`/${testGoal.organization}`);
		await dotsBoard.card(testGoal.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Create new resource data in Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await inputColumn.getByRole('button', { name: 'Add item' }).first().click();

		// Select the resource from the dropdown
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByLabel('Resource').click();
		await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();

		// Fill in the title
		const resourceDataTitle = `Budget Item ${Date.now()}`;
		await dialog.getByRole('textbox', { name: 'Title' }).fill(resourceDataTitle);

		// Save the item
		await dialog.getByRole('button', { name: 'Save' }).click();

		// Verify redirect to resource data overlay
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);

		// Navigate back to IOOI board
		await dotsBoard.page.goto(
			`/${testGoal.organization}#/${testGoal.organization}/${testGoal.guid}/iooi/board`
		);

		// Verify resource data appears in Input column
		await expect(inputColumn.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - delete the created resource data and auto-created section
		await inputColumn.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('automatically creates resource data collection section when adding resource data from Input column', async ({
		dotsBoard,
		isMobile,
		testGoal,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open goal overlay and enable edit mode
		await dotsBoard.goto(`/${testGoal.organization}`);
		await dotsBoard.card(testGoal.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Clean up any existing budget section to ensure clean test state
		const existingBudgetSection = dotsBoard.overlay.sections.filter({ hasText: 'Budget' });
		if ((await existingBudgetSection.count()) > 0) {
			await dotsBoard.overlay.deleteSection(existingBudgetSection.first());
		}

		// Verify no budget section exists now
		await expect(dotsBoard.overlay.sections.filter({ hasText: 'Budget' })).toHaveCount(0);

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Create new resource data in Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await inputColumn.getByRole('button', { name: 'Add item' }).first().click();

		// Select the resource from the grouped dropdown
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByLabel('Resource').click();
		await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();

		// Fill in the title
		const resourceDataTitle = `Budget Item ${Date.now()}`;
		await dialog.getByRole('textbox', { name: 'Title' }).fill(resourceDataTitle);

		// Save the item
		await dialog.getByRole('button', { name: 'Save' }).click();

		// Wait for redirect to resource data overlay
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);

		// Navigate back to main overlay view
		await dotsBoard.page.goto(
			`/${testGoal.organization}#/${testGoal.organization}/${testGoal.guid}`
		);

		// Verify budget section was automatically created
		const budgetSection = dotsBoard.overlay.sections.filter({ hasText: 'Budget' });
		await expect(budgetSection).toHaveCount(1);

		// Verify the resource data item is in the section
		await expect(budgetSection.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - delete the resource data and section
		await budgetSection.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('creates one resource data collection section for two items added on the page of the board', async ({
		dotsBoard,
		isMobile,
		testGoal,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// The page of the board stays open below the overlay of a new item, so
		// the board has to know the section it created for the first one
		await dotsBoard.page.goto(`/${testGoal.organization}/${testGoal.guid}/iooi/board`);
		await dotsBoard.header.editModeToggle.check();

		const inputColumn = dotsBoard.column('Input');
		const titles = [`First item ${Date.now()}`, `Second item ${Date.now()}`];

		for (const title of titles) {
			await inputColumn.addItemButton.click();

			const dialog = dotsBoard.page.getByRole('dialog');
			await dialog.getByLabel('Resource').click();
			await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();
			await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
			await dialog.getByRole('button', { name: 'Save' }).click();

			await expect(dotsBoard.overlay.title).toHaveText(title);
			await dotsBoard.overlay.closeButton.click();
			await expect(inputColumn.card(title)).toBeVisible();
		}

		// Both items are in the only budget section of the goal
		await dotsBoard.page.goto(
			`/${testGoal.organization}#/${testGoal.organization}/${testGoal.guid}`
		);
		const budgetSection = dotsBoard.overlay.sections.filter({ hasText: 'Budget' });
		await expect(budgetSection).toHaveCount(1);
		for (const title of titles) {
			await expect(budgetSection.getByTitle(title)).toBeVisible();
		}
	});
});

test.describe('Measure IOOI Board', () => {
	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('can navigate to measure IOOI board from overlay', async ({
		dotsBoard,
		isMobile,
		testMeasure
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify IOOI board columns are visible
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Input' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Output' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Outcome' })).toBeVisible();
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Impact' })).toBeVisible();
	});

	test('displays existing effect in correct IOOI column', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testEffect
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify effect appears in the Output column (default iooiType)
		const outputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Output' });
		await expect(outputColumn.getByTitle(testEffect.payload.title)).toBeVisible();
	});

	['Output', 'Outcome', 'Impact'].forEach((iooiType) => {
		test(`can create effect in ${iooiType} column`, async ({
			dotsBoard,
			isMobile,
			testMeasure,
			testIndicator
		}) => {
			test.skip(isMobile, 'Workspace menu is not visible on mobile');

			// Open measure overlay and enable edit mode
			await dotsBoard.goto(`/${testMeasure.organization}`);
			await dotsBoard.card(testMeasure.payload.title).click();
			await dotsBoard.overlay.editModeToggle.check();

			// Navigate to IOOI workspace
			await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
			await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();
			await expect(dotsBoard.overlay.locator.getByText('Output')).toBeVisible();
			await dotsBoard.overlay.fullScreenButton.click();

			// Create a new objective in Output column
			const column = dotsBoard.column(iooiType);
			await column.addItemButton.click();

			// Verify the dialog for creating effects opens
			const dialog = dotsBoard.page.getByRole('dialog');
			await expect(
				dialog.getByRole('heading', {
					name: 'Choose an existing indicator to measure the effect or create a new one'
				})
			).toBeVisible();

			// Select an indicator and define the effect; other indicators may fill
			// the first page of suggestions.
			await dialog.getByRole('searchbox', { name: 'Search' }).fill(testIndicator.payload.title);
			await dialog.getByRole('article').getByText(testIndicator.payload.title).click();
			await expect(
				dialog.getByRole('heading', { name: 'Create a new effect with an existing indicator' })
			).toBeVisible();
			await dialog.getByRole('textbox', { name: 'Description' }).fill(`Effect in ${iooiType}`);
			await dialog
				.getByRole('group', { name: 'Data type' })
				.getByText('Tendency', { exact: true })
				.click();
			await dialog
				.getByText('This tends to have an increasing effect on the indicator', { exact: true })
				.click();
			await expect(
				dialog.getByRole('radio', {
					name: 'This tends to have an increasing effect on the indicator'
				})
			).toBeChecked();
			await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();

			// Verify the dialog closes and the effect is in the column
			await expect(dialog).toBeHidden();
			await expect(column.card(testIndicator.payload.title)).toBeVisible();

			// Delete the created effect
			await column.card(testIndicator.payload.title).click();
			await expect(dotsBoard.overlay.title).toHaveText(testIndicator.payload.title);
			await dotsBoard.overlay.editModeToggle.check();
			await dotsBoard.overlay.delete();
		});
	});

	test('an effect with values shows its chart on the board', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testIndicator
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();
		await expect(dotsBoard.overlay.locator.getByText('Output')).toBeVisible();
		await dotsBoard.overlay.fullScreenButton.click();

		// Create an effect with values for an indicator that is not on the board yet
		const column = dotsBoard.column('Output');
		await column.addItemButton.click();
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByRole('searchbox', { name: 'Search' }).fill(testIndicator.payload.title);
		await dialog.getByRole('article').getByText(testIndicator.payload.title).click();
		await dialog
			.getByRole('group', { name: 'Data type' })
			.getByText('Number values', { exact: true })
			.click();
		await dialog.getByRole('textbox', { name: 'Planned values' }).fill('25');
		await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
		await expect(dialog).toBeHidden();

		// The chart of the effect needs its indicator
		await expect(column.card(testIndicator.payload.title).locator('figure svg')).toBeVisible();

		// Delete the created effect
		await column.card(testIndicator.payload.title).click();
		await expect(dotsBoard.overlay.title).toHaveText(testIndicator.payload.title);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('Input column shows dropdown menu for resource data types in measure IOOI board', async ({
		dotsBoard,
		isMobile,
		testMeasure
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify Input column has dropdown button (measures have two resource data types)
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		const addButton = inputColumn.getByRole('button', { name: 'Add item' }).first();
		await expect(addButton).toBeVisible();

		// Click to reveal dropdown options
		await addButton.click();

		// Verify both options are available
		await expect(
			dotsBoard.page.getByRole('menuitem', { name: 'Planned resource allocation' })
		).toBeVisible();
		await expect(
			dotsBoard.page.getByRole('menuitem', { name: 'Actual resource allocation' })
		).toBeVisible();

		// Close dropdown
		await dotsBoard.page.keyboard.press('Escape');
	});

	test('can create planned resource allocation in Input column for measure', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Create new resource data in Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await inputColumn.getByRole('button', { name: 'Add item' }).first().click();

		// Select "Planned resource allocation" from dropdown
		await dotsBoard.page.getByRole('menuitem', { name: 'Planned resource allocation' }).click();

		// Select the resource from the dropdown
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByLabel('Resource').click();
		await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();

		// Fill in the title
		const resourceDataTitle = `Planned Resource ${Date.now()}`;
		await dialog.getByRole('textbox', { name: 'Title' }).fill(resourceDataTitle);

		// Save the item
		await dialog.getByRole('button', { name: 'Save' }).click();

		// Verify redirect to resource data overlay
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);

		// Navigate back to IOOI board
		await dotsBoard.page.goto(
			`/${testMeasure.organization}#/${testMeasure.organization}/${testMeasure.guid}/iooi/board`
		);

		// Verify resource data appears in Input column
		await expect(inputColumn.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - delete the created resource data and auto-created section
		await inputColumn.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('can create actual resource allocation in Input column for measure', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Create new resource data in Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await inputColumn.getByRole('button', { name: 'Add item' }).first().click();

		// Select "Actual resource allocation" from dropdown
		await dotsBoard.page.getByRole('menuitem', { name: 'Actual resource allocation' }).click();

		// Select the resource from the dropdown
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByLabel('Resource').click();
		await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();

		// Fill in the title
		const resourceDataTitle = `Actual Resource ${Date.now()}`;
		await dialog.getByRole('textbox', { name: 'Title' }).fill(resourceDataTitle);

		// Save the item
		await dialog.getByRole('button', { name: 'Save' }).click();

		// Verify redirect to resource data overlay
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);

		// Navigate back to IOOI board
		await dotsBoard.page.goto(
			`/${testMeasure.organization}#/${testMeasure.organization}/${testMeasure.guid}/iooi/board`
		);

		// Verify resource data appears in Input column
		await expect(inputColumn.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - delete the created resource data and auto-created section
		await inputColumn.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('automatically creates resource data collection section when adding resource data from Input column for measure', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Clean up any existing planned resource allocation section to ensure clean test state
		const existingPlannedSection = dotsBoard.overlay.sections.filter({
			hasText: 'Planned resource allocation'
		});
		if ((await existingPlannedSection.count()) > 0) {
			await dotsBoard.overlay.deleteSection(existingPlannedSection.first());
		}

		// Verify no planned resource allocation section exists now
		await expect(
			dotsBoard.overlay.sections.filter({ hasText: 'Planned resource allocation' })
		).toHaveCount(0);

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Create new planned resource allocation in Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await inputColumn.getByRole('button', { name: 'Add item' }).first().click();

		// Select "Planned resource allocation" from dropdown
		await dotsBoard.page.getByRole('menuitem', { name: 'Planned resource allocation' }).click();

		// Select the resource from the dropdown
		const dialog = dotsBoard.page.getByRole('dialog');
		await dialog.getByLabel('Resource').click();
		await dialog.getByRole('radio', { name: testResourceV2.payload.title }).click();

		// Fill in the title
		const resourceDataTitle = `Planned Resource ${Date.now()}`;
		await dialog.getByRole('textbox', { name: 'Title' }).fill(resourceDataTitle);

		// Save the item
		await dialog.getByRole('button', { name: 'Save' }).click();

		// Wait for redirect to resource data overlay
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);

		// Navigate back to main overlay view
		await dotsBoard.page.goto(
			`/${testMeasure.organization}#/${testMeasure.organization}/${testMeasure.guid}`
		);

		// Verify planned resource allocation section was automatically created
		const plannedSection = dotsBoard.overlay.sections.filter({
			hasText: 'Planned resource allocation'
		});
		await expect(plannedSection).toHaveCount(1);

		// Verify the resource data item is in the section
		await expect(plannedSection.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - delete the resource data and section
		await plannedSection.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.editModeToggle.check();
		await dotsBoard.overlay.delete();
	});

	test('Input column shows resource data', async ({
		dotsBoard,
		isMobile,
		testMeasure,
		testResourceV2
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		// Open measure overlay and enable edit mode
		await dotsBoard.goto(`/${testMeasure.organization}`);
		await dotsBoard.card(testMeasure.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Check if section already exists, otherwise create it
		let section = dotsBoard.overlay.sections.filter({
			hasText: 'Actual resource allocation'
		});
		if ((await section.count()) === 0) {
			section = await dotsBoard.overlay.addSection('Actual resource allocation');
		} else {
			section = section.first();
		}

		// Create a resource data item
		const resourceDataTitle = `Resource Data ${Date.now()}`;
		await section.getByRole('button', { name: 'Add item' }).first().click();

		// Select the resource from the dropdown
		await dotsBoard.page.getByRole('dialog').getByLabel('Resource').click();
		await dotsBoard.page
			.getByRole('dialog')
			.getByRole('radio', { name: testResourceV2.payload.title })
			.click();

		// Fill in the title
		await dotsBoard.page
			.getByRole('dialog')
			.getByRole('textbox', { name: 'Title' })
			.fill(resourceDataTitle);

		// Save the item
		await dotsBoard.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

		// Navigate back to the measure overlay
		await dotsBoard.overlay.backButton.click();

		// Navigate to IOOI workspace
		await dotsBoard.overlay.locator.getByRole('button', { name: 'All', exact: true }).click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'IOOI', exact: true }).click();

		// Verify resource data appears in the Input column
		const inputColumn = dotsBoard.overlay.locator.locator('section', { hasText: 'Input' });
		await expect(inputColumn.getByTitle(resourceDataTitle)).toBeVisible();

		// Clean up - go back and delete the resource data
		await dotsBoard.page.goto(
			`/${testMeasure.organization}#/${testMeasure.organization}/${testMeasure.guid}`
		);
		await dotsBoard.overlay.editModeToggle.check();
		await section.getByTitle(resourceDataTitle).click();
		await expect(dotsBoard.overlay.title).toHaveText(resourceDataTitle);
		await dotsBoard.overlay.delete();
	});
});
