import { expect, test } from './fixtures';

test.use({ suiteId: 'container-copy' });
test.use({ storageState: 'tests/.auth/orgadmin.json' });

test('creates an empty object as a template in a program template workspace', async ({
	dotsBoard,
	testProgram
}) => {
	await dotsBoard.page.goto(`/${testProgram.organization}/${testProgram.guid}/templates/catalog`);
	await dotsBoard.page.getByRole('button', { name: 'Add template', exact: true }).click();
	const addDialog = dotsBoard.page.getByRole('dialog', { name: 'Add template' });
	await addDialog.getByRole('button', { name: 'Create a new template', exact: true }).click();
	await dotsBoard.page.getByRole('menuitem', { name: 'Measure', exact: true }).click();
	await expect(addDialog).not.toBeVisible();

	const dialog = dotsBoard.page.getByRole('dialog');
	await expect(dialog.getByRole('complementary', { name: 'Templates' })).toHaveCount(0);

	const title = `Template workspace measure ${test.info().workerIndex}`;
	await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
	const responsePromise = dotsBoard.page.waitForResponse((response) => {
		const url = new URL(response.url());
		return url.pathname === '/container' && response.request().method() === 'POST';
	});
	await dialog.getByRole('button', { name: 'Save' }).click();
	const response = await responsePromise;

	expect(response.status()).toBe(201);
	expect(response.request().postDataJSON()).toMatchObject({
		payload: { template: true, title },
		relation: [
			expect.objectContaining({
				object: testProgram.guid,
				predicate: 'is-provided-by'
			})
		]
	});
	expect(await response.json()).toMatchObject({ payload: { template: true, title } });

	await expect(dotsBoard.page.getByTitle(title, { exact: true })).toBeVisible();
});

test('shows subordinate template content as a read-only detail preview', async ({
	dotsBoard,
	measureTemplateWithSection: { section, template },
	testMeasure,
	testProgram
}) => {
	await dotsBoard.goto(`/${testProgram.organization}`);
	await dotsBoard.card(testMeasure.payload.title).click();
	await dotsBoard.overlay.editModeToggle.check();
	const createAnother = dotsBoard.overlay.locator.getByRole('button', {
		name: 'Create another element'
	});
	await expect(createAnother).toBeVisible();
	await createAnother.click();
	await expect(
		dotsBoard.overlay.locator.getByRole('menuitem', { name: 'Goal', exact: true })
	).toHaveCount(0);
	await expect(
		dotsBoard.overlay.locator.getByRole('menuitem', { name: 'Supplementary text', exact: true })
	).toBeVisible();
	await dotsBoard.overlay.locator.getByRole('menuitem', { name: 'Measure', exact: true }).click();

	const dialog = dotsBoard.page.getByRole('dialog');
	await expect(dialog).toContainText('Select a template to create this object.');
	await expect(dialog.getByText('Without template', { exact: true })).toHaveCount(0);
	await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
	const previewResponsePromise = dotsBoard.page.waitForResponse((response) => {
		const url = new URL(response.url());
		return (
			url.pathname === '/container/copy' &&
			url.searchParams.get('sourceGuid') === template.guid &&
			response.request().method() === 'GET'
		);
	});
	await dialog.getByRole('article').filter({ hasText: template.payload.title }).click();
	expect((await previewResponsePromise).status()).toBe(200);

	const preview = dialog.locator('.template-content');
	const sectionHeading = preview.getByRole('heading', { name: section.payload.title });
	await expect(sectionHeading).toBeVisible();
	await expect(sectionHeading).toHaveAttribute('contenteditable', 'false');
	await expect(preview).toContainText(section.payload.body!);

	let previewSaveRequested = false;
	dotsBoard.page.on('request', (request) => {
		if (
			new URL(request.url()).pathname === `/container/${section.guid}/revision` &&
			request.method() === 'POST'
		) {
			previewSaveRequested = true;
		}
	});
	await preview.locator('form').first().dispatchEvent('input');
	await dotsBoard.page.waitForTimeout(2100);
	expect(previewSaveRequested).toBe(false);

	await expect(preview.getByRole('button', { name: 'Add section' })).toHaveCount(0);
	await expect(preview.getByRole('button', { name: 'Settings' })).toHaveCount(0);
});

test('copies an edited program root and its descendants through the dedicated endpoint', async ({
	dotsBoard,
	programReportTemplate,
	testMeasure,
	testProgram
}) => {
	await dotsBoard.goto(`/${testProgram.organization}`);
	await dotsBoard.card(testProgram.payload.title).click();
	await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);
	await dotsBoard.overlay.editModeToggle.check();

	await dotsBoard.overlay.locator.getByRole('button', { name: 'Copy', exact: true }).click();
	const dialog = dotsBoard.page.getByRole('dialog');
	const title = `Copied ${testProgram.payload.title}`;
	await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
	const copyResponsePromise = dotsBoard.page.waitForResponse(
		(response) =>
			response.url().endsWith('/container/copy') && response.request().method() === 'POST'
	);
	await dialog.getByRole('button', { name: 'Save' }).click();
	const copyResponse = await copyResponsePromise;

	expect(copyResponse.status()).toBe(201);
	const request = copyResponse.request().postDataJSON();
	expect(request).toMatchObject({
		operation: 'copy',
		sourceGuid: testProgram.guid,
		targetOrganizationGuid: testProgram.organization,
		targetOrganizationalUnitGuid: null,
		rootPayload: { title }
	});
	expect(request).not.toHaveProperty('relation');
	expect(request).not.toHaveProperty('creatorGuid');
	expect(request).not.toHaveProperty('realm');

	const copiedProgram = await copyResponse.json();
	expect(copiedProgram.payload.title).toBe(title);
	expect(copiedProgram.relation).toContainEqual(
		expect.objectContaining({
			object: testProgram.guid,
			predicate: 'is-copy-of',
			subject: copiedProgram.guid
		})
	);
	expect(copiedProgram.relation).toContainEqual(
		expect.objectContaining({
			object: copiedProgram.guid,
			predicate: 'is-part-of-program'
		})
	);
	expect(copiedProgram.relation).not.toContainEqual(
		expect.objectContaining({ subject: testMeasure.guid })
	);
	const partsResponse = await dotsBoard.page.request.get(
		`/container/${copiedProgram.guid}/relation?relationType=is-part-of-program`
	);
	expect(partsResponse.ok()).toBe(true);
	const copiedParts = await partsResponse.json();
	const copiedMeasure = copiedParts.find(
		(part: {
			guid: string;
			relation: Array<{ object: string; predicate: string; subject: string }>;
		}) =>
			part.relation.some(
				(relation) =>
					relation.object === testMeasure.guid &&
					relation.predicate === 'is-copy-of' &&
					relation.subject === part.guid
			)
	);
	expect(copiedMeasure).toBeDefined();
	expect(copiedMeasure.guid).not.toBe(testMeasure.guid);
	expect(copiedMeasure.relation).toContainEqual(
		expect.objectContaining({
			object: copiedProgram.guid,
			predicate: 'is-part-of-program',
			subject: copiedMeasure.guid
		})
	);
	await expect(dotsBoard.overlay.title).toHaveText(title);

	await dotsBoard.page.goto(`/${testProgram.organization}/${copiedProgram.guid}/templates/catalog`);
	const copiedScopedTemplate = dotsBoard.page.getByTitle(programReportTemplate.payload.title, {
		exact: true
	});
	await expect(async () => {
		await dotsBoard.page.reload();
		await expect(copiedScopedTemplate).toBeVisible();
	}).toPass({ timeout: 20000 });
	await expect(
		dotsBoard.page.getByTitle(`${programReportTemplate.payload.title} child`, {
			exact: true
		})
	).not.toBeVisible();

	await dotsBoard.page.goto(`/${testProgram.organization}/templates`);
	await expect(
		dotsBoard.page.getByTitle(programReportTemplate.payload.title, { exact: true })
	).not.toBeVisible();
	await expect(
		dotsBoard.page.getByTitle(`${programReportTemplate.payload.title} child`, { exact: true })
	).not.toBeVisible();
});

test('creates a template hierarchy without changing the source overlay', async ({
	dotsBoard,
	programReportTemplate,
	testMeasure,
	testProgram
}) => {
	await dotsBoard.goto(`/${testProgram.organization}`);
	await dotsBoard.card(testProgram.payload.title).click();
	await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);
	await dotsBoard.overlay.editModeToggle.check();

	await dotsBoard.overlay.locator
		.getByRole('button', { name: 'Create template', exact: true })
		.click();
	const dialog = dotsBoard.page.getByRole('dialog');
	await expect(dialog).toContainText('Create template');
	await expect(dialog.getByRole('textbox', { name: 'Title' })).toHaveValue(
		testProgram.payload.title
	);

	const title = `Template ${testProgram.payload.title}`;
	await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
	const responsePromise = dotsBoard.page.waitForResponse(
		(response) =>
			response.url().endsWith('/container/copy') && response.request().method() === 'POST'
	);
	await dialog.getByRole('button', { name: 'Save' }).click();
	const response = await responsePromise;

	expect(response.status()).toBe(201);
	expect(response.request().postDataJSON()).toMatchObject({
		operation: 'create-template',
		sourceGuid: testProgram.guid,
		targetOrganizationGuid: testProgram.organization,
		targetOrganizationalUnitGuid: null,
		rootPayload: { title }
	});
	const template = await response.json();
	expect(template.payload).toMatchObject({ template: true, title });

	const partsResponse = await dotsBoard.page.request.get(
		`/container/${template.guid}/relation?relationType=is-part-of-program`
	);
	expect(partsResponse.ok()).toBe(true);
	const copiedParts = await partsResponse.json();
	const copiedMeasure = copiedParts.find(
		(part: { relation: Array<{ object: string; predicate: string }> }) =>
			part.relation.some(
				(relation) => relation.object === testMeasure.guid && relation.predicate === 'is-copy-of'
			)
	);
	expect(copiedMeasure?.payload).toMatchObject({ template: true });
	await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);
	await expect(dotsBoard.page.getByRole('status')).toContainText('Template created');

	await dotsBoard.page.goto(
		`/${testProgram.organization}/all/level#/${testProgram.organization}/${template.guid}`
	);
	await expect(dotsBoard.overlay.title).toHaveText(title);
	await expect(
		dotsBoard.overlay.locator.getByRole('button', { name: 'Create template', exact: true })
	).toHaveCount(0);

	await dotsBoard.page.goto(`/${testProgram.organization}/${template.guid}/templates/catalog`);
	const copiedScopedTemplate = dotsBoard.page.getByTitle(programReportTemplate.payload.title, {
		exact: true
	});
	await expect(async () => {
		await dotsBoard.page.reload();
		await expect(copiedScopedTemplate).toBeVisible();
	}).toPass({ timeout: 20000 });
	await expect(
		dotsBoard.page.getByTitle(`${programReportTemplate.payload.title} child`, { exact: true })
	).not.toBeVisible();

	await dotsBoard.page.goto(`/${testProgram.organization}/templates`);
	await expect(copiedScopedTemplate).not.toBeVisible();
});

test('keeps a copied program template available in the program', async ({
	dotsBoard,
	testProgram,
	testProgramGoalTemplate
}) => {
	await dotsBoard.page.goto(
		`/${testProgramGoalTemplate.organization}#view=${testProgramGoalTemplate.guid}`
	);
	await expect(dotsBoard.overlay.title).toHaveText(testProgramGoalTemplate.payload.title);
	await dotsBoard.overlay.editModeToggle.check();
	await dotsBoard.overlay.locator.getByRole('button', { name: 'Copy', exact: true }).click();

	const copyResponsePromise = dotsBoard.page.waitForResponse(
		(response) =>
			response.url().endsWith('/container/copy') && response.request().method() === 'POST'
	);
	await dotsBoard.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
	const copyResponse = await copyResponsePromise;
	expect(copyResponse.status()).toBe(201);
	const copy = await copyResponse.json();

	expect(copy.payload.template).toBe(true);
	expect(copy.relation).toContainEqual(
		expect.objectContaining({
			object: testProgram.guid,
			predicate: 'is-provided-by',
			subject: copy.guid
		})
	);
});

test('falls back to an administered location when the current organization context is denied', async ({
	dotsBoard,
	defaultOrganization,
	testOrganization,
	testPublicProgram
}) => {
	expect(testOrganization.guid).not.toBe(defaultOrganization.guid);
	await dotsBoard.page.goto(
		`/${defaultOrganization.guid}/all/level#/${defaultOrganization.guid}/${testPublicProgram.guid}`
	);
	await expect(dotsBoard.overlay.title).toHaveText(testPublicProgram.payload.title);
	await dotsBoard.overlay.editModeToggle.check();
	await dotsBoard.overlay.locator.getByRole('button', { name: 'Copy', exact: true }).click();

	// Only the request is checked: the fallback is the first organization the user
	// administers, which can belong to a test running in parallel and be deleted
	// before the copy is saved.
	const copyRequestPromise = dotsBoard.page.waitForRequest(
		(request) => request.url().endsWith('/container/copy') && request.method() === 'POST'
	);
	await dotsBoard.page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

	const request = (await copyRequestPromise).postDataJSON();
	expect(request).toMatchObject({
		operation: 'copy',
		sourceGuid: testPublicProgram.guid
	});
	expect({
		organizationGuid: request.targetOrganizationGuid,
		organizationalUnitGuid: request.targetOrganizationalUnitGuid
	}).not.toEqual({
		organizationGuid: defaultOrganization.guid,
		organizationalUnitGuid: null
	});
});

test.describe('as sysadmin', () => {
	test.use({ storageState: 'tests/.auth/admin.json' });

	test('shows the copy action without an organization-admin relation', async ({
		dotsBoard,
		testProgram
	}) => {
		await dotsBoard.page.goto(
			`/${testProgram.organization}/all/level#/${testProgram.organization}/${testProgram.guid}`
		);
		await expect(dotsBoard.overlay.title).toHaveText(testProgram.payload.title);
		await dotsBoard.overlay.editModeToggle.check();

		await expect(
			dotsBoard.overlay.locator.getByRole('button', { name: 'Copy', exact: true })
		).toBeVisible();
	});
});

test('keeps missing sources opaque and rejects organization roots', async ({
	adminContext,
	testOrganization
}) => {
	const missingResponse = await adminContext.request.post('/container/copy', {
		data: {
			operation: 'copy',
			sourceGuid: '00000000-0000-4000-8000-000000000099',
			targetOrganizationGuid: testOrganization.guid,
			targetOrganizationalUnitGuid: null,
			rootPayload: { title: 'Unknown', type: 'text' }
		}
	});
	expect(missingResponse.status()).toBe(404);

	const organizationResponse = await adminContext.request.post('/container/copy', {
		data: {
			operation: 'copy',
			sourceGuid: testOrganization.guid,
			targetOrganizationGuid: testOrganization.guid,
			targetOrganizationalUnitGuid: null,
			rootPayload: testOrganization.payload
		}
	});
	expect(organizationResponse.status()).toBe(422);
});
