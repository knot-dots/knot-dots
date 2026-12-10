<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { resource } from 'runed';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { areaActualDataSeries, comparisonSeries } from '$lib/actualDataSeries';
	import createComparisonData from '$lib/client/createComparisonData.svelte';
	import fetchAreaSeries from '$lib/client/fetchAreaSeries';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import ChartLineIcon from '~icons/flowbite/chart-outline';
	import TableIcon from '~icons/flowbite/table-row-outline';
	import Card from '$lib/components/Card.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import CreateTemplateButton from '$lib/components/CreateTemplateButton.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import EditableFormattedText from '$lib/components/EditableFormattedText.svelte';
	import Header from '$lib/components/Header.svelte';
	import ImpactMonitoringChart from '$lib/components/ImpactMonitoringChart.svelte';
	import NewIndicatorChart from '$lib/components/NewIndicatorChart.svelte';
	import NewIndicatorTable from '$lib/components/NewIndicatorTable.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import ReviewBanner from '$lib/components/ReviewBanner.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { getReviewContext } from '$lib/contexts/review.svelte';
	import { parseExternalReference } from '$lib/kommunalAtlas';
	import {
		type AnyPayload,
		type Container,
		type IndicatorPayload,
		isContainerWithEffect,
		isContainerWithObjective,
		isEffectContainer,
		isObjectiveContainer,
		isProgramContainer,
		isRelatedTo,
		titleForProgramCollection
	} from '$lib/models';
	import { reviewIndicator } from '$lib/reviewStatus';
	import { ability, applicationState, compareState } from '$lib/stores';

	interface Props {
		container: Container<IndicatorPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container = $bindable(), layout, revisions, sections }: Props = $props();

	let guid = $derived(container.guid);

	let selectedMunicipalityGuids = $derived(
		$compareState.selectedMunicipalities.map((m) => m.guid) ?? []
	);

	let relatedContainersQuery = resource([() => guid], async ([guid], __, { signal }) => {
		return fetchRelatedContainers(
			guid,
			{
				organization: [page.data.currentOrganization.guid],
				organizationalUnit: page.data.currentOrganizationalUnit
					? [page.data.currentOrganizationalUnit.guid]
					: []
			},
			'alpha',
			{ signal }
		);
	});

	// Fetch comparison data for selected municipalities
	const comparisonData = createComparisonData({ indicatorGuids: () => [guid] });

	const review = getReviewContext();

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		onSuccess: relatedContainersQuery.refetch,
		selected: new SvelteSet<string>()
	});

	let relatedContainers = $derived(
		relatedContainersQuery.current?.filter(
			({ organizational_unit }) =>
				!organizational_unit || !selectedMunicipalityGuids.includes(organizational_unit)
		) ?? sections
	);

	let indicatorReview = $derived(
		reviewIndicator(container, relatedContainers, review.objectivesByIndicator.get(guid) ?? [])
	);

	let comparisonContainers = $derived(comparisonData.comparisonDataMap.get(guid));

	let comparison = $derived(comparisonSeries(comparisonContainers ?? [], $compareState));

	let isComparing = $derived(selectedMunicipalityGuids.length > 0);

	// The sub-areas of the administrative area of an indicator imported from the
	// Kommunal-Atlas. Whoever compares municipalities is assumed not to want the
	// areas as well, so they are neither shown nor fetched then.
	let areaSeriesQuery = resource(
		[
			() => guid,
			() =>
				!isComparing && parseExternalReference(container.payload.externalReference) !== undefined,
			() => (page.data.currentOrganizationalUnit ?? page.data.currentOrganization).guid
		],
		async ([guid, hasAreas, scope], __, { signal }) => ({
			areas: hasAreas ? await fetchAreaSeries(scope, guid, { signal }) : [],
			indicator: guid
		})
	);

	// The answer for the indicator shown before stays until the next one arrives
	let areaSeries = $derived(
		!isComparing && areaSeriesQuery.current?.indicator === guid
			? areaActualDataSeries(areaSeriesQuery.current.areas)
			: []
	);

	let hasComparisonData = $derived(
		comparisonContainers?.some(({ payload }) => payload.values.length > 0) ?? false
	);

	let viewMode = $state('chart');
</script>

{#snippet header()}
	<Header compare review sortOptions={[]} workspaceOptions={[]}>
		{#snippet settings()}
			<SettingsDropdown {container} {relatedContainers} />
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<EditableContainerDetailView bind:container {relatedContainers} {revisions}>
		{#snippet data()}
			<div class="details-section">
				{#if indicatorReview}
					<ReviewBanner {...indicatorReview} />
				{/if}
				<div class="segmented-button">
					<label class="button">
						<ChartLineIcon />
						{$_('indicator.view_mode.chart')}
						<input
							name="mode"
							oninput={(e) => e.stopPropagation()}
							type="radio"
							value="chart"
							bind:group={viewMode}
							class="is-visually-hidden"
						/>
					</label>
					<label class="button">
						<TableIcon />
						{$_('indicator.view_mode.table')}
						<input
							name="mode"
							oninput={(e) => e.stopPropagation()}
							type="radio"
							value="table"
							bind:group={viewMode}
							class="is-visually-hidden"
						/>
					</label>
				</div>

				{#if viewMode === 'chart'}
					{#if relatedContainers.some((c) => isEffectContainer(c) || isObjectiveContainer(c)) && !hasComparisonData}
						<ImpactMonitoringChart {container} {relatedContainers} showLegend />
					{:else}
						<NewIndicatorChart
							{container}
							{relatedContainers}
							series={[...comparison, ...areaSeries]}
						/>
					{/if}
				{:else}
					<NewIndicatorTable
						{areaSeries}
						{container}
						editable={$applicationState.containerDetailView.editable}
						{relatedContainers}
						comparisonSeries={comparison}
						onDataChanged={relatedContainersQuery.refetch}
					/>
				{/if}
			</div>

			{#key container.guid}
				<EditableFormattedText
					editable={$applicationState.containerDetailView.editable &&
						$ability.can('update', container)}
					label={$_('description')}
					bind:value={container.payload.description}
				/>
			{/key}
		{/snippet}

		{#snippet sections()}
			<Sections bind:container {relatedContainers} />

			{#if relatedContainers.filter(isContainerWithEffect).length > 0}
				<div class="details-section">
					<h2 class="details-heading">{$_('measures')}</h2>
					<ul class="carousel">
						{#each relatedContainers.filter(isContainerWithEffect) as measure (measure.guid)}
							<li>
								<Card container={measure} ignoreBulkActionContext />
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			{#if relatedContainers.filter(isObjectiveContainer).length > 0}
				<div class="details-section">
					<h2 class="details-heading">{$_('goals')}</h2>
					<ul class="carousel">
						{#each relatedContainers.filter(isObjectiveContainer) as objective (objective.guid)}
							{@const goal = relatedContainers
								.filter(isContainerWithObjective)
								.find(isRelatedTo(objective))}
							{#if goal}
								<li>
									<Card container={goal} ignoreBulkActionContext />
								</li>
							{/if}
						{/each}
					</ul>
				</div>
			{/if}

			{#if relatedContainers.filter(isProgramContainer).length > 0}
				<div class="details-section">
					<h2 class="details-heading">
						{titleForProgramCollection(relatedContainers.filter(isProgramContainer))}
					</h2>
					<ul class="carousel">
						{#each relatedContainers.filter(isProgramContainer) as program (program.guid)}
							<li>
								<Card container={program} ignoreBulkActionContext />
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		{/snippet}

		{#snippet footer()}
			<footer class="footer-action-bar">
				<CreateCopyButton {container} />
				<CreateTemplateButton {container} />
			</footer>
		{/snippet}
	</EditableContainerDetailView>
{/snippet}

{@render layout(header, main)}

<style>
	.segmented-button {
		margin-bottom: 1rem;
	}

	.segmented-button .button {
		border-color: var(--color-blue-gray-200);
	}

	.segmented-button * {
		color: var(--color-blue-gray-800);
		font-size: 0.875rem;
		font-style: normal;
		font-weight: 500;
		line-height: 125%;
	}

	.segmented-button > .button:has(input:checked) {
		background-color: var(--color-blue-gray-800);
		border-color: var(--color-blue-gray-800);
		color: var(--color-white);
	}
</style>
