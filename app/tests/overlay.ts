import { expect, type Locator, type Page } from '@playwright/test';
import ContextTabs from './context-tabs';

export default class Overlay {
	readonly locator: Locator;
	readonly contextTabs: ContextTabs;

	constructor(readonly page: Page) {
		this.locator = page.locator('.overlay');
		this.contextTabs = new ContextTabs(this.locator);
	}

	// Returns the URL fragment that opens a container, or one of its
	// workspaces, in the overlay. The organization context is the organization
	// or organizational unit of the page below the overlay.
	static fragment(contextGuid: string, guid: string, workspace = '') {
		return `#/${contextGuid}/${guid}${workspace}`;
	}

	get backButton() {
		return this.locator.getByRole('button', { name: 'Back' });
	}

	get bulkActionControls() {
		return this.locator.getByRole('group', { name: 'Bulk actions' });
	}

	get cards() {
		return this.locator.locator('article.card');
	}

	get closeButton() {
		return this.locator.getByRole('link', { name: 'Close' });
	}

	get deleteButton() {
		return this.locator.getByRole('button', { name: 'Delete' });
	}

	get disclosePropertiesButton() {
		return this.locator.getByRole('button', { name: 'Show all properties' });
	}

	get editModeToggle() {
		return this.locator.getByRole('checkbox', { name: 'Edit mode' });
	}

	get fullScreenButton() {
		return this.locator.getByRole('link', { name: 'Full screen' });
	}

	get sections() {
		return this.locator.locator('ul section');
	}

	get settingsButton() {
		return this.locator.getByRole('button', { name: 'Settings', exact: true }).first();
	}

	get searchbox() {
		return this.locator.getByRole('searchbox');
	}

	get tableOfContentsButton() {
		return this.locator.getByRole('button', { name: 'Table of contents' });
	}

	// The entries of the opened table of contents, nested ones included.
	get tableOfContentsEntries() {
		return this.locator.locator('.table-of-contents li');
	}

	get title() {
		return this.locator.getByRole('heading', { level: 1 });
	}

	async addSection(type: string) {
		const numberOfSections = await this.sections.count();

		if (numberOfSections === 0) {
			await this.locator.getByRole('button', { name: 'Add section' }).click();
			await this.locator.getByRole('menuitem', { name: type }).click();
		} else {
			const lastSection = this.sections.nth(numberOfSections - 1);
			await lastSection.hover();
			await lastSection.getByRole('button', { name: 'Add section' }).click();
			await lastSection.getByRole('menuitem', { name: type }).click();
		}

		return this.sections.nth(numberOfSections);
	}

	async deleteSection(section: Locator) {
		await section.hover();
		await section.getByRole('button', { name: 'Settings' }).click();
		await section.getByRole('button', { name: 'Delete' }).click();
		await this.page.getByRole('button', { name: /I want to delete/i }).click();
	}

	async moveSection(source: Locator, target: Locator) {
		await source.hover();
		const handle = source.locator('.drag-handle').first();
		const sourceBox = await handle.boundingBox();
		const targetBox = await target.boundingBox();

		if (!sourceBox || !targetBox) {
			throw new Error('Could not determine bounding boxes for section drag-and-drop');
		}

		// Press in the middle of the handle: Firefox delivers the pointer position in whole
		// pixels, which falls outside the handle when its edge lies between two pixels.
		const startX = sourceBox.x + sourceBox.width / 2;
		const startY = sourceBox.y + sourceBox.height / 2;
		const endX = targetBox.x + sourceBox.width / 2;
		const endY = targetBox.y + targetBox.height / 2;

		await this.page.mouse.move(startX, startY);
		await this.page.mouse.down();
		// Move in multiple steps to trigger svelte-dnd-action
		const steps = 10;
		for (let i = 1; i <= steps; i++) {
			await this.page.mouse.move(
				startX + ((endX - startX) * i) / steps,
				startY + ((endY - startY) * i) / steps
			);
		}
		await expect(target).not.toBeVisible();
		await this.page.mouse.up();
	}

	async delete() {
		await this.settingsButton.click();
		await this.locator.getByRole('button', { name: 'Delete' }).click();
		await this.page.getByRole('button', { name: `I want to delete` }).click();
	}

	// Opens the menu with the workspaces of the container shown. Its button is
	// named after the workspace shown, e.g. "Measures", or "Choose workspace"
	// on the page of the container, which is none of them.
	async openWorkspaceMenu(current: string) {
		await this.locator.getByRole('button', { name: current, exact: true }).click();

		const menu = this.locator.getByRole('menu');
		await expect(menu).toBeVisible();
		return menu;
	}

	// Switches the workspace of the container shown, e.g. from "Measures" to
	// "Indicators". The items of the menu are named by the title of a
	// workspace, followed by its description.
	async switchWorkspace(from: string, to: string) {
		const menu = await this.openWorkspaceMenu(from);
		await menu.getByRole('menuitem', { name: new RegExp(`^${to}\\b`) }).click();
	}

	// Leaves the workspace of the container shown for its page. The link in
	// the header is named after the container.
	async returnToContainer(title: string) {
		await this.locator
			.locator('.overlay-navigation')
			.getByRole('link', { name: title, exact: true })
			.click();
	}

	// Switches the view of the workspace shown, e.g. from "Level board" to
	// "Table". The button below the header is named after the view shown.
	async switchView(from: string, to: string) {
		await this.locator
			.locator('.commands')
			.getByRole('button', { name: from, exact: true })
			.click();
		await this.locator.getByRole('menuitem', { name: to, exact: true }).click();
	}
}
