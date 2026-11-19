<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import withOptimistic from '$lib/client/withOptimistic';
	import { buildCategoryFacetsWithCounts, filterCategoryContext } from '$lib/categoryOptions';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import Measures from '$lib/components/Measures.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		computeFacetCount,
		type Container,
		isMeasureContainer,
		isSimpleMeasureContainer,
		type MeasurePayload,
		payloadTypes,
		predicates,
		type SimpleMeasurePayload
	} from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The measures of a program by status, shown as a page and in the overlay. The layout arranges
	// the header and the content for either of them.
	interface Props {
		containers: Container<MeasurePayload | SimpleMeasurePayload>[];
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
		actions: ['status', 'visibility', 'delete'],
		selected: new SvelteSet<string>()
	});

	let categoryContext = $derived(
		filterCategoryContext(page.data.categoryContext, [
			payloadTypes.enum.measure,
			payloadTypes.enum.simple_measure
		])
	);

	let memberFacet = $derived(
		containers
			.filter((c) => isMeasureContainer(c) || isSimpleMeasureContainer(c))
			.flatMap(({ user }) =>
				user
					.filter(({ predicate }) => predicate == predicates.enum['is-member-of'])
					.map(({ subject }) => subject)
			)
			.reduce((accumulator, currentValue) => {
				if (accumulator.has(currentValue)) {
					accumulator.set(currentValue, accumulator.get(currentValue)! + 1);
				} else {
					accumulator.set(currentValue, 1);
				}
				return accumulator;
			}, new Map())
	);

	let facets = $derived(
		computeFacetCount(
			new Map([...buildCategoryFacetsWithCounts(categoryContext.options), ['member', memberFacet]]),
			containers
		)
	);
</script>

{#snippet header()}
	<Header {facets} search />
{/snippet}

{#snippet main()}
	<Measures {containers} />

	<ContextTabs slug="measures-status" />
{/snippet}

{@render layout(header, main)}
