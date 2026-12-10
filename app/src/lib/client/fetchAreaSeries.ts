import { z } from 'zod';
import { areaSeries } from '$lib/kommunalAtlas';

// The values of an indicator imported from the Kommunal-Atlas for the sub-areas
// of its administrative area. The chart and the table do without them when they
// cannot be loaded.
export default async function fetchAreaSeries(
	scope: string,
	indicator: string,
	init?: RequestInit
) {
	const response = await fetch(
		`/${scope}/indicators/kommunal-atlas/areas?${new URLSearchParams({ indicator })}`,
		init
	);
	if (!response.ok) {
		return [];
	}
	return z.array(areaSeries).parse(await response.json());
}
