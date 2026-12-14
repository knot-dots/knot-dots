import { resource } from 'runed';
import { fromStore } from 'svelte/store';
import { page } from '$app/state';
import fetchScopedTemplates from '$lib/client/fetchScopedTemplates';
import { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	type Container,
	isTemplateContainer,
	type PayloadType,
	templatablePayloadTypes,
	type TemplatePayload
} from '$lib/models';
import { isScopedTemplateRoot } from '$lib/templateScopes';
import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

/** The templates in a scope from which objects are created. */
export interface TemplateAvailability {
	/** Returns undefined if objects of the type are created without a template. */
	templates(payloadType: PayloadType): Container<TemplatePayload>[] | undefined;
}

interface Options {
	active?: () => boolean | undefined;
	candidateTypes: () => readonly PayloadType[];
	organizationGuid: () => string;
	scopeGuid: () => string | undefined;
}

const templatableTypes = new Set<string>(templatablePayloadTypes);

export default function createScopedTemplateAvailability({
	active = () => true,
	candidateTypes,
	organizationGuid,
	scopeGuid
}: Options) {
	const created = fromStore(lastCreatedContainers);
	const deleted = fromStore(lastDeletedContainers);
	const updated = fromStore(lastUpdatedContainers);
	const enabled = $derived(createFeatureDecisions(page.data.features).useTemplateWorkspaces());
	const isActive = $derived(enabled && !!active());
	const organization = $derived(organizationGuid());
	const scope = $derived(scopeGuid());

	// The candidate types only decide whether to ask at all. The request covers every type,
	// so that it stays the same when they change and is shared with other callers.
	const hasCandidates = $derived(candidateTypes().some((type) => templatableTypes.has(type)));

	const availabilityResource = resource(
		[() => isActive && hasCandidates, () => organization, () => scope],
		async ([shouldFetch, organization, scope], _, { signal }) => {
			if (!shouldFetch || !scope) {
				return { scopeGuid: scope, organization, templates: [] };
			}
			return {
				scopeGuid: scope,
				organization,
				templates: await fetchScopedTemplates({ availableIn: scope, organization }, { signal })
			};
		}
	);

	const availableTemplates = $derived.by(() => {
		const result = availabilityResource.current;
		const available = new Map(
			(result?.scopeGuid === scope && result?.organization === organization
				? result.templates
				: []
			).map((template) => [template.guid, template])
		);
		const isAvailable = (
			container: Container<AnyPayload>
		): container is Container<TemplatePayload> =>
			!!scope &&
			isTemplateContainer(container) &&
			isScopedTemplateRoot(container, {
				organizationGuid: organization,
				scopeGuid: scope
			});
		for (const container of created.current.values()) {
			if (isAvailable(container)) {
				available.set(container.guid, container);
			}
		}
		// An update can also end the availability, as when the inclusion of a template is removed,
		// unless the template was loaded in a newer revision.
		for (const container of updated.current.values()) {
			if ((available.get(container.guid)?.revision ?? 0) > container.revision) {
				continue;
			}
			if (isAvailable(container)) {
				available.set(container.guid, container);
			} else {
				available.delete(container.guid);
			}
		}
		for (const guid of deleted.current.keys()) {
			available.delete(guid);
		}
		return [...available.values()];
	});

	const availableTypes = $derived(
		new Set<PayloadType>(availableTemplates.map(({ payload }) => payload.type))
	);

	return {
		has(payloadType: PayloadType) {
			return (
				!enabled || !scope || !templatableTypes.has(payloadType) || availableTypes.has(payloadType)
			);
		},
		templates(payloadType: PayloadType) {
			if (!enabled || !scope || !templatableTypes.has(payloadType)) {
				return undefined;
			}
			return availableTemplates.filter(({ payload }) => payload.type === payloadType);
		},
		get error() {
			return availabilityResource.error;
		},
		get loading() {
			return availabilityResource.loading;
		}
	};
}
