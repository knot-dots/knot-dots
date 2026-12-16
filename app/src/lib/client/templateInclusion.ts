import type { Page } from '@sveltejs/kit';
import fetchContainers from '$lib/client/fetchContainers';
import {
	type AnyPayload,
	anyContainer,
	type Container,
	getIncludingScopeGuids,
	getTemplateProviderGuids,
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
 * The guids of the programs and measures that provide the templates, which name where they come
 * from when included in an instance of them, see templateOriginName.
 */
export function templateProviderGuids(templates: Container<AnyPayload>[]) {
	return [...new Set(templates.flatMap(getTemplateProviderGuids))].sort();
}

/** Loads the programs and measures of templateProviderGuids, which are templates themselves. */
export async function fetchTemplateProviders(guids: string[], init?: RequestInit) {
	return guids.length > 0
		? fetchContainers({ guid: guids, template: 'true' }, undefined, init)
		: [];
}

/**
 * The name of where a template comes from: the program or measure that provides it, for one
 * included in an instance of it, once the providers are loaded; otherwise the organization if it
 * is another one, the organizational unit, or the organization for templates outside of its units.
 */
export function templateOriginName(
	container: Container<AnyPayload>,
	data: Page['data'],
	providers?: Container<AnyPayload>[]
) {
	const providerGuids = getTemplateProviderGuids(container);
	if (providerGuids.length > 0) {
		if (!providers) {
			return undefined;
		}
		const provider = providers.find(({ guid }) => providerGuids.includes(guid));
		if (provider && 'title' in provider.payload) {
			return provider.payload.title;
		}
	}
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
