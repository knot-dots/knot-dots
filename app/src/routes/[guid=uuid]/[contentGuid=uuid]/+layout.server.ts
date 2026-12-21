import { createFeatureDecisions } from '$lib/features';
import { getTemplateHomeGuids } from '$lib/server/db';
import type { LayoutServerLoad } from './$types';

// The homes of the container if it is a template, in whose context alone it is
// edited, see isEditableIn in $lib/templateScopes. The pages of the container
// decide with them, and so does the overlay, which loads these pages.
export const load = (async ({ depends, locals, params }) => {
	depends('app:containers');

	return {
		templateHomes: createFeatureDecisions(locals.features).useTemplateWorkspaces()
			? await locals.pool.connect(getTemplateHomeGuids(params.contentGuid))
			: []
	};
}) satisfies LayoutServerLoad;
