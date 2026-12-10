import { resource } from 'runed';
import { fromStore } from 'svelte/store';
import { page } from '$app/state';
import { areaActualDataSeries } from '$lib/actualDataSeries';
import { getAreaSeriesLoaderContext } from '$lib/contexts/areaSeriesLoader';
import { parseExternalReference } from '$lib/kommunalAtlas';
import {
	type BinaryIndicatorPayload,
	type Container,
	type IndicatorPayload,
	isIndicatorContainer
} from '$lib/models';
import { compareState } from '$lib/stores';

interface CreateAreaSeriesOptions {
	container: () => Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
	enabled?: () => boolean;
}

// The sub-areas of the administrative area of an indicator imported from the
// Kommunal-Atlas, as series for its chart and table. Like the values imported
// with them, they are shown only in the organization or organizational unit the
// indicator was imported for. Whoever compares municipalities is assumed not to
// want the areas as well, so they are neither shown nor fetched then.
export default function createAreaSeries({
	container,
	enabled = () => true
}: CreateAreaSeriesOptions) {
	const compare = fromStore(compareState);

	const loader = getAreaSeriesLoaderContext();

	// The organization or organizational unit the indicator was imported for
	const scope = $derived(container().organizational_unit ?? container().organization);

	const wanted = $derived.by(() => {
		const indicator = container();
		return (
			enabled() &&
			compare.current.selectedMunicipalities.length === 0 &&
			isIndicatorContainer(indicator) &&
			parseExternalReference(indicator.payload.externalReference) !== undefined &&
			scope === (page.data.currentOrganizationalUnit ?? page.data.currentOrganization).guid
		);
	});

	const query = resource(
		[() => container().guid, () => wanted, () => scope],
		async ([indicator, wanted, scope]) => ({
			areas: wanted ? await loader.load({ indicator, scope }) : [],
			indicator
		})
	);

	// The answer for the indicator shown before stays until the next one arrives
	const series = $derived(
		wanted && query.current?.indicator === container().guid
			? areaActualDataSeries(query.current.areas)
			: []
	);

	return {
		get current() {
			return series;
		}
	};
}
