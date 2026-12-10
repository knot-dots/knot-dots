import { z } from 'zod';
import { indicatorCategories, type IndicatorPayload, units } from '$lib/models';

// The external API of the Kommunal-Atlas publishes the indicators of an
// administrative area, a district or a municipality, which it calls a commune,
// with values per spatial type, year and area.
export const kommunalAtlasApiUrl = 'https://kommunal-atlas.de/api/external/v1';

export const kommunalAtlasSource = 'Kommunal-Atlas';

const unit = z
	.object({
		name: z.string(),
		symbol: z.string().nullable()
	})
	.nullable();

// The API gives a year as a number or as a string of digits
const year = z.coerce.number().int().positive();

export const catalogEntry = z.object({
	category: z.array(z.string()),
	isSet: z.boolean(),
	key: z.string(),
	name: z.string(),
	parent: z.string().nullable(),
	unit,
	years: z.array(year)
});

export type CatalogEntry = z.infer<typeof catalogEntry>;

export const series = z.object({
	forecast: z.boolean(),
	spatialType: z.object({
		id: z.string(),
		name: z.string(),
		spatialLevel: z.string().nullable()
	}),
	values: z.array(
		z.object({
			area: z.object({
				key: z.string(),
				keys: z.object({ AGS: z.string().nullable().optional() }).optional(),
				name: z.string().nullable()
			}),
			value: z.number().nullable()
		})
	),
	year
});

export type Series = z.infer<typeof series>;

// An area is a sub-area of an administrative area, in this module and where its
// series are used. The API also calls the administrative area itself an area.
export const areaSeries = z.object({
	key: z.string(),
	name: z.string(),
	spatialType: z.string(),
	values: z.array(z.tuple([z.number().int().positive(), z.number()]))
});

export type AreaSeries = z.infer<typeof areaSeries>;

// The keys the API may know an administrative area by, the preferred one first.
// Regional codes of districts are stored padded to twelve digits, the API knows
// districts by their first five.
export function communeKeyCandidates(payload: {
	officialMunicipalityKey?: string;
	officialRegionalCode?: string;
}) {
	const { officialMunicipalityKey, officialRegionalCode } = payload;
	return [
		officialRegionalCode,
		officialRegionalCode?.endsWith('0000000') ? officialRegionalCode.slice(0, 5) : undefined,
		officialMunicipalityKey
	].filter((key) => key !== undefined);
}

export function externalReference(communeKey: string, indicatorKey: string) {
	return `${kommunalAtlasApiUrl}/communes/${encodeURIComponent(communeKey)}/indicators/${encodeURIComponent(indicatorKey)}`;
}

export function parseExternalReference(reference: string | undefined) {
	if (!reference?.startsWith(`${kommunalAtlasApiUrl}/communes/`)) {
		return undefined;
	}
	const [communeKey, segment, indicatorKey, ...rest] = reference
		.slice(`${kommunalAtlasApiUrl}/communes/`.length)
		.split('/');
	if (segment !== 'indicators' || !indicatorKey || rest.length > 0) {
		return undefined;
	}
	return {
		communeKey: decodeURIComponent(communeKey),
		indicatorKey: decodeURIComponent(indicatorKey)
	};
}

const unitsByName = new Map<string, string>([
	['%', units.enum['unit.percent']],
	['absolut', units.enum['unit.n']],
	['je 1.000 Einwohner', units.enum['unit.per_1000']]
]);

// Units are told apart by their name; the percent sign only comes as a symbol.
function unitFrom(unit: CatalogEntry['unit']) {
	if (!unit) {
		return '';
	}
	return unitsByName.get(unit.name) ?? unitsByName.get(unit.symbol ?? '') ?? unit.name;
}

// The members of a set are named by what tells them apart, "female" for
// instance, so their titles need the name of the set.
export function indicatorPayloadFromCatalog(
	entry: CatalogEntry,
	catalog: CatalogEntry[],
	communeKey: string
) {
	const set = catalog.find(({ key }) => key === entry.parent);
	return {
		externalReference: externalReference(communeKey, entry.key),
		indicatorCategory: [indicatorCategories.enum['indicator_category.kommunal_atlas']],
		title: set ? `${set.name}: ${entry.name}` : entry.name,
		unit: unitFrom(entry.unit)
	} satisfies Partial<IndicatorPayload>;
}

// Series carry comparison values of the district and the federal state next
// to their other values. Those come without a name. The API may list an area
// more than once in a series; its first entry counts.
function namedAreas({ values }: Series) {
	const seen = new Set<string>();
	return values.flatMap(({ area, value }) => {
		if (area.name === null || seen.has(area.key)) {
			return [];
		}
		seen.add(area.key);
		return [{ area: { ...area, name: area.name }, value }];
	});
}

function isActual({ forecast }: Series) {
	return !forecast;
}

// A page of the API holds value rows, so a series may come in parts. The
// actual series, one per spatial type and year with all of its values.
function actualSeries(allSeries: Series[]) {
	const seriesByKey = new Map<string, Series>();

	for (const current of allSeries.filter(isActual)) {
		const key = `${current.spatialType.id}/${current.year}`;
		const found = seriesByKey.get(key);
		if (found) {
			found.values.push(...current.values);
		} else {
			seriesByKey.set(key, { ...current, values: [...current.values] });
		}
	}

	return [...seriesByKey.values()];
}

// An administrative area is a district or a municipality. The API knows a
// district by the five digits of its key, a municipality by its regional code
// or its municipality key, which are longer.
function administrativeAreaLevel(communeKey: string) {
	return /^\d{5}$/.test(communeKey) ? 'district' : 'municipality';
}

// The spatial level of the administrative area itself holds its values as a
// whole.
function isWhole(communeKey: string) {
	return ({ spatialType }: Series) =>
		spatialType.spatialLevel === administrativeAreaLevel(communeKey);
}

// Every other level divides the administrative area into sub-areas, a spatial
// type without a level too: the municipalities of a district, the boroughs of a
// municipality, the cells of a grid.
function isSubdivision(communeKey: string) {
	return ({ spatialType }: Series) =>
		spatialType.spatialLevel !== administrativeAreaLevel(communeKey);
}

// The values of the administrative area as a whole by year. Where a spatial
// type of its level names several areas, with or without a value, the one with
// the given official municipality key is the administrative area.
export function administrativeAreaValues(
	allSeries: Series[],
	communeKey: string,
	officialMunicipalityKey?: string
): Array<[number, number]> {
	const valuesByYear = new Map<number, number>();

	for (const current of actualSeries(allSeries).filter(isWhole(communeKey))) {
		const areas = namedAreas(current);
		const own =
			areas.length === 1
				? areas[0]
				: areas.find(
						({ area }) =>
							officialMunicipalityKey !== undefined && area.keys?.AGS === officialMunicipalityKey
					);
		if (own && own.value !== null && !valuesByYear.has(current.year)) {
			valuesByYear.set(current.year, own.value);
		}
	}

	return [...valuesByYear.entries()].toSorted(([a], [b]) => a - b);
}

// The values of every sub-area of the administrative area by year.
export function areaSeriesFrom(allSeries: Series[], communeKey: string): AreaSeries[] {
	const seriesByKey = new Map<string, AreaSeries>();

	for (const current of actualSeries(allSeries).filter(isSubdivision(communeKey))) {
		for (const { area, value } of namedAreas(current)) {
			if (value === null) {
				continue;
			}
			const key = `${current.spatialType.id}/${area.key}`;
			const found = seriesByKey.get(key);
			if (found) {
				found.values.push([current.year, value]);
			} else {
				seriesByKey.set(key, {
					key,
					name: area.name,
					spatialType: current.spatialType.name,
					values: [[current.year, value]]
				});
			}
		}
	}

	return [...seriesByKey.values()].map((s) => ({
		...s,
		values: s.values.toSorted(([a], [b]) => a - b)
	}));
}
