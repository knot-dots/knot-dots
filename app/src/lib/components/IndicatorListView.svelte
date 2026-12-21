<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ChartMixedIcon from '~icons/flowbite/chart-mixed-outline';
	import TableIcon from '~icons/flowbite/table-row-outline';
	import IndicatorDashboardListItem from '$lib/components/IndicatorDashboardListItem.svelte';
	import IndicatorDashboardTable from '$lib/components/IndicatorDashboardTable.svelte';
	import IndicatorListMenu from '$lib/components/IndicatorListMenu.svelte';
	import YearSlider from '$lib/components/YearSlider.svelte';
	import { cardData, defaultYear, relatedTo, shownSeries } from '$lib/indicatorDashboardCard';
	import {
		combinedCardData,
		distinctTitles,
		listValueOf,
		listYears
	} from '$lib/indicatorDashboardList';
	import { firstPlanningYear } from '$lib/indicatorDashboardTable';
	import {
		type AnyPayload,
		type BinaryIndicatorPayload,
		type Container,
		indicatorDashboardViews,
		type IndicatorListPayload,
		type IndicatorPayload
	} from '$lib/models';

	type Settings = Pick<IndicatorListPayload, 'series' | 'showLead'>;

	interface Props {
		container: Container<IndicatorListPayload>;
		editable: boolean;
		// The indicators of the list the user may read, in the order of the list
		indicators: Array<Container<BinaryIndicatorPayload> | Container<IndicatorPayload>>;
		onchange: (patch: Partial<Settings>, event: Event) => void;
		// Opens the choice of the indicators of the list.
		onindicators: () => void;
		// The data of the indicators, among other containers related to the list
		relatedContainers: Container<AnyPayload>[];
	}

	let { container, editable, indicators, onchange, onindicators, relatedContainers }: Props =
		$props();

	const entries = $derived(
		indicators.map((indicator) => ({
			card: cardData(indicator, relatedTo(indicator.guid, relatedContainers)),
			indicator
		}))
	);

	const cards = $derived(entries.map(({ card }) => card));

	const combined = $derived(combinedCardData(cards));

	// The series apply to all indicators of the list.
	const shown = $derived(shownSeries(container.payload.series, combined));

	const years = $derived(listYears(cards, shown));

	const planningFrom = $derived(firstPlanningYear(cards, shown));

	const currentYear = new Date().getFullYear();

	// Each viewer chooses the view and the year for themselves; neither is saved.
	let view = $state<'stat' | 'table'>(indicatorDashboardViews.enum.stat);

	let chosen = $state<number>();

	const year = $derived(
		chosen !== undefined && years.includes(chosen)
			? chosen
			: defaultYear(years, combined, currentYear)
	);

	// Titles that begin alike show only what sets them apart.
	const titles = $derived(distinctTitles(indicators.map(({ payload }) => payload.title)));

	const values = $derived(
		entries.map(({ card, indicator }, index) => ({
			card,
			indicator,
			shows: listValueOf(card, year, shown),
			title: titles[index]
		}))
	);

	const showLead = $derived(container.payload.showLead);

	const lead = $derived(showLead ? values[0] : undefined);

	const rows = $derived(showLead ? values.slice(1) : values);

	const id = $props.id();
</script>

<!-- What the list shows of its indicators, as a tile without head or as a table of all years -->
<div class="indicator-list-view">
	<div class="header">
		<div aria-label={$_('indicator_dashboard.view')} class="segmented-button" role="radiogroup">
			<label class="button">
				<ChartMixedIcon aria-hidden="true" />
				{$_('indicator_dashboard.view.stat')}
				<input
					bind:group={view}
					class="is-visually-hidden"
					name="{id}-view"
					type="radio"
					value={indicatorDashboardViews.enum.stat}
				/>
			</label>
			<label class="button">
				<TableIcon aria-hidden="true" />
				{$_('indicator_dashboard.view.table')}
				<input
					bind:group={view}
					class="is-visually-hidden"
					name="{id}-view"
					type="radio"
					value={indicatorDashboardViews.enum.table}
				/>
			</label>
		</div>

		{#if editable}
			<IndicatorListMenu
				card={combined}
				count={container.payload.item.length}
				{onchange}
				{onindicators}
				settings={{ series: container.payload.series, showLead }}
			/>
		{/if}
	</div>

	{#if view === indicatorDashboardViews.enum.table}
		<IndicatorDashboardTable
			entries={values}
			highlighted={years.includes(currentYear) ? currentYear : undefined}
			{planningFrom}
			scroll
			series={shown}
			{showLead}
			{years}
		/>
	{:else}
		{#if lead}
			<IndicatorDashboardListItem {...lead} type="lead" {year} />
		{/if}

		<ul class="rows">
			{#each rows as row (row.indicator.guid)}
				<li>
					<IndicatorDashboardListItem {...row} type="row" {year} />
				</li>
			{/each}
		</ul>

		{#if years.length > 1 && year !== undefined}
			<div class="slider-row">
				<YearSlider
					bind:value={() => year, (y) => (chosen = y)}
					label={$_('indicator_dashboard.year')}
					{years}
				/>
			</div>
		{/if}
	{/if}
</div>

<style>
	.indicator-list-view {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.header {
		align-items: center;
		display: flex;
		gap: 0.5rem;
		justify-content: space-between;
		margin-bottom: 0.5rem;
	}

	.header :global(.dropdown-button) {
		--dropdown-button-border-radius: 4px;
		--dropdown-button-padding: 0.25rem;
	}

	/* As the toggle of chart and table of an indicator */
	.segmented-button .button {
		border-color: var(--color-blue-gray-200);
	}

	.segmented-button * {
		color: var(--color-blue-gray-800);
		font-size: 0.875rem;
		font-style: normal;
		font-weight: 500;
		line-height: 125%;
	}

	.segmented-button > .button:has(input:checked) {
		background-color: var(--color-blue-gray-800);
		border-color: var(--color-blue-gray-800);
		color: var(--color-white);
	}

	.segmented-button > .button:has(input:focus-visible) {
		outline: 2px solid var(--focus-color);
		outline-offset: 2px;
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.slider-row {
		align-items: flex-end;
		display: flex;
		height: 2.5rem;
		padding-inline: 0.5rem 1rem;
	}

	.slider-row > :global(*) {
		flex: 1;
	}
</style>
