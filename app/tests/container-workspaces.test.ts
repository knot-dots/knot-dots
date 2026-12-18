import Header from './header';
import Overlay from './overlay';
import { expect, test } from './program-with-measures';

// A program, a measure and a goal have workspaces of their own. Their menu
// follows the one of the organization: the workspaces are grouped by module.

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

		const menu = await dotsBoard.overlay.openWorkspaceMenu('Choose workspace');
		await expect(menu.getByRole('heading', { name: 'Organizing' })).toBeVisible();
		await expect(menu.getByRole('heading', { name: 'Goal setting' })).toBeVisible();
		await expect(menu.getByRole('heading', { name: 'Implementation planning' })).toBeVisible();
		await expect(menu.getByRole('heading', { name: 'Impact measurement' })).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: /^Goals and measures\b/ })).toBeVisible();
		await expect(
			menu.getByRole('menuitem', { name: /^Implementation monitoring\b/ })
		).toBeVisible();

		await menu.getByRole('menuitem', { name: /^Measures\b/ }).click();
		await expect(dotsBoard.overlay.cards).toHaveCount(3);
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid, '/measures/status')}\\?context=${program.guid}$`
			)
		);

		// the page of the program is none of its workspaces, the title in the
		// header leads back to it
		await dotsBoard.overlay.returnToContainer(program.payload.title);
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid)}\\?context=${program.guid}$`
			)
		);
	});

	test('the permissions of a program are among its workspaces for those who manage its users', async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		await dotsBoard.goto(`/${program.organization}`);
		await dotsBoard.card(program.payload.title).click();
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);

		// the permissions keep the path of the members
		await dotsBoard.overlay.switchWorkspace('Choose workspace', 'Permissions');
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid, '/all/members')}\\?context=${program.guid}$`
			)
		);
		await expect(
			dotsBoard.overlay.locator.getByRole('columnheader', { name: 'Role' })
		).toBeVisible();

		// the other workspaces are offered from there
		const menu = await dotsBoard.overlay.openWorkspaceMenu('Permissions');
		await expect(menu.getByRole('menuitem', { name: /^Measures\b/ })).toBeVisible();
		await dotsBoard.page.keyboard.press('Escape');

		await dotsBoard.overlay.returnToContainer(program.payload.title);
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);

		// the settings of the program link to its permissions as well
		await dotsBoard.overlay.settingsButton.click();
		await dotsBoard.overlay.locator.getByRole('link', { name: 'Permissions' }).click();
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid, '/all/members')}\\?context=${program.guid}$`
			)
		);

		// on their page the menu names them as the workspace shown
		await dotsBoard.page.goto(`/${program.organization}/${program.guid}/all/members`);
		await expect(
			new Header(dotsBoard.page).locator.getByRole('button', { name: 'Permissions', exact: true })
		).toBeVisible();
	});

	test('the workspaces of a program are switched on its page, without the overlay', async ({
		page,
		programWithMeasures: { program }
	}) => {
		const header = new Header(page);
		const pathname = `/${program.organization}/${program.guid}`;
		await page.goto(pathname);

		// the goals and measures keep the path of the level board below the page
		// of the program
		await header.selectWorkspace('Choose workspace', /^Goals and measures\b/);
		await expect(page).toHaveURL(new RegExp(`${pathname}/all/level$`));

		// the table is another view of them
		await header.selectView('Level board', 'Table');
		await expect(page).toHaveURL(new RegExp(`${pathname}/all/table$`));

		await header.selectWorkspace('Goals and measures', /^Measures\b/);
		await expect(page).toHaveURL(new RegExp(`${pathname}/measures/status$`));
	});

	test('the views of a workspace of a program keep its filters and sort order', async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		const query = 'status=status.idea&sort=modified';

		// on the page of the program
		const pathname = `/${program.organization}/${program.guid}`;
		await dotsBoard.page.goto(`${pathname}/all/level?${query}`);
		await new Header(dotsBoard.page).selectView('Level board', 'Table');
		await expect(dotsBoard.page).toHaveURL(new RegExp(`${pathname}/all/table\\?${query}$`));

		// and in the overlay
		const fragment = (workspace: string) =>
			Overlay.fragment(program.organization, program.guid, workspace);
		await dotsBoard.page.goto(
			`/${program.organization}/all/level${fragment('/all/level')}?${query}`
		);
		await dotsBoard.overlay.switchView('Level board', 'Table');
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(`${fragment('/all/table')}\\?${query}&context=${program.organization}$`)
		);
	});

	test('a goal offers its IOOI workspace once it is switched on in its settings', async ({
		page,
		testGoal
	}) => {
		const header = new Header(page);
		await page.goto(`/${testGoal.organization}/${testGoal.guid}`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(testGoal.payload.title);

		// without it the goal has no workspace, which needs no menu
		await expect(
			header.locator.getByRole('button', { name: 'Choose workspace', exact: true })
		).toHaveCount(0);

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

		await header.selectWorkspace('Choose workspace', /^IOOI\b/);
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

		const menu = await header.openWorkspaceMenu('Choose workspace');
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

	const menu = await header.openWorkspaceMenu('Choose workspace');
	await expect(menu.getByRole('menuitem', { name: /^Measures\b/ })).toBeVisible();
	await expect(menu.getByRole('menuitem', { name: /^Indicators\b/ })).toBeVisible();
	await expect(menu.getByRole('menuitem', { name: /^Templates\b/ })).toHaveCount(0);
	await expect(menu.getByRole('menuitem', { name: /^Resources\b/ })).toHaveCount(0);
	await expect(menu.getByRole('menuitem', { name: /^Permissions\b/ })).toHaveCount(0);
});
