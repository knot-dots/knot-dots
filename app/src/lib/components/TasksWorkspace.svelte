<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import withOptimistic from '$lib/client/withOptimistic';
	import { buildCategoryFacetsWithCounts, filterCategoryContext } from '$lib/categoryOptions';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import Tasks from '$lib/components/Tasks.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		type AnyPayload,
		computeFacetCount,
		type Container,
		isGoalContainer,
		isTaskContainer,
		payloadTypes,
		taskCategories
	} from '$lib/models';
	import { hasPart } from '$lib/relations';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The tasks of a container, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		container: Container<AnyPayload>;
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
		actions: ['status', 'visibility', 'delete'],
		selected: new SvelteSet<string>()
	});

	let categoryContext = $derived(
		filterCategoryContext(page.data.categoryContext, [payloadTypes.enum.task])
	);

	let facets = $derived(
		computeFacetCount(
			new Map([
				...buildCategoryFacetsWithCounts(categoryContext.options),
				['taskCategory', new Map(taskCategories.options.map((v) => [v as string, 0]))],
				['assignee', new Map()]
			]),
			containers
		)
	);
</script>

{#snippet header()}
	<Header {facets} search sortOptions={[]} />
{/snippet}

{#snippet main()}
	<Tasks
		{container}
		containers={containers.filter(isTaskContainer)}
		relatedContainers={containers
			.filter(isGoalContainer)
			.filter((c) => hasPart(c, containers.filter(isTaskContainer)).length > 0)}
	/>

	<ContextTabs slug="tasks-status" />
{/snippet}

{@render layout(header, main)}
