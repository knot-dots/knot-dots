<script lang="ts">
	import type { Snippet } from 'svelte';
	import withOptimistic from '$lib/client/withOptimistic';
	import Catalog from '$lib/components/Catalog.svelte';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import { payloadTypes, type Container } from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The resources of a program, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		containers: Container[];
		facets: Map<string, Map<string, number>>;
		layout: Snippet<[Snippet, Snippet]>;
	}

	let { containers: loadedContainers, facets, layout }: Props = $props();

	let containers = $derived(
		withOptimistic(
			loadedContainers,
			$lastCreatedContainers,
			$lastDeletedContainers,
			$lastUpdatedContainers
		)
	);
</script>

{#snippet header()}
	<Header {facets} search />
{/snippet}

{#snippet main()}
	<Catalog {containers} payloadType={[payloadTypes.enum.resource_v2]} hideCreateButton={true} />

	<ContextTabs slug="resources-catalog" />
{/snippet}

{@render layout(header, main)}
