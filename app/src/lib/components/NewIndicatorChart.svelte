<script lang="ts">
	import * as Plot from '@observablehq/plot';
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import { page } from '$app/state';
	import type { ActualDataSeries } from '$lib/actualDataSeries';
	import { indicatorActualData, indicatorActualDataContainers } from '$lib/indicatorActualData';
	import { type AnyPayload, type Container, type IndicatorPayload } from '$lib/models';

	interface Props {
		container: Container<IndicatorPayload>;
		relatedContainers?: Container<AnyPayload>[];
		series?: ActualDataSeries[];
	}

	let { container, relatedContainers = [], series = [] }: Props = $props();

	// The key of the line of the current organization context
	const own = 'current';

	const currentOrgUnitName = $derived(
		page.data.currentOrganizationalUnit?.payload.name ?? page.data.currentOrganization?.payload.name
	);

	let unit = $derived($_(container.payload.unit));

	// Current organizational unit's actual data
	let actualDataContainer = $derived(
		indicatorActualDataContainers(container.guid, relatedContainers)
	);

	let actualValues = $derived(
		indicatorActualData(container.guid, relatedContainers).map(([year, value]) => ({
			date: new Date(year, 0),
			value
		}))
	);

	// Combine all data for Plot's color scale
	let allData = $derived([
		...actualValues.map((d) => ({ ...d, series: own })),
		...series.flatMap(({ key, values }) =>
			values.map(([year, value]) => ({ date: new Date(year, 0), value, series: key }))
		)
	]);

	let allYears = $derived([...new Set(allData.map((d) => d.date.getFullYear()))].toSorted());

	let hasSeriesData = $derived(series.some(({ values }) => values.length > 0));

	// Build color scale domain and range; omit the current organization context when it has no data of its own
	let colorDomain = $derived([
		...(actualValues.length > 0 ? [own] : []),
		...series.map(({ key }) => key)
	]);
	let colorRange = $derived([
		...(actualValues.length > 0 ? ['var(--indicator-color-own-base)'] : []),
		...series.map(({ color }) => color)
	]);

	let dashedKeys = $derived(new Set(series.filter(({ dashed }) => dashed).map(({ key }) => key)));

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
				Plot.lineY(
					allData.filter((d) => d.series !== own && dashedKeys.has(d.series)),
					{
						x: 'date',
						y: 'value',
						z: 'series',
						stroke: 'series',
						strokeWidth: 2,
						strokeLinecap: 'round',
						strokeDasharray: '4'
					}
				),
				Plot.lineY(
					allData.filter((d) => d.series !== own && !dashedKeys.has(d.series)),
					{
						x: 'date',
						y: 'value',
						z: 'series',
						stroke: 'series',
						strokeWidth: 2,
						strokeLinecap: 'round'
					}
				),
				Plot.lineY(
					allData.filter((d) => d.series === own),
					{
						x: 'date',
						y: 'value',
						z: 'series',
						stroke: 'series',
						strokeWidth: 3,
						strokeLinecap: 'round'
					}
				),
				Plot.dot(allData, {
					x: 'date',
					y: 'value',
					fill: 'series',
					r: (d) => (d.series === own ? 4 : 2.5)
				})
			],
			width: currentWidth,
			height: (currentWidth * 400) / 640, // Maintain the 640:400 aspect ratio
			grid: true,
			x: allYears.length === 1 ? { tickFormat: (d: Date) => String(d.getFullYear()) } : undefined,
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

		// Return a destroy method for cleanup
		return () => {
			observer.disconnect();
		};
	};
</script>

{#if actualDataContainer[0] || hasSeriesData}
	<figure class="chart">
		<div role="img" {@attach chart}></div>
		<ul class="chart-legend">
			{#each colorDomain as key, i (key)}
				{@const isDashed = dashedKeys.has(key)}
				{@const label = key === own ? currentOrgUnitName : series.find((s) => s.key === key)?.label}
				<li>
					<svg width="24" height="10" aria-hidden="true">
						<line
							x1="2"
							y1="5"
							x2="22"
							y2="5"
							style="stroke: {colorRange[i]}; stroke-width: 3; stroke-linecap: round;{isDashed
								? ' stroke-dasharray: 4;'
								: ''}"
						/>
					</svg>
					<span>{label}</span>
				</li>
			{/each}
		</ul>

		{#if actualDataContainer[0]?.payload.source}
			<figcaption>{$_('indicator.source')}: {actualDataContainer[0].payload.source}</figcaption>
		{/if}
	</figure>
{:else}
	<div class="no-data">
		{$_('indicator.no_data')}
	</div>
{/if}

<style>
	figure {
		flex-grow: 1;
	}

	.chart-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: 0.75rem;
	}

	.chart-legend li {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	.no-data {
		aspect-ratio: 8 / 5;
		align-content: center;
		text-align: center;
	}
</style>
