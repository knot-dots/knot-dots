import type { AreaSeries } from '$lib/kommunalAtlas';
import {
	type ActualDataPayload,
	administrativeTypes,
	type Container,
	type OrganizationalUnitPayload
} from '$lib/models';

// Actual data of an indicator other than that of the organization context,
// with what a chart or table needs to tell it apart.
export interface ActualDataSeries {
	color: string;
	dashed: boolean;
	key: string;
	label: string;
	// Where the values come from, for a table to show next to the label
	source?: string;
	values: Array<[number, number]>;
}

const stateTypes = new Set<string>([
	administrativeTypes.enum['administrative_type.federal_state'],
	administrativeTypes.enum['administrative_type.country']
]);

// The actual data of the municipalities selected for comparison, in the
// colors assigned to them. Federal states and the country are dashed.
export function comparisonSeries(
	containers: Container<ActualDataPayload>[],
	compare: {
		colorAssignments: Record<string, string>;
		selectedMunicipalities: Container<OrganizationalUnitPayload>[];
	}
): ActualDataSeries[] {
	return containers.map((container) => {
		const key = container.organizational_unit ?? container.organization;
		const municipality = compare.selectedMunicipalities.find(({ guid }) => guid === key);
		return {
			color: `var(${compare.colorAssignments[key] || '--color-gray-600'})`,
			dashed: municipality?.payload.administrativeType?.some((t) => stateTypes.has(t)) ?? false,
			key,
			label: municipality?.payload.name ?? container.payload.title,
			source: container.payload.source,
			values: container.payload.values.toSorted(([a], [b]) => a - b)
		};
	});
}

const areaColors = 7;

// The sub-areas of an administrative area. There may be more of them than
// colors, so the colors repeat.
export function areaActualDataSeries(areas: AreaSeries[]): ActualDataSeries[] {
	return areas.map(({ key, name, values }, index) => ({
		color: `var(--indicator-color-area-${(index % areaColors) + 1}-base)`,
		dashed: false,
		key,
		label: name,
		values
	}));
}
