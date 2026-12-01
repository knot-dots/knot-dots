<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { cubicInOut } from 'svelte/easing';
	import { createDisclosure } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { slide } from 'svelte/transition';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronUp from '~icons/flowbite/chevron-up-outline';
	import { page } from '$app/state';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import requestSubmit from '$lib/client/requestSubmit';
	import BooleanValueToggle from '$lib/components/BooleanValueToggle.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import EditableFormattedText from '$lib/components/EditableFormattedText.svelte';
	import EditableTendency from '$lib/components/EditableTendency.svelte';
	import EffectChart from '$lib/components/EffectChart.svelte';
	import Header from '$lib/components/Header.svelte';
	import ObjectiveOrEffectReviewBanner from '$lib/components/ObjectiveOrEffectReviewBanner.svelte';
	import RelationButton from '$lib/components/RelationButton.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import YearlyValuesEditor from '$lib/components/YearlyValuesEditor.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		type Container,
		type EffectPayload,
		isBinaryIndicatorContainer,
		predicates
	} from '$lib/models';
	import { indicatorOf } from '$lib/reviewStatus';
	import { ability, applicationState } from '$lib/stores';

	interface Props {
		container: Container<EffectPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container = $bindable(), layout, revisions, sections }: Props = $props();

	let guid = $derived(container.guid);

	let organization = $derived(container.organization);

	let relatedContainersQuery = resource(
		[() => guid, () => organization],
		async ([guid, organization], _, { signal }) =>
			fetchRelatedContainers(
				guid,
				{
					organization: [organization],
					relationType: [
						predicates.enum['is-consistent-with'],
						predicates.enum['is-equivalent-to'],
						predicates.enum['is-inconsistent-with'],
						predicates.enum['is-measured-by'],
						predicates.enum['is-objective-for'],
						predicates.enum['is-part-of'],
						predicates.enum['is-part-of-category'],
						predicates.enum['is-section-of']
					]
				},
				'alpha',
				{ signal }
			)
	);

	let relatedContainers = $derived(relatedContainersQuery.current ?? sections);

	const disclosure = createDisclosure({});

	let indicator = $derived(indicatorOf(container, relatedContainers));

	// Achieved values are expected for exactly the years of the planned values,
	// so both are edited together, in rows.
	let yearlyValues = $derived(
		container.payload.plannedValues.map(([year, planned], index): [number, ...number[]] => [
			year,
			planned,
			container.payload.achievedValues[index]?.[1] ?? 0
		])
	);

	function setYearlyValues(rows: Array<[number, ...number[]]>) {
		container.payload.plannedValues = rows.map(([year, planned]): [number, number] => [
			year,
			planned
		]);
		container.payload.achievedValues = rows.map(([year, , achieved]): [number, number] => [
			year,
			achieved
		]);
	}
</script>

{#snippet header()}
	<Header review sortOptions={[]} workspaceOptions={[]}>
		{#snippet settings()}
			<SettingsDropdown {container} {relatedContainers} />
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<EditableContainerDetailView bind:container {relatedContainers} {revisions}>
		{#snippet data()}
			{#key container.guid}
				<EditableFormattedText
					editable={$applicationState.containerDetailView.editable &&
						$ability.can('update', container)}
					label={$_('description')}
					bind:value={container.payload.description}
				/>
			{/key}

			<ObjectiveOrEffectReviewBanner {container} {relatedContainers} />

			{#if indicator}
				{#if isBinaryIndicatorContainer(indicator)}
					<div class="details-section">
						<BooleanValueToggle
							bind:checked={
								() => container.payload.booleanValue ?? false,
								(v) => (container.payload.booleanValue = v)
							}
							disabled={!$applicationState.containerDetailView.editable ||
								!$ability.can('update', container)}
						/>
					</div>
				{:else if !isBinaryIndicatorContainer(indicator)}
					{#if createFeatureDecisions(page.data.features).useTendentialObjectivesAndEffects()}
						<div class="details-section">
							<h2 class="details-heading">{$_('effect.tendency')}</h2>

							<EditableTendency
								{container}
								editable={$applicationState.containerDetailView.editable &&
									$ability.can('update', container)}
							/>
						</div>
					{/if}

					<div class="details-section">
						{#if $applicationState.containerDetailView.editable && $ability.can('update', container)}
							<div class="disclosure">
								<button class="disclosure-button" type="button" use:disclosure.button>
									<span>
										<small>{$_('indicator.table.edit')}</small>
										<strong>{indicator.payload.title} ({$_(indicator.payload.unit ?? '')})</strong>
									</span>
									{#if $disclosure.expanded}<ChevronUp />{:else}<ChevronDown />{/if}
								</button>

								{#if $disclosure.expanded}
									<div
										transition:slide={{ duration: 125, easing: cubicInOut }}
										use:disclosure.panel
									>
										<YearlyValuesEditor
											columns={[
												$_('indicator.effect.planned_values'),
												$_('indicator.effect.achieved_values')
											]}
											onchange={requestSubmit}
											bind:value={() => yearlyValues, setYearlyValues}
										/>
									</div>
								{/if}
							</div>
						{/if}

						<EffectChart {container} {relatedContainers} showLegend />
					</div>
				{/if}
			{/if}
		{/snippet}

		{#snippet footer()}
			<footer class="footer-action-bar">
				<RelationButton {container} />
			</footer>
		{/snippet}
	</EditableContainerDetailView>
{/snippet}

{@render layout(header, main)}

<style>
	.disclosure {
		margin-bottom: 1rem;
	}
</style>
