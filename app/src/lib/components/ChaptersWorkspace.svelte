<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import withOptimistic from '$lib/client/withOptimistic';
	import { buildCategoryFacetsWithCounts } from '$lib/categoryOptions';
	import Chapters from '$lib/components/Chapters.svelte';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { computeFacetCount, type Container, type ProgramPayload, status } from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The chapters of a program by level, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		container: Container<ProgramPayload>;
		containers: Container[];
		layout: Snippet<[Snippet, Snippet]>;
	}

	let { container, containers: loadedContainers, layout }: Props = $props();

	let containers = $derived(
		withOptimistic(
			loadedContainers,
			$lastCreatedContainers,
			$lastDeletedContainers,
			$lastUpdatedContainers
		)
	);

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		selected: new SvelteSet<string>()
	});

	let categoryContext = $derived(page.data.categoryContext);

	let facets = $derived(
		computeFacetCount(
			new Map([
				['status', new Map(status.options.map((s) => [s, 0]))],
				...buildCategoryFacetsWithCounts(categoryContext.options)
			]),
			containers
		)
	);
</script>

{#snippet header()}
	<Header {facets} search />
{/snippet}

{#snippet main()}
	<Chapters program={container} {containers} />

	<ContextTabs slug="all-level" />
{/snippet}

{@render layout(header, main)}
