import { type CardData, type Segment, yearValue } from '$lib/indicatorDashboardCard';
import { indicatorDashboardSeries, type IndicatorDashboardSeries } from '$lib/models';

// What the table of an indicator list shows, on a card of the dashboard and in the list itself

// The years the table on a card shows by the columns the card takes, so that they fit without
// scrolling
export function tableYearCountOf(columnSpan: number) {
	return columnSpan >= 6 ? 10 : columnSpan >= 4 ? 6 : columnSpan >= 3 ? 4 : 2;
}

// The years the table on a card shows: as many as fit, the year chosen last. With too few years
// before it, later ones fill up.
export function visibleYears(years: number[], last: number, count: number) {
	const end = Math.min(
		Math.max(years.indexOf(last) + 1, Math.min(count, years.length)),
		years.length
	);
	return years.slice(Math.max(end - count, 0), end);
}

// The year closest to the current one, the earlier of two as close
export function closestYear(years: number[], currentYear: number) {
	return years.reduce<number | undefined>(
		(closest, year) =>
			closest === undefined || Math.abs(year - currentYear) < Math.abs(closest - currentYear)
				? year
				: closest,
		undefined
	);
}

// The year the table on a card ends with at first: the current year, or an earlier one when the
// last actual value would not show with it, so that the table shows the last actual value and
// the planning after it.
export function initialYear(
	years: number[],
	planningFrom: number,
	currentYear: number,
	count: number
) {
	const closest = closestYear(years, currentYear);
	const lastActual = years.findLastIndex((year) => year < planningFrom);
	if (closest === undefined || lastActual < 0) {
		return closest;
	}
	return years[Math.min(years.indexOf(closest), lastActual + count - 1)];
}

// The planning starts after the last actual value of any indicator of the table. Without the
// actual values, all years show the planning.
export function firstPlanningYear(cards: CardData[], series: IndicatorDashboardSeries[]) {
	const years = series.includes(indicatorDashboardSeries.enum.actual)
		? cards.flatMap(({ actual }) => actual.map(([year]) => year))
		: [];
	return years.length > 0 ? Math.max(...years) + 1 : -Infinity;
}

export type TableCell =
	| { kind: 'actual'; objective?: number; value: number }
	| {
			kind: 'planning';
			effects?: { segments: Segment[]; value: number };
			objective?: number;
	  };

// A cell of a year with actual values shows the actual value, its objective goes into the
// tooltip only. A cell of a planning year shows the sum of the effects with their share by
// status and the objective below, each when its series shows.
export function tableCell(
	card: CardData,
	year: number,
	series: IndicatorDashboardSeries[],
	planning: boolean
): TableCell | undefined {
	if (!planning) {
		const value = yearValue(card, year, series);
		return value?.kind === 'actual' ? value : undefined;
	}
	const value = yearValue(
		card,
		year,
		series.filter((s) => s !== indicatorDashboardSeries.enum.actual)
	);
	switch (value?.kind) {
		case 'effects':
			return {
				kind: 'planning',
				effects: { segments: value.segments, value: value.value },
				objective: value.objective
			};
		case 'objective':
			return { kind: 'planning', objective: value.value };
		default:
			return undefined;
	}
}

// The values a cell writes out
export function cellValues(cell: TableCell | undefined) {
	if (cell === undefined) {
		return [];
	}
	if (cell.kind === 'actual') {
		return [cell.value];
	}
	return [
		...(cell.effects ? [cell.effects.value] : []),
		...(cell.objective !== undefined ? [cell.objective] : [])
	];
}

export type RowScale = 1 | 1_000 | 1_000_000 | 1_000_000_000;

// A row with a value longer than six characters shows all its values in thousands, millions or
// billions, by the largest of them, so that they fit their columns and compare within the row.
export function rowScaleOf(values: number[], format: (value: number) => string): RowScale {
	if (!values.some((value) => format(Math.abs(value)).length > 6)) {
		return 1;
	}
	const largest = Math.max(...values.map(Math.abs));
	return largest >= 1_000_000_000 ? 1_000_000_000 : largest >= 1_000_000 ? 1_000_000 : 1_000;
}

// The table on a card takes the rows of the grid its rows need, eight at most. The head of the
// card, the head of the table and the year slider take 12 rem, each row of the table 3.125 rem,
// each row of the grid 6 rem with 1 rem between them.
export const maxTableRows = 8;

const tableChrome = 12;

const tableRowHeight = 3.125;

const gridRowHeight = 7;

export function tableRowsOf(rows: number) {
	return Math.min(
		Math.ceil((tableChrome + rows * tableRowHeight + 1) / gridRowHeight),
		maxTableRows
	);
}

// The rows the table on a card has room for at the rows of the grid it takes
export function tableCapacityOf(rowSpan: number) {
	return Math.max(Math.floor((rowSpan * gridRowHeight - 1 - tableChrome) / tableRowHeight), 1);
}
