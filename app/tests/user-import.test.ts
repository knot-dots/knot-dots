import { expect, inviteUser, test } from './fixtures';

test.use({ suiteId: 'user-import' });

test.describe('Import of users from a CSV file', () => {
	test.skip(
		({ browserName }) => browserName !== 'chromium',
		'This suite runs only on Chromium because it changes the members of the test organization'
	);

	test.use({ storageState: 'tests/.auth/orgadmin.json' });

	test('reports the rows it cannot import and offers nothing to apply', async ({
		page,
		testOrganization
	}) => {
		await page.goto(`/${testOrganization.guid}/user-management`);
		await page.getByRole('button', { name: 'Import CSV' }).click();

		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('CSV file').setInputFiles({
			buffer: Buffer.from('Email;Organizational unit\nbob@example.org;Nowhere\n'),
			mimeType: 'text/csv',
			name: 'users.csv'
		});
		await dialog.getByRole('button', { name: 'Check file' }).click();

		await expect(
			dialog.getByText('Line 2: there is no organizational unit Nowhere here.')
		).toBeVisible();
		await expect(dialog.getByRole('button', { name: 'Check file' })).toBeDisabled();
		await expect(dialog.getByRole('button', { name: 'Apply import' })).toHaveCount(0);
	});

	test('adds the people of the file and removes the others after a preview', async ({
		adminContext,
		page,
		testOrganization,
		testOrganizationalUnit
	}) => {
		// someone the file leaves out
		await inviteUser(adminContext, 'carl@example.org', testOrganizationalUnit);

		const csv = [
			'E-Mail-Adresse;Organisations-Ebene;Rolle',
			`bob@example.org;${testOrganization.payload.name};`,
			`bob@example.org;${testOrganizationalUnit.payload.name};Leitung`,
			`dana@example.org;${testOrganizationalUnit.payload.name};`
		].join('\n');

		await page.goto(`/${testOrganization.guid}/user-management`);
		await page.getByRole('button', { name: 'Import CSV' }).click();

		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('CSV file').setInputFiles({
			buffer: Buffer.from(csv),
			mimeType: 'text/csv',
			name: 'users.csv'
		});
		await dialog.getByRole('button', { name: 'Check file' }).click();

		const items = dialog.getByRole('listitem');
		await expect(items.filter({ hasText: 'bob@example.org' })).toContainText(
			`${testOrganizationalUnit.payload.name} · Head`
		);
		await expect(items.filter({ hasText: 'dana@example.org' })).toContainText('Invitation');
		await expect(items.filter({ hasText: 'carl@example.org' })).toBeVisible();
		await expect(items.filter({ hasText: 'Orla Orchestra' })).toContainText('Administrator');
		await expect(dialog.getByText('1 role stays as it is')).toBeVisible();

		// nothing changes before the import is applied
		await expect(page.getByRole('row').filter({ hasText: 'carl@example.org' })).toBeAttached();

		await dialog.getByRole('button', { name: 'Apply import' }).click();
		await expect(dialog).toBeHidden();

		await expect(page.getByRole('row').filter({ hasText: 'carl@example.org' })).toHaveCount(0);
		await expect(page.getByRole('row').filter({ hasText: 'dana@example.org' })).toContainText(
			'Invitation sent'
		);
		await expect(page.getByRole('row', { name: /Bob Bow/ })).toContainText('Head');
		await expect(page.getByRole('row', { name: /Orla Orchestra/ })).toContainText('Administrator');
	});
});
