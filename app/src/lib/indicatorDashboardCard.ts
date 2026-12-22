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
import { type IndicatorScene, sceneFor } from '$lib/indicatorScenes';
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
	isActualDataContainer,
	isBinaryIndicatorContainer,
	isEffectContainer,
	isIndicatorContainer,
	isObjectiveContainer,
	type OrganizationalUnitPayload,
	predicates,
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
	// The scene that shows the values as a picture; most indicators have none.
	scene?: IndicatorScene;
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
	const objectives = new Map(line.slice(1));
	return {
		actual,
		binary: false,
		effects: effectValues(containers),
		objectives,
		objectiveLine: line,
		scene: isIndicatorContainer(indicator)
			? sceneFor(indicator.payload.externalReference, [
					...actual.map(([, value]) => value),
					...objectives.values()
				])
			: undefined
	};
}

// Keeps what belongs to the given indicator: its actual data, its objectives and effects, and
// everything else, such as the goals and measures these are part of.
export function relatedTo(guid: string, containers: Container<AnyPayload>[]) {
	return containers.filter((c) => {
		if (isActualDataContainer(c)) {
			return c.payload.indicator === guid;
		}
		if (isEffectContainer(c) || isObjectiveContainer(c)) {
			return c.relation.some(
				({ object, predicate }) =>
					object === guid &&
					(predicate === predicates.enum['is-measured-by'] ||
						predicate === predicates.enum['is-objective-for'])
			);
		}
		return true;
	});
}

type Series = IndicatorDashboardSeries[];

// Whether the indicator has data for a series of the menu, shown together with the others given.
// Without the actual values, effects show in the years without an actual value only.
export function hasSeries(
	series: IndicatorDashboardSeries,
	{ actual, effects, objectives }: CardData,
	others: Series = [...indicatorDashboardSeries.options]
) {
	switch (series) {
		case indicatorDashboardSeries.enum.actual:
			return actual.length > 0;
		case indicatorDashboardSeries.enum.objective:
			return objectives.size > 0;
		case indicatorDashboardSeries.enum.effects: {
			if (others.includes(indicatorDashboardSeries.enum.actual) && actual.length > 0) {
				return effects.length > 0;
			}
			const actualYears = new Set(actual.map(([year]) => year));
			return effects.some(({ year }) => !actualYears.has(year));
		}
	}
}

// The series chosen that the indicator has data for, in the order of the menu
function seriesWithData(series: Series, card: CardData): Series {
	return indicatorDashboardSeries.options.filter(
		(s) => series.includes(s) && hasSeries(s, card, series)
	);
}

// The series a card shows: those chosen that the indicator has data for. When none of them is
// left, it shows all it has data for. The choice saved stays as it is.
export function shownSeries(series: Series, card: CardData): Series {
	const shown = seriesWithData(series, card);
	return shown.length > 0 ? shown : seriesWithData([...indicatorDashboardSeries.options], card);
}

// Whether the card would show nothing of the series chosen without the one given, which then
// stays on
export function isLastSeries(series: IndicatorDashboardSeries, shown: Series, card: CardData) {
	return (
		shown.includes(series) &&
		seriesWithData(
			shown.filter((s) => s !== series),
			card
		).length === 0
	);
}

// A card with values from a single year shows them as a stat, whatever its view, and so does a
// binary indicator. A table is for lists; a card of one indicator shows a chart instead. A picture
// needs a scene, but not several years; without a scene, the card shows the value as a stat.
export function shownView(view: IndicatorDashboardItem['view'], card: CardData) {
	if (view === indicatorDashboardViews.enum.picture) {
		return card.scene ? view : indicatorDashboardViews.enum.stat;
	}
	if (card.binary || yearsOf(card).length === 1) {
		return indicatorDashboardViews.enum.stat;
	}
	return view === indicatorDashboardViews.enum.table ? indicatorDashboardViews.enum.chart : view;
}

// The series a picture shows: a scene shows a value as a whole, the actual one or the objective,
// but not the change that effects make.
export function pictureSeries(series: Series, card: CardData): Series {
	const values = (s: Series) => s.filter((s) => s !== indicatorDashboardSeries.enum.effects);
	const shown = values(shownSeries(series, card));
	return shown.length > 0
		? shown
		: values(shownSeries([...indicatorDashboardSeries.options], card));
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

// The years the stat lets choose: those with an actual value when the actual values show, and
// those without one where another series shown has a value
export function selectableYears(series: Series, card: CardData) {
	const actualYears = new Set(card.actual.map(([year]) => year));
	const effectYears = new Set(card.effects.map(({ year }) => year));
	return yearsOf(card).filter((year) =>
		actualYears.has(year)
			? series.includes(indicatorDashboardSeries.enum.actual)
			: (series.includes(indicatorDashboardSeries.enum.objective) && card.objectives.has(year)) ||
				(series.includes(indicatorDashboardSeries.enum.effects) && effectYears.has(year))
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

// The colors of the effects by the status of their measures
export const effectColors: Record<EffectStatus, string> = {
	'status.done': 'var(--indicator-color-done)',
	'status.in_implementation': 'var(--indicator-color-in-implementation)',
	'status.in_planning': 'var(--indicator-color-in-planning)',
	'status.idea': 'var(--indicator-color-idea)'
};

export interface Segment {
	status: EffectStatus;
	value: number;
}

// The value of a year is its actual value, the sum of its effects or, without either, its
// objective.
export type YearValue =
	| { kind: 'actual'; objective?: number; value: number }
	| { kind: 'effects'; objective?: number; segments: Segment[]; value: number }
	| { kind: 'objective'; value: number };

// A measure in operation has achieved its effects like one that is done.
function segmentStatus(effectStatus: Status): EffectStatus | undefined {
	return effectStatus === status.enum['status.in_operation']
		? status.enum['status.done']
		: effectStatuses.find((s) => s === effectStatus);
}

// The value of a year among the series shown: its actual value, which includes the effects
// achieved, or else the sum of the effects by status, or else its objective. The objective of a
// year is the value of the objective line in that year, which the actual values leave out.
export function yearValue(
	card: CardData,
	year: number,
	series: Series = [...indicatorDashboardSeries.options]
): YearValue | undefined {
	const objective = series.includes(indicatorDashboardSeries.enum.objective)
		? card.objectives.get(year)
		: undefined;
	const actual = card.actual.find(([y]) => y === year);
	if (actual && series.includes(indicatorDashboardSeries.enum.actual)) {
		return { kind: 'actual', objective, value: actual[1] };
	}
	// Without the actual values, effects show in the years without an actual value only.
	const effects =
		series.includes(indicatorDashboardSeries.enum.effects) && !actual
			? card.effects.filter((effect) => effect.year === year)
			: [];
	if (effects.length > 0) {
		const sums = new Map<EffectStatus, number>();
		for (const effect of effects) {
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
	return objective === undefined || actual ? undefined : { kind: 'objective', value: objective };
}

// An actual value shows a bar towards its objective only; the effects always show their bar, and
// an objective alone none.
export function hasBar(value: YearValue): value is Exclude<YearValue, { kind: 'objective' }> {
	return value.kind === 'effects' || (value.kind === 'actual' && value.objective !== undefined);
}

// Which way the actual value of a year went since the year before: compared with the last year
// with an actual value before it. Changes below one percent count as none. The first year has
// nothing to compare with.
export interface Trend {
	comparedTo: number;
	direction: 'down' | 'flat' | 'up';
}

export function trendOf({ actual }: CardData, year: number): Trend | undefined {
	const current = actual.find(([y]) => y === year);
	const previous = actual
		.filter(([y]) => y < year)
		.reduce<[number, number] | undefined>(
			(latest, entry) => (latest === undefined || entry[0] > latest[0] ? entry : latest),
			undefined
		);
	if (!current || !previous) {
		return undefined;
	}
	const change = current[1] - previous[1];
	const relative = previous[1] === 0 ? Math.abs(change) : Math.abs(change / previous[1]);
	return {
		comparedTo: previous[0],
		direction: relative < 0.01 ? 'flat' : change > 0 ? 'up' : 'down'
	};
}

// How far the bar of a year must reach: to its value, and a little beyond its objective, so that
// the mark of the objective keeps off the end of the bar and a value above the objective shows
// beyond the mark.
// Falling values count by their amount, and so do the segments of effects, which may rise and
// fall in the same year.
function barExtent(yearValue: YearValue) {
	if (yearValue.kind === 'objective') {
		return 0;
	}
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

// The sizes of the number of a stat, from the smallest
export const numberSizes = ['xs', 's', 'm', 'l', 'xl', 'xxl'] as const;

export type NumberSize = (typeof numberSizes)[number];

// The size of the number of a stat by the rows its card takes, so that cards of the same height
// side by side show numbers of the same size: s on one row, m on two, l on three and xl from four,
// or xxl across the whole width. The smallest size is left for numbers too long for s.
export function numberSizeOf(rows: number, full: boolean): NumberSize {
	return rows >= 4 ? (full ? 'xxl' : 'xl') : rows === 3 ? 'l' : rows === 2 ? 'm' : 's';
}

// The scales of the bars for the years given. The years with an actual value share one, so that
// the bar grows and shrinks with the value from year to year; the years with effects share
// another, since their values are changes rather than totals. Without objectives, the largest
// value fills the bar.
export function barScales(
	card: CardData,
	years: number[],
	series: Series = [...indicatorDashboardSeries.options]
): Record<YearValue['kind'], number> {
	const scales = { actual: 0, effects: 0, objective: 0 };
	for (const year of years) {
		const value = yearValue(card, year, series);
		if (value) {
			scales[value.kind] = Math.max(scales[value.kind], barExtent(value));
		}
	}
	return scales;
}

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
	// The starting point of the objective line, shown as a dot when the actual values are not
	start?: [number, number];
	// The values the y axis covers, with 0 under the areas
	values: number[];
	years: number[];
}

function byYear([a]: [number, number], [b]: [number, number]) {
	return a - b;
}

// What the chart of a card shows of the series shown, computed as in the chart of the indicator.
// Without the actual values, the effects show in the years without an actual value only, from 0,
// and the objective line starts at its starting point, which shows as a dot.
export function chartData(series: Series, card: CardData): ChartData {
	const shown = shownSeries(series, card);
	const withActual = shown.includes(indicatorDashboardSeries.enum.actual);
	const actualYears = new Set(card.actual.map(([year]) => year));
	const actual = withActual ? card.actual.toSorted(byYear) : [];
	const effects = shown.includes(indicatorDashboardSeries.enum.effects)
		? card.effects.filter(({ year }) => withActual || !actualYears.has(year))
		: [];
	const objective = shown.includes(indicatorDashboardSeries.enum.objective)
		? card.objectiveLine.toSorted(byYear)
		: [];
	const start = !withActual && objective.length > 1 ? objective[0] : undefined;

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
		start,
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

// Only a large line chart of nothing but actual values compares them with other municipalities.
export function comparesWith(
	card: CardData,
	height: IndicatorDashboardItem['height'],
	series: Series = [...indicatorDashboardSeries.options]
) {
	const shown = shownSeries(series, card);
	return (
		!card.binary &&
		shown.length === 1 &&
		shown[0] === indicatorDashboardSeries.enum.actual &&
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
