// The isometric scenes that show the value of an indicator as a picture: children on a
// playground, water in a glass or a stack of coins. The drawings are SVG files whose shapes name a
// role, such as ground or data-1, instead of a color; IndicatorDashboardPicture colors them.

interface SceneDefinition {
	// How many units the drawing has room for
	capacity: number;
	// The part of the drawing that small cards show, without the pieces around it
	compactViewBox: string;
	// Whether the drawing shows whole units only, such as children, or any amount, such as water
	countable: boolean;
	// How far the level, such as the surface of the water, rises with each unit
	levelPerUnit: number;
	load: () => Promise<{ default: string }>;
	// The name of the indicator in the addresses of Wegweiser Kommune, which the import keeps as
	// the external reference
	slug: string;
	// What one unit may stand for. The smallest that has room for all values applies.
	steps: number[];
}

const scenes = {
	child_poverty: {
		capacity: 50,
		compactViewBox: '250 188 908 604',
		countable: true,
		levelPerUnit: 0,
		load: () => import('$lib/assets/indicatorScenes/childPoverty.svg?raw'),
		slug: 'kinderarmut-1',
		steps: [2]
	},
	drinking_water: {
		capacity: 6.7,
		compactViewBox: '112 25 596 574',
		countable: false,
		levelPerUnit: 35.6,
		load: () => import('$lib/assets/indicatorScenes/drinkingWater.svg?raw'),
		slug: 'trinkwasserverbrauch',
		steps: [25, 50]
	},
	tax_revenue: {
		capacity: 18,
		compactViewBox: '79 66 652 546',
		countable: true,
		levelPerUnit: 12.104,
		load: () => import('$lib/assets/indicatorScenes/taxRevenue.svg?raw'),
		slug: 'steuereinnahmen-pro-einwohner-in',
		steps: [200, 500, 1000, 2000]
	}
} satisfies Record<string, SceneDefinition>;

export type SceneName = keyof typeof scenes;

export interface IndicatorScene {
	name: SceneName;
	// What one unit of the drawing stands for, the same in every year
	step: number;
}

const sceneNames = Object.keys(scenes) as SceneName[];

export function sceneDefinition(name: SceneName): SceneDefinition {
	return scenes[name];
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
	const { capacity, steps } = sceneDefinition(name);
	const step = steps.find((step) => Math.max(0, ...values) / step <= capacity);
	return step === undefined ? undefined : { name, step };
}

// How many units show a value, and how high they reach
export function sceneState({ name, step }: IndicatorScene, value: number) {
	const { countable, levelPerUnit } = sceneDefinition(name);
	const units = countable ? Math.round(value / step) : value / step;
	return { level: units * levelPerUnit, units };
}
