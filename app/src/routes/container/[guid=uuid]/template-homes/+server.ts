import { error, json } from '@sveltejs/kit';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import { getContainerByGuid, getTemplateHomeGuids } from '$lib/server/db';
import type { RequestHandler } from './$types';

// The homes of a template, see getTemplateHomeGuids, for the views of a container
// that have no page to load them with, such as its relations.
export const GET = (async ({ locals, params }) => {
	try {
		const container = await locals.pool.connect(getContainerByGuid(params.guid));
		if (!defineAbilityFor(locals.user).can('read', container)) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		return json(
			createFeatureDecisions(locals.features).useTemplateWorkspaces()
				? await locals.pool.connect(getTemplateHomeGuids(params.guid))
				: []
		);
	} catch (e) {
		if (e instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		} else {
			throw e;
		}
	}
}) satisfies RequestHandler;
