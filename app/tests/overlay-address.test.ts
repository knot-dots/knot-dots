import type { Locator } from '@playwright/test';
import Overlay from './overlay';
import { expect, test } from './program-with-measures';

// The overlay is addressed by the fragment of the URL. However it was
// opened, the address bar must hold what is needed to open it again, and the
// history of the browser must lead through the overlays visited.

test.use({ suiteId: 'overlay-address' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

for (const [name, activate] of [
	['a click on its title', (card: Locator) => card.getByRole('link').first().click()],
	['a click on its card', (card: Locator) => card.click({ position: { x: 6, y: 6 } })],
	[
		'the Enter key on its title',
		async (card: Locator) => {
			await card.getByRole('link').first().focus();
			await card.page().keyboard.press('Enter');
		}
	]
] as const) {
	test(`a container opened by ${name} is still open after a reload`, async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		await dotsBoard.goto(`/${program.organization}`);
		await activate(dotsBoard.card(program.payload.title));
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);

		await dotsBoard.page.reload();
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
	});
}

test('the card of the container shown closes the overlay and the browser history reopens it', async ({
	dotsBoard,
	programWithMeasures: { program }
}) => {
	await dotsBoard.goto(`/${program.organization}`);
	const card = dotsBoard.card(program.payload.title);

	await card.getByRole('link').first().click();
	await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
	await expect(card).toHaveClass(/is-active/);

	await card.getByRole('link').first().click();
	await expect(dotsBoard.overlay.locator).not.toBeVisible();
	await expect(card).not.toHaveClass(/is-active/);

	await dotsBoard.page.goBack();
	await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);

	await dotsBoard.page.goForward();
	await expect(dotsBoard.overlay.locator).not.toBeVisible();
});

test('the workspace shown in the overlay is still shown after a reload', async ({
	dotsBoard,
	isMobile,
	programWithMeasures: { program }
}) => {
	test.skip(isMobile, 'Workspace menu is not visible on mobile');

	await dotsBoard.goto(`/${program.organization}`);
	await dotsBoard.card(program.payload.title).click();
	await dotsBoard.overlay.switchWorkspace('Choose workspace', 'Measures');
	await expect(dotsBoard.overlay.cards).toHaveCount(3);

	await dotsBoard.page.reload();
	await expect(dotsBoard.overlay.locator.getByRole('button', { name: 'Measures' })).toBeVisible();
	await expect(dotsBoard.overlay.cards).toHaveCount(3);
});

test('the back button of the overlay returns to the workspace before', async ({
	dotsBoard,
	isMobile,
	programWithMeasures: { program, solarPanels }
}) => {
	test.skip(isMobile, 'Workspace menu is not visible on mobile');

	await dotsBoard.goto(`/${program.organization}`);
	await dotsBoard.card(program.payload.title).click();
	await expect(dotsBoard.overlay.backButton).not.toBeVisible();

	await dotsBoard.overlay.switchWorkspace('Choose workspace', 'Measures');
	await dotsBoard.overlay.searchbox.fill('Solar');
	await expect(dotsBoard.overlay.cards).toHaveCount(1);

	await dotsBoard.overlay.locator.getByTitle(solarPanels.payload.title, { exact: true }).click();
	await expect(dotsBoard.overlay.title).toHaveText(solarPanels.payload.title);

	// back to the measures, with the search still applied
	await dotsBoard.overlay.backButton.click();
	await expect(dotsBoard.overlay.locator.getByRole('button', { name: 'Measures' })).toBeVisible();
	await expect(dotsBoard.overlay.cards).toHaveCount(1);
});

test.describe('links that name the overlay by a key', () => {
	test('open the container and are replaced in the address bar', async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		await dotsBoard.page.goto(`/${program.organization}/all/level#view=${program.guid}`);
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
		// with the context the overlay is in, see the template inclusion tests
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid)}\\?context=${program.organization}$`
			)
		);

		await dotsBoard.page.reload();
		await expect(dotsBoard.overlay.title).toHaveText(program.payload.title);
	});

	test('open a workspace and keep its parameters', async ({
		dotsBoard,
		programWithMeasures: { program }
	}) => {
		await dotsBoard.page.goto(
			`/${program.organization}/all/level#measures=${program.guid}&sort=modified`
		);
		await expect
			.poll(() =>
				dotsBoard.overlay.cards.evaluateAll((cards) => cards.map((c) => c.getAttribute('title')))
			)
			.toEqual(['Solar panels on the town hall', 'Cycle paths to schools', 'Urban tree planting']);
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, program.guid, '/measures/status')}\\?sort=modified&context=${program.organization}$`
			)
		);
	});

	test('open the monitoring of a measure', async ({
		dotsBoard,
		programWithMeasures: { program, solarPanels, task }
	}) => {
		await dotsBoard.page.goto(
			`/${program.organization}/all/level#measure-monitoring=${solarPanels.guid}`
		);
		await expect(
			dotsBoard.overlay.locator.getByTitle(task.payload.title, { exact: true })
		).toBeVisible();
		await expect(dotsBoard.page).toHaveURL(
			new RegExp(
				`${Overlay.fragment(program.organization, solarPanels.guid, '/all/monitoring')}\\?context=${program.organization}$`
			)
		);
	});
});
