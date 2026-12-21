<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _, number } from 'svelte-i18n';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import IndicatorDashboardTable from '$lib/components/IndicatorDashboardTable.svelte';
	import IndicatorDashboardTrend from '$lib/components/IndicatorDashboardTrend.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import YearSlider from '$lib/components/YearSlider.svelte';
	import YearValueBar from '$lib/components/YearValueBar.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import {
		barScales,
		type CardData,
		defaultYear,
		hasBar,
		numberFormat,
		selectableYears,
		shownSeries,
		trendOf,
		yearValue
	} from '$lib/indicatorDashboardCard';
	import {
		combinedCardData,
		distinctTitles,
		fittingRows,
		headSpanOf,
		listLayoutOf,
		tileCapacityOf
	} from '$lib/indicatorDashboardList';
	import {
		firstPlanningYear,
		initialYear,
		tableCapacityOf,
		tableYearCountOf,
		visibleYears
	} from '$lib/indicatorDashboardTable';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardSeries,
		indicatorDashboardViews,
		type IndicatorListPayload,
		type IndicatorPayload,
		isIndicatorContainer,
		payloadTypes
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { backgroundColors, payloadTypeIcons } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	type Indicator = Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;

	interface Props {
		// The columns and rows of the grid the card takes
		columnSpan: number;
		container: Container<IndicatorListPayload>;
		// The indicators of the list the user may read, in the order of the list, with what each
		// shows
		entries: Array<{ card: CardData; indicator: Indicator }>;
		rowSpan: number;
		series: IndicatorDashboardSeries[];
		// In the head, beside the title, outside of the area that opens the list
		settings?: Snippet;
		showLead: boolean;
		// A tile or a table
		view: 'stat' | 'table';
	}

	let { columnSpan, container, entries, rowSpan, series, settings, showLead, view }: Props =
		$props();

	const overlayLoader = getOverlayLoaderContext();

	const overlayContext = hasOverlayContext();

	const table = $derived(view === indicatorDashboardViews.enum.table);

	// A table has a compact head across the whole card.
	const layout = $derived(table ? 'compact' : listLayoutOf(columnSpan));

	// The lead indicator shows larger in a head of three columns.
	const leadSize = $derived(headSpanOf(columnSpan) >= 3 ? 'xl' : 'm');

	const combined = $derived(combinedCardData(entries.map(({ card }) => card)));

	// The series apply to all indicators of the card.
	const shown = $derived(shownSeries(series, combined));

	// One year for all indicators, among the years any of them has values for
	const years = $derived(
		[...new Set(entries.flatMap(({ card }) => selectableYears(shown, card)))].toSorted(
			(a, b) => a - b
		)
	);

	// The year chosen on the card applies to this view only and is not saved.
	let chosen = $state<number>();

	const planningFrom = $derived(
		firstPlanningYear(
			entries.map(({ card }) => card),
			shown
		)
	);

	// A tile starts with the year of the last actual value, a table with the current year, so that
	// it shows actual values and planning.
	const year = $derived(
		chosen !== undefined && years.includes(chosen)
			? chosen
			: table
				? initialYear(years, planningFrom, new Date().getFullYear(), tableYearCountOf(columnSpan))
				: defaultYear(years, combined, new Date().getFullYear())
	);

	// Titles that begin alike show only what sets them apart.
	const titles = $derived(distinctTitles(entries.map(({ indicator }) => indicator.payload.title)));

	const values = $derived(
		entries.map(({ card, indicator }, index) => {
			const value = year === undefined ? undefined : yearValue(card, year, shown);
			return {
				card,
				indicator,
				scale: value && year !== undefined ? barScales(card, [year], shown)[value.kind] : 0,
				title: titles[index],
				trend: value?.kind === 'actual' && year !== undefined ? trendOf(card, year) : undefined,
				unit: isIndicatorContainer(indicator) ? $_(indicator.payload.unit) : '',
				value
			};
		})
	);

	const lead = $derived(showLead ? values[0] : undefined);

	const { more, shown: rows } = $derived(
		table
			? fittingRows(values, tableCapacityOf(rowSpan))
			: fittingRows(showLead ? values.slice(1) : values, tileCapacityOf(rowSpan, columnSpan))
	);

	// The table shows as many years as fit, the year chosen last.
	const tableYears = $derived(
		year === undefined ? [] : visibleYears(years, year, tableYearCountOf(columnSpan))
	);

	// The hero image of the list, or else the pictogram of its first indicator
	const visual = $derived(container.payload.heroImage ?? entries[0]?.indicator.payload.icon);

	const format = (value: number) => $number(value, numberFormat(value));

	function caption({ unit, value }: (typeof values)[number]) {
		if (!value) {
			return $_('indicator_dashboard.no_value', { values: { year: String(year) } });
		}
		const label = $_(`indicator_dashboard.${value.kind}_value`, {
			values: { year: String(year) }
		});
		return value.kind === 'objective' || value.objective === undefined
			? label
			: $_('indicator_dashboard.caption', {
					values: {
						label,
						objective: $_('indicator_dashboard.objective', {
							values: { value: `${format(value.objective)} ${unit}`.trim() }
						})
					}
				});
	}

	let link = $state<HTMLAnchorElement>();

	// The whole title row opens the list, as the title row of a card opens its indicator.
	function openFromTitleRow(event: MouseEvent) {
		if (!link || link.contains(event.target as Node) || window.getSelection()?.toString()) {
			return;
		}
		link.click();
	}

	function updateOverlayHistory() {
		if (!overlayContext) {
			overlayLoader.history = [];
		}
	}

	const color = $derived(
		container.payload.color ? backgroundColors.get(container.payload.color) : undefined
	);

	const TypeIcon = $derived(payloadTypeIcons.get(payloadTypes.enum.indicator));
</script>

{#snippet number_(entry: (typeof values)[number], size: 'm' | 'row' | 'xl')}
	{#if entry.card.binary}
		<span class="figure">
			<span class="number">
				{entry.card.booleanValue === undefined
					? '–'
					: entry.card.booleanValue
						? $_('yes')
						: $_('no')}
			</span>
		</span>
	{:else if entry.value && year !== undefined}
		<span class="figure">
			{#if entry.trend}
				<IndicatorDashboardTrend size={size === 'row' ? 'sm' : 'md'} trend={entry.trend} {year} />
			{:else if entry.value.kind === 'objective' && size === 'row'}
				<span class="objective-label">{$_('indicator_dashboard.series.objective')}</span>
			{/if}
			<span class="number">{format(entry.value.value)}</span>
		</span>
		{#if entry.unit}
			<span class="unit">{entry.unit}</span>
		{/if}
	{:else}
		<span class="figure"><span class="number">–</span></span>
	{/if}
{/snippet}

<article
	class={[
		'list-card',
		`list-card--${layout}`,
		`content-${color ?? 'white'}`,
		overlayLoader.target?.route.id === '/[guid=uuid]/[contentGuid=uuid]' &&
			overlayLoader.target.guid === container.guid &&
			'is-active'
	]}
>
	<div class="head">
		<div class="top">
			<!-- The link takes the keyboard; the rest of the row only widens the target for pointers. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<header class="title-row" onclick={openFromTitleRow}>
				<h3>
					{#if container.payload.icon}
						<img
							alt=""
							class="title-icon"
							draggable="false"
							src={transformFileURL(container.payload.icon)}
						/>
					{/if}
					<a
						bind:this={link}
						class="title"
						draggable="false"
						href={overlayURL(page.data, container.guid)}
						onclick={updateOverlayHistory}
						title={container.payload.title}
					>
						{container.payload.title}
					</a>
				</h3>
				{#if container.payload.description}
					<div class="description">
						<Summary {container} />
					</div>
				{/if}
			</header>

			<!-- The compact head of a table shows the image small, and not on two columns. -->
			{#if table && visual && columnSpan > 2}
				<img alt="" class="hero" draggable="false" src={transformFileURL(visual)} />
			{/if}

			{#if settings}
				<div class="settings">
					{@render settings()}
				</div>
			{/if}
		</div>

		{#if !table && visual}
			<div class="visual">
				<img alt="" draggable="false" src={transformFileURL(visual)} />
			</div>
		{/if}

		{#if !table && lead}
			<a
				class={['lead', `lead--${leadSize}`]}
				draggable="false"
				href={overlayURL(page.data, lead.indicator.guid)}
				onclick={updateOverlayHistory}
			>
				<span class="lead-title" {@attach tooltip(lead.indicator.payload.title)}>
					{lead.indicator.payload.title}
				</span>
				<span class="value">{@render number_(lead, leadSize)}</span>
				{#if !lead.card.binary}
					<span class="caption">{caption(lead)}</span>
				{/if}
				{#if lead.value && hasBar(lead.value)}
					<YearValueBar scale={lead.scale} type="bullet" value={lead.value} />
				{/if}
			</a>
		{/if}
	</div>

	<div class="body">
		{#if table}
			<IndicatorDashboardTable
				entries={rows}
				highlighted={year}
				{planningFrom}
				series={shown}
				{showLead}
				years={tableYears}
			/>
			{#if more > 0}
				<a
					class="more"
					draggable="false"
					href={overlayURL(page.data, container.guid)}
					onclick={updateOverlayHistory}
				>
					{$_('indicator_dashboard.more', { values: { count: more } })}
				</a>
			{/if}
		{:else}
			<ul class="rows">
				{#each rows as row (row.indicator.guid)}
					<li>
						<a
							class="row"
							draggable="false"
							href={overlayURL(page.data, row.indicator.guid)}
							onclick={updateOverlayHistory}
						>
							{#if row.indicator.payload.icon}
								<img
									alt=""
									class="row-icon"
									draggable="false"
									src={transformFileURL(row.indicator.payload.icon)}
								/>
							{:else}
								<span class="row-icon row-icon--type"><TypeIcon aria-hidden="true" /></span>
							{/if}
							<span class="row-text">
								<span class="row-title" {@attach tooltip(row.indicator.payload.title)}>
									{row.title}
								</span>
								<span class="value">
									{@render number_(row, 'row')}
									{#if row.value && hasBar(row.value)}
										<span class="row-bar">
											<YearValueBar scale={row.scale} type="bullet" value={row.value} />
										</span>
									{/if}
								</span>
							</span>
						</a>
					</li>
				{/each}
				{#if more > 0}
					<li>
						<a
							class="more"
							draggable="false"
							href={overlayURL(page.data, container.guid)}
							onclick={updateOverlayHistory}
						>
							{$_('indicator_dashboard.more', { values: { count: more } })}
						</a>
					</li>
				{/if}
			</ul>
		{/if}

		{#if years.length > 1 && year !== undefined}
			<div class="slider-row">
				<YearSlider
					bind:value={() => year, (y) => (chosen = y)}
					label={$_('indicator_dashboard.year')}
					{years}
				/>
			</div>
		{/if}
	</div>
</article>

<style>
	/* The head and the border follow the color of the list, the rows and the slider stay on the
	   system colors. */
	.list-card {
		--list-row-height: max(53px, calc((4 * (var(--row-height, 6rem) + 1rem) - 82px) / 6));

		background-color: var(--color-surface-accent-default);
		border: 1px solid var(--color-border-accent-subtle);
		border-radius: var(--card-border-radius);
		box-shadow: var(--shadow-sm);
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		height: 100%;
		overflow: hidden;
		position: relative;
	}

	/* An open menu lies above the cards that follow. */
	.list-card:has(.settings :global([aria-expanded='true'])) {
		z-index: 1;
	}

	/* The list is open in the overlay, as in Card. */
	.list-card.is-active {
		border-color: var(--color-primary-700);
	}

	/* Head and rows take half the columns each, so the rows start on a line of the grid. */
	.list-card--side {
		column-gap: 1rem;
		display: grid;
		grid-template-columns: 1fr 1fr;
	}

	.head {
		background-color: var(--color-background-accent-muted);
		border-radius: var(--card-border-radius);
		display: flex;
		flex-direction: column;
		min-height: 0;
		min-width: 0;
	}

	/* Stacked, the head takes four rows of the grid. */
	.list-card--stacked .head {
		flex-shrink: 0;
		height: calc(4 * var(--row-height, 6rem) + 3rem - 1px);
	}

	.top {
		align-items: flex-start;
		display: flex;
		padding: 0.5rem 0.5rem 0;
	}

	.title-row {
		border-radius: 0.5rem;
		cursor: pointer;
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		min-width: 0;
		padding: 0.5rem;
	}

	.title-row:has(.title:focus-visible) {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	h3 {
		align-items: center;
		display: flex;
		font-size: 1rem;
		font-weight: 500;
		gap: 0.625rem;
		line-height: 1.5;
		margin: 0;
	}

	.title-icon {
		flex-shrink: 0;
		height: 1.5rem;
		width: 1.5rem;
	}

	.title {
		color: var(--color-text-strong);
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-decoration: none;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title:focus-visible {
		outline: none;
	}

	.description {
		color: var(--color-text-default);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.description :global(p) {
		display: -webkit-box;
		line-clamp: 2;
		margin: 0;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.list-card--compact .description :global(p) {
		line-clamp: 1;
		-webkit-line-clamp: 1;
	}

	.hero {
		flex-shrink: 0;
		height: 4rem;
		object-fit: contain;
		width: 4rem;
	}

	/* The menu button is 28 px, centered on the title line of 24 px with 8 px padding. It only
	   shows while the title row is hovered or focused, or its menu is open, and then takes room
	   from the title. */
	.settings {
		flex-shrink: 0;
		padding-top: 6px;
	}

	@media (hover: hover) {
		.top:not(:hover, :focus-within) > .settings:not(:has(:global([aria-expanded='true']))) {
			display: none;
		}
	}

	.settings :global(.dropdown-button) {
		--dropdown-button-border-radius: 4px;
		--dropdown-button-expanded-background: var(--color-background-accent-expanded);
		--dropdown-button-padding: 0.25rem;
	}

	/* The image fills the height between title and lead indicator, or the whole head without
	   the lead. */
	.visual {
		align-items: center;
		display: flex;
		flex: 1;
		justify-content: center;
		min-height: 0;
		padding: 0.5rem;
	}

	.visual img {
		height: 100%;
		max-width: 100%;
		object-fit: contain;
	}

	.head:not(:has(.visual)) .lead {
		margin-top: auto;
	}

	.lead {
		border-radius: 0.5rem;
		color: inherit;
		display: flex;
		flex-direction: column;
		padding: 0.5rem 1rem 1rem;
		text-decoration: none;
	}

	.lead-title {
		color: var(--color-text-default);
		display: -webkit-box;
		font-size: 0.875rem;
		line-clamp: 2;
		line-height: 1.5;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.lead .value {
		gap: 0.5rem;
	}

	.lead--m .number {
		font-size: 1.875rem;
		line-height: 1.25;
	}

	.lead--m .unit {
		font-size: 1.125rem;
		line-height: 1;
	}

	.lead--xl .number {
		font-size: 4.5rem;
		line-height: 1;
	}

	.lead--xl .unit {
		font-size: 1.5rem;
		line-height: 1;
	}

	/* The arrow is centered on the medium number and at the top of the digits of the large one. */
	.lead--xl .figure {
		align-items: flex-start;
	}

	.lead--xl .figure > :global(.trend) {
		margin-top: 0.5rem;
	}

	.caption {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.5;
		overflow: hidden;
		padding-block: 0.25rem 0.375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 0;
		min-width: 0;
		padding: 0.5rem;
	}

	.rows {
		display: flex;
		flex: 1;
		flex-direction: column;
		list-style: none;
		margin: 0;
		min-height: 0;
		padding: 0;
	}

	.row,
	.more {
		align-items: center;
		border-bottom: 1px solid var(--color-border-system-muted);
		border-radius: 0.5rem;
		color: inherit;
		display: flex;
		gap: 0.75rem;
		height: var(--list-row-height);
		padding: 0.25rem 0.5rem;
		text-decoration: none;
	}

	/* Rows keep their content at the top when they grow with the grid. */
	.row {
		align-items: flex-start;
	}

	.list-card--compact .more {
		height: 3.125rem;
	}

	.more {
		border-bottom: none;
		color: var(--color-text-accent-default, var(--color-primary-700));
		font-size: 0.875rem;
		font-weight: 500;
	}

	/* Centered on the two lines of title and value */
	.row-icon {
		flex-shrink: 0;
		height: 2.25rem;
		margin-top: 0.25rem;
		object-fit: contain;
		width: 2.25rem;
	}

	.row-icon--type {
		align-items: center;
		color: var(--color-icon-subtle);
		display: flex;
		justify-content: center;
	}

	.row-icon--type > :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
	}

	.row-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.row-title {
		color: var(--color-text-default);
		font-size: 0.875rem;
		line-height: 1.5;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.value {
		align-items: baseline;
		display: flex;
		gap: 0.25rem;
		min-width: 0;
		white-space: nowrap;
	}

	/* The number gives the baseline, so that the unit beside it stands on the same line. */
	.figure {
		align-items: center;
		display: flex;
		flex-shrink: 0;
		gap: 0.375rem;
	}

	.figure > .number {
		align-self: baseline;
	}

	.lead .figure {
		gap: 0.5rem;
	}

	.number {
		color: var(--color-text-strong);
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.5;
	}

	.unit {
		color: var(--color-text-subtle);
		flex: 1;
		font-size: 0.75rem;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.objective-label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.row-bar {
		align-self: center;
		flex-shrink: 0;
		margin-left: auto;
		width: 6rem;
	}

	.slider-row {
		align-items: flex-end;
		display: flex;
		flex-shrink: 0;
		height: 2.5rem;
		padding-inline: 0.5rem;
	}

	/* Below a table, which takes whole rows of the grid, the slider keeps to the bottom. */
	.list-card--compact .slider-row {
		margin-top: auto;
	}

	.slider-row > :global(*) {
		flex: 1;
	}

	.lead:focus-visible,
	.row:focus-visible,
	.more:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	@media (hover: hover) {
		.title-row:hover,
		.lead:hover,
		.row:hover,
		.more:hover {
			background-color: var(--color-background-accent-hover);
		}
	}
</style>
