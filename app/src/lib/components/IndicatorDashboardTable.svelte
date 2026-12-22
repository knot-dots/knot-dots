<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import IndicatorDashboardTrend from '$lib/components/IndicatorDashboardTrend.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import {
		type CardData,
		effectColors,
		effectStatuses,
		trendOf
	} from '$lib/indicatorDashboardCard';
	import {
		cellValues,
		columnWidthOf,
		fractionDigitsOf,
		type RowScale,
		rowScaleOf,
		type TableCell,
		tableCell
	} from '$lib/indicatorDashboardTable';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardSeries,
		type IndicatorPayload,
		isIndicatorContainer,
		payloadTypes
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { payloadTypeIcons } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	type Indicator = Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;

	interface Props {
		// The rows, in the order of the list, each with the title it shows
		entries: Array<{ card: CardData; indicator: Indicator; title: string }>;
		// The year whose values stand out
		highlighted?: number;
		// The first year of the planning; the years before it show actual values.
		planningFrom: number;
		// In the list itself, the table shows all years, scrolls sideways and keeps the titles in
		// view, starting with the year highlighted in view. A legend below names the marks.
		scroll?: boolean;
		// The series shown
		series: IndicatorDashboardSeries[];
		showLead: boolean;
		years: number[];
	}

	let {
		entries,
		highlighted,
		planningFrom,
		scroll = false,
		series,
		showLead,
		years
	}: Props = $props();

	const overlayLoader = getOverlayLoaderContext();

	const overlayContext = hasOverlayContext();

	const actualYears = $derived(years.filter((year) => year < planningFrom));

	const planningYears = $derived(years.filter((year) => year >= planningFrom));

	// Without years, as with binary indicators only, one column shows the values.
	const singleColumn = $derived(years.length === 0);

	const TypeIcon = $derived(payloadTypeIcons.get(payloadTypes.enum.indicator));

	const plain = (value: number) => $number(value);

	const rows = $derived(
		entries.map(({ card, indicator, title }) => {
			const cells = years.map((year) => tableCell(card, year, series, year >= planningFrom));
			const scale = rowScaleOf(cells.flatMap(cellValues), plain);
			const actual = cells.flatMap((cell) => (cell?.kind === 'actual' ? [cell.value] : []));
			const planning = cells.filter((cell) => cell?.kind === 'planning');
			return {
				binary: card.binary,
				booleanValue: card.booleanValue,
				cells,
				digits: {
					actual: fractionDigitsOf(actual, scale),
					effects: fractionDigitsOf(
						planning.flatMap(({ effects }) => (effects ? [effects.value] : [])),
						scale
					),
					objective: fractionDigitsOf(
						planning.flatMap(({ objective }) => (objective === undefined ? [] : [objective])),
						scale
					)
				},
				indicator,
				scale,
				title,
				trend: highlighted === undefined ? undefined : trendOf(card, highlighted),
				unit: isIndicatorContainer(indicator) ? $_(indicator.payload.unit) : ''
			};
		})
	);

	type Row = (typeof rows)[number];

	// The statuses of the effects the table shows, for the legend
	const statuses = $derived(
		effectStatuses.filter((s) =>
			rows.some(({ cells }) =>
				cells.some(
					(cell) =>
						cell?.kind === 'planning' && cell.effects?.segments.some(({ status }) => status === s)
				)
			)
		)
	);

	const showsObjectives = $derived(
		rows.some(({ cells }) => cells.some((cell) => cell?.kind === 'planning' && cell.objective))
	);

	function formatWith(value: number, scale: RowScale, digits: number, signed = false) {
		return $number(value / scale, {
			maximumFractionDigits: digits,
			minimumFractionDigits: digits,
			...(signed ? { signDisplay: 'exceptZero' } : undefined)
		});
	}

	// What a cell writes out
	function textsOf(cell: TableCell | undefined, { digits, scale }: Row) {
		if (cell === undefined) {
			return {};
		}
		if (cell.kind === 'actual') {
			return { value: formatWith(cell.value, scale, digits.actual) };
		}
		return {
			objective:
				cell.objective === undefined
					? undefined
					: formatWith(cell.objective, scale, digits.objective),
			value: cell.effects && formatWith(cell.effects.value, scale, digits.effects, true)
		};
	}

	const texts = $derived(rows.map((row) => row.cells.map((cell) => textsOf(cell, row))));

	const highlightedIndex = $derived(highlighted === undefined ? -1 : years.indexOf(highlighted));

	// One year of the planning leaves no room for the key of the objectives in the head, so the
	// cells name them.
	const namesObjectives = $derived(planningYears.length === 1);

	// The columns are as wide as their longest value needs, the rest is left to the titles.
	const widths = $derived.by(() => {
		const valuesOf = (planning: boolean) =>
			texts.flatMap((row) =>
				row.flatMap(({ value }, k) =>
					value && years[k] >= planningFrom === planning ? [value] : []
				)
			);
		const objectives = texts.flatMap((row) =>
			row.flatMap(({ objective }) => (objective ? [objective] : []))
		);
		const highlightedValues = texts.map((row) => row[highlightedIndex]?.value ?? '');
		return {
			actual: columnWidthOf(valuesOf(false), 0.55, 0.75, 3.5),
			highlighted: columnWidthOf(highlightedValues, 0.65, 2.5, 6),
			planning: Math.max(
				columnWidthOf(valuesOf(true), 0.55, 0.75, 4.25),
				columnWidthOf(objectives, 0.47, namesObjectives ? 3 : 1.875, 4.25)
			)
		};
	});

	function unitOf({ scale, unit }: Row) {
		return [scale > 1 ? $_(`indicator_dashboard.scale.${scale}`) : '', unit]
			.filter(Boolean)
			.join(' ');
	}

	function withUnit(value: string, unit: string) {
		return `${value} ${unit}`.trim();
	}

	// The tooltip of a cell gives what the cell leaves out: the full value of a row in thousands or
	// millions, the objective of a year with an actual value, and the effects by status.
	function details(cell: TableCell | undefined, { scale, unit }: Row) {
		if (cell === undefined) {
			return undefined;
		}
		const objective =
			cell.objective === undefined
				? []
				: [
						$_('indicator_dashboard.objective', {
							values: { value: withUnit(plain(cell.objective), unit) }
						})
					];
		if (cell.kind === 'actual') {
			const lines = [...(scale > 1 ? [withUnit(plain(cell.value), unit)] : []), ...objective];
			return lines.length > 0 ? lines.join('\n') : undefined;
		}
		const effects = (cell.effects?.segments ?? []).map(
			({ status, value }) =>
				`${$_(status)}: ${withUnit($number(value, { signDisplay: 'exceptZero' }), unit)}`
		);
		const lines = [...effects, ...(scale > 1 || effects.length > 0 ? objective : [])];
		return lines.length > 0 ? lines.join('\n') : undefined;
	}

	function updateOverlayHistory() {
		if (!overlayContext) {
			overlayLoader.history = [];
		}
	}

	// The whole row opens the indicator, as its title does.
	function openFromRow(event: MouseEvent) {
		const link = (event.currentTarget as HTMLElement).querySelector('a');
		if (!link || link.contains(event.target as Node) || window.getSelection()?.toString()) {
			return;
		}
		link.click();
	}

	// The list starts with the year highlighted in view, and with the next two years after it.
	const scrollToHighlighted: Attachment<HTMLElement> = (node) => {
		const heads = [...node.querySelectorAll<HTMLElement>('.years > th:not(.title)')];
		const last = heads[Math.min(highlightedIndex + 2, heads.length - 1)];
		if (highlightedIndex >= 0 && last) {
			node.scrollLeft = Math.max(last.offsetLeft + last.offsetWidth - node.clientWidth, 0);
		}
	};
</script>

{#snippet objectiveGlyph()}
	<svg aria-hidden="true" class="objective-glyph" height="2" viewBox="0 0 8 2" width="8">
		<path d="M1 1H2.5M5.5 1H7" stroke-linecap="round" stroke-width="2" />
	</svg>
{/snippet}

<!-- Unlike the legend of the chart, this one names what the marks in the cells mean. -->
{#snippet legend()}
	<ul class="legend">
		{#if actualYears.length > 0}
			<li>
				<svg aria-hidden="true" class="actual-key" height="2" viewBox="0 0 18 2" width="18">
					<path d="M1 1H17" stroke-linecap="round" stroke-width="2" />
				</svg>
				{$_('indicator_dashboard.legend.actual_values')}
			</li>
		{/if}
		{#if showsObjectives}
			<li>{@render objectiveGlyph()}{$_('indicator_dashboard.legend.objective')}</li>
		{/if}
		{#if statuses.length > 0}
			<li class="legend-label">{$_('indicator_dashboard.legend.effects')}:</li>
			{#each statuses as s (s)}
				<li>
					<span aria-hidden="true" class="swatch" style:background-color={effectColors[s]}></span>
					{$_(s)}
				</li>
			{/each}
		{/if}
	</ul>
{/snippet}

<div
	class={['indicator-table', scroll && 'indicator-table--scroll']}
	{@attach scroll && scrollToHighlighted}
>
	<table
		class={[singleColumn && 'single-column']}
		style:--actual-width="{widths.actual}rem"
		style:--highlighted-width="{widths.highlighted}rem"
		style:--planning-width="{widths.planning}rem"
	>
		<colgroup>
			<col class="title-column" />
			{#each years as year, k (year)}
				<col
					class={k === highlightedIndex
						? 'highlighted-column'
						: year < planningFrom
							? 'actual-column'
							: 'planning-column'}
				/>
			{:else}
				<col class="highlighted-column" />
			{/each}
		</colgroup>
		<thead>
			<tr class="groups">
				<td class="title"></td>
				{#if actualYears.length > 0}
					<th colspan={actualYears.length} scope="colgroup">
						<span class="group-label">{$_('indicator_dashboard.series.actual')}</span>
					</th>
				{/if}
				{#if singleColumn}
					<td></td>
				{/if}
				{#if planningYears.length > 0}
					<th colspan={planningYears.length} scope="colgroup">
						<span class="group-label">
							{$_('indicator_dashboard.table.planning')}
							{#if showsObjectives && !namesObjectives && !scroll}
								<span aria-hidden="true" class="objective-key">
									{@render objectiveGlyph()}{$_('indicator_dashboard.series.objective')}
								</span>
							{/if}
						</span>
					</th>
				{/if}
			</tr>
			<tr class="years">
				<th class="title" scope="col">
					{$_('indicator')}
				</th>
				{#each years as year, k (year)}
					<th class={[k === highlightedIndex && 'highlighted']} scope="col">{year}</th>
				{:else}
					<th scope="col">{$_('indicator_dashboard.series.actual')}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row, i (row.indicator.guid)}
				<!-- The link takes the keyboard; the rest of the row only widens the target for pointers. -->
				<tr class={[showLead && i === 0 && 'lead']} onclick={openFromRow}>
					<th class="title" scope="row">
						<div class="title-content">
							{#if row.indicator.payload.icon}
								<img
									alt=""
									class="icon"
									draggable="false"
									src={transformFileURL(row.indicator.payload.icon)}
								/>
							{:else}
								<span class="icon icon--type"><TypeIcon aria-hidden="true" /></span>
							{/if}
							<div class="title-text">
								<a
									draggable="false"
									href={overlayURL(page.data, row.indicator.guid)}
									onclick={updateOverlayHistory}
									{@attach tooltip(row.indicator.payload.title, { describe: true })}
								>
									{row.title}
								</a>
								{#if unitOf(row)}
									<span class="unit">{unitOf(row)}</span>
								{/if}
							</div>
						</div>
					</th>
					<!-- A binary indicator says yes or no, whatever the year, where the values stand out. -->
					{#if row.binary}
						{#if highlightedIndex > 0}
							<td colspan={highlightedIndex}></td>
						{/if}
						<td class="highlighted" colspan={highlightedIndex >= 0 ? 1 : Math.max(years.length, 1)}>
							<span class="value">
								{row.booleanValue === undefined ? '–' : row.booleanValue ? $_('yes') : $_('no')}
							</span>
						</td>
						{#if highlightedIndex >= 0 && highlightedIndex < years.length - 1}
							<td colspan={years.length - highlightedIndex - 1}></td>
						{/if}
					{:else if singleColumn}
						<td class="highlighted"><span class="empty">–</span></td>
					{:else}
						{#each row.cells as cell, k (years[k])}
							{@const text = details(cell, row)}
							{@const { objective, value } = texts[i][k]}
							<td
								class={[
									k === highlightedIndex && 'highlighted',
									years[k] === planningYears[0] && actualYears.length > 0 && 'separator'
								]}
								{@attach text ? tooltip(text, { describe: true }) : undefined}
							>
								{#if cell === undefined}
									<span class="empty">–</span>
								{:else if cell.kind === 'actual'}
									<span class="value">
										{#if k === highlightedIndex && row.trend}
											<IndicatorDashboardTrend size="sm" trend={row.trend} year={years[k]} />
										{/if}
										{value}
									</span>
								{:else}
									{#if cell.effects}
										<span class="value">{value}</span>
										<span class="effects-bar">
											{#each cell.effects.segments as segment (segment.status)}
												<span
													style:background-color={effectColors[segment.status]}
													style:flex-grow={Math.abs(segment.value)}
												></span>
											{/each}
										</span>
									{/if}
									{#if objective !== undefined}
										<span class="objective">
											{#if namesObjectives}
												{$_('indicator_dashboard.objective', { values: { value: objective } })}
											{:else}
												{@render objectiveGlyph()}
												<span class="is-visually-hidden">
													{$_('indicator_dashboard.series.objective')}
												</span>
												{objective}
											{/if}
										</span>
									{/if}
								{/if}
							</td>
						{/each}
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

{#if scroll}
	{@render legend()}
{/if}

<style>
	/* The head goes on with the surface of the head of the card, in the color of the list. The year
	   chosen stands out as a column from the head down to the last row. */
	.indicator-table {
		container-type: inline-size;
		overflow: hidden;
	}

	.indicator-table--scroll {
		border-radius: var(--card-border-radius);
		overflow-x: auto;
	}

	table {
		--title-width: auto;

		border-collapse: separate;
		border-spacing: 0;
		font-variant-numeric: tabular-nums;
		table-layout: fixed;
		width: 100%;
	}

	/* The columns keep their widths and the table grows with them. */
	.indicator-table--scroll table {
		--title-width: 15rem;

		min-width: 100%;
		width: max-content;
	}

	.title-column {
		width: var(--title-width);
	}

	.actual-column {
		width: var(--actual-width);
	}

	.planning-column {
		width: var(--planning-width);
	}

	.highlighted-column {
		width: var(--highlighted-width);
	}

	th,
	td {
		font-weight: 400;
		padding: 0 0.75rem 0 0;
		text-align: right;
		white-space: nowrap;
	}

	tr > :last-child {
		padding-right: 1rem;
	}

	thead th,
	thead td {
		background-color: var(--color-background-accent-muted);
		border-bottom: none;
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		height: 1.25rem;
		line-height: 1.25rem;
	}

	.years > * {
		border-bottom: 1px solid var(--color-border-accent-default);
		color: var(--color-text-default);
		font-size: 0.875rem;
		font-weight: 500;
		height: 1.9375rem;
	}

	/* No title of a card gives this head room above. */
	.indicator-table--scroll .groups > * {
		height: 2rem;
		vertical-align: bottom;
	}

	/* While the years scroll by, the names of the groups stay in view. */
	.indicator-table--scroll .group-label {
		display: inline-block;
		left: calc(var(--title-width) + 0.75rem);
		position: sticky;
		right: 1rem;
	}

	.objective-key {
		margin-left: 0.25rem;
	}

	thead .highlighted {
		color: var(--color-text-strong);
		font-weight: 600;
		isolation: isolate;
		position: relative;
	}

	/* A surface of its own, as rounding the cell would cut off the color of the head too */
	thead .highlighted::before {
		background-color: var(--color-background-accent-active);
		border-radius: 0.375rem 0.375rem 0 0;
		content: '';
		inset: 0;
		position: absolute;
		z-index: -1;
	}

	tbody tr {
		cursor: pointer;
	}

	tbody th,
	tbody td {
		background-color: var(--color-surface-default);
		border-bottom: 1px solid var(--color-border-system-muted);
		color: var(--color-text-subtle);
		font-size: 0.875rem;
		height: var(--list-row-height, 3.8125rem);
		line-height: 1.5;
	}

	.separator {
		border-left: 1px solid var(--color-border-system-muted);
	}

	tbody .highlighted {
		color: var(--color-text-strong);
		font-size: 1rem;
		font-weight: 600;
	}

	table:not(.single-column) tbody .highlighted {
		background-color: var(--color-background-accent-muted);
	}

	/* The column of the year sets the planning apart already. */
	.highlighted + .separator {
		border-left-color: transparent;
	}

	/* The hover tints the background rather than replacing it, so that the titles stay opaque. */
	@media (hover: hover) {
		tbody tr:hover > * {
			background-image: linear-gradient(
				var(--color-background-system-hover),
				var(--color-background-system-hover)
			);
		}
	}

	.title {
		padding-left: 1rem;
		text-align: left;
	}

	.title-content {
		align-items: center;
		display: flex;
		gap: 0.75rem;
	}

	.icon {
		flex-shrink: 0;
		height: 2.25rem;
		object-fit: contain;
		width: 2.25rem;
	}

	.icon--type {
		align-items: center;
		color: var(--color-icon-subtle);
		display: flex;
		justify-content: center;
	}

	.icon--type > :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
	}

	.title-text {
		min-width: 0;
	}

	.title-text > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.title-text > a {
		color: var(--color-text-default);
		text-decoration: none;
	}

	.lead .title-text > a {
		color: var(--color-text-strong);
		font-weight: 600;
	}

	.title-text > a:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	.unit {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
	}

	/* The titles stay in view while the years scroll by, apart from them by a line. */
	.indicator-table--scroll .title {
		border-right: 1px solid var(--color-border-system-muted);
		left: 0;
		position: sticky;
		z-index: 1;
	}

	td > * {
		display: block;
		margin-left: auto;
		width: fit-content;
	}

	.value {
		align-items: center;
		display: flex;
		gap: 0.375rem;
	}

	.effects-bar + .objective,
	.value:has(+ .effects-bar) {
		line-height: 1.25;
	}

	.effects-bar {
		border-radius: 2px;
		display: flex;
		height: 3px;
		margin-block: 2px;
		overflow: hidden;
		width: 2rem;
	}

	.objective {
		align-items: center;
		color: var(--color-text-subtle);
		display: flex;
		font-size: 0.75rem;
		font-weight: 400;
		gap: 0.25rem;
		line-height: 1.5;
	}

	.objective-glyph {
		display: inline-block;
		flex-shrink: 0;
		margin-right: 0.25rem;
		stroke: var(--indicator-color-objective);
		vertical-align: middle;
	}

	.objective > .objective-glyph {
		margin-right: 0;
	}

	/* Narrow cards leave the room of the pictograms to the titles. */
	@container (max-width: 24rem) {
		.indicator-table--scroll table {
			--title-width: 10rem;
		}

		.icon {
			display: none;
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
		padding: 0.75rem 0 0;
	}

	.legend li {
		align-items: center;
		display: flex;
		gap: 0.375rem;
		padding-block: 2px;
		white-space: nowrap;
	}

	.legend .legend-label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		margin-right: -0.375rem;
	}

	.actual-key {
		flex-shrink: 0;
		stroke: var(--indicator-color-own-base);
	}

	.swatch {
		border-radius: 3px;
		flex-shrink: 0;
		height: 0.75rem;
		width: 0.75rem;
	}
</style>
