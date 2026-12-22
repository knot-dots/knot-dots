import { z } from 'zod';
import { type AreaSeries, areaSeries } from '$lib/kommunalAtlas';

// The values of indicators imported from the Kommunal-Atlas for the sub-areas
// of their administrative area, by indicator. The charts and the tables do
// without them when they cannot be loaded, so a failure is an empty answer.
export default async function fetchAreaSeries(
	scope: string,
	indicators: string[]
): Promise<Record<string, AreaSeries[]>> {
	const query = new URLSearchParams(indicators.map((indicator) => ['indicator', indicator]));
	try {
		const response = await fetch(`/${scope}/indicators/kommunal-atlas/areas?${query}`);
		return response.ok
			? z.record(z.string(), z.array(areaSeries)).parse(await response.json())
			: {};
	} catch {
		return {};
	}
}
