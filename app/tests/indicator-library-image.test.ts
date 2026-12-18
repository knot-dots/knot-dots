import type { Page } from '@playwright/test';
import { imageLibraryDirectory, pickerDirectory } from '$lib/imageLibrary';
import { directoryFixture } from '$lib/imageLibrary.fixture';
import { expect, test } from './fixtures';

test.use({ suiteId: 'indicator-library-image' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

// The E2E environment names a package version (PUBLIC_IMAGE_LIBRARY_VERSION in docker-compose.yaml)
// but uploads none: the browser's requests for the library are answered here.
async function answerImageLibrary(page: Page) {
	const picker = pickerDirectory(imageLibraryDirectory.parse(directoryFixture));
	await page.route('**/image-library/**', (route) => {
		const url = new URL(route.request().url());
		return url.pathname.endsWith('.svg')
			? route.fulfill({
					body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="teal"/></svg>',
					contentType: 'image/svg+xml'
				})
			: route.fulfill({ json: picker });
	});
}

test('choose, change and remove a picture from the image library', async ({
	indicatorCatalog,
	organizationalUnitWithActualData,
	testIndicator
}) => {
	const { overlay, page } = indicatorCatalog;
	const icon = overlay.locator.locator('.details-header img.library-icon');
	const cover = overlay.locator.locator('img.cover');
	const waitForSave = () =>
		page.waitForResponse((r) => r.url().includes('/revision') && r.request().method() === 'POST');
	await answerImageLibrary(page);

	await indicatorCatalog.goto(`/${organizationalUnitWithActualData.guid}`);
	await indicatorCatalog.card(testIndicator.payload.title).click();
	await expect(overlay.title).toHaveText(testIndicator.payload.title);
	await overlay.editModeToggle.check();

	// Choose a motif
	await overlay.locator.getByRole('button', { name: 'Picture' }).click();
	let saveResponse = waitForSave();
	await overlay.locator.getByRole('search').getByRole('searchbox').fill('wind');
	await overlay.locator.locator('label.motif', { hasText: 'Windkraft' }).click();
	await saveResponse;
	await expect(icon).toHaveAttribute('src', /\/standard\/windkraft\/icon\.svg/);
	await expect(cover).toHaveAttribute('src', /\/standard\/windkraft\/cover\.svg/);
	await expect(overlay.locator.locator('.cover-source')).toContainText('created using AI');

	// Change the image set and the motion
	saveResponse = waitForSave();
	await overlay.locator.getByRole('combobox', { name: 'Image set' }).selectOption('kreidetafel');
	await overlay.locator
		.getByRole('radiogroup', { name: 'Motion' })
		.getByText('On', { exact: true })
		.click();
	await saveResponse;
	await expect(cover).toHaveAttribute('src', /\/kreidetafel\/windkraft\/cover\.svg\?.*motion=1/);

	// The picture stays, and shows on the card of the catalog too, once the search index has it
	await expect(async () => {
		await page.reload();
		await expect(cover).toHaveAttribute('src', /\/kreidetafel\/windkraft\/cover\.svg/);
		await expect(
			indicatorCatalog.card(testIndicator.payload.title).locator('img.card-icon')
		).toHaveAttribute('src', /\/kreidetafel\/windkraft\/icon\.svg/, { timeout: 1000 });
	}).toPass({ timeout: 20000 });

	// Remove the picture
	await overlay.editModeToggle.check();
	await overlay.locator.getByRole('button', { name: 'Picture' }).click();
	saveResponse = waitForSave();
	await overlay.locator.getByRole('radio', { name: 'No picture of the library' }).check();
	await saveResponse;
	await expect(icon).toBeHidden();
	await expect(cover).toBeHidden();
});

test.describe(() => {
	test.use({ storageState: 'tests/.auth/bob.json' });

	test('collaborator may not choose a picture', async ({
		indicatorCatalog,
		organizationalUnitWithActualData,
		testIndicator
	}) => {
		const { overlay } = indicatorCatalog;
		await indicatorCatalog.goto(`/${organizationalUnitWithActualData.guid}`);
		await indicatorCatalog.card(testIndicator.payload.title).click();
		await expect(overlay.title).toHaveText(testIndicator.payload.title);

		await overlay.editModeToggle.check();
		await expect(overlay.locator.getByRole('button', { name: 'Picture' })).toHaveCount(0);
	});
});
