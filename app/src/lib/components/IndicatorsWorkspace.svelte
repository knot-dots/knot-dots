<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import withOptimistic from '$lib/client/withOptimistic';
	import { buildCategoryFacetsWithCounts, filterCategoryContext } from '$lib/categoryOptions';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import NewIndicators from '$lib/components/NewIndicators.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		computeFacetCount,
		type Container,
		indicatorCategories,
		indicatorTypes,
		isIndicatorContainer,
		payloadTypes
	} from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The indicators of a program, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		containers: Container[];
		layout: Snippet<[Snippet, Snippet]>;
	}

	let { containers: loadedContainers, layout }: Props = $props();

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

	let facets = $derived(
		computeFacetCount(
			new Map([
				...buildCategoryFacetsWithCounts(
					filterCategoryContext(page.data.categoryContext, [payloadTypes.enum.indicator]).options
				),
				['indicatorType', new Map(indicatorTypes.options.map((v) => [v as string, 0]))],
				['indicatorCategory', new Map(indicatorCategories.options.map((v) => [v as string, 0]))]
			]),
			containers.filter(isIndicatorContainer)
		)
	);
</script>

{#snippet header()}
	<Header compare {facets} review search sortOptions={[]} />
{/snippet}

{#snippet main()}
	<NewIndicators compare {containers} />

	<ContextTabs slug="indicators" />
{/snippet}

{@render layout(header, main)}
