<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import withOptimistic from '$lib/client/withOptimistic';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import Header from '$lib/components/Header.svelte';
	import MeasureMonitoring from '$lib/components/MeasureMonitoring.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import {
		type AnyPayload,
		type Container,
		isIndicatorContainer,
		isMeasureContainer,
		isMeasureMonitoringContainer,
		isSimpleMeasureContainer
	} from '$lib/models';
	import { lastCreatedContainers, lastDeletedContainers, lastUpdatedContainers } from '$lib/stores';

	// The monitoring of a measure or of the measures of a program, shown as a page and in the overlay. The layout arranges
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

	let measures = $derived(
		isMeasureContainer(container) || isSimpleMeasureContainer(container)
			? [container]
			: containers.filter((c) => isMeasureContainer(c) || isSimpleMeasureContainer(c))
	);
</script>

{#snippet header()}
	<Header search />
{/snippet}

{#snippet main()}
	<MeasureMonitoring
		measure={isMeasureContainer(container) || isSimpleMeasureContainer(container)
			? container
			: undefined}
		{measures}
		containers={containers.filter(isMeasureMonitoringContainer)}
		indicators={containers.filter(isIndicatorContainer)}
		showMeasures={!isMeasureContainer(container) && !isSimpleMeasureContainer(container)}
	/>

	<ContextTabs slug="measures-monitoring" />
{/snippet}

{@render layout(header, main)}
