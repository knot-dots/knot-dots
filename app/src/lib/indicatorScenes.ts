// The scenes that show the value of an indicator as a picture: children, water in a glass or a
// stack of coins, each in every style. The drawings are SVG files whose shapes name a role, such as
// ground or data-1, instead of a color; IndicatorDashboardPicture colors them.

import {
	type IndicatorDashboardItem,
	indicatorDashboardHeights,
	type IndicatorDashboardPictureStyle
} from '$lib/models';

// Medium and large cards have drawings of their own, so that the units stay large enough to
// recognize. A small card has no room for a picture.
export type SceneSize = 'large' | 'medium';

interface StyledDrawing {
	// How far the level, such as the surface of the water, rises with each unit
	levelPerUnit?: number;
	load: () => Promise<{ default: string }>;
}

interface Drawing {
	// How many units the drawing has room for
	capacity: number;
	// What one unit may stand for. The smallest that has room for all values applies.
	steps: number[];
	// The styles show the same number of units, so that a change of style keeps the scale.
	styles: Record<IndicatorDashboardPictureStyle, StyledDrawing>;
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
				steps: [5],
				styles: {
					isometric: {
						load: () => import('$lib/assets/indicatorScenes/childPovertyLarge.svg?raw')
					},
					line: {
						load: () => import('$lib/assets/indicatorScenes/childPovertyLineLarge.svg?raw')
					}
				}
			},
			medium: {
				capacity: 10,
				steps: [10],
				styles: {
					isometric: {
						load: () => import('$lib/assets/indicatorScenes/childPovertyMedium.svg?raw')
					},
					line: {
						load: () => import('$lib/assets/indicatorScenes/childPovertyLineMedium.svg?raw')
					}
				}
			}
		},
		slug: 'kinderarmut-1'
	},
	drinking_water: {
		countable: false,
		sizes: {
			large: {
				capacity: 6.7,
				steps: [25, 50],
				styles: {
					isometric: {
						levelPerUnit: 30.26,
						load: () => import('$lib/assets/indicatorScenes/drinkingWaterLarge.svg?raw')
					},
					line: {
						levelPerUnit: 18.5,
						load: () => import('$lib/assets/indicatorScenes/drinkingWaterLineLarge.svg?raw')
					}
				}
			},
			medium: {
				capacity: 6.7,
				steps: [25, 50],
				styles: {
					isometric: {
						levelPerUnit: 18.512,
						load: () => import('$lib/assets/indicatorScenes/drinkingWaterMedium.svg?raw')
					},
					line: {
						levelPerUnit: 18.5,
						load: () => import('$lib/assets/indicatorScenes/drinkingWaterLineMedium.svg?raw')
					}
				}
			}
		},
		slug: 'trinkwasserverbrauch'
	},
	tax_revenue: {
		countable: true,
		sizes: {
			large: {
				capacity: 8,
				steps: [250, 500, 1000, 2500],
				styles: {
					isometric: {
						load: () => import('$lib/assets/indicatorScenes/taxRevenueLarge.svg?raw')
					},
					line: {
						load: () => import('$lib/assets/indicatorScenes/taxRevenueLineLarge.svg?raw')
					}
				}
			},
			medium: {
				capacity: 8,
				steps: [250, 500, 1000, 2500],
				styles: {
					isometric: {
						load: () => import('$lib/assets/indicatorScenes/taxRevenueMedium.svg?raw')
					},
					line: {
						load: () => import('$lib/assets/indicatorScenes/taxRevenueLineMedium.svg?raw')
					}
				}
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
export function sceneState(
	{ name, steps }: IndicatorScene,
	size: SceneSize,
	style: IndicatorDashboardPictureStyle,
	value: number
) {
	const { countable, sizes } = sceneDefinition(name);
	const units = countable ? Math.round(value / steps[size]) : value / steps[size];
	return { level: units * (sizes[size].styles[style].levelPerUnit ?? 0), units };
}
