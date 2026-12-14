import { describe, expect, test } from 'vitest';
import {
	areaOrder,
	areaValues,
	effectValues,
	isDecreasing,
	objectiveLine,
	wantedValues
} from '$lib/indicatorImpactData';
import {
	type AnyPayload,
	type Container,
	payloadTypes,
	predicates,
	type Status,
	status
} from '$lib/models';

function container(guid: string, payload: object, relation: object[] = []) {
	return { guid, payload, relation } as Container<AnyPayload>;
}

function objective(guid: string, wantedValues: Array<[number, number]>, subTargets: string[] = []) {
	return container(
		guid,
		{ type: payloadTypes.enum.objective, wantedValues },
		subTargets.map((subject) => ({
			object: guid,
			position: 0,
			predicate: predicates.enum['is-sub-target-of'],
			subject
		}))
	);
}

function measure(guid: string, measureStatus: Status) {
	return container(guid, { status: measureStatus, type: payloadTypes.enum.measure });
}

function effect(
	guid: string,
	measureGuid: string,
	plannedValues: Array<[number, number]>,
	achievedValues: Array<[number, number]> = []
) {
	return container(guid, { achievedValues, plannedValues, type: payloadTypes.enum.effect }, [
		{ object: measureGuid, position: 0, predicate: predicates.enum['is-part-of'], subject: guid }
	]);
}

describe('wantedValues', () => {
	test('sums the wanted values of the leaf objectives by year', () => {
		expect(
			wantedValues([
				objective('a', [
					[2025, 5],
					[2030, 20]
				]),
				objective('b', [[2025, 3]]),
				objective('parent', [[2025, 100]], ['a'])
			])
		).toEqual([
			[2025, 8],
			[2030, 20]
		]);
	});

	test('is empty without objectives', () => {
		expect(wantedValues([measure('m', status.enum['status.idea'])])).toEqual([]);
	});
});

describe('objectiveLine', () => {
	const actualByYear = new Map([
		[2023, 40],
		[2024, 44]
	]);

	test('puts the wanted values on top of the actual value of their year and starts a year earlier', () => {
		expect(
			objectiveLine(
				[
					[2024, 6],
					[2026, 20]
				],
				actualByYear
			)
		).toEqual([
			[2023, 40],
			[2024, 50],
			[2026, 20]
		]);
	});

	test('starts at 0 without an actual value in the year before', () => {
		expect(objectiveLine([[2030, 20]], actualByYear)).toEqual([
			[2029, 0],
			[2030, 20]
		]);
	});

	test('is empty without wanted values', () => {
		expect(objectiveLine([], actualByYear)).toEqual([]);
	});
});

describe('effectValues', () => {
	test('takes the values by the status of the measure', () => {
		expect(
			effectValues([
				measure('done', status.enum['status.done']),
				effect('e1', 'done', [[2025, 10]], [[2025, 8]]),
				measure('implementation', status.enum['status.in_implementation']),
				effect('e2', 'implementation', [[2026, 5]], [[2026, 2]]),
				measure('planning', status.enum['status.in_planning']),
				effect('e3', 'planning', [[2027, 3]]),
				measure('rejected', status.enum['status.rejected']),
				effect('e4', 'rejected', [[2027, 9]])
			])
		).toEqual([
			{ status: status.enum['status.done'], value: 8, year: 2025 },
			{ status: status.enum['status.in_implementation'], value: 3, year: 2026 },
			{ status: status.enum['status.done'], value: 2, year: 2026 },
			{ status: status.enum['status.in_planning'], value: 3, year: 2027 },
			{ status: status.enum['status.rejected'], value: 0, year: 2027 }
		]);
	});

	test('leaves out effects without a measure', () => {
		expect(effectValues([effect('e', 'missing', [[2025, 10]])])).toEqual([]);
	});
});

describe('areaValues', () => {
	test('stacks rising effects on the actual values', () => {
		const effects = [{ status: status.enum['status.done'], value: 6, year: 2024 }];
		expect(isDecreasing(effects)).toBe(false);
		expect(areaValues([[2024, 44]], effects)).toEqual([
			{ status: status.enum['status.done'], value: 6, year: 2024 },
			{ status: 'trend', value: 44, year: 2024 }
		]);
	});

	test('stacks falling effects as amounts on the actual value without them', () => {
		const effects = [
			{ status: status.enum['status.done'], value: -4, year: 2024 },
			{ status: status.enum['status.idea'], value: -2, year: 2025 }
		];
		expect(isDecreasing(effects)).toBe(true);
		expect(areaValues([[2024, 30]], effects)).toEqual([
			{ status: status.enum['status.done'], value: 4, year: 2024 },
			{ status: status.enum['status.idea'], value: 2, year: 2025 },
			{ status: 'trend', value: 26, year: 2024 }
		]);
	});

	test('orders falling effects from the idea upwards', () => {
		expect(areaOrder(true)[1]).toBe(status.enum['status.idea']);
		expect(areaOrder(false)[1]).toBe(status.enum['status.done']);
	});
});
