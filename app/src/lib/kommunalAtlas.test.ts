import { expect, test } from 'vitest';
import {
	areaSeriesFrom,
	type CatalogEntry,
	communeKeyCandidates,
	administrativeAreaValues,
	externalReference,
	indicatorPayloadFromCatalog,
	parseExternalReference,
	type Series,
	seriesByIndicator,
	statistics
} from '$lib/kommunalAtlas';

function series(
	spatialType: { id: string; spatialLevel: string | null },
	year: number,
	values: Array<[key: string, name: string | null, value: number | null, ags?: string]>,
	forecast = false
): Series {
	return {
		forecast,
		spatialType: { name: `Type ${spatialType.id}`, ...spatialType },
		values: values.map(([key, name, value, ags]) => ({
			area: { key, keys: { AGS: ags ?? null }, name },
			value
		})),
		year
	};
}

const boroughs = { id: 'boroughs', spatialLevel: null };
// The API's level district holds a district as a whole, or the boroughs of a
// municipality
const district = { id: 'district', spatialLevel: 'district' };
const municipality = { id: 'municipality', spatialLevel: 'municipality' };

test('a district is known by the first five digits of its regional code', () => {
	expect(
		communeKeyCandidates({
			officialMunicipalityKey: '12345000',
			officialRegionalCode: '123450000000'
		})
	).toEqual(['123450000000', '12345', '12345000']);
});

test('a municipality is known by its regional code or its municipality key', () => {
	expect(
		communeKeyCandidates({
			officialMunicipalityKey: '06632002',
			officialRegionalCode: '066320002002'
		})
	).toEqual(['066320002002', '06632002']);
	expect(communeKeyCandidates({})).toEqual([]);
});

test('an external reference names the commune and the indicator', () => {
	expect(parseExternalReference(externalReference('12345', 'am_bev_g'))).toEqual({
		communeKey: '12345',
		indicatorKey: 'am_bev_g'
	});
});

test('references to other sources are not taken for the Kommunal-Atlas', () => {
	expect(parseExternalReference(undefined)).toBeUndefined();
	expect(
		parseExternalReference('https://www.wegweiser-kommune.de/data-api/rest/indicator/get/geburten')
	).toBeUndefined();
	expect(parseExternalReference(`${externalReference('12345', 'am_bev_g')}/more`)).toBeUndefined();
});

const catalog: CatalogEntry[] = [
	{
		category: ['Bevölkerung'],
		isSet: true,
		key: 'am_bev_geschlecht',
		name: 'Bevölkerung nach Geschlecht',
		parent: null,
		unit: { name: 'absolut', symbol: null },
		years: []
	},
	{
		category: ['Bevölkerung'],
		isSet: false,
		key: 'am_bev_w',
		name: 'weiblich',
		parent: 'am_bev_geschlecht',
		unit: { name: 'absolut', symbol: null },
		years: [2024]
	},
	{
		category: ['SDG'],
		isSet: false,
		key: 'ant_wegweiser_sdg9_1',
		name: 'Existenzgründungen',
		parent: null,
		unit: { name: 'je 1.000 Einwohner', symbol: null },
		years: [2024]
	},
	{
		category: [],
		isSet: false,
		key: 'co2',
		name: 'CO2-Ausstoß',
		parent: null,
		unit: { name: 't je Einwohner', symbol: 't/Ew' },
		years: []
	},
	{
		category: [],
		isSet: false,
		key: 'quote',
		name: 'Quote',
		parent: null,
		unit: { name: 'Prozent', symbol: '%' },
		years: []
	},
	{ category: [], isSet: false, key: 'index', name: 'Index', parent: null, unit: null, years: [] }
];

test('the member of a set is titled with the name of the set', () => {
	expect(indicatorPayloadFromCatalog(catalog[1], catalog, '12345')).toEqual({
		externalReference: externalReference('12345', 'am_bev_w'),
		indicatorCategory: ['indicator_category.kommunal_atlas'],
		title: 'Bevölkerung nach Geschlecht: weiblich',
		unit: 'unit.n'
	});
	expect(indicatorPayloadFromCatalog(catalog[2], catalog, '12345').title).toBe(
		'Existenzgründungen'
	);
});

test('known units are mapped, others keep their name', () => {
	const unitOf = (entry: CatalogEntry) => indicatorPayloadFromCatalog(entry, catalog, '1').unit;
	expect(unitOf(catalog[2])).toBe('unit.per_1000');
	expect(unitOf(catalog[3])).toBe('t je Einwohner');
	expect(unitOf(catalog[4])).toBe('unit.percent');
	expect(unitOf(catalog[5])).toBe('');
});

test('a municipality has the value of the only named area of its level', () => {
	expect(
		administrativeAreaValues(
			[
				series(municipality, 2024, [
					['stadt', 'Stadt', 111, undefined],
					['kreis', null, 36165],
					['land', null, null]
				]),
				series(municipality, 2023, [['stadt', 'Stadt', 110]]),
				series(municipality, 2030, [['stadt', 'Stadt', 120]], true),
				series(boroughs, 2022, [['demo_1', 'Demo Nord-West', 5]]),
				series(district, 2022, [['bezirk_1', 'Bezirk 1', 6]])
			],
			'066320002002'
		)
	).toEqual([
		[2023, 110],
		[2024, 111]
	]);
});

test('among several entries of the level of the administrative area the official key decides', () => {
	const twoAreas = [
		series(municipality, 2024, [
			['a', 'A-Stadt', 1, '06632001'],
			['b', 'B-Dorf', 2, '06632002']
		])
	];
	expect(administrativeAreaValues(twoAreas, '06632002', '06632002')).toEqual([[2024, 2]]);
	expect(administrativeAreaValues(twoAreas, '06632002', '06632009')).toEqual([]);
	expect(administrativeAreaValues(twoAreas, '06632002')).toEqual([]);
});

test('an area without a value is still one of the areas of its level', () => {
	const twoAreas = [
		series(municipality, 2020, [
			['a', 'A-Stadt', null, '06632001'],
			['b', 'B-Dorf', 2, '06632002']
		])
	];
	expect(administrativeAreaValues(twoAreas, '06632001', '06632001')).toEqual([]);
	expect(administrativeAreaValues(twoAreas, '06632001')).toEqual([]);
	expect(administrativeAreaValues(twoAreas, '06632002', '06632002')).toEqual([[2020, 2]]);
});

test('the areas of a level are counted across the pages of a series', () => {
	const acrossPages = [
		series(municipality, 2020, [['b', 'B-Dorf', 2, '06632002']]),
		series(municipality, 2020, [['a', 'A-Stadt', 1, '06632001']])
	];
	expect(administrativeAreaValues(acrossPages, '06632001', '06632001')).toEqual([[2020, 1]]);
	expect(administrativeAreaValues(acrossPages, '06632001')).toEqual([]);
});

test('the administrative area has one value a year, however often the API lists it', () => {
	expect(
		administrativeAreaValues(
			[
				series(municipality, 2019, [
					['stadt', 'Stadt', 163112],
					['stadt', 'Stadt', 163112],
					['stadt', 'Stadt', 163112]
				])
			],
			'051220000000'
		)
	).toEqual([[2019, 163112]]);
});

test('every named area of another level is a sub-area of a municipality', () => {
	expect(
		areaSeriesFrom(
			[
				series(boroughs, 2024, [
					['demo_1', 'Demo Nord-West', 14421],
					['demo_2', 'Demo Nord', null],
					['kreis', null, 36165],
					['land', null, null]
				]),
				series(boroughs, 2021, [
					['demo_1', 'Demo Nord-West', 5646],
					['demo_2', 'Demo Nord', 38688]
				]),
				series(boroughs, 2030, [['demo_1', 'Demo Nord-West', 20000]], true),
				series(municipality, 2024, [['stadt', 'Stadt', 111]]),
				series(district, 2024, [['bezirk_1', 'Bezirk 1', 6]]),
				series({ id: 'grid', spatialLevel: 'grid' }, 2024, [['c1', 'Cell 1', 3]]),
				series({ id: 'social', spatialLevel: 'other' }, 2024, [['demo_1', 'Sozialraum 1', 7]])
			],
			'066320002002'
		)
	).toEqual([
		{
			key: 'boroughs/demo_1',
			name: 'Demo Nord-West',
			spatialType: 'Type boroughs',
			values: [
				[2021, 5646],
				[2024, 14421]
			]
		},
		{
			key: 'boroughs/demo_2',
			name: 'Demo Nord',
			spatialType: 'Type boroughs',
			values: [[2021, 38688]]
		},
		{
			key: 'district/bezirk_1',
			name: 'Bezirk 1',
			spatialType: 'Type district',
			values: [[2024, 6]]
		},
		{
			key: 'grid/c1',
			name: 'Cell 1',
			spatialType: 'Type grid',
			values: [[2024, 3]]
		},
		{
			key: 'social/demo_1',
			name: 'Sozialraum 1',
			spatialType: 'Type social',
			values: [[2024, 7]]
		}
	]);
});

test('a sub-area has one value a year, however often the API lists it', () => {
	expect(
		areaSeriesFrom(
			[
				series(boroughs, 2019, [
					['88', 'Ohligs', 42913],
					['88', 'Ohligs', 42913],
					['89', 'Mitte', 42676]
				]),
				// The same series, continued on the next page
				series(boroughs, 2019, [['89', 'Mitte', 42676]]),
				series(boroughs, 2018, [['88', 'Ohligs', 43063]])
			],
			'051220000000'
		).map(({ key, values }) => [key, values])
	).toEqual([
		[
			'boroughs/88',
			[
				[2018, 43063],
				[2019, 42913]
			]
		],
		['boroughs/89', [[2019, 42676]]]
	]);
});

test('a district has the values of its level, and its municipalities are its sub-areas', () => {
	const ofDistrict = [
		series(district, 2024, [
			['kreis_x', 'Kreis X', 500],
			['land', null, 9000]
		]),
		series(municipality, 2024, [
			['a', 'A-Stadt', 1, '06632001'],
			['b', 'B-Dorf', 2, '06632002']
		]),
		series(boroughs, 2024, [['demo_1', 'Demo Nord-West', 3]])
	];

	expect(administrativeAreaValues(ofDistrict, '06632')).toEqual([[2024, 500]]);
	expect(areaSeriesFrom(ofDistrict, '06632').map(({ key }) => key)).toEqual([
		'municipality/a',
		'municipality/b',
		'boroughs/demo_1'
	]);
});

test('a table of statistics is read as the series of its indicators', () => {
	const found = seriesByIndicator([
		statistics.parse({
			areas: { k: { kreis_x: { ags: '06632', name: 'Kreis X' }, land: { name: null } } },
			columns: ['indicator', 'spatialType', 'year', 'forecast', 'area', 'value'],
			rows: [
				['a', 'k', '2023', false, 'kreis_x', 499],
				['a', 'k', 2024, false, 'kreis_x', 500],
				['a', 'k', 2024, false, 'land', 9000],
				['b', 'k', 2024, false, 'kreis_x', null],
				['b', 'k', 2024, false, 'unknown', 7]
			],
			spatialTypes: { k: { name: 'Kreis', spatialLevel: 'district' } }
		})
	]);

	expect([...found.keys()]).toEqual(['a', 'b']);
	expect(found.get('a')).toEqual([
		{
			forecast: false,
			spatialType: { id: 'k', name: 'Kreis', spatialLevel: 'district' },
			values: [{ area: { key: 'kreis_x', keys: { AGS: '06632' }, name: 'Kreis X' }, value: 499 }],
			year: 2023
		},
		{
			forecast: false,
			spatialType: { id: 'k', name: 'Kreis', spatialLevel: 'district' },
			values: [
				{ area: { key: 'kreis_x', keys: { AGS: '06632' }, name: 'Kreis X' }, value: 500 },
				{ area: { key: 'land', keys: {}, name: null }, value: 9000 }
			],
			year: 2024
		}
	]);
	expect(administrativeAreaValues(found.get('a') ?? [], '06632')).toEqual([
		[2023, 499],
		[2024, 500]
	]);
	expect(administrativeAreaValues(found.get('b') ?? [], '06632')).toEqual([]);
});
