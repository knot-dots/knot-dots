import Header from './header';
import Overlay from './overlay';
import { expect, test } from './program-with-measures';

// A program, a measure and a goal have workspaces of their own. Their menu
// follows the one of the organization: the workspaces are grouped by module,
// though in a single column below its button.

test.use({ suiteId: 'container-workspaces' });

test.describe('for a user with all features', () => {
	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('the workspaces of a program are grouped by module and open in the overlay', async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		await dotsBoard.goto(`/${program.organization}`);
		await dotsBoard.card(program.payload.title).click();
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);

		const menu = await dotsBoard.overlay.openWorkspaceMenu('Overview');
		const organizing = menu.getByRole('heading', { name: 'Organizing' });
		const goalSetting = menu.getByRole('heading', { name: 'Goal setting' });
		await expect(organizing).toBeVisible();
		await expect(goalSetting).toBeVisible();
		await expect(menu.getByRole('heading', { name: 'Implementation planning' })).toBeVisible();
		await expect(menu.getByRole('heading', { name: 'Impact measurement' })).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: /^Level board\b/ })).toBeVisible();
		await expect(
			menu.getByRole('menuitem', { name: /^Implementation monitoring\b/ })
		).toBeVisible();

		// the modules are stacked
		const organizingBox = await organizing.boundingBox();
		const goalSettingBox = await goalSetting.boundingBox();
		expect(goalSettingBox?.x).toBe(organizingBox?.x);
		expect(goalSettingBox?.y).toBeGreaterThan(organizingBox?.y ?? Infinity);

		await menu.getByRole('menuitem', { name: /^Measures\b/ }).click();
		await expect(dotsBoard.overlay.cards).toHaveCount(3);
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(`${Overlay.fragment(program.organization, program.guid, '/measures/status')}$`)
		);

		// the page of the program is the entry view of its workspace "Overview"
		await dotsBoard.overlay.switchWorkspace('Measures', 'Overview');
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(`${Overlay.fragment(program.organization, program.guid)}$`)
		);
	});

	test('the workspaces of a program are switched on its page, without the overlay', async ({
		page,
		programWithMeasures: { program }
	}) => {
		const header = new Header(page);
		const pathname = `/${program.organization}/${program.guid}`;
		await page.goto(pathname);

		// the table keeps its path below the page of the program
		await header.selectWorkspace('Overview', /^Table\b/);
		await expect(page).toHaveURL(new RegExp(`${pathname}/all/table$`));

		await header.selectWorkspace('Table', /^Measures\b/);
		await expect(page).toHaveURL(new RegExp(`${pathname}/measures/status$`));
	});

	test('a goal offers its IOOI workspace once it is switched on in its settings', async ({
		page,
		testGoal
	}) => {
		const header = new Header(page);
		await page.goto(`/${testGoal.organization}/${testGoal.guid}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(testGoal.payload.title);

		// without it the goal itself is the only workspace, which needs no menu
		await expect(header.locator.getByRole('button', { name: 'Overview', exact: true })).toHaveCount(
			0
		);

		// the workspaces are chosen in edit mode
		await header.openSettingsMenu();
		await expect(
			header.settingsMenu.getByRole('button', { name: 'Visible workspaces' })
		).toHaveCount(0);
		await page.keyboard.press('Escape');

		await header.editModeToggle.check();
		await header.openSettingsMenu();
		await header.toggleVisibleWorkspace('IOOI', true);
		await page.keyboard.press('Escape');

		await header.selectWorkspace('Overview', /^IOOI\b/);
		await expect(page).toHaveURL(
			new RegExp(`/${testGoal.organization}/${testGoal.guid}/iooi/board$`)
		);
		await expect(page.getByRole('heading', { name: 'Impact' })).toBeVisible();
	});

	test('a program hides the workspaces switched off in its settings', async ({
		page,
		programWithMeasures: { program }
	}) => {
		const header = new Header(page);
		await page.goto(`/${program.organization}/${program.guid}`);

		await header.editModeToggle.check();
		await header.openSettingsMenu();
		await header.toggleVisibleWorkspace('Indicators', false);
		await page.keyboard.press('Escape');

		const menu = await header.openWorkspaceMenu('Overview');
		await expect(menu.getByRole('menuitem', { name: /^Measures\b/ })).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: /^Indicators\b/ })).toHaveCount(0);
	});
});

test('a visitor is only offered the workspaces that are not behind a feature flag', async ({
	defaultOrganization,
	page,
	testPublicProgram
}) => {
	const header = new Header(page);
	await page.goto(`/${defaultOrganization.guid}/${testPublicProgram.guid}`);

	const menu = await header.openWorkspaceMenu('Overview');
	await expect(menu.getByRole('menuitem', { name: /^Measures\b/ })).toBeVisible();
	await expect(menu.getByRole('menuitem', { name: /^Indicators\b/ })).toBeVisible();
	await expect(menu.getByRole('menuitem', { name: /^Templates\b/ })).toHaveCount(0);
	await expect(menu.getByRole('menuitem', { name: /^Resources\b/ })).toHaveCount(0);
});
