// The scenes that show the value of an indicator as a picture: children, water in a glass or a
// stack of coins. The drawings are SVG files whose shapes name a role, such as ground or data-1,
// instead of a color; IndicatorDashboardPicture colors them.

import { type IndicatorDashboardItem, indicatorDashboardHeights } from '$lib/models';

// Medium and large cards have drawings of their own, so that the units stay large enough to
// recognize. A small card has no room for a picture.
export type SceneSize = 'large' | 'medium';

interface Drawing {
	// How many units the drawing has room for
	capacity: number;
	// How far the level, such as the surface of the water, rises with each unit
	levelPerUnit?: number;
	load: () => Promise<{ default: string }>;
	// What one unit may stand for. The smallest that has room for all values applies.
	steps: number[];
}

interface SceneDefinition {
	// Whether the drawing shows whole units only, such as children, or any amount, such as water
	countable: boolean;
	sizes: Record<SceneSize, Drawing>;
	// The name of the indicator in the addresses of Wegweiser Kommune, which the import keeps as
	// the external reference
	slug: string;
}

const scenes = {
	child_poverty: {
		countable: true,
		sizes: {
			large: {
				capacity: 20,
				load: () => import('$lib/assets/indicatorScenes/childPovertyLarge.svg?raw'),
				steps: [5]
			},
			medium: {
				capacity: 10,
				load: () => import('$lib/assets/indicatorScenes/childPovertyMedium.svg?raw'),
				steps: [10]
			}
		},
		slug: 'kinderarmut-1'
	},
	drinking_water: {
		countable: false,
		sizes: {
			large: {
				capacity: 6.7,
				levelPerUnit: 30.26,
				load: () => import('$lib/assets/indicatorScenes/drinkingWaterLarge.svg?raw'),
				steps: [25, 50]
			},
			medium: {
				capacity: 6.7,
				levelPerUnit: 18.512,
				load: () => import('$lib/assets/indicatorScenes/drinkingWaterMedium.svg?raw'),
				steps: [25, 50]
			}
		},
		slug: 'trinkwasserverbrauch'
	},
	tax_revenue: {
		countable: true,
		sizes: {
			large: {
				capacity: 8,
				load: () => import('$lib/assets/indicatorScenes/taxRevenueLarge.svg?raw'),
				steps: [250, 500, 1000, 2500]
			},
			medium: {
				capacity: 8,
				load: () => import('$lib/assets/indicatorScenes/taxRevenueMedium.svg?raw'),
				steps: [250, 500, 1000, 2500]
			}
		},
		slug: 'steuereinnahmen-pro-einwohner-in'
	}
} satisfies Record<string, SceneDefinition>;

export type SceneName = keyof typeof scenes;

export interface IndicatorScene {
	name: SceneName;
	// What one unit of the drawing of each size stands for, the same in every year
	steps: Record<SceneSize, number>;
}

const sceneNames = Object.keys(scenes) as SceneName[];

export function sceneDefinition(name: SceneName): SceneDefinition {
	return scenes[name];
}

// The size of the scene on a card of the given height, if it has room for one
export function sceneSizeOf(height: IndicatorDashboardItem['height']): SceneSize | undefined {
	return height === indicatorDashboardHeights.enum['4/4']
		? 'large'
		: height === indicatorDashboardHeights.enum['2/4']
			? 'medium'
			: undefined;
}

// The scene drawn for an indicator, if there is one that has room for all its values
export function sceneFor(
	externalReference: string | undefined,
	values: number[]
): IndicatorScene | undefined {
	const slug = externalReference?.match(/^https:\/\/www\.wegweiser-kommune\.de\/.*\/([^/]+)$/)?.[1];
	const name = sceneNames.find((name) => scenes[name].slug === slug);
	if (!name || values.some((value) => value < 0)) {
		return undefined;
	}
	const max = Math.max(0, ...values);
	const { sizes } = sceneDefinition(name);
	const [large, medium] = [sizes.large, sizes.medium].map(({ capacity, steps }) =>
		steps.find((step) => max / step <= capacity)
	);
	return large === undefined || medium === undefined
		? undefined
		: { name, steps: { large, medium } };
}

// How many units show a value, and how high they reach
export function sceneState({ name, steps }: IndicatorScene, size: SceneSize, value: number) {
	const { countable, sizes } = sceneDefinition(name);
	const units = countable ? Math.round(value / steps[size]) : value / steps[size];
	return { level: units * (sizes[size].levelPerUnit ?? 0), units };
}
