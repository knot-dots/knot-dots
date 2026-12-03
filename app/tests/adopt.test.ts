import { predicates } from '$lib/models';
import { expect, test } from './fixtures';

test.use({ suiteId: 'adopt' });
test.use({ storageState: 'tests/.auth/bob.json' });

test.describe('Adopt programs', () => {
	test.setTimeout(90000);

	test('adopt a public program for an organizational unit, un-adopt and re-adopt', async ({
		dotsBoard,
		adminContext,
		defaultOrganization,
		testOrganization,
		testOrganizationalUnit,
		testPublicProgram,
		isMobile
	}) => {
		test.skip(isMobile, 'Adopt button may not be visible on mobile');

		// Make Bob an administrator of the organization only: the unit inherits
		// its grants, so he may adopt for it without holding a role there.
		const orgResponse = await adminContext.request.get(`/container/${testOrganization.guid}`);
		const orgData = await orgResponse.json();
		const bobRelation = orgData.user.find(
			(u: { predicate: string }) => u.predicate === predicates.enum['is-member-of']
		);
		const adminResponse = await adminContext.request.post(
			`/container/${testOrganization.guid}/user`,
			{
				data: [
					...orgData.user.filter(
						(u: { predicate: string }) => u.predicate !== predicates.enum['is-creator-of']
					),
					{
						object: testOrganization.guid,
						predicate: predicates.enum['is-admin-of'],
						subject: bobRelation.subject
					}
				]
			}
		);
		expect(adminResponse.ok()).toBeTruthy();

		const programOverlayURL = `/${defaultOrganization.guid}/all/level#/${defaultOrganization.guid}/${testPublicProgram.guid}`;
		const adoptButton = dotsBoard.overlay.locator.getByRole('button', {
			name: 'Adopt',
			exact: true
		});
		const adoptedButton = dotsBoard.overlay.locator.getByRole('button', { name: 'Adopted' });
		const popover = dotsBoard.page.getByRole('form', { name: 'Adopt program for' });
		const organizationCheckbox = popover.getByLabel(testOrganization.payload.name, {
			exact: true
		});
		const unitCheckbox = popover.getByLabel(testOrganizationalUnit.payload.name, {
			exact: true
		});
		const groupToggle = popover.getByRole('button', {
			name: `Show sub-options ${testOrganization.payload.name}`
		});
		const confirmButton = popover.getByRole('button', { name: 'Confirm selection' });

		async function openProgramOverlay() {
			await dotsBoard.page.goto(programOverlayURL);
			await dotsBoard.page.reload();
			await expect(dotsBoard.overlay.title).toHaveText(testPublicProgram.payload.title);
		}

		// The units of an organization are folded away unless one is selected.
		async function expandGroup() {
			if ((await groupToggle.getAttribute('aria-expanded')) !== 'true') {
				await groupToggle.click();
			}
		}

		// Adopt the program for the organization and for the organizational unit.
		await openProgramOverlay();
		await adoptButton.click();
		await expect(popover).toBeVisible();
		await expect(organizationCheckbox).toBeVisible();
		await organizationCheckbox.check();
		await expandGroup();
		await unitCheckbox.check();
		await confirmButton.click();

		// The button reflects the change without a page reload …
		await expect(popover).not.toBeVisible();
		await expect(adoptedButton).toBeVisible();

		// … and reopening the popover shows both adopters checked.
		await adoptedButton.click();
		await expect(organizationCheckbox).toBeChecked();
		await expandGroup();
		await expect(unitCheckbox).toBeChecked();

		// The adoption also survives a fresh page load.
		await openProgramOverlay();
		await expect(adoptedButton).toBeVisible();

		// Un-adopt by unchecking both.
		await adoptedButton.click();
		await expect(organizationCheckbox).toBeChecked();
		await organizationCheckbox.uncheck();
		await expandGroup();
		await expect(unitCheckbox).toBeChecked();
		await unitCheckbox.uncheck();
		await confirmButton.click();
		await expect(popover).not.toBeVisible();
		await expect(adoptButton).toBeVisible();

		await openProgramOverlay();
		await expect(adoptButton).toBeVisible();

		// Re-adopt for the organization only to make sure an adoption can be
		// restored after removal.
		await adoptButton.click();
		await organizationCheckbox.check();
		await confirmButton.click();
		await expect(adoptedButton).toBeVisible();

		await openProgramOverlay();
		await expect(adoptedButton).toBeVisible();
	});
});
