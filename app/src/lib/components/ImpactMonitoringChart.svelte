<script lang="ts">
	import * as Plot from '@observablehq/plot';
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import { indicatorActualData, indicatorActualDataContainers } from '$lib/indicatorActualData';
	import {
		areaOrder,
		areaValues,
		effectValues,
		isDecreasing,
		objectiveLine,
		wantedValues
	} from '$lib/indicatorImpactData';
	import { type Container, type IndicatorPayload, status } from '$lib/models';

	interface Props {
		container: Container<IndicatorPayload>;
		relatedContainers?: Container[];
		showLegend?: boolean;
	}

	let { container, relatedContainers = [], showLegend = false }: Props = $props();

	let unit = $derived($_(container.payload.unit));

	let actualDataContainer = $derived(
		indicatorActualDataContainers(container.guid, relatedContainers)
	);

	let actualData = $derived(indicatorActualData(container.guid, relatedContainers));

	let actualValuesByYear = $derived(new Map(actualData));

	const colorDomain = [
		status.enum['status.idea'],
		status.enum['status.in_planning'],
		status.enum['status.in_implementation'],
		status.enum['status.done'],
		'trend',
		'objective'
	];

	const colorRange = [
		'var(--indicator-color-idea)',
		'var(--indicator-color-in-planning)',
		'var(--indicator-color-in-implementation)',
		'var(--indicator-color-done)',
		'var(--indicator-color-trend-area)',
		'var(--indicator-color-trend-line)',
		'var(--indicator-color-objective)'
	];

	let objectives = $derived(
		objectiveLine(wantedValues(relatedContainers), actualValuesByYear).map(([year, value]) => ({
			date: new Date(year, 0),
			value
		}))
	);

	let effects = $derived(effectValues(relatedContainers));

	let actualValuesWithEffects = $derived(
		areaValues(actualData, effects).map(({ status, value, year }) => ({
			date: new Date(year, 0),
			status,
			value
		}))
	);

	// Create a reactive state for the container's width
	let currentWidth = $state(0);

	const chart: Attachment = (element) => {
		// Use a ResizeObserver to measure the container and trigger a render
		const observer = new ResizeObserver((entries) => {
			for (let entry of entries) {
				// Get the actual inner width of the container div
				const { width } = entry.contentRect;

				// Only render if we have a valid width
				if (width > 0) {
					currentWidth = width;
				}
			}
		});

		// Start observing the element this action is attached to
		observer.observe(element);

		// Svelte tracks dependencies here. Because we read currentWidth, allData,
		// colorDomain, etc., any change to them will trigger a re-render.
		if (currentWidth === 0) return;

		// Use innerHTML = '' instead of firstChild.remove()
		// because we are going to append TWO elements now (plot + legend).
		element.innerHTML = '';

		const plot = Plot.plot({
			marks: [
				Plot.areaY(actualValuesWithEffects, {
					x: 'date',
					y: 'value',
					fill: 'status',
					interval: 'year',
					order: areaOrder(isDecreasing(effects)),
					reduce: 'sum'
				}),
				Plot.lineY(objectives, {
					x: 'date',
					y: 'value',
					interval: 'year',
					sort: 'date',
					stroke: 'var(--indicator-color-objective)',
					strokeDasharray: '8 4'
				})
			],
			width: currentWidth,
			height: (currentWidth * 400) / 640, // Maintain the 640:400 aspect ratio
			grid: true,
			y: { label: $_(unit), tickFormat: (d) => $number(d) },
			color: {
				domain: colorDomain,
				range: colorRange
			},
			style: {
				fontSize: '0.75rem'
			}
		});

		element.append(plot);

		if (showLegend) {
			const legend = Plot.legend({
				color: {
					legend: true,
					domain: colorDomain,
					range: colorRange,
					tickFormat: (d) => $_(d)
				},
				style: {
					fontSize: '0.75rem'
				},
				swatchHeight: 3
			});

			element.append(legend);
		}

		// Return a destroy method for cleanup
		return () => {
			observer.disconnect();
		};
	};
</script>

{#if actualDataContainer.length > 0 || effects.length > 0 || objectives.length > 0}
	<figure class="chart">
		<div role="img" {@attach chart}></div>

		{#if actualDataContainer[0]?.payload.source}
			<figcaption>{$_('indicator.source')}: {actualDataContainer[0].payload.source}</figcaption>
		{/if}
	</figure>
{/if}
