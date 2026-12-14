import {
	type AnyPayload,
	type Container,
	findAncestors,
	findLeafObjectives,
	isContainerWithEffect,
	isEffectContainer,
	isObjectiveContainer,
	predicates,
	status,
	type Status
} from '$lib/models';

// The data the chart of an indicator shows besides its actual values: the wanted development of
// its objectives and the effects of measures by their status. Values are [year, value] pairs.

export interface EffectValue {
	// The status of the measure today, which colors the effect in every year
	status: Status;
	value: number;
	year: number;
}

export interface AreaValue {
	// The actual values are the trend the effects stack on.
	status: Status | 'trend';
	value: number;
	year: number;
}

// The wanted values of the leaf objectives, summed by year in the order the years first appear
export function wantedValues(containers: Container<AnyPayload>[]): Array<[number, number]> {
	const sums = new Map<number, number>();
	for (const [year, value] of findLeafObjectives(containers.filter(isObjectiveContainer)).flatMap(
		({ payload }) => payload.wantedValues
	)) {
		sums.set(year, (sums.get(year) ?? 0) + value);
	}
	return [...sums];
}

// The wanted development: each wanted value on top of the actual value of its year, or of 0
// without one, starting from the actual value of the year before the first wanted value.
export function objectiveLine(
	wanted: Array<[number, number]>,
	actualByYear: Map<number, number>
): Array<[number, number]> {
	if (wanted.length === 0) {
		return [];
	}
	const first = Math.min(...wanted.map(([year]) => year));
	return [
		[first - 1, actualByYear.get(first - 1) ?? 0],
		...wanted.map(([year, value]): [number, number] => [
			year,
			(actualByYear.get(year) ?? 0) + value
		])
	];
}

// The effects of the measures an effect is part of, by the status of the measure: a measure that
// is done has achieved its values, one in implementation has achieved part of its planned values,
// a rejected one achieves nothing, and any other plans its values.
export function effectValues(containers: Container<AnyPayload>[]): EffectValue[] {
	return containers.filter(isEffectContainer).flatMap((effect) => {
		const measure = findAncestors(effect, containers, [
			predicates.enum['is-part-of'],
			predicates.enum['is-part-of-measure']
		]).find(isContainerWithEffect);

		if (!measure) {
			return [];
		}

		const { achievedValues, plannedValues } = effect.payload;

		switch (measure.payload.status) {
			case status.enum['status.done']:
				return achievedValues.map(([year, value]) => ({
					status: status.enum['status.done'],
					value,
					year
				}));
			case status.enum['status.in_implementation']:
				return [
					...plannedValues.map(([year, value], index) => ({
						status: status.enum['status.in_implementation'],
						value: achievedValues[index] ? value - achievedValues[index][1] : value,
						year
					})),
					...achievedValues.map(([year, value]) => ({
						status: status.enum['status.done'],
						value,
						year
					}))
				];
			case status.enum['status.rejected']:
				return plannedValues.map(([year]) => ({
					status: status.enum['status.rejected'],
					value: 0,
					year
				}));
			default:
				return plannedValues.map(([year, value]) => ({
					status: measure.payload.status,
					value,
					year
				}));
		}
	});
}

// Effects that lower the values of an indicator
export function isDecreasing(effects: EffectValue[]) {
	return effects[0]?.value < 0;
}

// The areas of the chart, to be stacked by year. The effects stack on the actual values; effects
// that lower the values stack as amounts on what is left of the actual value without them.
export function areaValues(actual: Array<[number, number]>, effects: EffectValue[]): AreaValue[] {
	if (isDecreasing(effects)) {
		return [
			...effects.map(({ status, value, year }) => ({ status, value: Math.abs(value), year })),
			...actual.map(([year, value]) => ({
				status: 'trend' as const,
				value:
					value -
					Math.abs(
						effects
							.filter((effect) => effect.year == year)
							.reduce((sum, effect) => sum + effect.value, 0)
					),
				year
			}))
		];
	}
	return [
		...effects,
		...actual.map(([year, value]) => ({ status: 'trend' as const, value, year }))
	];
}

// The order the areas stack in, from the bottom: the trend, then the effects closest to it
export function areaOrder(decreasing: boolean): AreaValue['status'][] {
	return decreasing
		? [
				'trend',
				status.enum['status.idea'],
				status.enum['status.in_planning'],
				status.enum['status.in_implementation'],
				status.enum['status.done']
			]
		: [
				'trend',
				status.enum['status.done'],
				status.enum['status.in_implementation'],
				status.enum['status.in_planning'],
				status.enum['status.idea']
			];
}
