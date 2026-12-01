import type { Locator, Page } from '@playwright/test';
import Overlay from './overlay';
import { expect, type ProgramWithMeasures, test } from './program-with-measures';

// A workspace of a container can be opened in the overlay and as a page.
// Both must show the same content and react to search and sort in the same
// way, so every test runs for both with the same expectations.

test.use({ suiteId: 'workspace-parity' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

// Opens a workspace of the program in the overlay and returns the overlay.
async function openInOverlay(
	page: Page,
	{ program }: ProgramWithMeasures,
	workspace: string
): Promise<Locator> {
	await page.goto(
		`/${program.organization}/all/level${Overlay.fragment(program.organization, program.guid, workspace)}`
	);
	return new Overlay(page).locator;
}

// Opens a workspace of the program as a page and returns the page.
async function openAsPage(
	page: Page,
	{ program }: ProgramWithMeasures,
	workspace: string
): Promise<Locator> {
	await page.goto(`/${program.organization}/${program.guid}${workspace}`);
	return page.locator('body');
}

function cardTitles(scope: Locator) {
	return scope
		.locator('article.card')
		.evaluateAll((cards) => cards.map((card) => card.getAttribute('title')));
}

for (const [where, open] of [
	['in the overlay', openInOverlay],
	['on its page', openAsPage]
] as const) {
	test(`the monitoring of the measures shows its cards ${where}`, async ({
		page,
		programWithMeasures
	}) => {
		const expected = [
			'Cycle paths to schools',
			'Solar panels on the town hall',
			'Urban tree planting',
			'Request quotes for the solar panels'
		];

		const scope = await open(page, programWithMeasures, '/all/monitoring');
		for (const title of expected) {
			await expect(scope.getByTitle(title, { exact: true }).first()).toBeVisible();
		}
		expect((await cardTitles(scope)).toSorted()).toEqual(expected.toSorted());
	});

	test(`sorting reorders the measures of a program ${where}`, async ({
		page,
		programWithMeasures
	}) => {
		const scope = await open(page, programWithMeasures, '/measures/status');
		await expect
			.poll(() => cardTitles(scope))
			.toEqual(['Cycle paths to schools', 'Solar panels on the town hall', 'Urban tree planting']);

		await scope.getByRole('button', { name: 'Sort', exact: true }).click();
		await scope.getByText('Last modified', { exact: true }).click();
		await expect
			.poll(() => cardTitles(scope))
			.toEqual(['Solar panels on the town hall', 'Cycle paths to schools', 'Urban tree planting']);
		await expect(scope.getByRole('radio', { name: 'Last modified' })).toBeChecked();

		// the sort order is part of the address
		await page.reload();
		await expect
			.poll(() => cardTitles(scope))
			.toEqual(['Solar panels on the town hall', 'Cycle paths to schools', 'Urban tree planting']);
		await scope.getByRole('button', { name: 'Sort', exact: true }).click();
		await expect(scope.getByRole('radio', { name: 'Last modified' })).toBeChecked();
	});

	test(`search reduces the parts shown for a program ${where}`, async ({
		page,
		programWithMeasures
	}) => {
		const scope = await open(page, programWithMeasures, '');
		await expect(scope.getByText('Cycle paths to schools', { exact: true }).first()).toBeVisible();
		await expect(
			scope.getByText('Solar panels on the town hall', { exact: true }).first()
		).toBeVisible();

		await scope.getByRole('searchbox').fill('Solar');
		await expect(scope.getByText('Cycle paths to schools', { exact: true })).toHaveCount(0);
		await expect(
			scope.getByText('Solar panels on the town hall', { exact: true }).first()
		).toBeVisible();
	});
}
