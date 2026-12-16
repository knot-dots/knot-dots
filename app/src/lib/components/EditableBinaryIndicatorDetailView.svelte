<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { _ } from 'svelte-i18n';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import fetchContainers from '$lib/client/fetchContainers';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import saveContainer from '$lib/client/saveContainer';
	import BooleanValueToggle from '$lib/components/BooleanValueToggle.svelte';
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
		type NewContainer,
		payloadTypes,
		predicates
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

	let organization = $derived(page.data.currentOrganization.guid);
	let organizationalUnit = $derived(page.data.currentOrganizationalUnit?.guid);

	let relatedContainersQuery = resource(
		[() => guid, () => organization, () => organizationalUnit],
		async ([guid, organization, organizationalUnit], _, { signal }) => {
			const [actualData, sections, objectivesAndEffects] = await Promise.all([
				fetchContainers(
					{
						organization: [organization],
						...(organizationalUnit ? { organizationalUnit: [organizationalUnit] } : {}),
						payloadType: [payloadTypes.enum.actual_data],
						indicator: [guid]
					},
					'alpha',
					{ signal }
				),
				fetchRelatedContainers(
					guid,
					{ organization: [organization], relationType: [predicates.enum['is-section-of']] },
					'alpha',
					{ signal }
				),
				// Tell whether the organization has set its own targets. Restricting the
				// payload types keeps out the actual data of other organizational units,
				// which the relations would otherwise bring along.
				fetchRelatedContainers(
					guid,
					{
						organization: [organization],
						payloadType: [payloadTypes.enum.objective, payloadTypes.enum.effect],
						relationType: [predicates.enum['is-objective-for'], predicates.enum['is-measured-by']]
					},
					'alpha',
					{ signal }
				)
			]);
			return [...actualData, ...sections, ...objectivesAndEffects];
		}
	);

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
