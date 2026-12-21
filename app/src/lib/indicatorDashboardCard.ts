import { z } from 'zod';
import { indicatorActualData, indicatorActualDataContainers } from '$lib/indicatorActualData';
import {
	areaOrder,
	areaValues,
	effectValues,
	type EffectValue,
	isDecreasing,
	objectiveLine,
	wantedValues
} from '$lib/indicatorImpactData';
import {
	type ActualDataPayload,
	administrativeTypes,
	type AnyPayload,
	type BinaryIndicatorPayload,
	type Container,
	indicatorDashboardHeights,
	type IndicatorDashboardItem,
	indicatorDashboardSeries,
	type IndicatorDashboardSeries,
	indicatorDashboardViews,
	type IndicatorPayload,
	isBinaryIndicatorContainer,
	type OrganizationalUnitPayload,
	status,
	type Status
} from '$lib/models';

// What a card of the indicator dashboard shows, computed as in the chart of the indicator itself

export interface CardData {
	actual: Array<[number, number]>;
	// A binary indicator shows yes or no, from its actual data, rather than values.
	binary: boolean;
	booleanValue?: boolean;
	effects: EffectValue[];
	// The objective of each year, on top of the actual value of the year as in the chart
	objectives: Map<number, number>;
	// The objective line, with its starting point
	objectiveLine: Array<[number, number]>;
}

export function cardData(
	indicator: Container<BinaryIndicatorPayload | IndicatorPayload>,
	containers: Container<AnyPayload>[]
): CardData {
	if (isBinaryIndicatorContainer(indicator)) {
		return {
			actual: [],
			binary: true,
			booleanValue: indicatorActualDataContainers(indicator.guid, containers)[0]?.payload
				.booleanValue,
			effects: [],
			objectives: new Map(),
			objectiveLine: []
		};
	}
	const actual = indicatorActualData(indicator.guid, containers);
	const line = objectiveLine(wantedValues(containers), new Map(actual));
	return {
		actual,
		binary: false,
		effects: effectValues(containers),
		objectives: new Map(line.slice(1)),
		objectiveLine: line
	};
}

// What the stat and the chart show of the series of a card: everything, the actual values, the
// goal setting (actual values and the objective line) or the implementation planning (the effects
// and the objective line). Series that none of these stand for show everything.
export const indicatorDashboardData = z.enum([
	'all',
	'actual',
	'goal_setting',
	'implementation_planning'
]);

export type IndicatorDashboardData = z.infer<typeof indicatorDashboardData>;

type Data = IndicatorDashboardData;

const seriesByData: Record<Data, IndicatorDashboardSeries[]> = {
	all: [...indicatorDashboardSeries.options],
	actual: [indicatorDashboardSeries.enum.actual],
	goal_setting: [indicatorDashboardSeries.enum.actual, indicatorDashboardSeries.enum.objective],
	implementation_planning: [
		indicatorDashboardSeries.enum.objective,
		indicatorDashboardSeries.enum.effects
	]
};

export function dataOf(series: IndicatorDashboardSeries[]): Data {
	return (
		indicatorDashboardData.options.find(
			(data) =>
				seriesByData[data].length === series.length &&
				seriesByData[data].every((value) => series.includes(value))
		) ?? indicatorDashboardData.enum.all
	);
}

export function seriesOf(data: Data): IndicatorDashboardSeries[] {
	return [...seriesByData[data]];
}

// Whether the indicator has the data an option of the menu needs. The implementation planning
// shows the effects of the years without an actual value only.
export function hasDataFor(data: Data, { actual, effects, objectives }: CardData) {
	switch (data) {
		case indicatorDashboardData.enum.actual:
			return actual.length > 0;
		case indicatorDashboardData.enum.goal_setting:
			return objectives.size > 0;
		case indicatorDashboardData.enum.implementation_planning: {
			const actualYears = new Set(actual.map(([year]) => year));
			return effects.some(({ year }) => !actualYears.has(year));
		}
		default:
			return true;
	}
}

// The data the card shows: the chosen data, or all when the indicator lacks what they need
export function shownData(data: Data, card: CardData): Data {
	return hasDataFor(data, card) ? data : indicatorDashboardData.enum.all;
}

// A card with values from a single year shows them as a stat, whatever its view, and so does a
// binary indicator.
export function shownView(view: IndicatorDashboardItem['view'], card: CardData) {
	if (card.binary || yearsOf(card).length === 1) {
		return indicatorDashboardViews.enum.stat;
	}
	// The table is a view of indicator lists; a single indicator shows a chart instead.
	return view === indicatorDashboardViews.enum.table ? indicatorDashboardViews.enum.chart : view;
}

// An indicator without objectives and effects has only its actual values to show.
export function hasOnlyActualValues({ effects, objectives }: CardData) {
	return effects.length === 0 && objectives.size === 0;
}

// The years with any values, in order
export function yearsOf({ actual, effects, objectives }: CardData) {
	return [
		...new Set([
			...actual.map(([year]) => year),
			...objectives.keys(),
			...effects.map(({ year }) => year)
		])
	].toSorted((a, b) => a - b);
}

// The years the stat lets choose: all of them, those with an actual value for the actual values
// and the goal setting, and those without one for the implementation planning
export function selectableYears(data: Data, card: CardData) {
	const actualYears = new Set(card.actual.map(([year]) => year));
	return yearsOf(card).filter((year) =>
		data === indicatorDashboardData.enum.actual || data === indicatorDashboardData.enum.goal_setting
			? actualYears.has(year)
			: data === indicatorDashboardData.enum.implementation_planning
				? !actualYears.has(year)
				: true
	);
}

// The year the stat starts with: that of the last actual value, or the first selectable year
// after it when it is not selectable. Without actual values the current year, or the selectable
// year closest to it.
export function defaultYear(years: number[], { actual }: CardData, currentYear: number) {
	if (years.length === 0) {
		return undefined;
	}
	const lastActual = actual.length > 0 ? Math.max(...actual.map(([year]) => year)) : undefined;
	if (lastActual !== undefined) {
		return years.includes(lastActual)
			? lastActual
			: (years.find((year) => year > lastActual) ?? years[years.length - 1]);
	}
	return years.reduce((closest, year) =>
		Math.abs(year - currentYear) < Math.abs(closest - currentYear) ? year : closest
	);
}

// The statuses of effects in the order of their segments, from the effects achieved to the ideas
export const effectStatuses = [
	status.enum['status.done'],
	status.enum['status.in_implementation'],
	status.enum['status.in_planning'],
	status.enum['status.idea']
] as const;

export type EffectStatus = (typeof effectStatuses)[number];

export interface Segment {
	status: EffectStatus;
	value: number;
}

export type YearValue =
	| { kind: 'actual'; objective?: number; value: number }
	| { kind: 'effects'; objective?: number; segments: Segment[]; value: number };

// A measure in operation has achieved its effects like one that is done.
function segmentStatus(effectStatus: Status): EffectStatus | undefined {
	return effectStatus === status.enum['status.in_operation']
		? status.enum['status.done']
		: effectStatuses.find((s) => s === effectStatus);
}

// The value of a year: its actual value, which includes the effects achieved, or else the sum of
// the effects by status. Its objective is the value of the objective line in that year, which
// the actual values leave out.
export function yearValue(
	card: CardData,
	year: number,
	data: Data = indicatorDashboardData.enum.all
): YearValue {
	const objective =
		data === indicatorDashboardData.enum.actual ? undefined : card.objectives.get(year);
	const actual = card.actual.find(([y]) => y === year);
	if (actual) {
		return { kind: 'actual', objective, value: actual[1] };
	}
	const sums = new Map<EffectStatus, number>();
	for (const effect of card.effects.filter((effect) => effect.year === year)) {
		const segment = segmentStatus(effect.status);
		if (segment) {
			sums.set(segment, (sums.get(segment) ?? 0) + effect.value);
		}
	}
	const segments = effectStatuses
		.filter((s) => sums.get(s))
		.map((s) => ({ status: s, value: sums.get(s) ?? 0 }));
	return {
		kind: 'effects',
		objective,
		segments,
		value: segments.reduce((sum, { value }) => sum + value, 0)
	};
}

// How far the bar of a year must reach: to its value, and a little beyond its objective, so that
// the mark of the objective keeps off the end of the bar and a value above the objective shows
// beyond the mark.
// Falling values count by their amount, and so do the segments of effects, which may rise and
// fall in the same year.
function barExtent(yearValue: YearValue) {
	const length =
		yearValue.kind === 'effects'
			? yearValue.segments.reduce((sum, { value }) => sum + Math.abs(value), 0)
			: Math.abs(yearValue.value);
	return Math.max(length, Math.abs(yearValue.objective ?? 0) * 1.12);
}

// How a value of a card is written: from a million on abbreviated, as "4,82 Mio." or "4.82M", so
// that it fits the card. Smaller values are written in full, since the compact notation would
// round them, "2.150,3" to "2150" for instance.
export function numberFormat(value: number): Intl.NumberFormatOptions | undefined {
	return Math.abs(value) >= 1_000_000
		? { maximumSignificantDigits: 3, notation: 'compact' }
		: undefined;
}

// The scales of the bars for the years given. The years with an actual value share one, so that
// the bar grows and shrinks with the value from year to year; the years with effects share
// another, since their values are changes rather than totals. Without objectives, the largest
// value fills the bar.
export function barScales(
	card: CardData,
	years: number[],
	data: Data = indicatorDashboardData.enum.all
): Record<YearValue['kind'], number> {
	const scales = { actual: 0, effects: 0 };
	for (const year of years) {
		const value = yearValue(card, year, data);
		scales[value.kind] = Math.max(scales[value.kind], barExtent(value));
	}
	return scales;
}

// The areas of the chart: the actual values, on which the effects stack by status
export type AreaStatus = 'trend' | EffectStatus;

export interface ChartArea {
	status: AreaStatus;
	value: number;
	year: number;
}

export interface ChartData {
	// Drawn as a line with points over the trend area
	actual: Array<[number, number]>;
	// Every status of the effects has a value in every year from the first to the last effect, so
	// that the areas stack without gaps.
	areas: ChartArea[];
	objective: Array<[number, number]>;
	// The order the areas stack in, from the bottom
	order: AreaStatus[];
	// The values the y axis covers, with 0 under the areas
	values: number[];
	years: number[];
}

function byYear([a]: [number, number], [b]: [number, number]) {
	return a - b;
}

// What the chart of a card shows, computed as in the chart of the indicator: the actual values
// leave out effects and the objective line, the goal setting the effects, and the
// implementation planning shows only the years without an actual value.
export function chartData(data: Data, card: CardData): ChartData {
	const shown = shownData(data, card);
	const onlyActual = shown === indicatorDashboardData.enum.actual;
	const implementationPlanning = shown === indicatorDashboardData.enum.implementation_planning;
	const actualYears = new Set(card.actual.map(([year]) => year));
	const actual = implementationPlanning ? [] : card.actual.toSorted(byYear);
	const effects =
		onlyActual || shown === indicatorDashboardData.enum.goal_setting
			? []
			: card.effects.filter(({ year }) => !implementationPlanning || !actualYears.has(year));
	const objective = (
		onlyActual
			? []
			: implementationPlanning
				? [...card.objectives].filter(([year]) => !actualYears.has(year))
				: card.objectiveLine
	).toSorted(byYear);

	const sums = new Map<AreaStatus, Map<number, number>>();
	for (const area of areaValues(actual, effects)) {
		const areaStatus = area.status === 'trend' ? 'trend' : segmentStatus(area.status);
		if (areaStatus) {
			const values = sums.get(areaStatus) ?? new Map<number, number>();
			values.set(area.year, (values.get(area.year) ?? 0) + area.value);
			sums.set(areaStatus, values);
		}
	}
	const order = areaOrder(isDecreasing(effects)).filter((s): s is AreaStatus =>
		sums.has(s as AreaStatus)
	);
	const effectYears = order
		.filter((s) => s !== 'trend')
		.flatMap((s) => [...(sums.get(s)?.keys() ?? [])]);
	const first = Math.min(...effectYears);
	const last = Math.max(...effectYears);
	const areas = order.flatMap((areaStatus): ChartArea[] => {
		const values = sums.get(areaStatus) ?? new Map<number, number>();
		if (areaStatus === 'trend') {
			return [...values]
				.toSorted(byYear)
				.map(([year, value]) => ({ status: areaStatus, value, year }));
		}
		return Array.from({ length: last - first + 1 }, (_, i) => ({
			status: areaStatus,
			value: values.get(first + i) ?? 0,
			year: first + i
		}));
	});

	const tops = new Map<number, number>();
	for (const { value, year } of areas) {
		tops.set(year, (tops.get(year) ?? 0) + value);
	}

	return {
		actual,
		areas,
		objective,
		order,
		values: [
			...(areas.length > 0 ? [0] : []),
			...tops.values(),
			...actual.map(([, value]) => value),
			...objective.map(([, value]) => value)
		],
		years: [
			...new Set([
				...tops.keys(),
				...actual.map(([year]) => year),
				...objective.map(([year]) => year)
			])
		].toSorted((a, b) => a - b)
	};
}

// The actual values of a municipality chosen for comparison
export interface ComparisonLine {
	color: string;
	// States and the country are drawn dashed.
	dashed: boolean;
	name: string;
	values: Array<[number, number]>;
}

// Only a large line chart of nothing but actual values compares them with other municipalities:
// that of an indicator without objectives and effects, or of the actual values chosen.
export function comparesWith(
	card: CardData,
	height: IndicatorDashboardItem['height'],
	data: Data = indicatorDashboardData.enum.all
) {
	return (
		!card.binary &&
		card.actual.length > 0 &&
		(hasOnlyActualValues(card) || shownData(data, card) === indicatorDashboardData.enum.actual) &&
		height === indicatorDashboardHeights.enum['4/4']
	);
}

const dashedTypes = new Set<string>([
	administrativeTypes.enum['administrative_type.country'],
	administrativeTypes.enum['administrative_type.federal_state']
]);

// One line for each municipality chosen, in the order chosen, with the actual data of the
// indicator in that municipality merged as for the own values. The own unit is left out, since its
// values show anyway.
export function comparisonLines(
	indicator: string,
	containers: Container<ActualDataPayload>[],
	municipalities: Container<OrganizationalUnitPayload>[],
	colors: Record<string, string>,
	own?: string
): ComparisonLine[] {
	return municipalities.flatMap(({ guid, payload }) => {
		if (guid === own) {
			return [];
		}
		const values = indicatorActualData(
			indicator,
			containers.filter((c) => (c.organizational_unit ?? c.organization) === guid)
		).toSorted(([a], [b]) => a - b);
		return values.length > 0
			? [
					{
						color: `var(${colors[guid] ?? '--color-gray-600'})`,
						dashed: payload.administrativeType.some((t) => dashedTypes.has(t)),
						name: payload.name,
						values
					}
				]
			: [];
	});
}
