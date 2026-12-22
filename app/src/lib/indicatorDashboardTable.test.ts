import { describe, expect, test } from 'vitest';
import type { CardData } from '$lib/indicatorDashboardCard';
import {
	cellValues,
	columnWidthOf,
	firstPlanningYear,
	fractionDigitsOf,
	rowScaleOf,
	tableCapacityOf,
	tableCell,
	tableRowsOf,
	tableYearCountOf,
	tableYearsAheadOf,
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
		[2, 2, 1],
		[3, 3, 1],
		[4, 6, 2],
		[6, 10, 2]
	])(
		'on %i columns it shows %i years, %i of them after the year chosen',
		(columns, count, ahead) => {
			expect(tableYearCountOf(columns)).toBe(count);
			expect(tableYearsAheadOf(columns)).toBe(ahead);
		}
	);

	test('the next years show after the year chosen', () => {
		expect(visibleYears(years, 2024, 6, 2)).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
	});

	test('the last year chosen is the last one shown', () => {
		expect(visibleYears(years, 2030, 4, 2)).toEqual([2027, 2028, 2029, 2030]);
	});

	test('with too few years before the year chosen, later ones fill up', () => {
		expect(visibleYears(years, 2019, 4, 1)).toEqual([2019, 2020, 2021, 2022]);
	});

	test('with fewer years than fit, all of them show', () => {
		expect(visibleYears([2024, 2025], 2024, 4, 2)).toEqual([2024, 2025]);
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

describe('typography of a row', () => {
	test('its values share the decimals of the value that needs the most', () => {
		expect(fractionDigitsOf([505, 498], 1)).toBe(0);
		expect(fractionDigitsOf([128.4, 126], 1)).toBe(1);
		expect(fractionDigitsOf([4_800_000, 4_822_900], 1_000_000)).toBe(2);
		expect(fractionDigitsOf([], 1)).toBe(0);
	});

	test('a column is as wide as its longest value, but not below its least width', () => {
		expect(columnWidthOf(['14', '4,82'], 0.5, 1, 2)).toBe(3);
		expect(columnWidthOf(['14'], 0.5, 1, 3.5)).toBe(3.5);
		expect(columnWidthOf([], 0.5, 1, 3.5)).toBe(3.5);
	});
});

describe('height of the table on a card', () => {
	test.each([
		[1, 3],
		[3, 4],
		[6, 5],
		[11, 8],
		[20, 8]
	])('with %i rows it takes %i rows of the grid', (rows, gridRows) => {
		expect(tableRowsOf(rows)).toBe(gridRows);
	});

	test('it has room for every row it takes the grid rows for, up to eight', () => {
		for (let rows = 1; rows <= 11; rows++) {
			expect(tableCapacityOf(tableRowsOf(rows))).toBeGreaterThanOrEqual(rows);
		}
		expect(tableCapacityOf(8)).toBe(11);
	});
});
