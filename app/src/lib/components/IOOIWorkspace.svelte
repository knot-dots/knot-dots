<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import withOptimistic from '$lib/client/withOptimistic';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import IOOI from '$lib/components/IOOI.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		type Container,
		type GoalPayload,
		isIndicatorContainer,
		type MeasurePayload,
		predicates,
		type SimpleMeasurePayload
	} from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The IOOI board of a goal, a measure or a simple measure, shown as a page and in the overlay.
	// The layout arranges the header and the content for either of them.
	interface Props {
		container: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>;
		containers: Container[];
		layout: Snippet<[Snippet, Snippet]>;
	}

	let { container, containers: loadedContainers, layout }: Props = $props();

	// Of the containers created elsewhere only the parts and sections of this container are added,
	// along with indicators their cards may refer to. The board needs the sections to tell whether
	// the collection for an item of resource data exists.
	let containers = $derived(
		withOptimistic(
			loadedContainers,
			$lastCreatedContainers,
			$lastDeletedContainers,
			$lastUpdatedContainers,
			(created) =>
				isIndicatorContainer(created) ||
				created.relation.some(
					({ object, predicate }) =>
						object === container.guid &&
						(predicate === predicates.enum['is-part-of'] ||
							predicate === predicates.enum['is-section-of'])
				)
		)
	);

	setBulkActionContext({
		actions: ['status', 'visibility', 'delete'],
		selected: new SvelteSet<string>()
	});
</script>

{#snippet header()}
	<Header review />
{/snippet}

{#snippet main()}
	<IOOI {container} {containers}></IOOI>

	<ContextTabs slug="iooi" />
{/snippet}

{@render layout(header, main)}
