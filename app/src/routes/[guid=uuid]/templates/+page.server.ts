import { _, unwrapFunctionStore } from 'svelte-i18n';
import { createFeatureDecisions } from '$lib/features';
import { fetchTemplates } from '$lib/load/templates';
import type { PageServerLoad } from './$types';

export const load = (async ({ depends, locals, parent, url }) => {
	depends('app:containers');

	const {
		categoryContext: rawCategoryContext,
		currentOrganization,
		currentOrganizationalUnit
	} = await parent();

	return {
		...(await fetchTemplates({
			pool: locals.pool,
			user: locals.user,
			url,
			rawCategoryContext,
			currentOrganization,
			currentOrganizationalUnit,
			templateWorkspaces: createFeatureDecisions(locals.features).useTemplateWorkspaces()
		})),
		title: unwrapFunctionStore(_)('workspace.templates.title')
	};
}) satisfies PageServerLoad;
