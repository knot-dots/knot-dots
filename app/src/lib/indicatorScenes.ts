// The scenes that show the value of an indicator as a picture: children, water in a glass or a
// stack of coins, each in every style. The drawings are SVG files whose shapes name a role, such as
// ground or data-1, instead of a color; IndicatorDashboardPicture colors them.

import definitions from '$lib/indicatorSceneDefinitions.json';
import {
	type IndicatorDashboardItem,
	indicatorDashboardHeights,
	type IndicatorDashboardPictureStyle
} from '$lib/models';

// Medium and large cards have drawings of their own, so that the units stay large enough to
// recognize. A small card has no room for a picture.
export type SceneSize = 'large' | 'medium';

export interface SceneDefinition {
	// Whether the drawing shows whole units only, such as children, or a level, such as water
	kind: 'count' | 'level';
	// Whether the picture explains what a unit stands for. A drawing with a labeled scale does so
	// itself.
	labeled: boolean;
	// Whether the units that do not count stay visible, as the rest of a whole
	rest: 'hidden' | 'visible';
	// Whether the drawing has units of their own for negative values
	signed: boolean;
	sizes: Record<
		SceneSize,
		{
			// How many units the drawing has room for, in each direction
			capacity: number;
			// How far the level, such as the surface of the water, rises with each unit
			levelPerUnit?: Record<IndicatorDashboardPictureStyle, number>;
			// What one unit may stand for. The smallest that has room for all values applies.
			steps: number[];
		}
	>;
}

// By the name of the indicator in the addresses of Wegweiser Kommune, which the import keeps as the
// external reference
const scenes = new Map(Object.entries(definitions as Record<string, SceneDefinition>));

// Each drawing is a file of its own, so that a card loads only the one it shows.
const drawings = import.meta.glob<string>('./assets/indicatorScenes/*.svg', {
	import: 'default',
	query: '?raw'
});

export interface IndicatorScene {
	name: string;
	// What one unit of the drawing of each size stands for, the same in every year
	steps: Record<SceneSize, number>;
}

export function sceneNames() {
	return [...scenes.keys()];
}

export function sceneDefinition(name: string): SceneDefinition {
	const definition = scenes.get(name);
	if (!definition) {
		throw new Error(`Unknown scene ${name}`);
	}
	return definition;
}

export function loadDrawing(name: string, style: IndicatorDashboardPictureStyle, size: SceneSize) {
	return drawings[`./assets/indicatorScenes/${name}-${style}-${size}.svg`]();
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
	const name = externalReference?.match(/^https:\/\/www\.wegweiser-kommune\.de\/.*\/([^/]+)$/)?.[1];
	const scene = name === undefined ? undefined : scenes.get(name);
	if (name === undefined || !scene || (!scene.signed && values.some((value) => value < 0))) {
		return undefined;
	}
	const max = Math.max(0, ...values.map(Math.abs));
	const [large, medium] = [scene.sizes.large, scene.sizes.medium].map(({ capacity, steps }) =>
		steps.find((step) => max / step <= capacity)
	);
	return large === undefined || medium === undefined
		? undefined
		: { name, steps: { large, medium } };
}

// How many units show a value, in which direction, and how high they reach
export function sceneState(
	{ name, steps }: IndicatorScene,
	size: SceneSize,
	style: IndicatorDashboardPictureStyle,
	value: number
) {
	const { kind, sizes } = sceneDefinition(name);
	const amount = Math.abs(value) / steps[size];
	const units = kind === 'count' ? Math.round(amount) : amount;
	return {
		level: units * (sizes[size].levelPerUnit?.[style] ?? 0),
		sign: value < 0 ? ('minus' as const) : ('plus' as const),
		units
	};
}
