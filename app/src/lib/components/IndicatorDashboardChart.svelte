<script lang="ts">
	import * as Plot from '@observablehq/plot';
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import {
		indicatorChartOptions,
		ownColor,
		textWidthIn,
		valueExtent,
		yearDate,
		yearDomain
	} from '$lib/indicatorChart';
	import type { AreaStatus, ChartData, EffectStatus } from '$lib/indicatorDashboardCard';
	import type { Container, IndicatorDashboardItem, IndicatorPayload } from '$lib/models';

	interface Props {
		chart: ChartData;
		container: Container<IndicatorPayload>;
		// Small cards show a miniature without axes, medium ones a short legend beside the unit,
		// large ones a full legend below the chart.
		height: IndicatorDashboardItem['height'];
	}

	let { chart, container, height: cardHeight }: Props = $props();

	const colors: Record<AreaStatus, string> = {
		trend: 'var(--indicator-color-trend-area)',
		'status.done': 'var(--indicator-color-done)',
		'status.in_implementation': 'var(--indicator-color-in-implementation)',
		'status.in_planning': 'var(--indicator-color-in-planning)',
		'status.idea': 'var(--indicator-color-idea)'
	};

	const objectiveColor = 'var(--indicator-color-objective)';

	const statuses = $derived(chart.order.filter((s): s is EffectStatus => s !== 'trend'));

	const first = $derived(chart.years[0]);

	const last = $derived(chart.years[chart.years.length - 1]);

	// What the chart shows, in the order of the legend
	const series = $derived([
		...(chart.actual.length > 0 ? [$_('indicator_dashboard.legend.actual_values')] : []),
		...(chart.objective.length > 0 ? [$_('objective')] : []),
		...statuses.map((s) => $_(s))
	]);

	let width = $state(0);

	let height = $state(0);

	type Point = [number, number];

	function marks(miniature: boolean) {
		const x = ([year]: Point) => yearDate(year);
		const y = ([, value]: Point) => value;
		return [
			Plot.areaY(chart.areas, {
				fill: 'status',
				order: chart.order,
				x: ({ year }) => yearDate(year),
				y: 'value'
			}),
			Plot.lineY(chart.objective, {
				stroke: objectiveColor,
				strokeDasharray: miniature ? '4 2' : '6 3',
				strokeWidth: miniature ? 1.5 : 2,
				x,
				y
			}),
			Plot.lineY(chart.actual, {
				stroke: ownColor,
				strokeLinecap: 'round',
				strokeLinejoin: 'round',
				strokeWidth: cardHeight === '4/4' ? 2.5 : 2,
				x,
				y
			}),
			...(miniature
				? []
				: [Plot.dot(chart.actual, { fill: ownColor, r: cardHeight === '4/4' ? 3 : 2.5, x, y })])
		];
	}

	const color = $derived({
		domain: chart.order,
		range: chart.order.map((s) => colors[s]),
		type: 'ordinal' as const
	});

	function miniature() {
		const [lowest, highest] = valueExtent(chart.values);
		const padding = (highest - lowest) * 0.08;
		return Plot.plot({
			color,
			height,
			margin: 2,
			marks: marks(true),
			width,
			x: { axis: null, domain: yearDomain(chart.years).map(yearDate), type: 'time' },
			y: { axis: null, domain: [lowest === 0 ? 0 : lowest - padding, highest + padding] }
		});
	}

	// Axes and grid from indicatorChart.ts, as high as the card allows
	function plot(element: HTMLElement) {
		const options = indicatorChartOptions({
			extent: valueExtent(chart.values),
			format: (value) => $number(value),
			height,
			textWidth: textWidthIn(element),
			width,
			years: chart.years
		});
		return Plot.plot({ ...options, color, marks: [...options.marks, ...marks(false)] });
	}

	const render: Attachment<HTMLElement> = (element) => {
		if (width === 0 || height === 0 || chart.years.length === 0) {
			return;
		}
		element.replaceChildren(cardHeight === '1/4' ? miniature() : plot(element));
	};
</script>

{#snippet lineKey(dashed: boolean, stroke: string)}
	<svg class="key" height="2" viewBox="0 0 18 2" width="18">
		<path
			d={dashed ? 'M1 1H3.29M6.71 1H11.29M14.71 1H17' : 'M1 1H17'}
			stroke-linecap="round"
			stroke-width="2"
			style:stroke
		/>
	</svg>
{/snippet}

{#snippet swatch(s: EffectStatus)}
	<span class="swatch" style:background-color={colors[s]}></span>
{/snippet}

<!-- The legend repeats what the label of the chart names. -->
{#snippet legend(short: boolean)}
	<ul aria-hidden="true" class={['legend', short && 'legend--short']}>
		{#if chart.actual.length > 0}
			<li>
				{@render lineKey(false, ownColor)}
				{short
					? $_('indicator_dashboard.legend.actual')
					: $_('indicator_dashboard.legend.actual_values')}
			</li>
		{/if}
		{#if chart.objective.length > 0}
			<li>
				{@render lineKey(true, objectiveColor)}
				{short ? $_('indicator_dashboard.legend.objective') : $_('objective')}
			</li>
		{/if}
		{#if short && statuses.length > 0}
			<li>
				<span class="swatches">
					{#each statuses as s (s)}
						{@render swatch(s)}
					{/each}
				</span>
				{$_('indicator_dashboard.legend.effects')}
			</li>
		{:else if !short}
			{#each statuses as s (s)}
				<li>{@render swatch(s)}{$_(s)}</li>
			{/each}
		{/if}
	</ul>
{/snippet}

{#if chart.years.length === 0}
	<p class="no-data">{$_('indicator.no_data')}</p>
{:else}
	<figure>
		{#if cardHeight !== '1/4'}
			<div class="head">
				<span class="unit">{$_(container.payload.unit)}</span>
				{#if cardHeight === '2/4'}
					{@render legend(true)}
				{/if}
			</div>
		{/if}
		<div
			aria-label={$_('indicator_dashboard.chart_label', {
				values: {
					first: String(first),
					last: String(last),
					series: series.join(', '),
					title: container.payload.title
				}
			})}
			bind:clientHeight={height}
			bind:clientWidth={width}
			class="plot"
			role="img"
			{@attach render}
		></div>
		{#if cardHeight === '4/4'}
			{@render legend(false)}
		{/if}
	</figure>
{/if}

<style>
	figure {
		display: flex;
		flex: 1;
		flex-direction: column;
		margin: 0;
		min-height: 0;
	}

	.head {
		align-items: center;
		display: flex;
		gap: 0.75rem;
		justify-content: space-between;
	}

	.unit {
		color: var(--chart-axis-text);
		font-size: 0.75rem;
		line-height: 1.5;
		white-space: nowrap;
	}

	.plot {
		color: var(--chart-axis-text);
		flex: 1;
		font-size: 0.75rem;
		min-height: 0;
		position: relative;
	}

	.plot :global(svg) {
		inset: 0;
		position: absolute;
	}

	.legend {
		color: var(--color-text-default);
		display: flex;
		flex-wrap: wrap;
		font-size: 0.8125rem;
		gap: 0.25rem 0.75rem;
		line-height: normal;
		list-style: none;
		margin: 0;
		padding: 0.5rem 0 0;
	}

	/* The short legend keeps to one line beside the unit. */
	.legend--short {
		flex-wrap: nowrap;
		min-width: 0;
		overflow: hidden;
		padding: 0;
	}

	.legend li {
		align-items: center;
		display: flex;
		gap: 0.375rem;
		padding-block: 2px;
		white-space: nowrap;
	}

	.key {
		flex-shrink: 0;
		overflow: visible;
	}

	.swatches {
		display: flex;
		gap: 2px;
	}

	.swatch {
		border-radius: 3px;
		flex-shrink: 0;
		height: 0.75rem;
		width: 0.75rem;
	}

	.no-data {
		align-content: center;
		color: var(--color-text-default);
		flex: 1;
		font-size: 0.875rem;
		font-weight: 500;
		margin: 0;
		text-align: center;
	}
</style>
