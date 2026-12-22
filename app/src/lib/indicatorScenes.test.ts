import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { sceneDefinition, sceneFor, type SceneName, sceneState } from '$lib/indicatorScenes';

function reference(slug: string) {
	return `https://www.wegweiser-kommune.de/data-api/rest/indicator/get/${slug}`;
}

describe('scene of an indicator', () => {
	test('indicators with a drawing have a scene, others have none', () => {
		expect(sceneFor(reference('kinderarmut-1'), [15.7])?.name).toBe('child_poverty');
		expect(sceneFor(reference('trinkwasserverbrauch'), [95.3])?.name).toBe('drinking_water');
		expect(sceneFor(reference('kinderarmut-auslaender'), [15.7])).toBeUndefined();
		expect(sceneFor('https://example.org/kinderarmut-1', [15.7])).toBeUndefined();
		expect(sceneFor(undefined, [15.7])).toBeUndefined();
	});

	test.each([
		[[598, 1484], 200],
		[[3600], 200],
		[[598, 3612.5], 500],
		[[12000], 1000]
	])('a coin stands for as much as the values %j need: %i', (values, step) => {
		expect(sceneFor(reference('steuereinnahmen-pro-einwohner-in'), values)?.step).toBe(step);
	});

	test('values that the drawing cannot show have no scene', () => {
		expect(sceneFor(reference('kinderarmut-1'), [15.7, 101])).toBeUndefined();
		expect(sceneFor(reference('trinkwasserverbrauch'), [400])).toBeUndefined();
		expect(sceneFor(reference('steuereinnahmen-pro-einwohner-in'), [-20, 800])).toBeUndefined();
	});
});

describe('state of a scene', () => {
	test('things are counted, water is not', () => {
		expect(sceneState({ name: 'child_poverty', step: 2 }, 15.7).units).toBe(8);
		expect(sceneState({ name: 'tax_revenue', step: 200 }, 1484).units).toBe(7);
		expect(sceneState({ name: 'drinking_water', step: 25 }, 95).units).toBe(3.8);
		expect(sceneState({ name: 'drinking_water', step: 50 }, 100).level).toBe(71.2);
	});
});

test.each<[SceneName, string]>([
	['child_poverty', 'childPoverty'],
	['tax_revenue', 'taxRevenue']
])('the drawing of %s has every unit it has room for', (name, file) => {
	const svg = readFileSync(`src/lib/assets/indicatorScenes/${file}.svg`, 'utf8');
	const units = [...svg.matchAll(/data-unit="(\d+)"/g)].map(([, unit]) => Number(unit));
	expect(units.toSorted((a, b) => a - b)).toEqual(
		Array.from({ length: sceneDefinition(name).capacity }, (_, i) => i)
	);
});
