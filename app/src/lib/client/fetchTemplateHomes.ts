import { z } from 'zod';

// The homes of a template, see getTemplateHomeGuids in $lib/server/db. Without
// them, a template is read-only, see isEditableIn in $lib/templateScopes.
export default async function fetchTemplateHomes(guid: string, signal?: AbortSignal) {
	const response = await fetch(`/container/${guid}/template-homes`, { signal });
	return response.ok ? z.array(z.uuid()).parse(await response.json()) : [];
}
