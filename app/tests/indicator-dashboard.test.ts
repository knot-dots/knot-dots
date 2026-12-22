import {
	type ActualDataPayload,
	type AnyPayload,
	type Container,
	containerOfType,
	type IndicatorCardPayload,
	type IndicatorDashboardPayload,
	indicatorDashboardItemFor,
	type IndicatorPayload,
	payloadTypes,
	predicates
} from '$lib/models';
import { createContainer, deleteContainer, expect, test as base } from './fixtures';

const test = base.extend<{
	actualValues: Container<ActualDataPayload>;
	otherIndicator: Container<IndicatorPayload>;
}>({
	// Actual values of the test indicator for the organization
	actualValues: async ({ adminContext, testIndicator, testOrganization }, use) => {
		const newActualData = containerOfType(
			payloadTypes.enum.actual_data,
			testOrganization
		) as Container<ActualDataPayload>;
		const actualValues = await createContainer(adminContext, {
			...newActualData,
			payload: {
				...newActualData.payload,
				indicator: testIndicator.guid,
				title: testIndicator.payload.title,
				values: [
					[2022, 40],
					[2023, 42.5]
				]
			}
		});

		await use(actualValues);

		await deleteContainer(adminContext, actualValues);
	},
	otherIndicator: async ({ adminContext, testOrganization }, use, testInfo) => {
		const newIndicator = containerOfType(
			payloadTypes.enum.indicator,
			testOrganization
		) as Container<IndicatorPayload>;
		const otherIndicator = await createContainer(adminContext, {
			...newIndicator,
			payload: {
				...newIndicator.payload,
				title: `Other Indicator ${testInfo.workerIndex}`,
				unit: 'unit.km'
			}
		});

		await use(otherIndicator);

		await deleteContainer(adminContext, otherIndicator);
	}
});

test.use({ suiteId: 'indicator-dashboard' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

test('Selected indicators show the data of the organizational unit the section belongs to', async ({
	landingPage,
	organizationalUnitWithActualData,
	otherIndicator,
	testIndicator
}) => {
	await landingPage.goto(`/${organizationalUnitWithActualData.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await expect(section.getByText('Select the indicators to show here.')).toBeVisible();

	// Select two indicators
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	for (const indicator of [testIndicator, otherIndicator]) {
		await dialog.getByRole('searchbox').fill(indicator.payload.title);
		await dialog.getByRole('article').filter({ hasText: indicator.payload.title }).click();
	}
	await dialog.getByRole('button', { name: 'Apply (2)' }).click();
	await expect(dialog).not.toBeVisible();

	// Both indicators are displayed in the order of selection, each with the data of the unit
	const items = section.getByRole('article');
	await expect(items).toHaveCount(2);
	await expect(items.nth(0)).toContainText(testIndicator.payload.title);
	await expect(items.nth(0).getByText('Source: Wegweiser Kommune')).toBeVisible();
	await expect(items.nth(1)).toContainText(otherIndicator.payload.title);
	await expect(items.nth(1).getByText('No data available')).toBeVisible();

	// Changes that are not applied are dropped
	await section.hover();
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	await dialog.getByRole('searchbox').fill(otherIndicator.payload.title);
	await dialog.getByRole('article').filter({ hasText: otherIndicator.payload.title }).click();
	await expect(dialog.getByRole('button', { name: 'Apply (1)' })).toBeVisible();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).not.toBeVisible();

	// The dialog adds cards. Indicators shown already can be chosen again and say so.
	await section.hover();
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	await expect(dialog.getByRole('button', { name: 'Apply (0)' })).toBeDisabled();
	await dialog.getByRole('searchbox').fill(otherIndicator.payload.title);
	await expect(
		dialog.getByRole('article').filter({ hasText: otherIndicator.payload.title })
	).toContainText('Already in the dashboard');
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).not.toBeVisible();

	// Remove one indicator
	const other = items.filter({ hasText: otherIndicator.payload.title });
	await other.getByRole('heading').hover();
	await other.getByRole('button', { name: 'Settings' }).click();
	const saved = landingPage.page.waitForResponse(
		(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
	);
	await other.getByRole('button', { name: 'Remove' }).click();
	await expect(items).toHaveCount(1);

	// The selection is saved
	expect((await saved).ok()).toBe(true);
	await landingPage.page.reload();
	await expect(items).toHaveCount(1);
	await expect(section.getByRole('link', { name: testIndicator.payload.title })).toBeVisible();

	// Remove the last indicator
	await landingPage.header.editModeToggle.check();
	await items.getByRole('heading').hover();
	await items.getByRole('button', { name: 'Settings' }).click();
	await items.getByRole('button', { name: 'Remove' }).click();
	await expect(items).toHaveCount(0);
	await expect(section.getByText('Select the indicators to show here.')).toBeVisible();
});

test('Cards are placed in a grid and open from their title row only', async ({
	isMobile,
	landingPage,
	organizationalUnitWithActualData,
	otherIndicator,
	testIndicator
}) => {
	test.skip(isMobile, 'On small screens every card takes the whole row');

	await landingPage.goto(`/${organizationalUnitWithActualData.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	for (const indicator of [testIndicator, otherIndicator]) {
		await dialog.getByRole('searchbox').fill(indicator.payload.title);
		await dialog.getByRole('article').filter({ hasText: indicator.payload.title }).click();
	}
	await dialog.getByRole('button', { name: 'Apply (2)' }).click();
	await expect(dialog).not.toBeVisible();

	// New indicators are two columns wide, so they stand side by side
	const cards = section.getByRole('article');
	await expect(cards).toHaveCount(2);
	const [first, second] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
	expect(second?.y).toBe(first?.y);
	expect(second!.x).toBeGreaterThan(first!.x + first!.width);

	// Without data, the data menu keeps the focus on its group, so that Esc still closes the menu
	const card = cards.nth(0);
	await card.getByRole('heading').hover();
	const settings = card.getByRole('button', { name: 'Settings' });
	await settings.click();
	// The menu, around the group of the data series
	const menu = card.getByRole('group').first();
	await menu.getByRole('button', { name: /^Data series/ }).click();
	await expect(menu.getByRole('group', { name: 'Data series' })).toBeFocused();
	await landingPage.page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(settings).toBeFocused();

	// A click into the body of the card opens nothing
	await card.getByText('No data available').click();
	await expect(landingPage.page).not.toHaveURL(new RegExp(`#.*${testIndicator.guid}`));

	// A click anywhere in the title row opens the indicator, and its card shows it is selected
	await card.locator('header').click({ position: { x: 4, y: 4 } });
	await expect(landingPage.page).toHaveURL(
		new RegExp(`#/[^/]+/${testIndicator.guid}\\?context=${organizationalUnitWithActualData.guid}$`)
	);
	await expect(card).toHaveClass(/is-active/);
	await expect(cards.nth(1)).not.toHaveClass(/is-active/);
});

test('Cards are set up and arranged from their menu', async ({
	actualValues,
	isMobile,
	landingPage,
	otherIndicator,
	testIndicator,
	testOrganization
}) => {
	test.skip(isMobile, 'On small screens every card takes the whole row');
	void actualValues;

	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	for (const indicator of [testIndicator, otherIndicator]) {
		await dialog.getByRole('searchbox').fill(indicator.payload.title);
		await dialog.getByRole('article').filter({ hasText: indicator.payload.title }).click();
	}
	await dialog.getByRole('button', { name: 'Apply (2)' }).click();
	await expect(dialog).not.toBeVisible();

	const cards = section.getByRole('article');
	await expect(cards).toHaveCount(2);
	const card = cards.filter({ hasText: testIndicator.payload.title });
	const { height, width } = (await card.boundingBox())!;

	// The title row shows the menu button, and Esc closes the menu from within
	await card.getByRole('heading').hover();
	const settings = card.getByRole('button', { name: 'Settings' });
	await settings.click();
	// The menu, around the group of the data series
	const menu = card.getByRole('group').first();
	await menu.getByRole('button', { name: 'Move back' }).focus();
	await landingPage.page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(settings).toBeFocused();

	// The data series open in a menu of their own, where series the indicator lacks cannot be
	// chosen, and the last series shown stays on.
	await settings.click();
	const seriesItem = menu.getByRole('button', { name: /^Data series/ });
	await expect(seriesItem).toContainText('Actual values');
	await seriesItem.click();
	const series = menu.getByRole('group', { name: 'Data series' });
	await expect(series).toBeFocused();
	const actual = series.getByRole('checkbox', { name: 'Actual values' });
	await expect(actual).toBeChecked();
	await expect(actual).toBeDisabled();
	const target = series.getByRole('checkbox', { name: 'Target' });
	await expect(target).toBeDisabled();
	await expect(target).toHaveAccessibleDescription('No objective available');
	await expect(series.getByRole('checkbox', { name: 'Effects' })).toBeDisabled();
	await menu.getByRole('button', { name: 'back' }).click();
	await expect(seriesItem).toBeFocused();

	// The menu shows the indicator as a figure and changes its height and width
	const choose = (setting: string, option: string) =>
		menu.getByRole('radiogroup', { name: setting }).getByText(option, { exact: true }).click();
	await choose('View', 'Figure');
	await expect(card.getByText('Actual value 2023')).toBeVisible();
	// Actual values without a target show how they changed since the year before, without a bar.
	await expect(card.getByText('42.5', { exact: true }).first()).toBeVisible();
	await expect(card.getByRole('img', { name: 'up on previous year' })).toBeVisible();
	await choose('Height', 'small');
	await expect.poll(async () => (await card.boundingBox())?.height).toBeLessThan(height);
	// Fitting its height, the card grows to the bottom of its row, as high as the card beside it.
	await choose('Height', 'Fit');
	await expect.poll(async () => (await card.boundingBox())?.height).toBeCloseTo(height, 0);
	await choose('Height', 'small');
	await expect.poll(async () => (await card.boundingBox())?.height).toBeLessThan(height);

	// A figure shows its icon beside it only on a card wide enough for it.
	const showIcon = menu.getByRole('checkbox', { name: 'Show pictogram' });
	await expect(showIcon).toBeChecked();
	await expect(showIcon).toBeDisabled();
	await choose('Width', '4');
	await expect.poll(async () => (await card.boundingBox())?.width).toBeGreaterThan(width);
	await expect(showIcon).toBeEnabled();
	await showIcon.uncheck();
	await expect(showIcon).not.toBeChecked();

	// The menu and the keyboard change the order
	await menu.getByRole('button', { name: 'Move back' }).click();
	await expect(cards.nth(1)).toContainText(testIndicator.payload.title);
	const saved = landingPage.page.waitForResponse(
		(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
	);
	await card.getByRole('link', { name: testIndicator.payload.title }).press('Alt+ArrowLeft');
	await expect(cards.nth(0)).toContainText(testIndicator.payload.title);

	// The section saves the changes
	expect((await saved).ok()).toBe(true);
	await landingPage.page.reload();
	await expect(cards.nth(0)).toContainText(testIndicator.payload.title);
	// A small figure offers its years in a list, starting at the last actual value.
	await expect(cards.nth(0).getByRole('combobox', { name: 'Year' })).toHaveValue('2023');

	// Without edit mode, cards have no menu
	await expect(cards.nth(0).getByRole('button', { name: 'Settings' })).toHaveCount(0);

	// Removing takes the indicator out of the dashboard
	await landingPage.header.editModeToggle.check();
	const other = cards.filter({ hasText: otherIndicator.payload.title });
	await other.getByRole('heading').hover();
	await other.getByRole('button', { name: 'Settings' }).click();
	await other.getByRole('button', { name: 'Remove' }).click();
	await expect(cards).toHaveCount(1);
});

test('The indicator of a card is chosen from its menu', async ({
	isMobile,
	landingPage,
	otherIndicator,
	testIndicator,
	testOrganization
}) => {
	test.skip(isMobile, 'On small screens every card takes the whole row');

	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	await dialog.getByRole('searchbox').fill(testIndicator.payload.title);
	await dialog.getByRole('article').filter({ hasText: testIndicator.payload.title }).click();
	await dialog.getByRole('button', { name: 'Apply (1)' }).click();
	await expect(dialog).not.toBeVisible();

	const card = section.getByRole('article');
	await card.getByRole('heading').hover();
	await card.getByRole('button', { name: 'Settings' }).click();
	await card
		.getByRole('group')
		.getByRole('radiogroup', { name: 'Width' })
		.getByText('4', { exact: true })
		.click();
	const { width } = (await card.boundingBox())!;
	await card.getByRole('button', { name: /^Indicators/ }).click();

	// The dialog starts with the indicator of the card and notes those the dashboard shows.
	await expect(dialog).toContainText('Indicators of the card');
	await dialog.getByRole('searchbox').fill(testIndicator.payload.title);
	const shown = dialog.getByRole('article').filter({ hasText: testIndicator.payload.title });
	await expect(shown.getByRole('radio')).toBeChecked();
	await expect(shown).toContainText('Already in the dashboard');

	await dialog.getByRole('searchbox').fill(otherIndicator.payload.title);
	await dialog.getByRole('article').filter({ hasText: otherIndicator.payload.title }).click();
	await dialog.getByRole('button', { name: 'Apply (1)' }).click();
	await expect(dialog).not.toBeVisible();

	// The card keeps its place and size and takes the focus.
	await expect(card).toHaveCount(1);
	await expect(card.getByRole('link', { name: otherIndicator.payload.title })).toBeFocused();
	expect((await card.boundingBox())?.width).toBeCloseTo(width, 0);
});

test('A card shows the value of an indicator with a scene as a picture', async ({
	adminContext,
	landingPage,
	testOrganization
}) => {
	const create = <P extends AnyPayload>(payload: Partial<P> & Pick<P, 'type'>, relation = {}) => {
		const newContainer = containerOfType(payload.type, testOrganization) as Container<P>;
		return createContainer(adminContext, {
			...newContainer,
			payload: { ...newContainer.payload, ...payload },
			...relation
		});
	};
	const title = 'Tax revenue';
	const indicator = await create<IndicatorPayload>({
		externalReference:
			'https://www.wegweiser-kommune.de/data-api/rest/indicator/get/steuereinnahmen-pro-einwohner-in',
		title,
		type: payloadTypes.enum.indicator,
		unit: 'unit.euro_per_capita'
	});
	const actualData = await create<ActualDataPayload>({
		indicator: indicator.guid,
		title,
		type: payloadTypes.enum.actual_data,
		values: [
			[2023, 1000],
			[2024, 1484]
		]
	});
	const indicatorCard = await create<IndicatorCardPayload>({
		indicator: indicator.guid,
		title,
		type: payloadTypes.enum.indicator_card
	});
	const dashboard = await create<IndicatorDashboardPayload>(
		{
			item: [indicatorDashboardItemFor(indicatorCard.guid)],
			title: 'Pictures',
			type: payloadTypes.enum.indicator_dashboard
		},
		{
			relation: [
				{
					object: testOrganization.guid,
					position: 0,
					predicate: predicates.enum['is-section-of']
				}
			]
		}
	);

	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();

	// The card lies in the article of the page.
	const card = landingPage.page.getByRole('article').filter({ hasText: title }).last();
	await card.getByRole('heading').hover();
	await card.getByRole('button', { name: 'Settings' }).click();
	const saved = landingPage.page.waitForResponse(
		(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
	);
	await card.getByText('Picture', { exact: true }).click();
	expect((await saved).ok()).toBe(true);
	await landingPage.page.reload();

	// Six coins of 250 euros stand for 1,484 euros, four for the 1,000 euros of the year before.
	await expect(card.getByText('1 coin = €250')).toBeVisible();
	const coins = card.locator('[data-unit].is-on');
	await expect(coins).toHaveCount(6);
	await card.getByRole('slider', { name: 'Year' }).press('ArrowLeft');
	await expect(card.getByText('Actual value 2023')).toBeVisible();
	await expect(coins).toHaveCount(4);

	// Another style shows the same coins.
	await landingPage.header.editModeToggle.check();
	await card.getByRole('heading').hover();
	await card.getByRole('button', { name: 'Settings' }).click();
	const styleSaved = landingPage.page.waitForResponse(
		(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
	);
	await card.getByText('line', { exact: true }).click();
	expect((await styleSaved).ok()).toBe(true);
	await landingPage.page.reload();
	await expect(card.locator('.drawing--line')).toBeVisible();
	await expect(coins).toHaveCount(6);

	for (const container of [dashboard, indicatorCard, actualData, indicator]) {
		await deleteContainer(adminContext, container);
	}
});

test.describe('on six columns', () => {
	test.use({ viewport: { height: 1200, width: 1600 } });

	test('Cards are arranged by dragging them, and stay in place meanwhile', async ({
		isMobile,
		landingPage,
		otherIndicator,
		testIndicator,
		testOrganization
	}) => {
		test.skip(isMobile, 'Cards are arranged from their menu on touch screens');
		const page = landingPage.page;

		await landingPage.goto(`/${testOrganization.guid}`);
		await landingPage.header.editModeToggle.check();

		const section = await landingPage.addSection('Indicator dashboard');
		await section.getByRole('button', { name: 'Add items', exact: true }).click();
		const dialog = page.getByRole('dialog');
		for (const indicator of [testIndicator, otherIndicator]) {
			await dialog.getByRole('searchbox').fill(indicator.payload.title);
			await dialog.getByRole('article').filter({ hasText: indicator.payload.title }).click();
		}
		await dialog.getByRole('button', { name: 'Apply (2)' }).click();
		await expect(dialog).not.toBeVisible();

		const cards = section.getByRole('listitem', { name: /position \d of 2/ });
		await expect(cards).toHaveCount(2);
		const first = cards.filter({ hasText: testIndicator.payload.title });
		const other = cards.filter({ hasText: otherIndicator.payload.title });

		// While a card is dragged, the cards stay in place, and the gap at the end of the row of the
		// second card takes it.
		const before = (await other.boundingBox())!;
		await page.mouse.move(before.x + before.width / 2, before.y + before.height - 20);
		await page.mouse.down();
		await page.mouse.move(before.x + before.width / 2 + 20, before.y + before.height - 40, {
			steps: 5
		});
		const gap = section.getByText('Drop here');
		await expect(gap).toBeVisible();
		expect(await other.boundingBox()).toEqual(before);
		const target = (await gap.boundingBox())!;
		await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {
			steps: 10
		});
		const saved = page.waitForResponse(
			(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
		);
		await page.mouse.up();

		// The card grows by the gap beside it and keeps its place.
		await expect.poll(async () => (await other.boundingBox())?.width).toBeGreaterThan(before.width);
		await expect(cards.nth(1)).toContainText(otherIndicator.payload.title);
		expect((await saved).ok()).toBe(true);
		await page.reload();
		await landingPage.header.editModeToggle.check();
		await expect.poll(async () => (await other.boundingBox())?.width).toBeGreaterThan(before.width);

		// Alt and an arrow key move the focused card, which keeps the focus.
		await first.focus();
		await first.press('Alt+ArrowRight');
		await expect(cards.nth(1)).toContainText(testIndicator.payload.title);
		await expect(first).toBeFocused();

		// Without edit mode, cards cannot be dragged.
		await landingPage.header.editModeToggle.uncheck();
		await expect(section.getByRole('listitem').first()).toHaveAttribute('draggable', 'false');
	});

	test('Cards are resized with their handles', async ({
		isMobile,
		landingPage,
		testIndicator,
		testOrganization
	}) => {
		test.skip(isMobile, 'Cards are resized from their menu on touch screens');
		const page = landingPage.page;

		await landingPage.goto(`/${testOrganization.guid}`);
		await landingPage.header.editModeToggle.check();

		const section = await landingPage.addSection('Indicator dashboard');
		await section.getByRole('button', { name: 'Add items', exact: true }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('searchbox').fill(testIndicator.payload.title);
		await dialog.getByRole('article').filter({ hasText: testIndicator.payload.title }).click();
		await dialog.getByRole('button', { name: 'Apply (1)' }).click();
		await expect(dialog).not.toBeVisible();

		const card = section.getByRole('listitem', { name: /position 1 of 1/ });
		const before = (await card.boundingBox())!;
		const dragWidth = async (by: number) => {
			await card.hover();
			const handle = (await card.getByRole('button', { name: 'Drag width' }).boundingBox())!;
			await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
			await page.mouse.down();
			await page.mouse.move(handle.x + handle.width / 2 + by, handle.y + handle.height / 2, {
				steps: 8
			});
		};

		// The tooltip names the width the card snaps to; Escape keeps the card as it is.
		await dragWidth(before.width / 2);
		await expect(page.getByText('3 columns', { exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		await page.mouse.up();
		expect((await card.boundingBox())?.width).toBe(before.width);

		// Releasing the handle takes the width it snaps to.
		await dragWidth(before.width / 2);
		const saved = page.waitForResponse(
			(response) => response.url().endsWith('/revision') && response.request().method() === 'POST'
		);
		await page.mouse.up();
		await expect.poll(async () => (await card.boundingBox())?.width).toBeGreaterThan(before.width);
		expect((await saved).ok()).toBe(true);

		// The open menu hides the handles, so they do not lie over it.
		await card.getByRole('heading').hover();
		await card.getByRole('button', { name: 'Settings' }).click();
		await expect(card.getByRole('group')).toBeVisible();
		await expect(card.getByRole('button', { name: 'Drag width' })).toBeHidden();
		await page.keyboard.press('Escape');

		// Escape also cancels while the menu button keeps the focus.
		const wider = (await card.boundingBox())!;
		await dragWidth(wider.width / 2);
		await page.keyboard.press('Escape');
		await page.mouse.up();
		expect((await card.boundingBox())?.width).toBe(wider.width);

		// Without edit mode, cards have no handles.
		await landingPage.header.editModeToggle.uncheck();
		await expect(section.getByRole('button', { name: 'Drag width' })).toHaveCount(0);
	});
});

test('Indicators show the data of the organization when the section belongs to it', async ({
	landingPage,
	organizationalUnitWithActualData,
	testIndicator,
	testOrganization
}) => {
	// The actual data of the organizational unit must not show up at the organization
	void organizationalUnitWithActualData;

	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	await dialog.getByRole('searchbox').fill(testIndicator.payload.title);
	await dialog.getByRole('article').filter({ hasText: testIndicator.payload.title }).click();
	await dialog.getByRole('button', { name: 'Apply (1)' }).click();

	await expect(section.getByRole('link', { name: testIndicator.payload.title })).toBeVisible();
	await expect(section.getByText('No data available')).toBeVisible();
});

test('Indicators are inserted as one list, whose card changes them', async ({
	adminContext,
	isMobile,
	landingPage,
	otherIndicator,
	testIndicator,
	testOrganization
}) => {
	test.skip(isMobile, 'The selection list is hidden on small screens');

	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();

	const section = await landingPage.addSection('Indicator dashboard');
	await section.getByRole('button', { name: 'Add items', exact: true }).click();
	const dialog = landingPage.page.getByRole('dialog');
	for (const indicator of [testIndicator, otherIndicator]) {
		await dialog.getByRole('searchbox').fill(indicator.payload.title);
		await dialog.getByRole('article').filter({ hasText: indicator.payload.title }).click();
	}

	// Two indicators or more can go into one card, the first one being the key figure.
	await dialog
		.getByRole('group', { name: 'Insert as' })
		.getByRole('radio', { name: 'One combined card' })
		.check();
	const selection = dialog.locator('.selection-panel .selection-list');
	await expect(selection.getByRole('listitem').first()).toContainText('Key figure');
	await dialog.getByRole('button', { name: 'Apply (2)' }).click();
	await expect(dialog).not.toBeVisible();

	// The new list opens, titled like its key figure, and one card shows both indicators.
	await expect(
		landingPage.page.getByRole('heading', { level: 1, name: testIndicator.payload.title })
	).toBeVisible();
	const card = section.getByRole('article');
	await expect(card).toHaveCount(1);
	await expect(card).toContainText(testIndicator.payload.title);
	await expect(card).toContainText(otherIndicator.payload.title);

	// An indicator that is gone stays in the list, where the menu of the card can remove it.
	await deleteContainer(adminContext, otherIndicator);
	await landingPage.goto(`/${testOrganization.guid}`);
	await landingPage.header.editModeToggle.check();
	await expect(card).not.toContainText(otherIndicator.payload.title);

	await card.getByRole('heading').hover();
	await card.getByRole('button', { name: 'Settings' }).click();
	await card.getByRole('button', { name: /^Indicators/ }).click();
	await expect(dialog).toContainText('Indicators of the card');
	const unavailable = selection.getByRole('checkbox', { name: 'Unavailable object' });
	await expect(unavailable).toBeChecked();
	await unavailable.click();
	await expect(unavailable).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Apply (1)' }).click();
	await expect(dialog).not.toBeVisible();

	await landingPage.page.reload();
	await landingPage.header.editModeToggle.check();
	await card.getByRole('heading').hover();
	await card.getByRole('button', { name: 'Settings' }).click();
	await expect(card.getByRole('button', { name: /^Indicators/ })).toContainText('1 selected');
});
