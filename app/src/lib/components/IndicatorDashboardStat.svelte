<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _, number } from 'svelte-i18n';
	import tooltip from '$lib/attachments/tooltip';
	import YearSlider from '$lib/components/YearSlider.svelte';
	import IndicatorDashboardPicture from '$lib/components/IndicatorDashboardPicture.svelte';
	import IndicatorDashboardTrend from '$lib/components/IndicatorDashboardTrend.svelte';
	import YearValueBar from '$lib/components/YearValueBar.svelte';
	import {
		type CardData,
		barScales,
		defaultYear,
		hasBar,
		numberFormat,
		type NumberSize,
		numberSizes,
		pictureSeries,
		selectableYears,
		shownSeries,
		trendOf,
		yearValue
	} from '$lib/indicatorDashboardCard';
	import { type IndicatorScene, sceneDefinition, sceneSizeOf } from '$lib/indicatorScenes';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardItem,
		indicatorDashboardPictureStyles,
		type IndicatorDashboardSeries,
		type IndicatorPayload,
		isIndicatorContainer
	} from '$lib/models';

	interface Props {
		card: CardData;
		container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
		// The look of the card: small, medium or large
		height: IndicatorDashboardItem['height'];
		pictureStyle?: IndicatorDashboardItem['pictureStyle'];
		// Shows the value as a picture instead of a bar
		scene?: IndicatorScene;
		series: IndicatorDashboardSeries[];
		// The size of the number at the height of the card
		size: NumberSize;
	}

	let {
		card,
		container,
		height,
		pictureStyle = indicatorDashboardPictureStyles.enum.isometric,
		scene,
		series,
		size: cardSize
	}: Props = $props();

	// The picture needs the room that the number of a large card would take.
	const size = $derived(scene ? 'm' : cardSize);

	const sceneSize = $derived(sceneSizeOf(height));

	const shown = $derived(scene ? pictureSeries(series, card) : shownSeries(series, card));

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

	const format = (value: number) => $number(value, numberFormat(value));

	const formatted = $derived(value ? format(value.value) : '');

	// The longest number of the years decides the size of the number, so that it stays the same
	// from year to year.
	const longest = $derived(
		years
			.map((y) => yearValue(card, y, shown))
			.filter((v) => v !== undefined)
			.map((v) => format(v.value))
			.reduce((a, b) => (b.length > a.length ? b : a), formatted)
	);

	let width = $state(0);

	// The whole sizes by which the number is smaller than the size of the card, until the longest
	// number fits its line
	let shrunk = $state(0);

	const numberSize = $derived(numberSizes[Math.max(numberSizes.indexOf(size) - shrunk, 0)]);

	$effect.pre(() => {
		void [height, longest, size, width];
		shrunk = 0;
	});

	// Watches the line of the number with the longest number, unseen, and makes the number a size
	// smaller as long as it does not fit, also once the fonts have loaded.
	function fitNumber(node: HTMLElement) {
		const line = node.querySelector('.value');
		if (!line) {
			return;
		}
		const observer = new ResizeObserver(() => {
			const right = Math.max(
				...[...line.querySelectorAll('.figure, .unit-head')].map(
					(element) => element.getBoundingClientRect().right
				)
			);
			if (
				right > line.getBoundingClientRect().right + 0.5 &&
				numberSizes.indexOf(size) - shrunk > 0
			) {
				shrunk += 1;
			}
		});
		observer.observe(line);
		line.querySelectorAll('.figure, .unit-head').forEach((element) => observer.observe(element));
		return () => observer.disconnect();
	}

	// Beside numbers smaller than 30 px, the arrow is smaller.
	const trendSize = $derived(numberSize === 'xs' || numberSize === 's' ? 'sm' : 'md');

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

	const caption = $derived(
		objective ? $_('indicator_dashboard.caption', { values: { label, objective } }) : label
	);

	const colors = {
		'status.done': 'var(--indicator-color-done)',
		'status.in_implementation': 'var(--indicator-color-in-implementation)',
		'status.in_planning': 'var(--indicator-color-in-planning)',
		'status.idea': 'var(--indicator-color-idea)'
	};
</script>

<!-- The number, its unit and the arrow of its change. Measured, it shows the longest number of the
     years instead, without tooltips. -->
{#snippet number_(text: string, measured = false)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<span
		class={['value', `value--${numberSize}`, unitWords.length > 1 && 'value--words']}
		tabindex={shortened && !measured ? 0 : undefined}
		{@attach shortened && !measured && tooltip(full, { describe: true })}
	>
		<span class="figure">
			{#if trend && year !== undefined}
				{#if measured}
					<span class={['trend-space', `trend-space--${trendSize}`]}></span>
				{:else}
					<IndicatorDashboardTrend size={trendSize} {trend} {year} />
				{/if}
			{/if}
			<span class="number">{text}</span>
		</span>
		{#if unit}
			<span class="unit">
				<span class="unit-head">{unitWords[0]}</span>{#if unitWords.length > 1}<span
						class="unit-rest"
						{@attach !measured && measureUnit}
					>
						{` ${unitWords.slice(1).join(' ')}`}
					</span>{/if}
			</span>
		{/if}
	</span>
{/snippet}

<!-- The line of the number once more, unseen, with the longest number -->
{#snippet measurement(line: Snippet<[string, boolean]>)}
	<div aria-hidden="true" class="measure" inert {@attach fitNumber}>
		{@render line(longest, true)}
	</div>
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

{#snippet smallLine(text: string, measured = false)}
	{#if value}
		{#if years.length > 1}
			<select
				aria-label={$_('indicator_dashboard.year')}
				bind:value={() => year, (y) => (chosen = y)}
				class="year-select"
				disabled={measured}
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
		<div class="bar">
			{#if hasBar(value) && !measured}
				<YearValueBar scale={scales[value.kind]} type="bullet" {value} />
			{/if}
		</div>
		{@render number_(text, measured)}
	{/if}
{/snippet}

{#snippet mediumLine(text: string, measured = false)}
	{#if value}
		<div class="stat-row">
			{@render number_(text, measured)}
			<div class="captioned-bar">
				<span class="label">
					{caption}
				</span>
				{#if hasBar(value) && !measured}
					<YearValueBar scale={scales[value.kind]} type="bullet" {value} />
				{/if}
			</div>
		</div>
	{/if}
{/snippet}

{#snippet largeLine(text: string, measured = false)}
	{@render number_(text, measured)}
{/snippet}

{#if card.binary && card.booleanValue !== undefined}
	<!-- Until there is a design, a binary indicator shows like a small stat in every height. -->
	<p class="stat stat--rows-1">
		<span class="label">{$_('indicator_dashboard.actual')}</span>
		<span class="value value--s">
			<span class="number">{card.booleanValue ? $_('yes') : $_('no')}</span>
		</span>
	</p>
{:else if value === undefined}
	<p class="no-data">{$_('indicator.no_data')}</p>
{:else if height === '1/4'}
	<div bind:clientWidth={width} class="stat stat--rows-1">
		{@render smallLine(formatted)}
		{#if objective}
			<span class="is-visually-hidden">{objective}</span>
		{/if}
		{@render measurement(smallLine)}
	</div>
{:else if scene && sceneSize}
	<div bind:clientWidth={width} class={['stat stat--picture', height === '2/4' && 'stat--beside']}>
		<p class="headline">
			<span class="label">{caption}</span>
			{@render largeLine(formatted)}
		</p>
		<IndicatorDashboardPicture {scene} size={sceneSize} style={pictureStyle} value={value.value} />
		{#if sceneDefinition(scene.name).labeled}
			<span class="label scale">
				{$_(`indicator_dashboard.picture.${scene.name}`, {
					values: { step: $number(scene.steps[sceneSize]) }
				})}
			</span>
		{/if}
		{@render slider()}
		{@render measurement(largeLine)}
	</div>
{:else if height === '2/4'}
	<div bind:clientWidth={width} class="stat stat--rows-2">
		{@render mediumLine(formatted)}
		{@render slider()}
		{@render measurement(mediumLine)}
	</div>
{:else}
	<div bind:clientWidth={width} class="stat stat--rows-4">
		<p class="headline">
			<span class="label">{label}</span>
			{@render largeLine(formatted)}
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
		{@render measurement(largeLine)}
	</div>
{/if}

<style>
	.stat {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 0;
		position: relative;
	}

	/* The line of the number once more, with the longest number, across the stat */
	.measure {
		inset: 0 0 auto;
		pointer-events: none;
		position: absolute;
		visibility: hidden;
	}

	.label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.25;
		white-space: nowrap;
	}

	/* A value is never wider than its line: the arrow and the number are never cut, and neither
	   is the first word of the unit. On small sizes, the rest of the unit ends with an ellipsis
	   when it is cut; on large ones, a unit of more words takes the next line when it does not
	   fit beside the number. */
	.value {
		align-items: baseline;
		display: flex;
		gap: 0 0.25rem;
		min-width: 0;
		white-space: nowrap;
	}

	.value:focus-visible {
		border-radius: 2px;
		outline: var(--outline-size) var(--outline-style) var(--outline-color);
		outline-offset: var(--outline-offset);
	}

	.figure {
		align-items: baseline;
		display: flex;
		flex-shrink: 0;
		gap: 0.375rem;
	}

	.number {
		color: var(--color-text-strong);
		font-weight: 600;
		line-height: 1;
	}

	.unit {
		color: var(--color-text-subtle);
		display: flex;
		line-height: 1.25;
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

	/* The arrow is centered on numbers smaller than 48 px and at the top of the digits of larger
	   ones. */
	.figure > :global(.trend),
	.trend-space {
		align-self: center;
		flex-shrink: 0;
	}

	.trend-space--sm {
		height: 1rem;
		width: 1rem;
	}

	.trend-space--md {
		height: 1.5rem;
		width: 1.5rem;
	}

	/* The sizes of the number and its unit, a unit of more words smaller from l on */
	.value--xs .number {
		font-size: 1rem;
	}

	.value--xs .unit {
		font-size: 0.75rem;
	}

	.value--s .number {
		font-size: 1.25rem;
	}

	.value--s .unit {
		font-size: 0.875rem;
	}

	.value--m {
		column-gap: 0.5rem;
	}

	.value--m .number {
		font-size: 1.875rem;
	}

	.value--m .unit {
		font-size: 1.125rem;
	}

	.value--l,
	.value--xl,
	.value--xxl {
		column-gap: 0.75rem;
	}

	.value--m .figure,
	.value--l .figure,
	.value--xl .figure,
	.value--xxl .figure {
		gap: 0.5rem;
	}

	.value--l .figure > :global(.trend),
	.value--l .trend-space {
		align-self: flex-start;
		margin-top: 0.25rem;
	}

	.value--xl .figure > :global(.trend),
	.value--xl .trend-space {
		align-self: flex-start;
		margin-top: 0.5rem;
	}

	.value--xxl .figure > :global(.trend),
	.value--xxl .trend-space {
		align-self: flex-start;
		margin-top: 0.625rem;
	}

	.value--l .number {
		font-size: 3rem;
	}

	.value--l .unit {
		font-size: 1.5rem;
	}

	.value--xl .number {
		font-size: 4.5rem;
	}

	.value--xl .unit {
		font-size: 2.25rem;
	}

	.value--xxl .number {
		font-size: 6rem;
	}

	.value--xxl .unit {
		font-size: 3rem;
	}

	/* A unit of more words takes at most two lines below the number. */
	.value--words:is(.value--l, .value--xl, .value--xxl) {
		flex-wrap: wrap;
	}

	.value--words:is(.value--l, .value--xl, .value--xxl) .unit {
		display: -webkit-box;
		line-clamp: 2;
		overflow: hidden;
		white-space: normal;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.value--words:is(.value--l, .value--xl, .value--xxl) .unit-rest {
		white-space: normal;
	}

	.value--words.value--l .unit {
		font-size: 1.25rem;
	}

	.value--words:is(.value--xl, .value--xxl) .unit {
		font-size: 1.5rem;
	}

	/* Small: the year, what the value is, the bar and the value in one line. The bar gives way to
	   the value and hides once it is too narrow to read. */
	.stat--rows-1,
	.stat--rows-1 > .measure {
		align-items: center;
		display: flex;
		flex-direction: row;
		gap: 0.5rem;
	}

	.stat--rows-1 {
		flex: none;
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

	/* Medium: the value at the top and the slider at the bottom. On narrow cards the value is
	   above the bar, without the caption, which only screen readers get; on wider ones the value
	   is beside the caption and the bar. */
	.stat--rows-2 {
		justify-content: space-between;
	}

	.stat-row {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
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

	/* Large: the value at the top, the tall bar on the slider at the bottom */
	.headline {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
	}

	.stat--rows-4 .captioned-bar {
		justify-content: flex-end;
		min-height: 0;
		overflow: hidden;
	}

	/* Picture: the value above the scene and the slider below it, or both beside the scene on
	   medium and on wide cards. What a unit of the scene stands for is part of the picture. */
	.stat--picture {
		display: grid;
		gap: 0.25rem 1rem;
		grid-template:
			'headline' auto
			'picture' minmax(0, 1fr)
			'scale' auto
			'slider' auto / minmax(0, 1fr);
	}

	.stat--picture > .headline {
		grid-area: headline;
	}

	.stat--picture > :global(.picture) {
		grid-area: picture;
	}

	.stat--picture > .scale {
		grid-area: scale;
	}

	.stat--picture > :global(.year-slider) {
		grid-area: slider;
	}

	.stat--picture .label {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.stat--beside {
		grid-template:
			'headline picture' auto
			'scale picture' minmax(0, 1fr)
			'slider picture' auto / minmax(0, 1fr) minmax(0, 1fr);
		row-gap: 0;
	}

	/* Beside the picture, the line is short: the rest of a unit goes below the number. */
	.stat--beside > .headline {
		gap: 0;
	}

	.stat--beside .value--words {
		flex-wrap: wrap;
	}

	.stat--beside .value--words .unit {
		font-size: 0.75rem;
	}

	@container (min-width: 40rem) {
		.stat--picture {
			grid-template:
				'headline picture' auto
				'scale picture' minmax(0, 1fr)
				'slider picture' auto / minmax(0, 2fr) minmax(0, 3fr);
		}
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
