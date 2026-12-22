<script lang="ts">
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import type { ActualDataSeries } from '$lib/actualDataSeries';
	import kommunalAtlasLogo from '$lib/assets/logos/kommunal-atlas.svg';
	import wegweiserKommuneLogo from '$lib/assets/logos/wegweiser-kommune.png';
	import saveContainer from '$lib/client/saveContainer';
	import type {
		EditableTableDataRow,
		EditableTableSection,
		EditableTableValue
	} from '$lib/components/EditableTable.svelte';
	import EditableTable from '$lib/components/EditableTable.svelte';
	import { kommunalAtlasSource } from '$lib/kommunalAtlas';
	import {
		type ActualDataPayload,
		type Container,
		containerOfType,
		findAncestors,
		findLeafObjectives,
		findOverallObjective,
		type IndicatorPayload,
		isActualDataContainer,
		isContainerWithEffect,
		isContainerWithObjective,
		isEffectContainer,
		isObjectiveContainer,
		type MeasurePayload,
		type NewContainer,
		payloadTypes,
		predicates,
		type SimpleMeasurePayload,
		status
	} from '$lib/models';
	import { hasPart } from '$lib/relations';
	import { overlayURL } from '$lib/overlays';
	import { mayCreateContainer } from '$lib/stores';
	import { statusColors } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';
	import { _ } from 'svelte-i18n';

	interface Props {
		areaSeries?: ActualDataSeries[];
		container: Container<IndicatorPayload>;
		editable?: boolean;
		relatedContainers?: Container[];
		comparisonSeries?: ActualDataSeries[];
		onDataChanged?: () => void;
	}

	let {
		areaSeries = [],
		container,
		editable = false,
		relatedContainers = [],
		comparisonSeries = [],
		onDataChanged
	}: Props = $props();

	const currentOrgUnitName = $derived(page.data.currentOrganizationalUnit?.payload.name);

	// An organizational unit without a logo of its own goes by the one of its
	// organization
	const organizationContextLogo = $derived.by(() => {
		const image =
			page.data.currentOrganizationalUnit?.payload.image ??
			page.data.currentOrganization.payload.image;
		return image ? transformFileURL(image) : undefined;
	});

	const hasComparisonData = $derived(comparisonSeries.length > 0);

	// The logos of the sources that actual data is imported from, by the name
	// stored with the data
	const sourceLogos = new Map([
		[kommunalAtlasSource, kommunalAtlasLogo],
		['Wegweiser Kommune', wegweiserKommuneLogo]
	]);

	const measureStatuses = [
		status.enum['status.done'],
		status.enum['status.in_implementation'],
		status.enum['status.in_planning'],
		status.enum['status.idea']
	];

	let addingCustomActualData = $state(false);

	let actualDataContainers = $derived(
		relatedContainers
			.filter(isActualDataContainer)
			.filter(({ payload }) => payload.indicator === container.guid)
			.toSorted((a, b) => (a.payload.source ? (b.payload.source ? 0 : -1) : 1))
			.map((c) => {
				let _ = $state(c);
				return _;
			})
	);

	let customActualDataContainer = $derived(
		actualDataContainers.find(({ payload }) => !payload.source)
	);

	let actualValuesByYear = $derived(
		actualDataContainers.map(({ payload }) => new Map(payload.values ?? []))
	);

	let overallObjectiveByYear = $derived.by(() => {
		const overallObjective =
			findOverallObjective(container, relatedContainers)?.payload.wantedValues.map(
				([year, value]) => [year, (actualValuesByYear[0]?.get(year) ?? 0) + value]
			) ?? [];
		return new Map(overallObjective as Array<[number, number]>);
	});

	let objectivesByYear = $derived.by(() => {
		const objectives = findLeafObjectives(relatedContainers.filter(isObjectiveContainer))
			.flatMap(({ payload }) => payload.wantedValues)
			.map(([year, value]) => ({ year, value }))
			.reduce(
				(accumulator, currentValue) => {
					const groupIndex = accumulator.findIndex(({ year }) => currentValue.year == year);
					return groupIndex > -1
						? [
								...accumulator.slice(0, groupIndex),
								{
									year: currentValue.year,
									value: currentValue.value + accumulator[groupIndex].value
								},
								...accumulator.slice(groupIndex + 1)
							]
						: [
								...accumulator,
								{
									year: currentValue.year,
									value: currentValue.value
								}
							];
				},
				[] as Array<{ year: number; value: number }>
			)
			.map(({ year, value }) => [year, (actualValuesByYear[0]?.get(year) ?? 0) + value]);

		return new Map(objectives as Array<[number, number]>);
	});

	let effectContainers = $derived(relatedContainers.filter(isEffectContainer));

	let measureContainers = $derived(relatedContainers.filter(isContainerWithEffect));

	let effects = $derived.by(() => {
		return effectContainers
			.map((c) => {
				const measure = findAncestors(c, relatedContainers, [
					predicates.enum['is-part-of'],
					predicates.enum['is-part-of-measure']
				]).find(isContainerWithEffect);

				if (!measure) {
					return {
						values: []
					};
				}

				switch (measure.payload.status) {
					case status.enum['status.done']:
						return {
							values: c.payload.achievedValues.map(([year, value]) => ({
								year,
								value,
								status: measure.payload.status
							}))
						};
					case status.enum['status.in_implementation']:
						return {
							values: c.payload.plannedValues.map(([year, value], index) => ({
								year,
								value: c.payload.achievedValues[index]
									? value - c.payload.achievedValues[index][1]
									: value,
								status: measure.payload.status
							}))
						};
					case status.enum['status.rejected']:
						return {
							values: c.payload.plannedValues.map(([year]) => ({
								year,
								value: 0,
								status: measure.payload.status
							}))
						};
					default:
						return {
							values: c.payload.plannedValues.map(([year, value]) => ({
								year: year,
								value: value,
								status: measure.payload.status
							}))
						};
				}
			})
			.flatMap(({ values }) => values)
			.reduce(
				(accumulator, currentValue) => {
					const groupIndex = accumulator.findIndex(
						({ status, year }) => currentValue.status == status && currentValue.year == year
					);
					return groupIndex > -1
						? [
								...accumulator.slice(0, groupIndex),
								{
									status: currentValue.status,
									year: currentValue.year,
									value: currentValue.value + accumulator[groupIndex].value
								},
								...accumulator.slice(groupIndex + 1)
							]
						: [
								...accumulator,
								{
									status: currentValue.status,
									year: currentValue.year,
									value: currentValue.value
								}
							];
				},
				[] as Array<{ year: number; value: number; status: string }>
			);
	});

	function valuesFromMap(valuesByYear: Map<number, number>): EditableTableValue[] {
		return [...valuesByYear.entries()].map(([year, value]) => ({ year, value }));
	}

	function getMeasureValuesByYear(
		measure: Container<MeasurePayload | SimpleMeasurePayload>
	): EditableTableValue[] {
		const valuesByYear = new Map(
			effectContainers
				.filter((c) =>
					findAncestors(c, relatedContainers, [
						predicates.enum['is-part-of'],
						predicates.enum['is-part-of-measure']
					]).some(({ guid }) => guid === measure.guid)
				)
				.map(({ payload }) => {
					switch (measure.payload.status) {
						case status.enum['status.done']:
							return {
								values: payload.achievedValues.map(([year, value]) => ({
									year: year,
									value: value
								}))
							};
						case status.enum['status.in_implementation']:
							return {
								values: payload.plannedValues.map(([year, value], index) => ({
									year: year,
									value: payload.achievedValues[index]
										? value - payload.achievedValues[index][1]
										: value
								}))
							};
						case status.enum['status.rejected']:
							return {
								values: payload.plannedValues.map(([year]) => ({
									year,
									value: 0
								}))
							};
						default:
							return {
								values: payload.plannedValues.map(([year, value]) => ({
									year: year,
									value: value
								}))
							};
					}
				})
				.flatMap(({ values }) => values)
				.reduce(
					(accumulator, currentValue) => {
						const groupIndex = accumulator.findIndex(({ year }) => currentValue.year == year);
						return groupIndex > -1
							? [
									...accumulator.slice(0, groupIndex),
									{
										year: currentValue.year,
										value: currentValue.value + accumulator[groupIndex].value
									},
									...accumulator.slice(groupIndex + 1)
								]
							: [
									...accumulator,
									{
										year: currentValue.year,
										value: currentValue.value
									}
								];
					},
					[] as Array<{ year: number; value: number }>
				)
				.map(({ year, value }) => [year, value] as [number, number])
		);

		return valuesFromMap(valuesByYear);
	}

	// A series that is shown but not edited here. A municipality may have several
	// series, so the key of a series alone does not tell its row apart.
	function seriesRow(
		{ color, key, label, source, values }: ActualDataSeries,
		index: number
	): EditableTableDataRow {
		return {
			id: `${key}/${index}`,
			container,
			label,
			subtitle: source,
			dotColor: color,
			editable: false,
			values: values.map(([year, value]) => ({ year, value }))
		};
	}

	// Imported actual data goes by its source, with the logo of the source if
	// there is one. While municipalities are compared it goes by the name of the
	// organization context, as the municipalities compared with go by theirs.
	// Custom actual data carries the logo of the organization context.
	function actualDataRow(actualData: Container<ActualDataPayload>): EditableTableDataRow {
		const { source, title } = actualData.payload;
		if (!source) {
			return {
				id: actualData.guid,
				container: actualData,
				label: $_('indicator.table.custom_actual_data'),
				dotColor: 'var(--color-gray-200)',
				logo: organizationContextLogo,
				logoFit: 'contain',
				editable
			};
		}
		return {
			id: actualData.guid,
			container: actualData,
			dotColor: 'var(--color-teal-600)',
			editable: false,
			...(hasComparisonData
				? { label: currentOrgUnitName ?? title, subtitle: source }
				: { label: source, logo: sourceLogos.get(source) })
		};
	}

	let sections = $derived.by((): EditableTableSection[] => {
		const fromKommunalAtlas = actualDataContainers.filter(
			({ payload }) => payload.source === kommunalAtlasSource
		);

		// The sub-areas follow the values of the administrative area as a whole.
		// Without such values a row stands in to name their source.
		const areaRows: EditableTableSection['rows'] = areaSeries.map((series, index) => ({
			...seriesRow(series, index),
			indented: true
		}));
		if (areaRows.length > 0 && fromKommunalAtlas.length === 0) {
			areaRows.unshift({
				type: 'group',
				id: 'kommunal-atlas',
				label: kommunalAtlasSource,
				logo: kommunalAtlasLogo
			});
		}

		const actualDataRows: EditableTableSection['rows'] = [
			...actualDataContainers
				.filter(({ payload }) => payload.source && payload.source !== kommunalAtlasSource)
				.map(actualDataRow),
			...fromKommunalAtlas.map(actualDataRow),
			...areaRows,
			...actualDataContainers.filter(({ payload }) => !payload.source).map(actualDataRow)
		];

		if (
			editable &&
			!customActualDataContainer &&
			$mayCreateContainer(
				payloadTypes.enum.actual_data,
				page.data.currentOrganizationalUnit ?? page.data.currentOrganization
			)
		) {
			actualDataRows.push({
				type: 'action',
				id: 'add-custom-actual-data',
				label: $_('indicator.table.add_custom_actual_data'),
				onAction: addCustomActualData,
				disabled: addingCustomActualData,
				loading: addingCustomActualData
			});
		}

		const comparisonRows: EditableTableSection['rows'] = comparisonSeries.map(seriesRow);

		const goalRows: EditableTableDataRow[] = [
			{
				id: 'overall-objective',
				container,
				label: $_('indicator.table.overall_objective'),
				dotColor: 'var(--color-gray-900)',
				values: valuesFromMap(overallObjectiveByYear)
			},
			{
				id: 'objective-total',
				container,
				label: $_('indicator.table.objectives'),
				dotColor: 'var(--color-indigo-500)',
				values: valuesFromMap(objectivesByYear)
			},
			...relatedContainers.filter(isContainerWithObjective).map((objectiveContainer) => ({
				id: objectiveContainer.guid,
				container: objectiveContainer,
				label: objectiveContainer.payload.title,
				href: overlayURL(page.data, objectiveContainer.guid),
				dotColor: 'var(--color-indigo-200)',
				values: valuesFromMap(
					new Map(
						findLeafObjectives(
							hasPart(objectiveContainer, relatedContainers.filter(isObjectiveContainer))
						).flatMap(({ payload }) => payload.wantedValues)
					)
				),
				indented: true
			}))
		];

		const measureRows: EditableTableDataRow[] = measureStatuses.flatMap((currentStatus) => {
			const colorName = statusColors.get(currentStatus) ?? 'gray';
			const totalValuesByYear = new Map(
				effects
					.filter((effect) => effect.status === currentStatus)
					.map(({ year, value }) => [year, value] as [number, number])
			);

			return [
				{
					id: `status-total-${currentStatus}`,
					container,
					label: $_(`indicator.table.${currentStatus}`),
					dotColor: `var(--color-${colorName}-500)`,
					values: valuesFromMap(totalValuesByYear)
				},
				...measureContainers
					.filter(({ payload }) => payload.status === currentStatus)
					.map((measure) => ({
						id: measure.guid,
						container: measure,
						label: measure.payload.title,
						href: overlayURL(page.data, measure.guid),
						dotColor: `var(--color-${colorName}-200)`,
						values: getMeasureValuesByYear(measure),
						indented: true
					}))
			];
		});

		return [
			{
				heading: $_('indicator.table.actual_data'),
				rows: actualDataRows
			},
			...(hasComparisonData
				? [
						{
							heading: $_('indicator.table.comparison_data'),
							rows: comparisonRows
						}
					]
				: [
						{
							heading: $_('goals'),
							rows: goalRows
						},
						{
							heading: $_('measures'),
							rows: measureRows
						}
					])
		];
	});

	function getEntries(containerToRead: Container<ActualDataPayload>): EditableTableValue[] {
		return containerToRead.payload.values.map(([year, value]) => ({ year, value }));
	}

	function setEntry(
		containerToUpdate: Container<ActualDataPayload>,
		year: number,
		value: number | null
	) {
		if (value === null) {
			containerToUpdate.payload.values = containerToUpdate.payload.values.filter(
				([entryYear]) => entryYear !== year
			);
			return;
		}

		const entryIndex = containerToUpdate.payload.values.findIndex(
			([entryYear]) => entryYear === year
		);
		if (entryIndex > -1) {
			containerToUpdate.payload.values[entryIndex] = [year, value];
			return;
		}

		containerToUpdate.payload.values = [
			...containerToUpdate.payload.values,
			[year, value] as [number, number]
		].toSorted((a, b) => a[0] - b[0]);
	}

	async function addCustomActualData() {
		addingCustomActualData = true;

		const newActualDataContainer = containerOfType(
			payloadTypes.enum.actual_data,
			page.data.currentOrganizationalUnit ?? page.data.currentOrganization
		) as NewContainer<ActualDataPayload>;

		newActualDataContainer.payload = {
			...newActualDataContainer.payload,
			indicator: container.guid,
			title: container.payload.title,
			values: []
		};

		try {
			const response = await saveContainer(newActualDataContainer);
			if (!response.ok) {
				const error = await response.json();
				alert(error.message);
				return;
			}

			onDataChanged?.();
		} catch (error: unknown) {
			console.error(error);
		} finally {
			addingCustomActualData = false;
		}
	}

	async function handleSave(
		containerToSave: Container<ActualDataPayload>
	): Promise<{ guid: string; revision: number }> {
		const response = await saveContainer(containerToSave);
		if (!response.ok) {
			const error = await response.json();
			throw new Error(error.message);
		}

		const updatedContainer = await response.json();
		await invalidate('app:containers');
		return { guid: updatedContainer.guid, revision: updatedContainer.revision };
	}
</script>

<EditableTable
	title={container.payload.title}
	titleUnit={$_(container.payload.unit)}
	columnLabel={$_('table.data_object')}
	yearLabel={$_('table.in_years')}
	addYearLabel={$_('table.add_column_right')}
	variant="teal"
	{sections}
	getEntries={(containerToRead) => getEntries(containerToRead as Container<ActualDataPayload>)}
	setEntry={(containerToUpdate, year, value) =>
		setEntry(containerToUpdate as Container<ActualDataPayload>, year, value)}
	onSave={(containerToSave) => handleSave(containerToSave as Container<ActualDataPayload>)}
/>
