import { describe, expect, test } from 'vitest';
import type { CardData } from '$lib/indicatorDashboardCard';
import {
	combinedCardData,
	distinctTitles,
	fittingRows,
	headSpanOf,
	listLayoutOf,
	listValueOf,
	listViewOf,
	listYears,
	tileCapacityOf,
	tileRowsOf
} from '$lib/indicatorDashboardList';

describe('layout of a list card', () => {
	test.each([
		[2, 'stacked', 2],
		[3, 'stacked', 3],
		[4, 'side', 2],
		[6, 'side', 3]
	] as const)('on %i columns the head is %s and %i columns wide', (columns, layout, head) => {
		expect(listLayoutOf(columns)).toBe(layout);
		expect(headSpanOf(columns)).toBe(head);
	});
});

test('a list shows as a table, or else as a tile', () => {
	expect(listViewOf('table')).toBe('table');
	expect(listViewOf('stat')).toBe('stat');
	expect(listViewOf('chart')).toBe('stat');
});

describe('height of a tile', () => {
	test.each([
		[0, 6],
		[2, 6],
		[3, 7],
		[4, 7],
		[5, 8],
		[6, 8],
		[9, 8]
	])('stacked with %i rows beside the lead it takes %i rows of the grid', (rows, gridRows) => {
		expect(tileRowsOf(rows, 2)).toBe(gridRows);
		expect(tileRowsOf(rows, 3)).toBe(gridRows);
	});

	test('beside each other, head and rows take four rows of the grid', () => {
		expect(tileRowsOf(2, 4)).toBe(4);
		expect(tileRowsOf(9, 6)).toBe(4);
	});

	test.each([
		[6, 2],
		[7, 4],
		[8, 6],
		[10, 6]
	])('stacked on %i rows of the grid it has room for %i rows', (rowSpan, capacity) => {
		expect(tileCapacityOf(rowSpan, 2)).toBe(capacity);
	});

	test('it has room for every row it takes the grid rows for', () => {
		for (let rows = 0; rows <= 6; rows++) {
			for (const columns of [2, 3, 4, 6]) {
				expect(tileCapacityOf(tileRowsOf(rows, columns), columns)).toBeGreaterThanOrEqual(rows);
			}
		}
	});
});

describe('rows that fit', () => {
	test('all rows show when they fit', () => {
		expect(fittingRows([1, 2, 3], 4)).toEqual({ more: 0, shown: [1, 2, 3] });
		expect(fittingRows([1, 2, 3], 3)).toEqual({ more: 0, shown: [1, 2, 3] });
	});

	test('a lead with eight rows on two columns shows five rows and three more', () => {
		expect(fittingRows([1, 2, 3, 4, 5, 6, 7, 8], tileCapacityOf(tileRowsOf(8, 2), 2))).toEqual({
			more: 3,
			shown: [1, 2, 3, 4, 5]
		});
	});
});

describe('titles of a list', () => {
	test('show only what sets them apart when they begin alike', () => {
		expect(distinctTitles(['Pflegebedürftige - Ambulant', 'Pflegebedürftige - Stationär'])).toEqual(
			['Ambulant', 'Stationär']
		);
	});

	test('stay whole when one begins differently', () => {
		const titles = ['Pflegebedürftige - Ambulant', 'Pflegequote - Stationär'];
		expect(distinctTitles(titles)).toEqual(titles);
	});

	test('stay whole without a separator, alone or when one is nothing but the beginning', () => {
		expect(distinctTitles(['CO2 Verkehr', 'CO2 Industrie'])).toEqual([
			'CO2 Verkehr',
			'CO2 Industrie'
		]);
		expect(distinctTitles(['Pflege - Ambulant'])).toEqual(['Pflege - Ambulant']);
		expect(distinctTitles(['Pflege - Ambulant', 'Pflege - '])).toEqual([
			'Pflege - Ambulant',
			'Pflege - '
		]);
	});
});

test('a series of a list counts when one of its indicators has data for it', () => {
	const combined = combinedCardData([
		{
			actual: [[2023, 1]],
			binary: false,
			effects: [],
			objectives: new Map(),
			objectiveLine: []
		},
		{
			actual: [],
			binary: false,
			effects: [],
			objectives: new Map([[2030, 5]]),
			objectiveLine: []
		}
	]);
	expect(combined.actual).toEqual([[2023, 1]]);
	expect([...combined.objectives]).toEqual([[2030, 5]]);
	expect(combined.binary).toBe(false);
});

describe('values of a list', () => {
	const rising: CardData = {
		actual: [
			[2023, 10],
			[2024, 12]
		],
		binary: false,
		effects: [],
		objectives: new Map([[2026, 20]]),
		objectiveLine: []
	};
	const later: CardData = { ...rising, actual: [[2025, 3]], objectives: new Map() };

	test('a list lets choose the years any of its indicators has values for', () => {
		expect(listYears([rising, later], ['actual'])).toEqual([2023, 2024, 2025]);
		expect(listYears([rising, later], ['actual', 'objective'])).toEqual([2023, 2024, 2025, 2026]);
	});

	test('an actual value shows the way it went since the year before', () => {
		expect(listValueOf(rising, 2024, ['actual'])).toEqual({
			scale: 12,
			trend: { comparedTo: 2023, direction: 'up' },
			value: { kind: 'actual', objective: undefined, value: 12 }
		});
	});

	test('a year without a value shows nothing', () => {
		expect(listValueOf(rising, 2025, ['actual'])).toEqual({ scale: 0, value: undefined });
		expect(listValueOf(rising, undefined, ['actual'])).toEqual({ scale: 0, value: undefined });
	});
});
