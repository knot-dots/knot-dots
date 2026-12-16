<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { _ } from 'svelte-i18n';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import saveContainer from '$lib/client/saveContainer';
	import BooleanValueToggle from '$lib/components/BooleanValueToggle.svelte';
	import Card from '$lib/components/Card.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import CreateTemplateButton from '$lib/components/CreateTemplateButton.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import EditableFormattedText from '$lib/components/EditableFormattedText.svelte';
	import Header from '$lib/components/Header.svelte';
	import ReviewBanner from '$lib/components/ReviewBanner.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction.ts';
	import { getReviewContext } from '$lib/contexts/review.svelte';
	import {
		type ActualDataPayload,
		type AnyPayload,
		type BinaryIndicatorPayload,
		type Container,
		containerOfType,
		isActualDataContainer,
		isContainerWithEffect,
		isContainerWithObjective,
		isObjectiveContainer,
		isProgramContainer,
		isRelatedTo,
		type NewContainer,
		payloadTypes,
		titleForProgramCollection
	} from '$lib/models';
	import { reviewIndicator } from '$lib/reviewStatus';
	import { ability, applicationState } from '$lib/stores';

	interface Props {
		container: Container<BinaryIndicatorPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container = $bindable(), layout, revisions, sections }: Props = $props();

	let guid = $derived(container.guid);

	let title = $derived(container.payload.title);

	let newActualDataContainer = $derived.by(() => {
		const newActualDataContainer = containerOfType(
			payloadTypes.enum.actual_data,
			page.data.currentOrganizationalUnit ?? page.data.currentOrganization
		) as NewContainer<ActualDataPayload>;
		newActualDataContainer.payload.indicator = guid;
		newActualDataContainer.payload.title = title;
		return newActualDataContainer;
	});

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

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		onSuccess: relatedContainersQuery.refetch,
		selected: new SvelteSet<string>()
	});

	let relatedContainers = $derived(relatedContainersQuery.current ?? sections);

	const review = getReviewContext();

	let indicatorReview = $derived(
		reviewIndicator(container, relatedContainers, review.objectivesByIndicator.get(guid) ?? [])
	);

	let actualDataContainer = $derived(
		relatedContainers
			.filter(isActualDataContainer)
			.filter(({ payload }) => payload.indicator === container.guid)
			.map((c) => {
				let _ = $state(c);
				return _;
			})
			.at(0)
	);

	let addingActualData = $state(false);

	function addActualData(container: NewContainer) {
		return async (event: Event) => {
			event.stopPropagation();
			addingActualData = true;

			try {
				const response = await saveContainer(container);
				if (response.ok) {
					await relatedContainersQuery.refetch();
					await invalidate('app:containers');
				} else {
					const error = await response.json();
					alert(error.message);
				}
			} catch (error: unknown) {
				console.error(error);
			} finally {
				addingActualData = false;
			}
		};
	}

	function updateActualData(container: Container<ActualDataPayload>) {
		return async (value: boolean) => {
			container.payload.booleanValue = value;

			try {
				const response = await saveContainer(container);
				if (response.ok) {
					const updatedContainer = await response.json();
					container.revision = updatedContainer.revision;
					await invalidate('app:containers');
				} else {
					const error = await response.json();
					alert(error.message);
				}
			} catch (error: unknown) {
				console.error(error);
			}
		};
	}
</script>

{#snippet header()}
	<Header sortOptions={[]} workspaceOptions={[]}>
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

			<div class="details-section" oninput={(e) => e.stopPropagation()}>
				{#if indicatorReview}
					<ReviewBanner {...indicatorReview} />
				{/if}
				{#if $applicationState.containerDetailView.editable && !actualDataContainer && $ability.can('create', newActualDataContainer)}
					{#if addingActualData}
						<span class="loader system-primary"></span>
					{:else}
						<button onclick={addActualData(newActualDataContainer)} type="button">
							{$_('binary_indicator.add_actual_data')}
						</button>
					{/if}
				{:else if actualDataContainer}
					<BooleanValueToggle
						bind:checked={
							() => actualDataContainer?.payload.booleanValue ?? false,
							updateActualData(actualDataContainer)
						}
						disabled={!$applicationState.containerDetailView.editable ||
							!$ability.can('update', actualDataContainer)}
						label={$_('binary_indicator.actual_data')}
					/>
				{/if}
			</div>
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
