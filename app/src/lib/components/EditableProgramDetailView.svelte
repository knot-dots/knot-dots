<script lang="ts">
	import { resource } from 'runed';
	import { type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { buildCategoryFacetsWithCounts } from '$lib/categoryOptions';
	import autoSave from '$lib/client/autoSave';
	import createScopedTemplateAvailability from '$lib/client/createScopedTemplateAvailability.svelte';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import AdoptButton from '$lib/components/AdoptButton.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import CreateTemplateButton from '$lib/components/CreateTemplateButton.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import Header from '$lib/components/Header.svelte';
	import KnowledgeAIButton from '$lib/components/KnowledgeAIButton.svelte';
	import RelationButton from '$lib/components/RelationButton.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		computeFacetCount,
		type Container,
		type PayloadType,
		predicates,
		type ProgramPayload,
		programTypes,
		status
	} from '$lib/models';
	import { ability } from '$lib/stores';
	import { extractCustomCategoryFiltersFromParams } from '$lib/utils/customCategoryFilters';

	interface Props {
		container: Container<ProgramPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
	}

	let { container = $bindable(), layout, revisions }: Props = $props();

	const editMode = getEditModeContext();

	let guid = $derived(container.guid);

	// the settings in the header and the form below save the same container
	const handleSubmit = $derived(autoSave(container, 2000));

	let categoryContext = $derived(page.data.categoryContext);

	const viewParams = getViewParamsContext();

	let relatedContainersQuery = resource(
		[() => guid, () => viewParams.current.toString()],
		async ([guid, serializedParams], _, { signal }) => {
			const params = new URLSearchParams(serializedParams);
			const terms = params.get('terms') ?? '';
			const status = params.getAll('status');
			const customCategories = extractCustomCategoryFiltersFromParams(params, categoryContext.keys);
			const organization = [page.data.currentOrganization.guid];
			return fetchRelatedContainers(
				guid,
				{ organization, terms, status, ...customCategories },
				'alpha',
				{ signal }
			);
		}
	);

	let relatedContainers = $derived(
		relatedContainersQuery.current?.filter(({ payload }) => byPayloadType(payload.type)) ?? []
	);

	let sectionContainers = $derived(
		relatedContainersQuery.current?.filter(({ guid, relation }) =>
			relation.some(
				({ object, predicate }) =>
					predicate === predicates.enum['is-section-of'] &&
					object === container.guid &&
					guid !== container.guid
			)
		) ?? []
	);

	let facets = $derived(
		computeFacetCount(
			new Map([
				['status', new Map(status.options.map((s) => [s, 0]))],
				...buildCategoryFacetsWithCounts(categoryContext.options),
				[
					'type',
					new Map(sectionContainers.map(({ payload }) => payload.type).map((v) => [v as string, 0]))
				]
			]),
			sectionContainers
		)
	);

	// Goals, measures and the like become part of the program, so the menus for adding
	// sections offer them only when a template for them is available in the program.
	// Only those who may edit the program see these menus, so only they fetch the templates.
	const templateAvailability = createScopedTemplateAvailability({
		active: () => editMode.editable && $ability.can('update', container),
		candidateTypes: () => container.payload.chapterType,
		organizationGuid: () => container.organization,
		scopeGuid: () => container.guid
	});

	function byPayloadType(payloadType: PayloadType) {
		const params = viewParams.current;
		return !params.has('type') || params.getAll('type').includes(payloadType);
	}

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		onSuccess: relatedContainersQuery.refetch,
		selected: new SvelteSet<string>()
	});
</script>

{#snippet footer()}
	<footer class="footer-action-bar">
		<RelationButton {container} />
		<AdoptButton {container} />
		<CreateCopyButton {container} />
		<CreateTemplateButton {container} />
		{#if [programTypes.enum['program_type.guide'], programTypes.enum['program_type.publication']].some((t) => t == container.payload.programType) && createFeatureDecisions(page.data.features).useMistral()}
			<KnowledgeAIButton {container} {relatedContainersQuery} />
		{/if}
	</footer>
{/snippet}

{#snippet header()}
	<Header {facets} search sortOptions={[]}>
		{#snippet settings()}
			<SettingsDropdown bind:container onchange={() => handleSubmit()} {relatedContainers} />
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<EditableContainerDetailView
		bind:container
		{footer}
		{relatedContainers}
		{revisions}
		save={handleSubmit}
	>
		{#snippet sections()}
			{const filterActive = $derived(
				['type', 'terms', 'status', ...categoryContext.keys].some((key) =>
					viewParams.current.has(key)
				)
			)}
			<Sections
				bind:container
				{relatedContainers}
				sortable={!filterActive}
				{templateAvailability}
			/>
		{/snippet}
	</EditableContainerDetailView>
{/snippet}

{@render layout(header, main)}
