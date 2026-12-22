<script lang="ts">
	import { _, number } from 'svelte-i18n';
	import tooltip from '$lib/attachments/tooltip';
	import YearSlider from '$lib/components/YearSlider.svelte';
	import IndicatorDashboardTrend from '$lib/components/IndicatorDashboardTrend.svelte';
	import YearValueBar from '$lib/components/YearValueBar.svelte';
	import {
		type CardData,
		barScales,
		defaultYear,
		hasBar,
		numberFormat,
		selectableYears,
		shownSeries,
		trendOf,
		yearValue
	} from '$lib/indicatorDashboardCard';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardItem,
		type IndicatorDashboardSeries,
		type IndicatorPayload,
		isIndicatorContainer
	} from '$lib/models';

	interface Props {
		card: CardData;
		container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
		height: IndicatorDashboardItem['height'];
		series: IndicatorDashboardSeries[];
	}

	let { card, container, height, series }: Props = $props();

	const shown = $derived(shownSeries(series, card));

	const years = $derived(selectableYears(shown, card));

	// The year chosen on the card applies to this view only and is not saved.
	let chosen = $state<number>();

	const year = $derived(
		chosen !== undefined && years.includes(chosen)
			? chosen
			: defaultYear(years, card, new Date().getFullYear())
	);

	const value = $derived(year === undefined ? undefined : yearValue(card, year, shown));

	// An actual value shows which way it went since the year before.
	const trend = $derived(
		value?.kind === 'actual' && year !== undefined ? trendOf(card, year) : undefined
	);

	// The bars of the years of a kind share their scale, so they follow the value from year to year.
	const scales = $derived(barScales(card, years, shown));

	const unit = $derived(isIndicatorContainer(container) ? $_(container.payload.unit) : '');

	const formatted = $derived(value ? $number(value.value, numberFormat(value.value)) : '');

	// The first word of the unit always shows; the rest gives way when the line is too narrow.
	const unitWords = $derived(unit.split(' '));

	let unitShortened = $state(false);

	function measureUnit(node: HTMLElement) {
		const observer = new ResizeObserver(() => {
			unitShortened = node.scrollWidth > node.clientWidth;
		});
		observer.observe(node);
		return () => {
			observer.disconnect();
			unitShortened = false;
		};
	}

	// The value in full, for a tooltip when the card abbreviates the number or shortens the unit
	const full = $derived(value ? `${$number(value.value)} ${unit}`.trim() : '');

	const abbreviated = $derived(value !== undefined && numberFormat(value.value) !== undefined);

	// A shortened value takes the focus, so that the keyboard shows its tooltip and screen readers
	// read the full value.
	const shortened = $derived(abbreviated || unitShortened);

	// Names what the number is: an actual value, the effects or the objective of the year.
	const label = $derived(
		$_(`indicator_dashboard.${value?.kind ?? 'actual'}_value`, { values: { year: String(year) } })
	);

	const objective = $derived(
		value === undefined || value.kind === 'objective' || value.objective === undefined
			? undefined
			: $_('indicator_dashboard.objective', {
					values: { value: `${$number(value.objective, numberFormat(value.objective))} ${unit}` }
				})
	);

	const colors = {
		'status.done': 'var(--indicator-color-done)',
		'status.in_implementation': 'var(--indicator-color-in-implementation)',
		'status.in_planning': 'var(--indicator-color-in-planning)',
		'status.idea': 'var(--indicator-color-idea)'
	};
</script>

{#snippet number_()}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<span
		class="value"
		tabindex={shortened ? 0 : undefined}
		{@attach shortened && tooltip(full, { describe: true })}
	>
		{#if trend && year !== undefined}
			<IndicatorDashboardTrend size={height === '1/4' ? 'sm' : 'md'} {trend} {year} />
		{/if}
		<span class="number">{formatted}</span>
		{#if unit}
			<span class="unit">
				<span class="unit-head">{unitWords[0]}</span>{#if unitWords.length > 1}<span
						class="unit-rest"
						{@attach measureUnit}
					>
						{` ${unitWords.slice(1).join(' ')}`}
					</span>{/if}
			</span>
		{/if}
	</span>
{/snippet}

{#snippet slider()}
	{#if years.length > 1 && year !== undefined}
		<YearSlider
			bind:value={() => year, (y) => (chosen = y)}
			label={$_('indicator_dashboard.year')}
			{years}
		/>
	{/if}
{/snippet}

{#if card.binary && card.booleanValue !== undefined}
	<!-- Until there is a design, a binary indicator shows like a small stat in every height. -->
	<p class="stat stat--rows-1">
		<span class="label">{$_('indicator_dashboard.actual')}</span>
		<span class="number">{card.booleanValue ? $_('yes') : $_('no')}</span>
	</p>
{:else if value === undefined}
	<p class="no-data">{$_('indicator.no_data')}</p>
{:else if height === '1/4'}
	<div class="stat stat--rows-1">
		{#if years.length > 1}
			<select
				aria-label={$_('indicator_dashboard.year')}
				bind:value={() => year, (y) => (chosen = y)}
				class="year-select"
			>
				{#each years as y (y)}
					<option value={y}>{y}</option>
				{/each}
			</select>
			<span class="label">
				{value.kind === 'objective'
					? $_('indicator_dashboard.series.objective')
					: value.kind === 'effects'
						? $_('indicator_dashboard.effects')
						: $_('indicator_dashboard.actual')}
			</span>
		{:else}
			<span class="label">{label}</span>
		{/if}
		{#if hasBar(value)}
			<div class="bar"><YearValueBar scale={scales[value.kind]} type="bullet" {value} /></div>
		{/if}
		{@render number_()}
		{#if objective}
			<span class="is-visually-hidden">{objective}</span>
		{/if}
	</div>
{:else if height === '2/4'}
	<div class="stat stat--rows-2">
		<div class="stat-row">
			{@render number_()}
			<div class="captioned-bar">
				<span class="label">
					{objective ? $_('indicator_dashboard.caption', { values: { label, objective } }) : label}
				</span>
				{#if hasBar(value)}
					<YearValueBar scale={scales[value.kind]} type="bullet" {value} />
				{/if}
			</div>
		</div>
		{@render slider()}
	</div>
{:else}
	<!-- The number is never cut; one too long for its size gets smaller to fit the card. -->
	<div class="stat stat--rows-4" style:--characters={formatted.length}>
		<p class="headline">
			<span class="label">{label}</span>
			{@render number_()}
			{#if objective}
				<span class="is-visually-hidden">{objective}</span>
			{/if}
		</p>
		<!-- The bar sits on the slider and the legend above it, so bars of cards side by side line up. -->
		<div class="captioned-bar">
			{#if value.kind === 'effects'}
				<ul class="legend">
					{#each value.segments as segment (segment.status)}
						<li>
							<span class="swatch" style:background-color={colors[segment.status]}></span>
							{$_(segment.status)}
							{$number(segment.value, numberFormat(segment.value))}
						</li>
					{/each}
				</ul>
			{/if}
			{#if hasBar(value)}
				<YearValueBar scale={scales[value.kind]} type="tall" {value} />
			{/if}
		</div>
		{@render slider()}
	</div>
{/if}

<style>
	.stat {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 0;
	}

	.label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.25;
		white-space: nowrap;
	}

	/* A value is never wider than its line: the number is never cut, the first word of the unit
	   always shows, and the rest of the unit ends with an ellipsis when it is cut. */
	.value {
		align-items: baseline;
		display: flex;
		gap: 0.25rem;
		min-width: 0;
		white-space: nowrap;
	}

	.value:focus-visible {
		border-radius: 2px;
		outline: var(--outline-size) var(--outline-style) var(--outline-color);
		outline-offset: var(--outline-offset);
	}

	.number {
		color: var(--color-text-strong);
		flex-shrink: 0;
		font-weight: 600;
	}

	.unit {
		color: var(--color-text-subtle);
		display: flex;
		min-width: 0;
	}

	.unit-head {
		flex-shrink: 0;
	}

	/* Keeps its leading space */
	.unit-rest {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: pre;
	}

	/* Font sizes follow the width of the card, not the length of the value, so cards of the same
	   width side by side line up. 100cqi is the main column of the card. */

	/* Small: the year, what the value is, the bar and the value in one line. The bar gives way to
	   the value and hides once it is too narrow to read. */
	.stat--rows-1 {
		align-items: center;
		flex-direction: row;
	}

	.stat--rows-1 .number {
		font-size: 1rem;
		line-height: 1;
	}

	.stat--rows-1 .unit {
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.stat--rows-1 .bar {
		container-type: inline-size;
		flex: 1 1 0;
		min-width: 0;
	}

	.stat--rows-1 .bar > :global(*) {
		visibility: hidden;
	}

	@container (min-width: 1.5rem) {
		.stat--rows-1 .bar > :global(*) {
			visibility: visible;
		}
	}

	@container (min-width: 18.75rem) {
		.stat--rows-1 .number {
			font-size: 1.25rem;
		}

		.stat--rows-1 .unit {
			font-size: 0.875rem;
		}
	}

	/* The year as a badge with a chevron */
	.year-select {
		--form-control-background: var(--color-background-accent-subtle);
		--form-control-border: 1px solid var(--color-border-raised);
		--form-control-min-height: 1.5rem;
		--form-control-padding-x: 0.375rem;
		--form-control-padding-y: 0;

		background-position: right 0.375rem center;
		background-size: 0.75rem;
		color: var(--color-text-accent-default);
		cursor: pointer;
		flex-shrink: 0;
		font-size: 0.75rem;
		font-weight: 500;
		line-height: 1.5;
		padding-right: 1.375rem;
		width: auto;
	}

	/* Medium: on narrow cards the value above the bar, without the caption, which only screen
	   readers get; on wider ones the value beside the caption and the bar. The slider below. */
	.stat--rows-2 {
		justify-content: flex-end;
	}

	.stat-row {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.stat--rows-2 .value {
		gap: 0.5rem;
	}

	.stat--rows-2 .number {
		font-size: 1.5rem;
		line-height: 1.1;
	}

	.stat--rows-2 .unit {
		font-size: 1.125rem;
		line-height: 1;
	}

	.captioned-bar {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.25rem;
	}

	.stat--rows-2 .captioned-bar .label {
		clip: rect(0 0 0 0);
		height: 1px;
		margin: -1px;
		overflow: hidden;
		position: absolute;
		text-overflow: ellipsis;
		width: 1px;
	}

	@container (min-width: 22.5rem) {
		.stat-row {
			align-items: center;
			column-gap: 1rem;
			flex-direction: row;
		}

		.stat--rows-2 .number {
			font-size: 1.875rem;
			line-height: 1.25;
		}

		.stat--rows-2 .unit {
			font-size: 1.5rem;
		}

		.stat--rows-2 .captioned-bar {
			min-width: 8rem;
		}

		.stat--rows-2 .captioned-bar .label {
			clip: auto;
			height: auto;
			margin: 0;
			position: static;
			width: auto;
		}
	}

	/* Large: the value at the top, the tall bar on the slider at the bottom. The unit takes a line
	   of its own when it does not fit beside the number. A number too long for its size gets
	   smaller: a character of a number is about 0.55 em wide; the content is 1 rem narrower than
	   the column. */
	.headline {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
	}

	.stat--rows-4 .value {
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
	}

	.stat--rows-4 .number {
		font-size: clamp(0.75rem, (100cqi - 1rem) / (var(--characters) * 0.55), 3rem);
		line-height: 1;
	}

	.stat--rows-4 .unit {
		display: block;
		font-size: 1.25rem;
		line-height: 1.15;
		white-space: normal;
	}

	.stat--rows-4 .unit-rest {
		white-space: normal;
	}

	@container (min-width: 25rem) {
		.stat--rows-4 .number {
			font-size: clamp(0.75rem, (100cqi - 1rem) / (var(--characters) * 0.55), 4.5rem);
		}

		.stat--rows-4 .unit {
			font-size: 2.25rem;
		}
	}

	.stat--rows-4 .captioned-bar {
		justify-content: flex-end;
		min-height: 0;
		overflow: hidden;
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
		padding: 0 0 0.25rem;
	}

	.legend li {
		align-items: center;
		display: flex;
		gap: 0.375rem;
		padding-block: 2px;
		white-space: nowrap;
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
