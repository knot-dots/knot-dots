import type { Locator } from '@playwright/test';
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
	await dotsBoard.overlay.switchWorkspace('All', 'Measures');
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

	await dotsBoard.overlay.switchWorkspace('All', 'Measures');
	await dotsBoard.overlay.searchbox.fill('Solar');
	await expect(dotsBoard.overlay.cards).toHaveCount(1);

	await dotsBoard.overlay.locator.getByTitle(solarPanels.payload.title, { exact: true }).click();
	await expect(dotsBoard.overlay.title).toHaveText(solarPanels.payload.title);

	// back to the measures, with the search still applied
	await dotsBoard.overlay.backButton.click();
	await expect(dotsBoard.overlay.locator.getByRole('button', { name: 'Measures' })).toBeVisible();
	await expect(dotsBoard.overlay.cards).toHaveCount(1);
});
