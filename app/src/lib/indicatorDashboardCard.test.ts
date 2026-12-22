import { describe, expect, test } from 'vitest';
import {
	barScales,
	type CardData,
	cardData,
	chartData,
	comparesWith,
	comparisonLines,
	defaultYear,
	hasBar,
	hasSeries,
	isLastSeries,
	numberFormat,
	numberSizeOf,
	pictureSeries,
	selectableYears,
	shownSeries,
	shownView,
	trendOf,
	yearsOf,
	yearValue
} from '$lib/indicatorDashboardCard';
import {
	type ActualDataPayload,
	type AnyPayload,
	type BinaryIndicatorPayload,
	type Container,
	type OrganizationalUnitPayload,
	payloadTypes,
	status
} from '$lib/models';

function container(guid: string, payload: object, relation: object[] = []) {
	return { guid, payload, relation } as Container<AnyPayload>;
}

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

function range(from: number, to: number) {
	return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const onlyActual = card({ actual: range(2018, 2024).map((year) => [year, year - 1980]) });

// Actual values up to 2024, objectives from 2024 and effects from 2025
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

const ALL = ['actual', 'objective', 'effects'] as const;

describe('series of a card', () => {
	test('an indicator with only actual values shows them, whatever series are chosen', () => {
		expect(hasSeries('objective', onlyActual)).toBe(false);
		expect(hasSeries('effects', onlyActual)).toBe(false);
		expect(shownSeries(['objective', 'effects'], onlyActual)).toEqual(['actual']);
	});

	test('series without data are left out of those chosen', () => {
		const withoutEffects = card({ actual: [[2024, 44]], objectives: [[2024, 50]] });
		expect(shownSeries(['actual', 'effects'], withoutEffects)).toEqual(['actual']);
		expect(shownSeries([...ALL], withoutEffects)).toEqual(['actual', 'objective']);
	});

	test('an indicator with objectives and effects shows the series chosen, in their order', () => {
		expect(shownSeries(['effects', 'actual'], all)).toEqual(['actual', 'effects']);
		expect(shownSeries(['objective'], all)).toEqual(['objective']);
	});

	test('an indicator without actual values has no actual values to show', () => {
		const planned = card({
			effects: [{ status: status.enum['status.in_planning'], value: 3, year: 2027 }],
			objectives: [[2027, 5]]
		});
		expect(hasSeries('actual', planned)).toBe(false);
		expect(shownSeries(['actual'], planned)).toEqual(['objective', 'effects']);
		expect(hasSeries('actual', onlyActual)).toBe(true);
	});

	test('effects in the years of actual values only show together with these', () => {
		const pastEffects = card({
			actual: range(2020, 2024).map((year): [number, number] => [year, 50]),
			effects: [2022, 2023].map((year) => ({
				status: status.enum['status.done'],
				value: 4,
				year
			}))
		});
		expect(hasSeries('effects', pastEffects)).toBe(true);
		expect(hasSeries('effects', pastEffects, ['effects'])).toBe(false);
		expect(shownSeries(['objective', 'effects'], pastEffects)).toEqual(['actual', 'effects']);
		expect(shownSeries(['actual', 'effects'], pastEffects)).toEqual(['actual', 'effects']);
		expect(isLastSeries('actual', ['actual', 'effects'], pastEffects)).toBe(true);
		expect(isLastSeries('effects', ['actual', 'effects'], all)).toBe(false);
		expect(isLastSeries('objective', ['objective'], all)).toBe(true);
	});

	test('a binary indicator shows yes or no from its actual data, as a stat', () => {
		const indicator = container('binary', {
			title: 'Binary',
			type: payloadTypes.enum.binary_indicator
		}) as Container<BinaryIndicatorPayload>;
		const actualData = container('actual', {
			booleanValue: true,
			indicator: 'binary',
			title: 'Actual',
			type: payloadTypes.enum.actual_data,
			values: []
		});

		const binary = cardData(indicator, [actualData]);
		expect(binary).toMatchObject({ binary: true, booleanValue: true });
		expect(shownView('chart', binary)).toBe('stat');
		expect(cardData(indicator, []).booleanValue).toBeUndefined();
	});

	test('values from a single year show as a stat', () => {
		expect(shownView('chart', card({ actual: [[2024, 1250]] }))).toBe('stat');
		expect(shownView('chart', onlyActual)).toBe('chart');
	});

	test('a card of one indicator shows a table as a chart', () => {
		expect(shownView('table', onlyActual)).toBe('chart');
	});

	test('a picture needs a scene, but not several years', () => {
		const scene = {
			name: 'steuereinnahmen-pro-einwohner-in',
			steps: { large: 250, medium: 250 }
		} as const;
		expect(shownView('picture', onlyActual)).toBe('stat');
		expect(shownView('picture', { ...onlyActual, scene })).toBe('picture');
		expect(shownView('picture', { ...card({ actual: [[2024, 1250]] }), scene })).toBe('picture');
	});

	test('a picture shows actual values and objectives, but no effects', () => {
		expect(pictureSeries([...ALL], all)).toEqual(['actual', 'objective']);
		expect(pictureSeries(['effects'], all)).toEqual(['actual', 'objective']);
		expect(pictureSeries(['actual'], all)).toEqual(['actual']);
	});
});

describe('years of the stat', () => {
	test('the actual values let choose the years with an actual value', () => {
		expect(selectableYears(['actual'], all)).toEqual(range(2018, 2024));
	});

	test('all series let choose every year and start at the last actual value', () => {
		const years = selectableYears([...ALL], all);
		expect(years).toEqual(range(2018, 2030));
		expect(defaultYear(years, all, 2026)).toBe(2024);
	});

	test('actual values and objective let choose the years of either', () => {
		const years = selectableYears(['actual', 'objective'], all);
		expect(years).toEqual(range(2018, 2030));
		expect(defaultYear(years, all, 2026)).toBe(2024);
	});

	test('the objective and the effects let choose the years without an actual value and start after the last', () => {
		const years = selectableYears(['objective', 'effects'], all);
		expect(years).toEqual(range(2025, 2030));
		expect(defaultYear(years, all, 2026)).toBe(2025);
	});

	test('the effects alone let choose the years without an actual value that have effects', () => {
		const sparse = card({
			actual: [[2024, 40]],
			effects: [
				{ status: status.enum['status.done'], value: 2, year: 2024 },
				{ status: status.enum['status.in_planning'], value: 3, year: 2027 }
			],
			objectives: [
				[2026, 30],
				[2027, 25]
			]
		});
		expect(selectableYears(['effects'], sparse)).toEqual([2027]);
		expect(selectableYears(['objective'], sparse)).toEqual([2026, 2027]);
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
		expect(yearValue(all, 2024)).toEqual({ kind: 'actual', objective: 50, value: 44 });
	});

	test('a year without an actual value sums the effects by status, rejected ones counting 0', () => {
		expect(yearValue(all, 2026)).toEqual({
			kind: 'effects',
			objective: 20,
			segments: [
				{ status: status.enum['status.done'], value: 8 },
				{ status: status.enum['status.in_implementation'], value: 3.5 },
				{ status: status.enum['status.in_planning'], value: 3 },
				{ status: status.enum['status.idea'], value: 1.5 }
			],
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

	test('a year of an indicator without objectives has no objective', () => {
		expect(yearValue(onlyActual, 2024)).toEqual({
			kind: 'actual',
			objective: undefined,
			value: 44
		});
	});

	test('without the objective an actual value has none and shows no bar', () => {
		const value = yearValue(all, 2024, ['actual']);
		expect(value).toEqual({ kind: 'actual', objective: undefined, value: 44 });
		expect(value && hasBar(value)).toBe(false);
		expect(hasBar({ kind: 'actual', objective: 50, value: 44 })).toBe(true);
	});

	test('actual values and objective show the objective alone in the years ahead', () => {
		expect(yearValue(all, 2027, ['actual', 'objective'])).toEqual({ kind: 'objective', value: 20 });
		expect(hasBar({ kind: 'objective', value: 20 })).toBe(false);
	});

	test('actual values and effects show the effects without objective in the years ahead', () => {
		expect(yearValue(all, 2024, ['actual', 'effects'])).toMatchObject({
			kind: 'actual',
			value: 44
		});
		expect(yearValue(all, 2027, ['actual', 'effects'])).toMatchObject({
			kind: 'effects',
			objective: undefined,
			value: 16
		});
	});

	test('without the actual values the effects of years with an actual value do not show', () => {
		expect(yearValue(all, 2024, ['effects'])).toBeUndefined();
		expect(yearValue(all, 2024, ['objective', 'effects'])).toBeUndefined();
	});
});

describe('trend of an actual value', () => {
	test('shows a change of less than one percent as none', () => {
		const small = card({
			actual: [
				[2023, 99.5],
				[2024, 100]
			]
		});
		expect(trendOf(small, 2024)).toEqual({ comparedTo: 2023, direction: 'flat' });
	});

	test('compares with the last year with a value before a gap', () => {
		const gap = card({
			actual: [
				[2022, 90],
				[2024, 100]
			]
		});
		expect(trendOf(gap, 2024)).toEqual({ comparedTo: 2022, direction: 'up' });
	});

	test('shows a fall', () => {
		expect(trendOf(all, 2024)).toEqual({ comparedTo: 2023, direction: 'up' });
		const falling = card({
			actual: [
				[2023, 50],
				[2024, 40]
			]
		});
		expect(trendOf(falling, 2024)?.direction).toBe('down');
	});

	test('has none in the first year or without a value', () => {
		expect(trendOf(all, 2018)).toBeUndefined();
		expect(trendOf(all, 2027)).toBeUndefined();
	});
});

describe('scale of the bar', () => {
	test('is shared by the years with an actual value, the largest of which fills the bar', () => {
		const pkw = card({
			actual: [
				[2014, 480],
				[2019, 515],
				[2024, 544]
			]
		});
		const { actual } = barScales(pkw, [2014, 2019, 2024]);
		expect(actual).toBe(544);
		expect(480 / actual).toBeCloseTo(0.88, 2);
	});

	test('reaches a little beyond the largest objective of the years', () => {
		const pv = card({
			actual: [
				[2023, 38],
				[2024, 44]
			],
			objectives: [[2024, 50]]
		});
		const { actual } = barScales(pv, [2023, 2024]);
		expect(actual).toBeCloseTo(56);
		expect(50 / actual).toBeCloseTo(0.89, 2);
	});

	test('leaves out the objectives for the actual values, so the largest value fills the bar', () => {
		const pv = card({
			actual: [[2024, 44]],
			objectives: [[2024, 50]]
		});
		expect(barScales(pv, [2024], ['actual']).actual).toBe(44);
	});

	test('follows a value beyond the objective, which then fills the bar', () => {
		const pv = card({
			actual: [[2024, 60]],
			objectives: [[2024, 50]]
		});
		expect(barScales(pv, [2024]).actual).toBe(60);
	});

	test('is a scale of its own for the years with effects, whose values are changes', () => {
		const co2 = card({
			actual: [[2024, 430]],
			effects: [
				{ status: status.enum['status.done'], value: -12, year: 2025 },
				{ status: status.enum['status.in_planning'], value: -8, year: 2026 },
				{ status: status.enum['status.done'], value: -12, year: 2026 }
			],
			objectives: [
				[2025, -20],
				[2026, -30]
			]
		});
		const scales = barScales(co2, [2024, 2025, 2026]);
		expect(scales.actual).toBe(430);
		expect(scales.effects).toBeCloseTo(33.6);
	});

	test('takes rising and falling effects of a year by their amounts together', () => {
		const mixed = card({
			effects: [
				{ status: status.enum['status.in_planning'], value: 10, year: 2026 },
				{ status: status.enum['status.in_implementation'], value: -8, year: 2026 }
			],
			objectives: [[2026, 3]]
		});
		expect(barScales(mixed, [2026]).effects).toBe(18);
	});

	test('covers only the years given, such as those a choice of data lets choose', () => {
		const pkw = card({
			actual: [
				[2014, 480],
				[2024, 544]
			]
		});
		expect(barScales(pkw, [2014]).actual).toBe(480);
	});
});

describe('chart of a card', () => {
	test('the actual values show neither effects nor the objective line', () => {
		const chart = chartData(['actual'], all);
		expect(chart.actual).toEqual(all.actual);
		expect(chart.order).toEqual(['trend']);
		expect(chart.objective).toEqual([]);
		expect(chart.years).toEqual(range(2018, 2024));
	});

	test('actual values and objective show the actual values with their area and the objective line', () => {
		const chart = chartData(['actual', 'objective'], all);
		expect(chart.start).toBeUndefined();
		expect(chart.actual).toEqual(all.actual);
		expect(chart.order).toEqual(['trend']);
		expect(chart.areas).toEqual(
			all.actual.map(([year, value]) => ({ status: 'trend', value, year }))
		);
		expect(chart.objective).toEqual(all.objectiveLine);
		expect(chart.years).toEqual(range(2018, 2030));
		expect(Math.min(...chart.values)).toBe(0);
	});

	test('objective and effects show the effects of the years without actual value and the objective line from its start', () => {
		const chart = chartData(['objective', 'effects'], all);
		expect(chart.actual).toEqual([]);
		expect(chart.order).toEqual([
			'status.done',
			'status.in_implementation',
			'status.in_planning',
			'status.idea'
		]);
		expect(chart.areas.filter(({ status }) => status === 'status.done')).toEqual(
			range(2025, 2030).map((year) => ({ status: 'status.done', value: 8, year }))
		);
		expect(chart.objective).toEqual(all.objectiveLine);
		expect(chart.start).toEqual([2024, 50]);
		expect(chart.years).toEqual(range(2024, 2030));
		expect(Math.max(...chart.values)).toBe(50);
	});

	test('the objective alone shows its line with the starting point', () => {
		const chart = chartData(['objective'], all);
		expect(chart.actual).toEqual([]);
		expect(chart.areas).toEqual([]);
		expect(chart.start).toEqual([2024, 50]);
	});

	test('actual values and effects show no objective line', () => {
		const chart = chartData(['actual', 'effects'], all);
		expect(chart.objective).toEqual([]);
		expect(chart.order[0]).toBe('trend');
		expect(chart.areas.some(({ status }) => status === 'status.done')).toBe(true);
	});

	test('the effects alone start from 0 in the years without an actual value', () => {
		const chart = chartData(['effects'], all);
		expect(chart.actual).toEqual([]);
		expect(chart.order).not.toContain('trend');
		expect(chart.years).toEqual(range(2025, 2030));
		expect(Math.min(...chart.values)).toBe(0);
	});

	test('all series stack the effects on the actual values, each status in every year of the effects', () => {
		const chart = chartData([...ALL], all);
		expect(chart.order).toEqual([
			'trend',
			'status.done',
			'status.in_implementation',
			'status.in_planning',
			'status.idea'
		]);
		const idea = chart.areas.filter(({ status }) => status === 'status.idea');
		expect(idea.map(({ year }) => year)).toEqual(range(2024, 2030));
		expect(idea[0].value).toBe(0);
		expect(
			chart.areas.find(({ status, year }) => status === 'status.done' && year === 2024)?.value
		).toBe(6);
		expect(Math.max(...chart.values)).toBe(50);
	});

	test('a year between effects is filled with 0', () => {
		const gap = card({
			effects: [
				{ status: status.enum['status.done'], value: 2, year: 2025 },
				{ status: status.enum['status.done'], value: 4, year: 2027 }
			]
		});
		expect(chartData([...ALL], gap).areas).toEqual([
			{ status: 'status.done', value: 2, year: 2025 },
			{ status: 'status.done', value: 0, year: 2026 },
			{ status: 'status.done', value: 4, year: 2027 }
		]);
	});

	test('falling effects stack as amounts on what is left of the actual value', () => {
		const falling = card({
			actual: [[2024, 400]],
			effects: [
				{ status: status.enum['status.in_operation'], value: -20, year: 2024 },
				{ status: status.enum['status.idea'], value: -10, year: 2024 }
			]
		});
		const chart = chartData([...ALL], falling);
		expect(chart.order).toEqual(['trend', 'status.idea', 'status.done']);
		expect(chart.areas).toEqual([
			{ status: 'trend', value: 370, year: 2024 },
			{ status: 'status.idea', value: 10, year: 2024 },
			{ status: 'status.done', value: 20, year: 2024 }
		]);
	});
});

describe('comparison', () => {
	test('only a large chart of an indicator with nothing but actual values compares', () => {
		const actualOnly = card({ actual: [[2023, 1]] });
		expect(comparesWith(actualOnly, '4/4')).toBe(true);
		expect(comparesWith(actualOnly, '2/4')).toBe(false);
		expect(comparesWith(card({ actual: [[2023, 1]], objectives: [[2024, 2]] }), '4/4')).toBe(false);
		expect(comparesWith(card({}), '4/4')).toBe(false);
	});

	test('a large chart of the actual values alone compares as well', () => {
		expect(comparesWith(all, '4/4', ['actual'])).toBe(true);
		expect(comparesWith(all, '4/4', ['actual', 'objective'])).toBe(false);
		expect(comparesWith(all, '2/4', ['actual'])).toBe(false);
	});

	test('draws a line for each other municipality chosen, in the order chosen, states dashed', () => {
		const municipality = (guid: string, name: string, administrativeType: string[] = []) =>
			({ guid, payload: { administrativeType, name } }) as Container<OrganizationalUnitPayload>;
		const actualData = (unit: string, values: Array<[number, number]>) =>
			container(`actual-${unit}`, {
				indicator: 'indicator',
				type: payloadTypes.enum.actual_data,
				values
			}) as Container<ActualDataPayload>;
		const data = [
			{
				...actualData('a', [
					[2024, 3],
					[2023, 2]
				]),
				organizational_unit: 'a'
			},
			{ ...actualData('state', [[2023, 5]]), organizational_unit: 'state' },
			{ ...actualData('own', [[2023, 7]]), organizational_unit: 'own' }
		];

		expect(
			comparisonLines(
				'indicator',
				data,
				[
					municipality('state', 'State', ['administrative_type.federal_state']),
					municipality('a', 'A'),
					municipality('empty', 'Without data'),
					municipality('own', 'Own unit')
				],
				{ a: '--indicator-color-compare-1-base', state: '--indicator-color-compare-2-base' },
				'own'
			)
		).toEqual([
			{
				color: 'var(--indicator-color-compare-2-base)',
				dashed: true,
				name: 'State',
				values: [[2023, 5]]
			},
			{
				color: 'var(--indicator-color-compare-1-base)',
				dashed: false,
				name: 'A',
				values: [
					[2023, 2],
					[2024, 3]
				]
			}
		]);
	});
});

describe('format of a value', () => {
	// German abbreviations follow a non-breaking space.
	test.each([
		[2150.3, 'de', '2.150,3'],
		[999_999, 'de', '999.999'],
		[1_000_000, 'de', '1\u00a0Mio.'],
		[4_819_800, 'de', '4,82\u00a0Mio.'],
		[1_342_987_650, 'de', '1,34\u00a0Mrd.'],
		[-63_000_000, 'de', '-63\u00a0Mio.'],
		[482_000, 'en', '482,000'],
		[4_819_800, 'en', '4.82M'],
		[1_342_987_650, 'en', '1.34B']
	])('writes %d in %s as %s', (value, locale, text) => {
		expect(new Intl.NumberFormat(locale, numberFormat(value)).format(value)).toBe(text);
	});
});

describe('size of the number', () => {
	test.each([
		[1, false, 's'],
		[2, false, 'm'],
		[3, false, 'l'],
		[4, false, 'xl'],
		[6, false, 'xl'],
		[3, true, 'l'],
		[4, true, 'xxl'],
		[8, true, 'xxl']
	] as const)('on %d rows across the whole width (%s) is %s', (rows, full, size) => {
		expect(numberSizeOf(rows, full)).toBe(size);
	});
});
