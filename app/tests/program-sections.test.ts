import { deleteContainer, expect, test } from './fixtures';

test.use({ suiteId: 'program-sections', storageState: 'tests/.auth/orgadmin.json' });

test.describe('Sections of a program', () => {
	test('offer the templates available in the program instead of their types', async ({
		dotsBoard,
		testProgram,
		testProgramGoalTemplate
	}) => {
		await dotsBoard.goto(`/${testProgram.organization}`);
		await dotsBoard.card(testProgram.payload.title).click();

		const addSectionButton = dotsBoard.overlay.locator.getByRole('button', {
			name: 'Add section'
		});
		const menuItem = (name: string) =>
			dotsBoard.overlay.locator.getByRole('menuitem', { name, exact: true });

		// The template reaches the search index with a delay.
		await expect(async () => {
			await dotsBoard.page.reload();
			await dotsBoard.overlay.editModeToggle.check();
			await addSectionButton.click();
			await expect(menuItem(testProgramGoalTemplate.payload.title)).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 20000 });

		await expect(menuItem('Supplementary text')).toBeVisible();
		for (const name of ['Goal', 'Knowledge', 'Measure', 'Rule', 'Simple measure']) {
			await expect(menuItem(name)).toHaveCount(0);
		}
	});

	test('create a section from a template at the chosen position', async ({
		adminContext,
		dotsBoard,
		testProgram,
		testProgramGoalTemplate
	}) => {
		test.slow();
		const programOverlay = `/${testProgram.organization}#view=${testProgram.guid}`;
		await dotsBoard.page.goto(programOverlay);
		await dotsBoard.overlay.editModeToggle.check();

		for (const title of ['Alpha', 'Beta']) {
			const section = await dotsBoard.overlay.addSection('Supplementary text');
			const heading = section.getByRole('heading').first();
			const saved = dotsBoard.page.waitForResponse(
				(r) => r.url().includes('/revision') && r.request().method() === 'POST'
			);
			await heading.click();
			await heading.fill(title);
			await saved;
		}

		const sections = dotsBoard.overlay.locator.locator('li[id^="section-"]');
		const alpha = sections.nth(0);
		const templateTitle = testProgramGoalTemplate.payload.title;
		const templateMenuItem = alpha.getByRole('menuitem', { name: templateTitle, exact: true });

		// The template reaches the search index with a delay.
		await expect(async () => {
			await dotsBoard.page.reload();
			await dotsBoard.overlay.editModeToggle.check();
			await alpha.hover();
			await alpha.getByRole('button', { name: 'Add section' }).click();
			await expect(templateMenuItem).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 20000 });

		const copied = dotsBoard.page.waitForResponse(
			(r) => new URL(r.url()).pathname === '/container/copy' && r.request().method() === 'POST'
		);
		const sorted = dotsBoard.page.waitForResponse(
			(r) =>
				new URL(r.url()).pathname === `/container/${testProgram.guid}/relation` &&
				r.request().method() === 'POST'
		);
		await templateMenuItem.click();
		const response = await copied;
		expect(response.status()).toBe(201);
		const instance = await response.json();

		try {
			expect(instance.payload.template).toBe(false);
			expect(instance.payload.title).toBe(templateTitle);
			expect(instance.relation).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						object: testProgram.guid,
						position: 1,
						predicate: 'is-section-of'
					}),
					expect.objectContaining({ object: testProgram.guid, predicate: 'is-part-of-program' })
				])
			);

			// The new section appears in place, and its position persists.
			const expectOrder = async () => {
				await expect(sections).toHaveCount(3);
				await expect(sections.nth(0)).toContainText('Alpha');
				await expect(sections.nth(1)).toContainText(templateTitle);
				await expect(sections.nth(2)).toContainText('Beta');
			};
			await expectOrder();
			expect((await sorted).status()).toBe(204);
			await expect(async () => {
				await dotsBoard.page.reload();
				await expectOrder();
			}).toPass({ timeout: 20000 });
		} finally {
			await deleteContainer(adminContext, instance);
		}
	});
});
