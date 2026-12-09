import { expect, test } from './fixtures';

test.use({ suiteId: 'programs' });

test.describe('Level board', () => {
	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('create goals', async ({ dotsBoard, isMobile, testProgram, testProgramGoalTemplate }) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');
		void testProgramGoalTemplate;

		await dotsBoard.goto(`/${testProgram.organization}`);

		await dotsBoard.card(testProgram.payload.title).click();
		await dotsBoard.overlay.editModeToggle.check();

		// Assert the program is managed by the expected team
		await dotsBoard.overlay.disclosePropertiesButton.click();
		await expect(dotsBoard.overlay.locator.locator(':has-text("Managed by") + .value')).toHaveText(
			`Team ${testProgram.payload.title}`
		);

		// Switch to the levels board
		await dotsBoard.overlay.switchWorkspace('Choose workspace', 'Goals and measures');
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Goals' })).toBeVisible();

		for (const item of ['Goal']) {
			const title = `${item} for ${testProgram.payload.title}`;

			// Create a new item
			const column = dotsBoard.overlay.locator.locator('section', { hasText: item });
			await column.getByRole('button', { name: 'Add item' }).first().click();
			await dotsBoard.page
				.getByRole('dialog')
				.getByRole('article')
				.filter({ hasText: testProgramGoalTemplate.payload.title })
				.click();
			await dotsBoard.page.getByRole('textbox', { name: 'Title' }).fill(title);
			dotsBoard.page.waitForResponse(
				(response) =>
					new URL(response.url()).pathname === '/container/copy' &&
					response.request().method() === 'POST'
			);
			await dotsBoard.page.getByRole('button', { name: 'Save' }).click();

			// Verify the created item is part of the program and managed by the same team
			await expect(dotsBoard.overlay.title).toHaveText(title, { timeout: 15000 });
			await dotsBoard.overlay.disclosePropertiesButton.click();
			await expect(dotsBoard.overlay.locator.getByLabel('Program', { exact: true })).toHaveText(
				testProgram.payload.title
			);
			await expect(
				dotsBoard.overlay.locator.locator(':has-text("Managed by") + .value')
			).toHaveText(`Team ${testProgram.payload.title}`);

			// Verify the created item appears in the sections of the program detail view
			await dotsBoard.overlay.editModeToggle.uncheck();
			await dotsBoard.overlay.locator
				.getByRole('link', { exact: true, name: testProgram.payload.title })
				.click();
			await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);
			await expect(
				dotsBoard.overlay.sections.getByRole('heading', { name: title, level: 2 })
			).toBeVisible();
		}
	});
});

test.describe('Table', () => {
	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('program content can be viewed as table in overlay and full-screen', async ({
		testMeasure,
		dotsBoard,
		isMobile,
		testProgram
	}) => {
		test.skip(isMobile, 'Workspace menu is not visible on mobile');

		await dotsBoard.goto(`/${testProgram.organization}`);
		await dotsBoard.card(testProgram.payload.title).click();
		await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);

		// the table is a view of the goals and measures, offered once the level
		// board has replaced the program in the overlay
		await dotsBoard.overlay.switchWorkspace('Choose workspace', 'Goals and measures');
		await expect(dotsBoard.overlay.locator.getByRole('heading', { name: 'Goals' })).toBeVisible();
		await dotsBoard.overlay.switchView('Level board', 'Table');
		await expect(
			dotsBoard.overlay.locator
				.getByRole('table')
				.getByRole('row')
				.filter({ hasText: testMeasure.payload.title })
		).toHaveCount(1);

		await dotsBoard.overlay.fullScreenButton.click();
		await expect(
			dotsBoard.page
				.getByRole('navigation', { name: 'Breadcrumb' })
				.getByRole('listitem')
				.nth(2)
				.getByRole('link')
		).toHaveText(testProgram.payload.title);

		await expect(
			dotsBoard.page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('listitem').nth(3)
		).toHaveText('Table');
		await expect(
			dotsBoard.page
				.getByRole('table')
				.getByRole('row')
				.filter({ hasText: testMeasure.payload.title })
		).toHaveCount(1);
	});
});
