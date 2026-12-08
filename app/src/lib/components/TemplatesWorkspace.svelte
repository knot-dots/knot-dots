<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import withOptimistic from '$lib/client/withOptimistic';
	import Catalog from '$lib/components/Catalog.svelte';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		type AnyPayload,
		type Container,
		getAvailableInScopeGuids,
		predicates,
		templatablePayloadTypes,
		type ProgramPayload,
		type MeasurePayload,
		type SimpleMeasurePayload
	} from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';
	import { isTemplateRoot } from '$lib/relations';

	// The templates available in a program or a measure, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		container: Container<ProgramPayload | MeasurePayload | SimpleMeasurePayload>;
		containers: Container<AnyPayload>[];
		layout: Snippet<[Snippet, Snippet]>;
		facets: Map<string, Map<string, number>>;
	}

	let { container, containers: loadedContainers, facets, layout }: Props = $props();

	let containers = $derived(
		withOptimistic(
			loadedContainers,
			$lastCreatedContainers,
			$lastDeletedContainers,
			$lastUpdatedContainers,
			(created) =>
				isTemplateRoot(created) && getAvailableInScopeGuids(created).includes(container.guid)
		)
	);

	setContext('relationOverlay', {
		enabled: true,
		predicates: [
			predicates.enum['is-consistent-with'],
			predicates.enum['is-equivalent-to'],
			predicates.enum['is-inconsistent-with'],
			predicates.enum['is-prerequisite-for']
		]
	});

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		selected: new SvelteSet<string>()
	});
</script>

{#snippet header()}
	<Header {facets} search />
{/snippet}

{#snippet main()}
	<Catalog
		availableIn={container.guid}
		{containers}
		payloadType={[...templatablePayloadTypes]}
		createAsTemplate={true}
	/>

	<ContextTabs slug="templates-catalog" />
{/snippet}

{@render layout(header, main)}
