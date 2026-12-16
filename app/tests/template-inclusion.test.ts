import type { BrowserContext, Page } from '@playwright/test';
import { createContainer, deleteContainer, expect, test } from './fixtures';
import {
	type Container,
	containerOfType,
	type GoalPayload,
	payloadTypes,
	predicates,
	type ProgramPayload
} from '$lib/models';

test.use({ suiteId: 'template-inclusion', storageState: 'tests/.auth/orgadmin.json' });

// Inclusions are changed through the template, see authorizeContainerRelationChanges.
function changeInclusion(
	context: BrowserContext,
	scopeGuid: string,
	templateGuid: string,
	deleted = false
) {
	return context.request.post(`/container/${templateGuid}/relation`, {
		data: [
			{
				deleted,
				object: scopeGuid,
				position: 0,
				predicate: 'is-included-in',
				subject: templateGuid
			}
		]
	});
}

// Takes the template out of the scope, if it is still included after a failed test.
async function removeInclusion(context: BrowserContext, scopeGuid: string, templateGuid: string) {
	await changeInclusion(context, scopeGuid, templateGuid, true);
}

function inclusionChanged(page: Page, templateGuid: string, deleted: boolean) {
	return page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === `/container/${templateGuid}/relation` &&
			response.request().method() === 'POST' &&
			response.request().postDataJSON()?.[0]?.deleted === deleted
	);
}

// Templates reach the dialog through the search index, which follows changes with a delay.
async function openDialogWith(page: Page, title: string) {
	const dialog = page.getByRole('dialog', { name: 'Add template' });
	const card = dialog.getByRole('article').filter({ hasText: title });
	await expect(async () => {
		await page.reload();
		await page.getByRole('button', { name: 'Add template', exact: true }).click();
		await expect(card).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 20000 });
	return { card, dialog };
}

test('an organizational unit includes a template of its organization read-only', async ({
	adminContext,
	dotsBoard,
	reportTemplate,
	testOrganization,
	testOrganizationalUnit
}) => {
	const page = dotsBoard.page;
	const title = reportTemplate.payload.title;
	const badge = `Included from ${testOrganization.payload.name}`;

	try {
		await page.goto(`/${testOrganizationalUnit.guid}/templates`);
		await expect(page.getByTitle(title, { exact: true })).toHaveCount(0);

		const { card, dialog } = await openDialogWith(page, title);
		const included = inclusionChanged(page, reportTemplate.guid, false);
		await card.click();
		expect((await included).status()).toBe(204);
		await expect(dialog).not.toBeVisible();

		const workspaceCard = page.locator('article.card').filter({ hasText: title });
		await expect(workspaceCard.getByText(badge, { exact: true })).toBeVisible();

		await page.getByTitle(title, { exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`includedIn=${testOrganizationalUnit.guid}`));
		await expect(dotsBoard.overlay.title).toHaveText(title);
		await expect(dotsBoard.overlay.locator.getByText(badge, { exact: true })).toBeVisible();
		await expect(dotsBoard.overlay.settingsButton).toHaveCount(0);
		// Edit mode can be turned on, but only applies once the template is closed.
		await expect(dotsBoard.overlay.editModeToggle).not.toBeChecked();
		await dotsBoard.overlay.editModeToggle.check();
		await expect(dotsBoard.overlay.editModeToggle).toBeChecked();
		await expect(dotsBoard.overlay.title).toHaveAttribute('contenteditable', 'false');
		await expect(dotsBoard.overlay.settingsButton).toHaveCount(0);
		await expect(
			dotsBoard.overlay.locator.getByRole('button', { name: 'Copy', exact: true })
		).toBeVisible();

		const removed = inclusionChanged(page, reportTemplate.guid, true);
		await dotsBoard.overlay.locator.getByRole('button', { name: 'Remove inclusion' }).click();
		expect((await removed).status()).toBe(204);
		await expect(dotsBoard.overlay.locator).not.toBeVisible();
		await expect(dotsBoard.header.editModeToggle).toBeChecked();
		await expect(page.getByTitle(title, { exact: true })).toHaveCount(0);
	} finally {
		await removeInclusion(adminContext, testOrganizationalUnit.guid, reportTemplate.guid);
	}
});

test('an organization lists no templates of its organizational units but can include them', async ({
	adminContext,
	dotsBoard,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const page = dotsBoard.page;
	const newGoal = containerOfType(
		payloadTypes.enum.goal,
		testOrganizationalUnit
	) as Container<GoalPayload>;
	const unitTemplate = await createContainer(adminContext, {
		...newGoal,
		payload: {
			...newGoal.payload,
			template: true,
			title: `Goal template of a unit ${testInfo.workerIndex} ${Date.now()}`
		}
	});
	const title = unitTemplate.payload.title;

	try {
		// The unit's workspace lists the template once the search index has it.
		await expect(async () => {
			await page.goto(`/${testOrganizationalUnit.guid}/templates`);
			await expect(page.getByTitle(title, { exact: true })).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 20000 });

		await page.goto(`/${testOrganization.guid}/templates`);
		await expect(page.getByTitle(title, { exact: true })).toHaveCount(0);

		const { card, dialog } = await openDialogWith(page, title);
		const included = inclusionChanged(page, unitTemplate.guid, false);
		await card.click();
		expect((await included).status()).toBe(204);
		await expect(dialog).not.toBeVisible();
		await expect(
			page
				.locator('article.card')
				.filter({ hasText: title })
				.getByText(`Included from ${testOrganizationalUnit.payload.name}`, { exact: true })
		).toBeVisible();
	} finally {
		await removeInclusion(adminContext, testOrganization.guid, unitTemplate.guid);
		await deleteContainer(adminContext, unitTemplate);
	}
});

test('objects in an organizational unit are created from its own and its included templates', async ({
	adminContext,
	goalsBoard,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const templates: Container<GoalPayload>[] = [];
	for (const title of ['Included goal template', 'Other goal template']) {
		const newGoal = containerOfType(
			payloadTypes.enum.goal,
			testOrganization
		) as Container<GoalPayload>;
		templates.push(
			await createContainer(adminContext, {
				...newGoal,
				payload: { ...newGoal.payload, template: true, title: `${title} ${testInfo.workerIndex}` }
			})
		);
	}
	const [included, other] = templates;

	try {
		const response = await changeInclusion(
			adminContext,
			testOrganizationalUnit.guid,
			included.guid
		);
		expect(response.status()).toBe(204);

		const dialog = goalsBoard.page.getByRole('dialog');
		await expect(async () => {
			await goalsBoard.goto(`/${testOrganizationalUnit.guid}`);
			await goalsBoard.columns.first().getByRole('button', { name: 'Add item' }).first().click();
			await expect(
				dialog.getByRole('article').filter({ hasText: included.payload.title })
			).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 20000 });
		await expect(dialog.getByRole('article').filter({ hasText: other.payload.title })).toHaveCount(
			0
		);
	} finally {
		await removeInclusion(adminContext, testOrganizationalUnit.guid, included.guid);
		for (const template of templates) {
			await deleteContainer(adminContext, template);
		}
	}
});

test('collections in an organizational unit create new items from its own and its included templates', async ({
	adminContext,
	landingPage,
	reportTemplate,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const page = landingPage.page;
	const suffix = `${testInfo.workerIndex} ${Date.now()}`;
	const templates: Container<GoalPayload>[] = [];
	for (const [title, scope] of [
		[`Goal template of the unit ${suffix}`, testOrganizationalUnit],
		[`Goal template of the organization ${suffix}`, testOrganization]
	] as const) {
		const newGoal = containerOfType(payloadTypes.enum.goal, scope) as Container<GoalPayload>;
		templates.push(
			await createContainer(adminContext, {
				...newGoal,
				payload: { ...newGoal.payload, template: true, title }
			})
		);
	}
	const [unitTemplate, organizationTemplate] = templates;

	try {
		const response = await changeInclusion(
			adminContext,
			testOrganizationalUnit.guid,
			reportTemplate.guid
		);
		expect(response.status()).toBe(204);

		// The template workspaces list the new templates once the search index has them.
		for (const [scope, template] of [
			[testOrganizationalUnit, unitTemplate],
			[testOrganization, organizationTemplate]
		] as const) {
			await expect(async () => {
				await page.goto(`/${scope.guid}/templates`);
				await expect(page.getByTitle(template.payload.title, { exact: true })).toBeVisible({
					timeout: 2000
				});
			}).toPass({ timeout: 20000 });
		}

		await landingPage.goto(`/${testOrganizationalUnit.guid}`);
		await landingPage.header.editModeToggle.check();
		const section = await landingPage.addSection('Embed objects');
		const saved = page.waitForResponse((response) => response.url().includes('/revision'));
		await section.getByPlaceholder('Enter title').fill('Collection of new goals');
		await saved;
		await section.hover();
		const settingsButton = section.getByRole('button', { name: 'Settings' });
		await settingsButton.click();
		await settingsButton
			.locator('//following-sibling::fieldset')
			.getByRole('button', { name: 'Select templates' })
			.click();

		const dialog = page.getByRole('dialog');
		const card = (title: string) =>
			dialog.getByRole('article').filter({ has: page.getByRole('heading', { name: title }) });
		await expect(card(unitTemplate.payload.title)).toBeVisible();
		await expect(card(reportTemplate.payload.title)).toBeVisible();
		await expect(card(organizationTemplate.payload.title)).toHaveCount(0);
	} finally {
		await removeInclusion(adminContext, testOrganizationalUnit.guid, reportTemplate.guid);
		for (const template of templates) {
			await deleteContainer(adminContext, template);
		}
	}
});

test('closing the menu for the type of a new template leaves the dialog open', async ({
	dotsBoard,
	testOrganizationalUnit
}) => {
	const page = dotsBoard.page;
	await page.goto(`/${testOrganizationalUnit.guid}/templates`);
	await page.getByRole('button', { name: 'Add template', exact: true }).click();
	const dialog = page.getByRole('dialog', { name: 'Add template' });
	await dialog.getByRole('button', { name: 'New template', exact: true }).click();
	const menu = dialog.getByRole('menu');
	await expect(menu).toBeVisible();

	await dialog.getByRole('heading', { name: 'Add template' }).click();
	await expect(menu).not.toBeVisible();
	await expect(dialog).toBeVisible();
});

test('bulk actions take included templates out of a workspace and leave their visibility alone', async ({
	adminContext,
	dotsBoard,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const page = dotsBoard.page;
	const newGoal = containerOfType(
		payloadTypes.enum.goal,
		testOrganization
	) as Container<GoalPayload>;
	// The organization's administrator may change and delete it, but not from where it is included.
	const template = await createContainer(adminContext, {
		...newGoal,
		payload: {
			...newGoal.payload,
			template: true,
			title: `Goal template for bulk actions ${testInfo.workerIndex} ${Date.now()}`
		}
	});
	const currentTemplate = async () =>
		(await adminContext.request.get(`/container/${template.guid}`)).json() as Promise<
			Container<GoalPayload>
		>;

	try {
		expect(
			(await changeInclusion(adminContext, testOrganizationalUnit.guid, template.guid)).status()
		).toBe(204);
		await page.goto(`/${testOrganizationalUnit.guid}/templates`);
		const card = page.locator('article.card').filter({ hasText: template.payload.title });
		await expect(card).toBeVisible();
		await dotsBoard.header.editModeToggle.check();
		const controls = dotsBoard.header.bulkActionControls;

		await card.hover();
		await card.getByRole('checkbox', { name: 'Select for bulk action' }).check();
		await controls.getByRole('button', { name: 'Visibility' }).click();
		await controls.getByRole('radio', { name: 'Public' }).click();
		await expect(page.getByRole('status')).toHaveText('0 objects updated');
		expect((await currentTemplate()).payload.visibility).toBe(template.payload.visibility);

		await card.hover();
		await card.getByRole('checkbox', { name: 'Select for bulk action' }).check();
		const removed = inclusionChanged(page, template.guid, true);
		await controls.getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('button', { name: 'I want to delete the selected objects' }).click();
		expect((await removed).status()).toBe(204);
		await expect(card).toHaveCount(0);
		const kept = await currentTemplate();
		expect(kept.guid).toBe(template.guid);
		expect(kept.relation).not.toContainEqual(
			expect.objectContaining({
				object: testOrganizationalUnit.guid,
				predicate: 'is-included-in'
			})
		);
	} finally {
		await removeInclusion(adminContext, testOrganizationalUnit.guid, template.guid);
		await deleteContainer(adminContext, template);
	}
});

test('the dialog narrows the templates down to an organization', async ({
	adminContext,
	defaultOrganization,
	dotsBoard,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const page = dotsBoard.page;
	const templates: Container<GoalPayload>[] = [];
	for (const organization of [testOrganization, defaultOrganization]) {
		const newGoal = containerOfType(payloadTypes.enum.goal, organization) as Container<GoalPayload>;
		templates.push(
			await createContainer(adminContext, {
				...newGoal,
				payload: {
					...newGoal.payload,
					template: true,
					// Unique, as the default organization outlives the test.
					title: `Goal template of ${organization.payload.name} ${testInfo.workerIndex} ${Date.now()}`,
					visibility: 'public'
				}
			})
		);
	}
	const [own, foreign] = templates;

	try {
		await page.goto(`/${testOrganizationalUnit.guid}/templates`);
		const { card: foreignCard, dialog } = await openDialogWith(page, foreign.payload.title);
		const ownCard = dialog.getByRole('article').filter({ hasText: own.payload.title });
		await expect(ownCard).toBeVisible();

		await dialog.getByRole('button', { name: 'Organization', exact: true }).click();
		await dialog.getByRole('radio', { name: 'Current organization' }).check();
		await expect(foreignCard).not.toBeVisible();
		await expect(ownCard).toBeVisible();

		await dialog.getByRole('radio', { name: 'Explicit selection' }).check();
		// The name of the option goes on with the number of templates.
		await dialog.getByRole('checkbox', { name: defaultOrganization.payload.name }).check();
		await expect(ownCard).not.toBeVisible();
		await expect(foreignCard).toBeVisible();
	} finally {
		for (const template of templates) {
			await deleteContainer(adminContext, template);
		}
	}
});

test('the arrow keys move through the templates without including one', async ({
	adminContext,
	dotsBoard,
	testOrganization,
	testOrganizationalUnit
}, testInfo) => {
	const page = dotsBoard.page;
	const templates: Container<GoalPayload>[] = [];
	for (const title of ['First goal template', 'Second goal template']) {
		const newGoal = containerOfType(
			payloadTypes.enum.goal,
			testOrganization
		) as Container<GoalPayload>;
		templates.push(
			await createContainer(adminContext, {
				...newGoal,
				payload: { ...newGoal.payload, template: true, title: `${title} ${testInfo.workerIndex}` }
			})
		);
	}
	const posted: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/relation')) {
			posted.push(request.postDataJSON()?.[0]?.subject);
		}
	});

	try {
		await page.goto(`/${testOrganizationalUnit.guid}/templates`);
		const { dialog } = await openDialogWith(page, templates[0].payload.title);
		await expect(
			dialog.getByRole('article').filter({ hasText: templates[1].payload.title })
		).toBeVisible();

		const radioButtons = dialog.getByRole('radio');
		await radioButtons.first().focus();
		await page.keyboard.press('ArrowDown');
		await expect(dialog.locator('input[type="radio"]:checked')).toHaveCount(1);
		await expect(radioButtons.first()).not.toBeChecked();
		await expect(dialog).toBeVisible();
		expect(posted).toEqual([]);

		const included = page.waitForResponse(
			(response) =>
				new URL(response.url()).pathname.endsWith('/relation') &&
				response.request().method() === 'POST'
		);
		await page.keyboard.press('Enter');
		expect((await included).status()).toBe(204);
		await expect(dialog).not.toBeVisible();
		expect(posted).toHaveLength(1);
	} finally {
		for (const guid of posted) {
			await removeInclusion(adminContext, testOrganizationalUnit.guid, guid);
		}
		for (const template of templates) {
			await deleteContainer(adminContext, template);
		}
	}
});

test('a program includes a template of its organization', async ({
	adminContext,
	dotsBoard,
	reportTemplate,
	testOrganization,
	testProgram
}) => {
	const page = dotsBoard.page;
	const title = reportTemplate.payload.title;

	try {
		await page.goto(`/${testProgram.organization}/${testProgram.guid}/templates/catalog`);
		await expect(page.getByTitle(title, { exact: true })).toHaveCount(0);

		const { card, dialog } = await openDialogWith(page, title);
		await card.click();
		await expect(dialog).not.toBeVisible();

		await expect(
			page
				.locator('article.card')
				.filter({ hasText: title })
				.getByText(`Included from ${testOrganization.payload.name}`, { exact: true })
		).toBeVisible();
	} finally {
		await removeInclusion(adminContext, testProgram.guid, reportTemplate.guid);
	}
});

test('an instance of a program template includes the templates the program template includes and provides', async ({
	adminContext,
	dotsBoard,
	reportTemplate,
	testOrganization
}, testInfo) => {
	const page = dotsBoard.page;
	const newProgram = containerOfType(
		payloadTypes.enum.program,
		testOrganization
	) as Container<ProgramPayload>;
	const programTemplate = (await createContainer(adminContext, {
		...newProgram,
		payload: {
			...newProgram.payload,
			template: true,
			title: `Program template with an inclusion ${testInfo.workerIndex} ${Date.now()}`
		}
	})) as Container<ProgramPayload>;
	let instance: Container<ProgramPayload> | undefined;
	let providedTemplate: Container<GoalPayload> | undefined;

	try {
		const included = await changeInclusion(adminContext, programTemplate.guid, reportTemplate.guid);
		expect(included.status()).toBe(204);
		const newGoal = containerOfType(
			payloadTypes.enum.goal,
			testOrganization
		) as Container<GoalPayload>;
		providedTemplate = (await createContainer(adminContext, {
			...newGoal,
			payload: {
				...newGoal.payload,
				template: true,
				title: `Goal template of the program template ${testInfo.workerIndex} ${Date.now()}`
			},
			relation: [
				{ object: programTemplate.guid, position: 0, predicate: predicates.enum['is-provided-by'] }
			]
		})) as Container<GoalPayload>;

		const response = await page.request.post('/container/copy', {
			data: {
				operation: 'template-instance',
				availableIn: null,
				sourceGuid: programTemplate.guid,
				targetOrganizationGuid: testOrganization.guid,
				targetOrganizationalUnitGuid: null,
				rootPayload: { ...programTemplate.payload, template: false, title: 'Program instance' }
			}
		});
		expect(response.status()).toBe(201);
		instance = (await response.json()) as Container<ProgramPayload>;

		const card = page.locator('article.card').filter({ hasText: reportTemplate.payload.title });
		await expect(async () => {
			await page.goto(`/${instance!.organization}/${instance!.guid}/templates/catalog`);
			await expect(card).toBeVisible({ timeout: 2000 });
		}).toPass({ timeout: 20000 });
		await expect(
			card.getByText(`Included from ${testOrganization.payload.name}`, { exact: true })
		).toBeVisible();

		// The instance includes the template of the program template instead of a copy of it.
		const providedCard = page
			.locator('article.card')
			.filter({ hasText: providedTemplate.payload.title });
		await expect(providedCard).toHaveCount(1);
		await expect(
			providedCard.getByText(`Included from ${programTemplate.payload.title}`, { exact: true })
		).toBeVisible();
	} finally {
		if (instance) {
			await removeInclusion(adminContext, instance.guid, reportTemplate.guid);
			if (providedTemplate) {
				await removeInclusion(adminContext, instance.guid, providedTemplate.guid);
			}
			await deleteContainer(adminContext, instance);
		}
		await removeInclusion(adminContext, programTemplate.guid, reportTemplate.guid);
		await deleteContainer(adminContext, programTemplate);
	}
});

test.describe('without permission', () => {
	test.use({ storageState: { cookies: [], origins: [] } });

	test('visitors cannot add templates to a workspace', async ({ page, testOrganizationalUnit }) => {
		await page.goto(`/${testOrganizationalUnit.guid}/templates`);
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		await expect(page.getByRole('button', { name: 'Add template', exact: true })).toHaveCount(0);
	});
});
