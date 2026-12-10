import { describe, expect, test } from 'vitest';
import {
	barScale,
	type CardData,
	defaultYear,
	hasDataFor,
	hasOnlyActualValues,
	selectableYears,
	shownData,
	shownView,
	yearsOf,
	yearValue
} from '$lib/indicatorDashboardCard';
import { status } from '$lib/models';

function card({
	actual = [],
	effects = [],
	objectives = []
}: {
	actual?: Array<[number, number]>;
	effects?: CardData['effects'];
	objectives?: Array<[number, number]>;
}): CardData {
	return { actual, effects, objectives: new Map(objectives), objectiveLine: objectives };
}

function range(from: number, to: number) {
	return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const onlyActual = card({ actual: range(2018, 2024).map((year) => [year, year - 1980]) });

// Actual values up to 2024, a wanted development from 2024 and effects from 2025
const all = card({
	actual: range(2018, 2024).map((year) => [year, year === 2024 ? 44 : year - 1990]),
	effects: [
		{ status: status.enum['status.done'], value: 6, year: 2024 },
		...range(2025, 2030).flatMap((year) => [
			{ status: status.enum['status.done'], value: 8, year },
			{ status: status.enum['status.in_implementation'], value: 3.5, year },
			{ status: status.enum['status.in_planning'], value: 3, year },
			{ status: status.enum['status.idea'], value: 1.5, year },
			{ status: status.enum['status.rejected'], value: 0, year }
		])
	],
	objectives: [[2024, 50], ...range(2025, 2030).map((year): [number, number] => [year, 20])]
});

describe('data of a card', () => {
	test('an indicator with only actual values offers neither target planning nor implementation', () => {
		expect(hasOnlyActualValues(onlyActual)).toBe(true);
		expect(hasDataFor('target', onlyActual)).toBe(false);
		expect(hasDataFor('implementation', onlyActual)).toBe(false);
		expect(shownData('implementation', onlyActual)).toBe('all');
	});

	test('a choice whose data are gone shows all', () => {
		const withoutEffects = card({ actual: [[2024, 44]], objectives: [[2024, 50]] });
		expect(shownData('implementation', withoutEffects)).toBe('all');
		expect(shownData('target', withoutEffects)).toBe('target');
	});

	test('values from a single year show as a stat', () => {
		expect(shownView('chart', card({ actual: [[2024, 1250]] }))).toBe('stat');
		expect(shownView('chart', onlyActual)).toBe('chart');
	});

	test('an indicator with a wanted development and effects offers every choice', () => {
		expect(hasOnlyActualValues(all)).toBe(false);
		expect(shownData('target', all)).toBe('target');
		expect(shownData('implementation', all)).toBe('implementation');
	});
});

describe('years of the stat', () => {
	test('all data let choose every year and start at the last actual value', () => {
		const years = selectableYears('all', all);
		expect(years).toEqual(range(2018, 2030));
		expect(defaultYear(years, all, 2026)).toBe(2024);
	});

	test('the target planning lets choose the years with an actual value', () => {
		const years = selectableYears('target', all);
		expect(years).toEqual(range(2018, 2024));
		expect(defaultYear(years, all, 2026)).toBe(2024);
	});

	test('the implementation lets choose the years without an actual value and starts after the last', () => {
		const years = selectableYears('implementation', all);
		expect(years).toEqual(range(2025, 2030));
		expect(defaultYear(years, all, 2026)).toBe(2025);
	});

	test('without actual values the stat starts at the current year, or the closest with values', () => {
		const plans = card({ objectives: [[2028, 10]], effects: [] });
		expect(defaultYear(yearsOf(plans), plans, 2026)).toBe(2028);
		const current = card({
			objectives: [
				[2025, 5],
				[2026, 10]
			]
		});
		expect(defaultYear(yearsOf(current), current, 2026)).toBe(2026);
	});

	test('a card without data has no year', () => {
		expect(defaultYear(yearsOf(card({})), card({}), 2026)).toBeUndefined();
	});
});

describe('value of a year', () => {
	test('a year with an actual value shows it, even with effects in that year', () => {
		expect(yearValue(all, 2024)).toEqual({ kind: 'actual', target: 50, value: 44 });
	});

	test('a year without an actual value sums the effects by status, rejected ones counting 0', () => {
		expect(yearValue(all, 2026)).toEqual({
			kind: 'effects',
			segments: [
				{ status: status.enum['status.done'], value: 8 },
				{ status: status.enum['status.in_implementation'], value: 3.5 },
				{ status: status.enum['status.in_planning'], value: 3 },
				{ status: status.enum['status.idea'], value: 1.5 }
			],
			target: 20,
			value: 16
		});
	});

	test('effects of a measure in operation count as done', () => {
		const inOperation = card({
			effects: [{ status: status.enum['status.in_operation'], value: 4, year: 2026 }]
		});
		expect(yearValue(inOperation, 2026)).toMatchObject({
			segments: [{ status: status.enum['status.done'], value: 4 }],
			value: 4
		});
	});

	test('a year without a wanted development has no target', () => {
		expect(yearValue(onlyActual, 2024).target).toBeUndefined();
	});
});

describe('scale of the bar', () => {
	test('reaches a little beyond the target, which then stays at the same place', () => {
		const scale = barScale({ kind: 'actual', target: 50, value: 44 });
		expect(scale).toBeCloseTo(56);
		expect(50 / scale).toBeCloseTo(0.89, 2);
	});

	test('follows a value above the target', () => {
		const scale = barScale({ kind: 'effects', segments: [], target: 20, value: 24 });
		expect(scale).toBeCloseTo(26.88);
		expect(20 / scale).toBeCloseTo(0.74, 2);
	});

	test('takes falling values by their amount', () => {
		const scale = barScale({ kind: 'effects', segments: [], target: -30, value: -12 });
		expect(scale).toBeCloseTo(33.6);
		expect(12 / scale).toBeCloseTo(0.36, 2);
	});
});
