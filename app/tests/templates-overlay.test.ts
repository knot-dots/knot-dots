import { expect, test } from './fixtures';

test.use({ suiteId: 'templates-overlay' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

test.describe('Templates overlay', () => {
	test.skip(({ isMobile }) => isMobile, 'Workspace menu is not visible on mobile');

	test('shows templates and returns from a template detail', async ({
		dotsBoard,
		programReportTemplate,
		reportTemplate,
		testProgram
	}) => {
		await dotsBoard.goto(`/${testProgram.organization}`);
		await dotsBoard.card(testProgram.payload.title).click();

		await dotsBoard.overlay.locator
			.getByRole('button', { name: 'Choose workspace', exact: true })
			.click();
		await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'Templates' }).click();

		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`#/${testProgram.organization}/${testProgram.guid}/templates/catalog\\?context=${testProgram.guid}$`
			)
		);
		const programTemplate = dotsBoard.overlay.locator.getByTitle(
			programReportTemplate.payload.title,
			{ exact: true }
		);
		await expect(async () => {
			await dotsBoard.page.reload();
			await expect(programTemplate).toBeVisible();
		}).toPass({ timeout: 20000 });
		await expect(
			dotsBoard.overlay.locator.getByTitle(reportTemplate.payload.title, { exact: true })
		).not.toBeVisible();
		await expect(
			dotsBoard.overlay.locator.getByTitle(`${programReportTemplate.payload.title} child`, {
				exact: true
			})
		).not.toBeVisible();

		await programTemplate.click();
		await expect(dotsBoard.overlay.backButton).toBeVisible();
		await dotsBoard.overlay.backButton.click();

		await expect(programTemplate).toBeVisible();
	});
});
