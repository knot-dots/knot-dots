<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { type CardData, effectColors, effectStatuses } from '$lib/indicatorDashboardCard';
	import {
		cellValues,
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
		isIndicatorContainer
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';

	type Indicator = Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;

	interface Props {
		// The rows, in the order of the list, each with the title it shows
		entries: Array<{ card: CardData; indicator: Indicator; title: string }>;
		// The year the head highlights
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

	const plain = (value: number) => $number(value);

	const rows = $derived(
		entries.map(({ card, indicator, title }) => {
			const cells = years.map((year) => tableCell(card, year, series, year >= planningFrom));
			return {
				binary: card.binary,
				booleanValue: card.booleanValue,
				cells,
				indicator,
				scale: rowScaleOf(cells.flatMap(cellValues), plain),
				title,
				unit: isIndicatorContainer(indicator) ? $_(indicator.payload.unit) : ''
			};
		})
	);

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

	// Columns of the planning are wider when an objective is too long for the usual width.
	const planningColumnWidth = $derived(
		rows.some(({ cells, scale }) =>
			cells.some(
				(cell) =>
					cell?.kind === 'planning' &&
					cell.objective !== undefined &&
					format(cell.objective, scale).length > 4
			)
		)
			? '5.5rem'
			: '4.5rem'
	);

	function format(value: number, scale: RowScale, signed = false) {
		return $number(value / scale, {
			...(scale > 1 ? { maximumSignificantDigits: 3 } : undefined),
			...(signed ? { signDisplay: 'exceptZero' } : undefined)
		});
	}

	function unitOf({ scale, unit }: (typeof rows)[number]) {
		return [scale > 1 ? $_(`indicator_dashboard.scale.${scale}`) : '', unit]
			.filter(Boolean)
			.join(' ');
	}

	function withUnit(value: string, unit: string) {
		return `${value} ${unit}`.trim();
	}

	// The tooltip of a cell gives what the cell leaves out: the full value of a row in thousands or
	// millions, the objective of a year with an actual value, and the effects by status.
	function details(cell: TableCell | undefined, { scale, unit }: (typeof rows)[number]) {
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

	// The list starts with the year highlighted at the end of the view, or else with the last year
	// of actual values, so that the newest actual values show.
	const scrollToHighlighted: Attachment<HTMLElement> = (node) => {
		const highlighted = node.querySelector<HTMLElement>('.years > th.selected');
		const end = highlighted
			? highlighted.offsetLeft + highlighted.offsetWidth
			: (node.querySelector<HTMLElement>('.years > th.separator')?.offsetLeft ?? node.scrollWidth);
		node.scrollLeft = Math.max(end - node.clientWidth, 0);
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
		style:--actual-years={singleColumn ? 1 : actualYears.length}
		style:--planning-column-width={planningColumnWidth}
		style:--planning-years={planningYears.length}
	>
		<colgroup>
			<col class="title-column" />
			{#each years as year (year)}
				<col class={year < planningFrom ? 'actual-column' : 'planning-column'} />
			{:else}
				<col class="actual-column" />
			{/each}
		</colgroup>
		<thead>
			<tr class="groups">
				<td class="title"></td>
				{#if actualYears.length > 0 || singleColumn}
					<th colspan={singleColumn ? 1 : actualYears.length} scope="colgroup">
						<span class="group-label">{$_('indicator_dashboard.series.actual')}</span>
					</th>
				{/if}
				{#if planningYears.length > 0}
					<th
						class={[actualYears.length > 0 && 'separator']}
						colspan={planningYears.length}
						scope="colgroup"
					>
						<span class="group-label">{$_('indicator_dashboard.table.planning')}</span>
					</th>
				{/if}
			</tr>
			<tr class="years">
				<th class="title" scope="col">{$_('indicator')}</th>
				{#each years as year (year)}
					<th
						class={[
							year === highlighted && 'selected',
							year === planningYears[0] && actualYears.length > 0 && 'separator'
						]}
						scope="col"
					>
						{year}
					</th>
				{:else}
					<td></td>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row, i (row.indicator.guid)}
				<!-- The link takes the keyboard; the rest of the row only widens the target for pointers. -->
				<tr class={[showLead && i === 0 && 'lead']} onclick={openFromRow}>
					<th class="title" scope="row">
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
					</th>
					<!-- A binary indicator says yes or no, whatever the year. -->
					{#if row.binary}
						<td class="binary" colspan={singleColumn ? 1 : years.length}>
							{row.booleanValue === undefined ? '–' : row.booleanValue ? $_('yes') : $_('no')}
						</td>
					{:else if singleColumn}
						<td><span class="empty">–</span></td>
					{:else}
						{#each row.cells as cell, k (years[k])}
							{@const text = details(cell, row)}
							<td
								class={[
									years[k] >= planningFrom && 'planning',
									years[k] === planningYears[0] && actualYears.length > 0 && 'separator'
								]}
								{@attach text ? tooltip(text, { describe: true }) : undefined}
							>
								{#if cell === undefined}
									<span class="empty">–</span>
								{:else if cell.kind === 'actual'}
									<span class="value">{format(cell.value, row.scale)}</span>
								{:else}
									{#if cell.effects}
										<span class="value">{format(cell.effects.value, row.scale, true)}</span>
										<span class="effects-bar">
											{#each cell.effects.segments as segment (segment.status)}
												<span
													style:background-color={effectColors[segment.status]}
													style:flex-grow={Math.abs(segment.value)}
												></span>
											{/each}
										</span>
									{/if}
									{#if cell.objective !== undefined}
										<span class="objective">
											{@render objectiveGlyph()}
											{$_('indicator_dashboard.objective', {
												values: { value: format(cell.objective, row.scale) }
											})}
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
	/* The head of the table follows the color of the list, the rows stay on the system colors. */
	.indicator-table {
		border-radius: 0.5rem;
		overflow: hidden;
	}

	.indicator-table--scroll {
		overflow-x: auto;
	}

	table {
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
		width: 100%;
	}

	/* The columns keep their widths, so that the titles keep to theirs. */
	.indicator-table--scroll table {
		width: calc(
			12.5rem + var(--actual-years) * 4rem + var(--planning-years) * var(--planning-column-width)
		);
	}

	.title-column {
		width: auto;
	}

	.indicator-table--scroll .title-column {
		width: 12.5rem;
	}

	.actual-column {
		width: 4rem;
	}

	.planning-column {
		width: var(--planning-column-width);
	}

	/* Values keep 8 px from the right only, so that the objectives of the planning fit. */
	th,
	td {
		font-weight: 400;
		padding: 0 0.5rem 0 0;
		text-align: right;
		white-space: nowrap;
	}

	thead th,
	thead td {
		background-color: var(--color-background-accent-subtle);
		color: var(--color-text-accent-strong);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.groups > * {
		font-weight: 500;
		height: 1.125rem;
		padding-left: 0.5rem;
		text-align: left;
	}

	/* While the years scroll by, the names of the groups stay beside the titles. */
	.indicator-table--scroll .group-label {
		display: inline-block;
		left: calc(12.5rem + 0.5rem);
		position: sticky;
	}

	.years > th {
		height: 1.625rem;
	}

	.years > th.selected {
		background-color: var(--color-background-accent-default);
		font-weight: 500;
	}

	.separator {
		border-left: 1px solid var(--color-border-default);
	}

	tbody tr {
		cursor: pointer;
	}

	tbody th,
	tbody td {
		background-color: var(--color-surface-default);
		border-bottom: 1px solid var(--color-border-system-muted);
		color: var(--color-text-default);
		font-size: 0.875rem;
		height: 3.125rem;
		line-height: 1.5;
	}

	tbody td.planning {
		background-color: var(--color-surface-container);
	}

	tbody tr.lead > * {
		background-color: var(--color-background-accent-muted);
		color: var(--color-text-strong);
		font-weight: 500;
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
		padding-left: 0.5rem;
		text-align: left;
	}

	tbody .title {
		overflow: hidden;
	}

	tbody .title > * {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.title > a {
		color: inherit;
		text-decoration: none;
	}

	.title > a:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	.unit {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		font-weight: 400;
	}

	/* The titles stay in view while the years scroll by, apart from them by a line. */
	.indicator-table--scroll .title {
		border-right: 1px solid var(--color-border-default);
		left: 0;
		position: sticky;
		z-index: 1;
	}

	td > * {
		display: block;
		margin-left: auto;
		width: fit-content;
	}

	td.planning {
		line-height: 1.25;
	}

	.empty {
		color: var(--color-text-subtle);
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
		gap: 2px;
		line-height: 1.5;
	}

	.objective-glyph {
		flex-shrink: 0;
		stroke: var(--indicator-color-objective);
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
