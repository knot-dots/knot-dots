import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
	sceneDefinition,
	sceneFor,
	sceneNames,
	sceneSizeOf,
	sceneState
} from '$lib/indicatorScenes';
import { indicatorDashboardPictureStyles } from '$lib/models';

function reference(slug: string) {
	return `https://www.wegweiser-kommune.de/data-api/rest/indicator/get/${slug}`;
}

describe('scene of an indicator', () => {
	test('indicators with a drawing have a scene, others have none', () => {
		expect(sceneFor(reference('kinderarmut-1'), [15.7])?.name).toBe('kinderarmut-1');
		expect(sceneFor(reference('trinkwasserverbrauch'), [95.3])?.name).toBe('trinkwasserverbrauch');
		expect(sceneFor(reference('kinderarmut-auslaender'), [15.7])).toBeUndefined();
		expect(sceneFor('https://example.org/kinderarmut-1', [15.7])).toBeUndefined();
		expect(sceneFor(undefined, [15.7])).toBeUndefined();
	});

	test.each([
		[[598, 1484], 250],
		[[2000], 250],
		[[598, 2001], 500],
		[[12000], 2500]
	])('a coin stands for as much as the values %j need: %i', (values, step) => {
		expect(sceneFor(reference('steuereinnahmen-pro-einwohner-in'), values)?.steps).toEqual({
			large: step,
			medium: step
		});
	});

	test('values that the drawing cannot show have no scene', () => {
		expect(sceneFor(reference('kinderarmut-1'), [15.7, 101])).toBeUndefined();
		expect(sceneFor(reference('trinkwasserverbrauch'), [400])).toBeUndefined();
		expect(sceneFor(reference('steuereinnahmen-pro-einwohner-in'), [-20, 800])).toBeUndefined();
	});
});

describe('state of a scene', () => {
	test('things are counted, water is not', () => {
		const coins = {
			name: 'steuereinnahmen-pro-einwohner-in',
			steps: { large: 250, medium: 250 }
		} as const;
		const water = { name: 'trinkwasserverbrauch', steps: { large: 25, medium: 25 } } as const;
		expect(sceneState(coins, 'large', 'isometric', 1484).units).toBe(6);
		expect(sceneState(water, 'large', 'isometric', 95).units).toBe(3.8);
	});

	test('the level depends on the style, the units do not', () => {
		const water = { name: 'trinkwasserverbrauch', steps: { large: 25, medium: 25 } } as const;
		const [isometric, line] = indicatorDashboardPictureStyles.options.map((style) =>
			sceneState(water, 'large', style, 100)
		);
		expect(line.units).toBe(isometric.units);
		expect(isometric.level).toBeCloseTo(121.04);
		expect(line.level).toBeCloseTo(74);
	});

	test('a medium card shows fewer children that stand for more each', () => {
		const children = { name: 'kinderarmut-1', steps: { large: 5, medium: 10 } } as const;
		expect(sceneState(children, 'large', 'isometric', 15.7).units).toBe(3);
		expect(sceneState(children, 'medium', 'isometric', 15.7).units).toBe(2);
	});

	test('small cards have no scene', () => {
		expect(sceneSizeOf('4/4')).toBe('large');
		expect(sceneSizeOf('2/4')).toBe('medium');
		expect(sceneSizeOf('1/4')).toBeUndefined();
	});
});

test('a drawing for negative values has units in both directions', () => {
	// None of the first scenes has negative values.
	expect(sceneFor(reference('steuereinnahmen-pro-einwohner-in'), [-1])).toBeUndefined();
	const coins = {
		name: 'steuereinnahmen-pro-einwohner-in',
		steps: { large: 250, medium: 250 }
	};
	expect(sceneState(coins, 'large', 'line', -500)).toMatchObject({ sign: 'minus', units: 2 });
});

const drawings = sceneNames().flatMap((name) =>
	indicatorDashboardPictureStyles.options.flatMap((style) =>
		(['large', 'medium'] as const).map((size) => [name, style, size] as const)
	)
);

test.each(drawings)('the %s drawing in the style %s for %s cards is complete', (...drawing) => {
	const [name, , size] = drawing;
	const svg = readFileSync(`src/lib/assets/indicatorScenes/${drawing.join('-')}.svg`, 'utf8');
	const { kind, signed, sizes } = sceneDefinition(name);
	if (kind === 'level') {
		expect(svg).toContain('class="level"');
		return;
	}
	const groups = [...svg.matchAll(/<g[^>]*data-unit="(\d+)"[^>]*>/g)];
	for (const sign of signed ? ['plus', 'minus'] : ['']) {
		const units = groups
			.filter(([group]) => !sign || group.includes(`data-sign="${sign}"`))
			.map(([, unit]) => Number(unit));
		expect([...new Set(units)].toSorted((a, b) => a - b)).toEqual(
			Array.from({ length: sizes[size].capacity }, (_, i) => i)
		);
	}
});
