<script lang="ts">
	import { IsInViewport } from 'runed';
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { comparisonSeries } from '$lib/actualDataSeries';
	import createAreaSeries from '$lib/client/createAreaSeries.svelte';
	import BooleanValueToggle from '$lib/components/BooleanValueToggle.svelte';
	import type { SvelteMap } from 'svelte/reactivity';
	import Card from '$lib/components/Card.svelte';
	import ImpactMonitoringChart from '$lib/components/ImpactMonitoringChart.svelte';
	import NewIndicatorChart from '$lib/components/NewIndicatorChart.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import TargetCheck from '$lib/components/TargetCheck.svelte';
	import { getReviewContext } from '$lib/contexts/review.svelte';
	import {
		type ActualDataPayload,
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorPayload,
		isActualDataContainer,
		isBinaryIndicatorContainer,
		isEffectContainer,
		isObjectiveContainer
	} from '$lib/models';
	import { reviewIndicator } from '$lib/reviewStatus';
	import { compareState } from '$lib/stores';
	import { reviewStatusAuraColor } from '$lib/theme/models';

	interface Props {
		// Show the sub-areas of the administrative area of an imported indicator
		areas?: boolean;
		button?: Snippet;
		compare?: boolean;
		container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
		ignoreBulkActionContext?: boolean;
		relatedContainers?: Container[];
		showRelationFilter?: boolean;
		comparisonDataMap?: SvelteMap<string, Container<ActualDataPayload>[]>;
	}

	const {
		areas = false,
		button,
		compare = false,
		container,
		ignoreBulkActionContext = false,
		relatedContainers = [],
		showRelationFilter = false,
		comparisonDataMap
	}: Props = $props();

	// Extract comparison containers for this specific indicator
	let comparisonContainers = $derived(comparisonDataMap?.get(container.guid));

	let hasComparisonData = $derived(
		comparisonContainers?.some(({ payload }) => payload.values.length > 0) ?? false
	);

	// Objectives and effects of the current organization for this indicator
	let hasOwnTargets = $derived(
		relatedContainers.some((c) => isEffectContainer(c) || isObjectiveContainer(c))
	);

	// The areas are read from an API with a quota, so a card asks for them once
	// it comes into view, and not at all where the chart has no place for them.
	let badges = $state<HTMLElement>();

	const seen = new IsInViewport(() => badges, { once: true });

	const areaSeries = createAreaSeries({
		container: () => container,
		enabled: () => areas && seen.current && !hasOwnTargets
	});

	const review = getReviewContext();

	const reviewStatus = $derived(
		reviewIndicator(
			container,
			relatedContainers,
			review.objectivesByIndicator.get(container.guid) ?? []
		)?.status
	);

	const auraColor = $derived(reviewStatus && reviewStatusAuraColor(reviewStatus));
</script>

<Card
	{auraColor}
	{button}
	{container}
	{ignoreBulkActionContext}
	{relatedContainers}
	{showRelationFilter}
>
	{#snippet titleAside()}
		{#if reviewStatus}
			<TargetCheck status={reviewStatus} />
		{/if}
	{/snippet}

	{#snippet body()}
		{#if isBinaryIndicatorContainer(container)}
			{@const actualDataContainer = relatedContainers.find(isActualDataContainer)}
			<Summary {container} />
			{#if actualDataContainer}
				<BooleanValueToggle checked={actualDataContainer.payload.booleanValue} disabled />
			{/if}
		{:else if hasOwnTargets && !(compare && hasComparisonData)}
			<ImpactMonitoringChart {container} {relatedContainers} />
		{:else}
			<NewIndicatorChart
				{container}
				{relatedContainers}
				series={[
					...comparisonSeries(comparisonContainers ?? [], $compareState),
					...areaSeries.current
				]}
			/>
		{/if}
	{/snippet}

	{#snippet footer()}
		<div class="badges" bind:this={badges}>
			{#each container.payload.indicatorType as indicatorType (indicatorType)}
				<span class="badge badge--indigo">{$_(indicatorType)}</span>
			{/each}

			{#each container.payload.indicatorCategory as indicatorCategory (indicatorCategory)}
				<span class="badge badge--indigo">{$_(indicatorCategory)}</span>
			{/each}
		</div>
	{/snippet}
</Card>

<style>
	.badges {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
