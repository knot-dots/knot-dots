import { describe, expect, test } from 'vitest';
import type { CardData } from '$lib/indicatorDashboardCard';
import {
	cellValues,
	closestYear,
	firstPlanningYear,
	initialYear,
	rowScaleOf,
	tableCapacityOf,
	tableCell,
	tableRowsOf,
	tableYearCountOf,
	visibleYears
} from '$lib/indicatorDashboardTable';
import { indicatorDashboardSeries, status } from '$lib/models';

function card({
	actual = [],
	effects = [],
	objectives = []
}: {
	actual?: Array<[number, number]>;
	effects?: CardData['effects'];
	objectives?: Array<[number, number]>;
}): CardData {
	return {
		actual,
		binary: false,
		effects,
		objectives: new Map(objectives),
		objectiveLine: objectives
	};
}

const all = [...indicatorDashboardSeries.options];

const years = Array.from({ length: 12 }, (_, i) => 2019 + i);

describe('years of the table on a card', () => {
	test.each([
		[2, 2],
		[3, 4],
		[4, 6],
		[6, 10]
	])('on %i columns it shows %i years', (columns, count) => {
		expect(tableYearCountOf(columns)).toBe(count);
	});

	test('the year chosen is the last one shown', () => {
		expect(visibleYears(years, 2026, 4)).toEqual([2023, 2024, 2025, 2026]);
	});

	test('with too few years before the year chosen, later ones fill up', () => {
		expect(visibleYears(years, 2020, 4)).toEqual([2019, 2020, 2021, 2022]);
	});

	test('with fewer years than fit, all of them show', () => {
		expect(visibleYears([2024, 2025], 2025, 4)).toEqual([2024, 2025]);
	});

	test('it starts with the current year when the last actual value shows with it', () => {
		expect(initialYear(years, 2025, 2026, 4)).toBe(2026);
		expect(initialYear(years, 2025, 2026, 2)).toBe(2025);
	});

	test('without actual values it starts with the current year', () => {
		expect(initialYear(years, -Infinity, 2026, 2)).toBe(2026);
	});

	test('the year closest to the current one is the earlier of two as close', () => {
		expect(closestYear(years, 2026)).toBe(2026);
		expect(closestYear([2024, 2028], 2026)).toBe(2024);
		expect(closestYear([2024, 2027], 2026)).toBe(2027);
		expect(closestYear([], 2026)).toBeUndefined();
	});
});

describe('cells of the table', () => {
	const pkw = card({
		actual: [
			[2024, 584],
			[2025, 586]
		],
		effects: [
			{ status: status.enum['status.done'], value: -1, year: 2026 },
			{ status: status.enum['status.in_planning'], value: -3, year: 2026 }
		],
		objectives: [
			[2025, 570],
			[2026, 560],
			[2027, 550]
		]
	});

	test('the planning starts after the last actual value of any indicator', () => {
		const later = card({ actual: [[2023, 1]] });
		expect(firstPlanningYear([pkw, later], all)).toBe(2026);
	});

	test('without the actual values every year shows the planning', () => {
		expect(firstPlanningYear([pkw], [indicatorDashboardSeries.enum.objective])).toBe(-Infinity);
		expect(firstPlanningYear([card({ objectives: [[2030, 1]] })], all)).toBe(-Infinity);
	});

	test('a year of actual values shows the actual value with its objective', () => {
		expect(tableCell(pkw, 2025, all, false)).toEqual({
			kind: 'actual',
			objective: 570,
			value: 586
		});
		expect(tableCell(pkw, 2023, all, false)).toBeUndefined();
	});

	test('a planning year shows the effects by status and the objective', () => {
		expect(tableCell(pkw, 2026, all, true)).toEqual({
			effects: {
				segments: [
					{ status: status.enum['status.done'], value: -1 },
					{ status: status.enum['status.in_planning'], value: -3 }
				],
				value: -4
			},
			kind: 'planning',
			objective: 560
		});
	});

	test('a planning year with an objective only shows the objective', () => {
		expect(tableCell(pkw, 2027, all, true)).toEqual({ kind: 'planning', objective: 550 });
	});

	test('series that do not show leave their values out', () => {
		expect(tableCell(pkw, 2026, [indicatorDashboardSeries.enum.objective], true)).toEqual({
			kind: 'planning',
			objective: 560
		});
		expect(tableCell(pkw, 2027, [indicatorDashboardSeries.enum.effects], true)).toBeUndefined();
	});

	test('a cell writes out its value, its effects and its objective', () => {
		expect(cellValues(tableCell(pkw, 2025, all, false))).toEqual([586]);
		expect(cellValues(tableCell(pkw, 2026, all, true))).toEqual([-4, 560]);
		expect(cellValues(undefined)).toEqual([]);
	});
});

describe('scale of a row', () => {
	const format = (value: number) => new Intl.NumberFormat('de-DE').format(value);

	test('values of six characters at most show in full', () => {
		expect(rowScaleOf([58.2, 46.7, 99_999], format)).toBe(1);
		expect(rowScaleOf([-99_999], format)).toBe(1);
	});

	test('a longer value puts all values of the row in thousands', () => {
		expect(rowScaleOf([432_000, 12], format)).toBe(1_000);
	});

	test('the largest value decides between thousands, millions and billions', () => {
		expect(rowScaleOf([4_820_000, 432_000], format)).toBe(1_000_000);
		expect(rowScaleOf([-2_500_000_000], format)).toBe(1_000_000_000);
	});
});

describe('height of the table on a card', () => {
	test.each([
		[1, 3],
		[3, 4],
		[7, 5],
		[13, 8],
		[20, 8]
	])('with %i rows it takes %i rows of the grid', (rows, gridRows) => {
		expect(tableRowsOf(rows)).toBe(gridRows);
	});

	test('it has room for every row it takes the grid rows for, up to eight', () => {
		for (let rows = 1; rows <= 13; rows++) {
			expect(tableCapacityOf(tableRowsOf(rows))).toBeGreaterThanOrEqual(rows);
		}
		expect(tableCapacityOf(8)).toBe(13);
	});
});
