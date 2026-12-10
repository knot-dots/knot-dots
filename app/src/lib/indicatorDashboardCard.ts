import { indicatorActualData } from '$lib/indicatorActualData';
import {
	effectValues,
	type EffectValue,
	objectiveLine,
	wantedValues
} from '$lib/indicatorImpactData';
import {
	type AnyPayload,
	type Container,
	indicatorDashboardData,
	type IndicatorDashboardItem,
	indicatorDashboardViews,
	status,
	type Status
} from '$lib/models';

// What a card of the indicator dashboard shows, computed as in the chart of the indicator itself

export interface CardData {
	actual: Array<[number, number]>;
	effects: EffectValue[];
	// The wanted development by year, on top of the actual value of the year as in the chart
	objectives: Map<number, number>;
	// The line of the wanted development, with its starting point
	objectiveLine: Array<[number, number]>;
}

export function cardData(indicator: string, containers: Container<AnyPayload>[]): CardData {
	const actual = indicatorActualData(indicator, containers);
	const line = objectiveLine(wantedValues(containers), new Map(actual));
	return {
		actual,
		effects: effectValues(containers),
		objectives: new Map(line.slice(1)),
		objectiveLine: line
	};
}

type Data = IndicatorDashboardItem['data'];

// Whether the indicator has the data an option of the menu needs
export function hasDataFor(data: Data, { effects, objectives }: CardData) {
	switch (data) {
		case indicatorDashboardData.enum.target:
			return objectives.size > 0;
		case indicatorDashboardData.enum.implementation:
			return effects.length > 0;
		default:
			return true;
	}
}

// The data the card shows: the chosen data, or all when the indicator lacks what they need
export function shownData(data: Data, card: CardData): Data {
	return hasDataFor(data, card) ? data : indicatorDashboardData.enum.all;
}

// A card with values from a single year shows them as a stat, whatever its view.
export function shownView(view: IndicatorDashboardItem['view'], card: CardData) {
	return yearsOf(card).length === 1 ? indicatorDashboardViews.enum.stat : view;
}

// An indicator without wanted development and effects has only its actual values to show.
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

// The years the stat lets choose: all of them, those with an actual value for the target
// planning, and those without one for the implementation
export function selectableYears(data: Data, card: CardData) {
	const actualYears = new Set(card.actual.map(([year]) => year));
	return yearsOf(card).filter((year) =>
		data === indicatorDashboardData.enum.target
			? actualYears.has(year)
			: data === indicatorDashboardData.enum.implementation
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
	| { kind: 'actual'; target?: number; value: number }
	| { kind: 'effects'; segments: Segment[]; target?: number; value: number };

// A measure in operation has achieved its effects like one that is done.
function segmentStatus(effectStatus: Status): EffectStatus | undefined {
	return effectStatus === status.enum['status.in_operation']
		? status.enum['status.done']
		: effectStatuses.find((s) => s === effectStatus);
}

// The value of a year: its actual value, which includes the effects achieved, or else the sum of
// the effects by status. The target is the wanted development of the year.
export function yearValue(card: CardData, year: number): YearValue {
	const target = card.objectives.get(year);
	const actual = card.actual.find(([y]) => y === year);
	if (actual) {
		return { kind: 'actual', target, value: actual[1] };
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
		segments,
		target,
		value: segments.reduce((sum, { value }) => sum + value, 0)
	};
}

// The bar of a year reaches a little beyond the larger of its value and its target, so that the
// target mark stays in place from year to year. Falling values count by their amount.
export function barScale({ target, value }: YearValue) {
	return Math.max(Math.abs(value), Math.abs(target ?? 0)) * 1.12;
}
