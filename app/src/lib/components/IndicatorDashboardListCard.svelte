<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import IndicatorDashboardListItem from '$lib/components/IndicatorDashboardListItem.svelte';
	import IndicatorDashboardTable from '$lib/components/IndicatorDashboardTable.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import YearSlider from '$lib/components/YearSlider.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { type CardData, defaultYear, shownSeries } from '$lib/indicatorDashboardCard';
	import {
		combinedCardData,
		distinctTitles,
		fittingRows,
		headSpanOf,
		listLayoutOf,
		listValueOf,
		listYears,
		tileCapacityOf
	} from '$lib/indicatorDashboardList';
	import {
		firstPlanningYear,
		tableCapacityOf,
		tableYearCountOf,
		tableYearsAheadOf,
		visibleYears
	} from '$lib/indicatorDashboardTable';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardSeries,
		indicatorDashboardViews,
		type IndicatorListPayload,
		type IndicatorPayload
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { backgroundColors } from '$lib/theme/models';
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
	const leadType = $derived(headSpanOf(columnSpan) >= 3 ? 'lead-large' : 'lead');

	const combined = $derived(combinedCardData(entries.map(({ card }) => card)));

	// The series apply to all indicators of the card.
	const shown = $derived(shownSeries(series, combined));

	// One year for all indicators, among the years any of them has values for
	const years = $derived(
		listYears(
			entries.map(({ card }) => card),
			shown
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

	// Without a choice, the year of the last actual value
	const year = $derived(
		chosen !== undefined && years.includes(chosen)
			? chosen
			: defaultYear(years, combined, new Date().getFullYear())
	);

	// Titles that begin alike show only what sets them apart.
	const titles = $derived(distinctTitles(entries.map(({ indicator }) => indicator.payload.title)));

	const values = $derived(
		entries.map(({ card, indicator }, index) => ({
			card,
			indicator,
			shows: listValueOf(card, year, shown),
			title: titles[index]
		}))
	);

	const lead = $derived(showLead ? values[0] : undefined);

	const { more, shown: rows } = $derived(
		table
			? fittingRows(values, tableCapacityOf(rowSpan))
			: fittingRows(showLead ? values.slice(1) : values, tileCapacityOf(rowSpan, columnSpan))
	);

	// The table shows as many years as fit, the next ones after the year chosen among them.
	const tableYears = $derived(
		year === undefined
			? []
			: visibleYears(years, year, tableYearCountOf(columnSpan), tableYearsAheadOf(columnSpan))
	);

	// The hero image of the list, or else the pictogram of its first indicator
	const visual = $derived(container.payload.heroImage ?? entries[0]?.indicator.payload.icon);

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
</script>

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

			<!-- The head of a table shows the image of the list small, and not on two columns. The rows
			     have pictograms of their own. -->
			{#if table && container.payload.heroImage && columnSpan > 2}
				<img
					alt=""
					class="hero"
					draggable="false"
					src={transformFileURL(container.payload.heroImage)}
				/>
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
			<IndicatorDashboardListItem {...lead} type={leadType} {year} />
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
						<IndicatorDashboardListItem {...row} type="row" {year} />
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

	/* The head of the table goes on with the surface of the head of the card. */
	.list-card--compact {
		gap: 0;
	}

	.list-card--compact .head {
		border-radius: var(--card-border-radius) var(--card-border-radius) 0 0;
		flex-shrink: 0;
	}

	.list-card--compact .body {
		gap: 0;
		padding: 0 0 0.5rem;
	}

	.top {
		align-items: flex-start;
		display: flex;
		padding: 0.5rem 0.5rem 0;
	}

	.title-row {
		align-items: stretch;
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

	.head:not(:has(.visual)) > :global(.lead) {
		margin-top: auto;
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

	.more {
		align-items: center;
		border-radius: 0.5rem;
		color: var(--color-text-accent-default, var(--color-primary-700));
		display: flex;
		font-size: 0.875rem;
		font-weight: 500;
		height: var(--list-row-height);
		padding: 0.25rem 0.5rem;
		text-decoration: none;
	}

	.list-card--compact .more {
		padding-inline: 1rem;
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
		padding-inline: 1rem;
	}

	.slider-row > :global(*) {
		flex: 1;
	}

	.more:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	@media (hover: hover) {
		.title-row:hover,
		.more:hover {
			background-color: var(--color-background-accent-hover);
		}
	}
</style>
