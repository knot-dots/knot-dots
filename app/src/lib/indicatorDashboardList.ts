import {
	barScales,
	type CardData,
	selectableYears,
	type Trend,
	trendOf,
	yearValue,
	type YearValue
} from '$lib/indicatorDashboardCard';
import {
	type IndicatorDashboardItem,
	type IndicatorDashboardSeries,
	indicatorDashboardViews
} from '$lib/models';

// A list shows as a tile or as a table. A chart, the view new cards start with, counts as a tile.
export function listViewOf(view: IndicatorDashboardItem['view']) {
	return view === indicatorDashboardViews.enum.table ? view : indicatorDashboardViews.enum.stat;
}

// How a card of an indicator list shows on the dashboard: its head above its rows on two and three
// columns, beside them from four columns on, each taking half the columns. The layout follows the
// columns the card takes, not its width in pixels.
export type ListLayout = 'side' | 'stacked';

export function listLayoutOf(columnSpan: number): ListLayout {
	return columnSpan >= 4 ? 'side' : 'stacked';
}

// The columns the head of a list takes, which decide the size of its lead indicator
export function headSpanOf(columnSpan: number) {
	return listLayoutOf(columnSpan) === 'side' ? columnSpan / 2 : columnSpan;
}

// A tile shows six rows at most beside its lead indicator.
export const maxTileRows = 6;

// The rows of the grid a tile takes for the rows it shows beside its lead indicator. Beside each
// other, head and rows take four. Stacked, the head takes four and the rows below it two more for
// up to two rows, three more for up to four and four more for up to six.
export function tileRowsOf(rows: number, columnSpan: number) {
	if (listLayoutOf(columnSpan) === 'side') {
		return 4;
	}
	return rows <= 2 ? 6 : rows <= 4 ? 7 : 8;
}

// The rows a tile has room for at the rows of the grid it takes
export function tileCapacityOf(rowSpan: number, columnSpan: number) {
	if (listLayoutOf(columnSpan) === 'side') {
		return maxTileRows;
	}
	return rowSpan >= 8 ? maxTileRows : rowSpan >= 7 ? 4 : 2;
}

// The rows a tile shows with the room it has. When not all of them fit, whole rows give way and
// the last place says how many more there are.
export function fittingRows<T>(rows: T[], capacity: number) {
	if (rows.length <= capacity) {
		return { more: 0, shown: rows };
	}
	const shown = rows.slice(0, Math.max(capacity - 1, 0));
	return { more: rows.length - shown.length, shown };
}

const titleSeparators = [' - ', ' – ', ' — ', ': '];

// When all titles begin alike up to a separator, as "Care - Outpatient" and "Care - Inpatient" do,
// each of them shows only what sets it apart.
export function distinctTitles(titles: string[]) {
	if (titles.length < 2) {
		return titles;
	}
	for (const separator of titleSeparators) {
		const end = titles[0].indexOf(separator);
		if (end <= 0) {
			continue;
		}
		const beginning = titles[0].slice(0, end + separator.length);
		if (titles.every((title) => title.startsWith(beginning) && title.length > beginning.length)) {
			return titles.map((title) => title.slice(beginning.length));
		}
	}
	return titles;
}

// The data of all indicators of a list together, for what the card of the list offers: a series
// counts as soon as one indicator has data for it.
export function combinedCardData(cards: CardData[]): CardData {
	return {
		actual: cards.flatMap(({ actual }) => actual),
		binary: cards.length > 0 && cards.every(({ binary }) => binary),
		effects: cards.flatMap(({ effects }) => effects),
		objectives: new Map(cards.flatMap(({ objectives }) => [...objectives])),
		objectiveLine: []
	};
}

// The years a list lets choose: those any of its indicators has values for among the series shown
export function listYears(cards: CardData[], series: IndicatorDashboardSeries[]) {
	return [...new Set(cards.flatMap((card) => selectableYears(series, card)))].toSorted(
		(a, b) => a - b
	);
}

export interface ListValue {
	// The bar of each row reaches up to a little beyond its own objective.
	scale: number;
	trend?: Trend;
	value?: YearValue;
}

// What an indicator of a list shows in a year: its value with a bar of its own and, for an actual
// value, the way it went since the year before
export function listValueOf(
	card: CardData,
	year: number | undefined,
	series: IndicatorDashboardSeries[]
): ListValue {
	const value = year === undefined ? undefined : yearValue(card, year, series);
	return {
		scale: value && year !== undefined ? barScales(card, [year], series)[value.kind] : 0,
		trend: value?.kind === 'actual' && year !== undefined ? trendOf(card, year) : undefined,
		value
	};
}
