import type { Page } from '@sveltejs/kit';
import {
	type AnyPayload,
	anyContainer,
	type Container,
	getIncludingScopeGuids,
	predicates
} from '$lib/models';
import { lastUpdatedContainers } from '$lib/stores';

export class TemplateInclusionRequestError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'TemplateInclusionRequestError';
	}
}

async function failure(response: Response) {
	const body = await response.json().catch(() => undefined);
	return new TemplateInclusionRequestError(
		typeof body?.message === 'string' ? body.message : response.statusText
	);
}

// Changes the inclusion through the template, as the relation endpoint expects, and loads the
// template again: the endpoint skips changes the user may not make without saying so.
async function changeInclusion(scopeGuid: string, templateGuid: string, deleted: boolean) {
	const response = await fetch(`/container/${templateGuid}/relation`, {
		body: JSON.stringify([
			{
				deleted,
				object: scopeGuid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: templateGuid
			}
		]),
		headers: { 'Content-Type': 'application/json' },
		method: 'POST'
	});
	if (!response.ok) {
		throw await failure(response);
	}

	const reloaded = await fetch(`/container/${templateGuid}`);
	if (!reloaded.ok) {
		throw await failure(reloaded);
	}
	return anyContainer.parse(await reloaded.json());
}

/**
 * Includes the template in the organization, organizational unit, program or measure. Returns the
 * template, which carries the new relation, so that the templates available in the scope include
 * it, or undefined if the template could not be included.
 */
export async function includeTemplate(scopeGuid: string, templateGuid: string) {
	const template = await changeInclusion(scopeGuid, templateGuid, false);
	if (!getIncludingScopeGuids(template).includes(scopeGuid)) {
		return undefined;
	}

	lastUpdatedContainers.update((map) => new Map([...map, [template.guid, template]]));
	return template;
}

/**
 * Takes the template out of the scope again. Returns whether it is out. The template without the
 * relation replaces the one that carried it, so that the templates available in the scope follow.
 */
export async function removeTemplateInclusion(scopeGuid: string, templateGuid: string) {
	const template = await changeInclusion(scopeGuid, templateGuid, true);
	lastUpdatedContainers.update((map) => new Map([...map, [template.guid, template]]));
	return !getIncludingScopeGuids(template).includes(scopeGuid);
}

/**
 * The name of the organization or organizational unit a template comes from: the organization if
 * it is another one, otherwise the organizational unit, or the organization for templates outside
 * of its units.
 */
export function templateOriginName(container: Container<AnyPayload>, data: Page['data']) {
	if (container.organization !== data.currentOrganization.guid) {
		return data.organizations.find(
			({ guid }: Container<AnyPayload>) => guid === container.organization
		)?.payload.name as string | undefined;
	}
	if (container.organizational_unit) {
		return data.organizationalUnits.find(
			({ guid }: Container<AnyPayload>) => guid === container.organizational_unit
		)?.payload.name as string | undefined;
	}
	return data.currentOrganization.payload.name as string;
}
