import { type CardData, type Segment, yearValue } from '$lib/indicatorDashboardCard';
import { indicatorDashboardSeries, type IndicatorDashboardSeries } from '$lib/models';

// What the table of an indicator list shows, on a card of the dashboard and in the list itself

// The years the table on a card shows by the columns the card takes, so that they fit without
// scrolling: all of them, and those after the year chosen among them
export function tableYearCountOf(columnSpan: number) {
	return columnSpan >= 6 ? 10 : columnSpan >= 4 ? 6 : columnSpan >= 3 ? 3 : 2;
}

export function tableYearsAheadOf(columnSpan: number) {
	return columnSpan >= 4 ? 2 : 1;
}

// The years the table on a card shows: as many as fit, up to the given number of them after the
// year chosen. With too few years before it, later ones fill up.
export function visibleYears(years: number[], chosen: number, count: number, ahead: number) {
	const end = Math.min(
		Math.max(years.indexOf(chosen) + 1 + ahead, Math.min(count, years.length)),
		years.length
	);
	return years.slice(Math.max(end - count, 0), end);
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

// The values of a row share their number of decimals, so that they compare at a glance: as many
// as the value with the most needs, and three significant digits in thousands, millions or
// billions.
export function fractionDigitsOf(values: number[], scale: RowScale) {
	return Math.max(
		0,
		...values.map((value) => {
			const rounded = scale > 1 ? (value / scale).toPrecision(3) : value.toFixed(3);
			return String(Number(rounded)).split('.')[1]?.length ?? 0;
		})
	);
}

// The width of a column in rem for the longest of its texts: the width of a digit for each
// character, the space for all else in the cell, and a width no column goes below
export function columnWidthOf(texts: string[], digit: number, space: number, min: number) {
	return Math.max(Math.max(0, ...texts.map(({ length }) => length)) * digit + space, min);
}

// The table on a card takes the rows of the grid its rows need, eight at most. The head of the
// card, the head of the table, the year slider and what the first row is higher than the others
// take 10.625 rem, each row of the table 3.8125 rem as in a tile, each row of the grid 6 rem with
// 1 rem between them.
export const maxTableRows = 8;

const tableChrome = 10.625;

const tableRowHeight = 3.8125;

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
