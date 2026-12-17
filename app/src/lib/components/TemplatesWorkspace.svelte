<script lang="ts">
	import { resource } from 'runed';
	import { getContext, setContext, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { _ } from 'svelte-i18n';
	import Plus from '~icons/knotdots/plus';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import newCatalogContainer from '$lib/client/newCatalogContainer';
	import {
		fetchTemplateProviders,
		removeTemplateInclusion,
		templateOriginName,
		templateProviderGuids
	} from '$lib/client/templateInclusion';
	import withOptimistic from '$lib/client/withOptimistic';
	import Card from '$lib/components/Card.svelte';
	import Catalog from '$lib/components/Catalog.svelte';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import IncludeTemplateDialog from '$lib/components/IncludeTemplateDialog.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		type Container,
		getTemplateProviderGuids,
		isOrganizationalUnitContainer,
		type PayloadType,
		predicates,
		templatablePayloadTypes
	} from '$lib/models';
	import { isTemplateRoot } from '$lib/relations';
	import {
		ability,
		lastCreatedContainers,
		lastDeletedContainers,
		lastUpdatedContainers,
		mayCreateContainer,
		newContainer
	} from '$lib/stores';
	import { getTemplateEditing } from '$lib/templateEditing';
	import {
		isIncludedTemplate,
		isTemplateInclusionScope,
		isTemplateScope
	} from '$lib/templateScopes';

	// The templates of an organization, an organizational unit, a program or a measure, shown as a
	// page and in the overlay: those created there and those included from elsewhere. The layout
	// arranges the header and the content for either of them.
	interface Props {
		container: Container<AnyPayload>;
		containers: Container<AnyPayload>[];
		layout: Snippet<[Snippet, Snippet]>;
		facets: Map<string, Map<string, number>>;
	}

	let { container, containers: loadedContainers, facets, layout }: Props = $props();

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

	let templateWorkspaces = $derived(
		createFeatureDecisions(page.data.features).useTemplateWorkspaces()
	);

	// Templates are created in the current organization or organizational unit, those for a program
	// or measure are provided by it.
	let availableIn = $derived(isTemplateScope(container) ? container.guid : undefined);

	let area = $derived(page.data.currentOrganizationalUnit ?? page.data.currentOrganization);

	// With template workspaces, an organization lists no templates of its organizational units, as
	// on the server, see $lib/load/templates.
	function ownTemplate(candidate: Container<AnyPayload>) {
		return availableIn
			? getTemplateProviderGuids(candidate).includes(availableIn)
			: getTemplateProviderGuids(candidate).length === 0 &&
					candidate.organization === container.organization &&
					(isOrganizationalUnitContainer(container)
						? candidate.organizational_unit === container.guid
						: !templateWorkspaces || candidate.organizational_unit === null);
	}

	let containers = $derived(
		withOptimistic(
			loadedContainers,
			$lastCreatedContainers,
			$lastDeletedContainers,
			$lastUpdatedContainers,
			(created) => isTemplateRoot(created) && ownTemplate(created)
		)
	);

	// Templates included in an instance of a program or measure name the original providing them.
	const templateProviders = resource(
		() =>
			templateProviderGuids(
				containers.filter((template) => isIncludedTemplate(template, container.guid))
			).join(),
		(guids, _, { signal }) => fetchTemplateProviders(guids ? guids.split(',') : [], { signal })
	);

	let createTypes = $derived(
		templatablePayloadTypes.filter((type) => $mayCreateContainer(type, area))
	);

	// Including a template takes the permission to add templates to the scope, as on the server.
	let includeTypes = $derived<PayloadType[]>(
		!templateWorkspaces || !isTemplateInclusionScope(container)
			? []
			: availableIn
				? $ability.can('update', container)
					? [...templatablePayloadTypes]
					: []
				: templatablePayloadTypes.filter((type) => $mayCreateContainer(type, container))
	);

	let dialogOpen = $state(false);

	// A program or measure template edited elsewhere has neither its templates added nor created here.
	const templateEditing = getTemplateEditing();

	function create(payloadType: PayloadType) {
		$newContainer = newCatalogContainer(payloadType, area, { asTemplate: true, availableIn });
		createContainerDialog.getElement().showModal();
	}

	setContext('relationOverlay', {
		enabled: true,
		predicates: [
			predicates.enum['is-consistent-with'],
			predicates.enum['is-equivalent-to'],
			predicates.enum['is-inconsistent-with'],
			predicates.enum['is-prerequisite-for']
		]
	});

	// Included templates are taken out of the workspace instead of being deleted, and their
	// visibility is changed where they come from. Only the templates listed here as its own go on to
	// the bulk action endpoint, never those just taken out.
	async function handleIncludedTemplates(action: 'delete' | 'update', guids: string[]) {
		const selected = containers.filter(({ guid }) => guids.includes(guid));
		const included = selected.filter((template) => isIncludedTemplate(template, container.guid));
		if (action === 'delete' && included.length > 0) {
			const results = await Promise.allSettled(
				included.map(({ guid }) => removeTemplateInclusion(container.guid, guid))
			);
			await invalidateAll();
			if (results.some((result) => result.status === 'rejected' || !result.value)) {
				throw new Error($_('template_inclusion.remove_failed'));
			}
		}
		return selected.filter((template) => !included.includes(template)).map(({ guid }) => guid);
	}

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		handleSeparately: handleIncludedTemplates,
		selected: new SvelteSet<string>()
	});
</script>

{#snippet header()}
	<Header {facets} search />
{/snippet}

{#snippet actions()}
	<button
		class="button button-primary button-xs system-primary"
		onclick={() => (dialogOpen = true)}
		type="button"
	>
		<Plus />
		{$_('template_inclusion.add')}
	</button>
{/snippet}

{#snippet item(template: Container<AnyPayload>)}
	{#if isIncludedTemplate(template, container.guid)}
		<Card
			--height="100%"
			container={template}
			includedFrom={templateOriginName(template, page.data, templateProviders.current)}
		/>
	{:else}
		<Card --height="100%" container={template} />
	{/if}
{/snippet}

{#snippet main()}
	<Catalog
		actions={!templateEditing.readOnly && includeTypes.length > 0 ? actions : undefined}
		{availableIn}
		{containers}
		{item}
		payloadType={[...templatablePayloadTypes]}
		createAsTemplate={true}
		hideCreateButton={templateEditing.readOnly}
	/>

	<ContextTabs slug="templates-catalog" />
{/snippet}

{@render layout(header, main)}

{#if dialogOpen}
	<IncludeTemplateDialog
		{createTypes}
		{includeTypes}
		onclose={() => (dialogOpen = false)}
		oncreate={create}
		scope={container}
	/>
{/if}
