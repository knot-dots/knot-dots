import DataLoader from 'dataloader';
import fetchAreaSeries from '$lib/client/fetchAreaSeries';
import type { AreaSeries } from '$lib/kommunalAtlas';

interface AreaSeriesKey {
	indicator: string;
	// The organization or organizational unit the indicator was imported for
	scope: string;
}

export type AreaSeriesLoader = DataLoader<AreaSeriesKey, AreaSeries[], string>;

const fiveMinutes = 5 * 60_000;

// The cards of a workspace come into view together, and an indicator opened
// from its card wants the areas the card has just asked for. So all loads of
// one render wave share a single request per organization or organizational
// unit, and an answer is kept for five minutes. Areas that could not be
// loaded are asked for again the next time.
export default function createAreaSeriesLoader(): AreaSeriesLoader {
	const loader: AreaSeriesLoader = new DataLoader(
		async (keys) => {
			const indicatorsByScope = new Map<string, string[]>();
			for (const { indicator, scope } of keys) {
				indicatorsByScope.set(scope, [...(indicatorsByScope.get(scope) ?? []), indicator]);
			}

			const answers = new Map(
				await Promise.all(
					[...indicatorsByScope].map(
						async ([scope, indicators]) =>
							[scope, await fetchAreaSeries(scope, indicators)] as const
					)
				)
			);

			return keys.map((key) => {
				const areas: AreaSeries[] | undefined = answers.get(key.scope)?.[key.indicator];
				if (areas) {
					setTimeout(() => loader.clear(key), fiveMinutes);
				} else {
					loader.clear(key);
				}
				return areas ?? [];
			});
		},
		// The limit keeps the URL of a request short
		{ cacheKeyFn: ({ indicator, scope }) => `${scope}/${indicator}`, maxBatchSize: 50 }
	);

	return loader;
}
