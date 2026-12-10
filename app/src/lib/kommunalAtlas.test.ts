import { expect, test } from 'vitest';
import {
	type CatalogEntry,
	communeKeyCandidates,
	administrativeAreaValues,
	externalReference,
	indicatorPayloadFromCatalog,
	parseExternalReference,
	type Series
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

test('a district has the values of its level', () => {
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
});
