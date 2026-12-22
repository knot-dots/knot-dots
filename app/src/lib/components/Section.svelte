<script lang="ts">
	import { SHADOW_ITEM_MARKER_PROPERTY_NAME } from 'svelte-dnd-action';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import type { TemplateAvailability } from '$lib/client/createScopedTemplateAvailability.svelte';
	import requestSubmit from '$lib/client/requestSubmit';
	import saveContainer from '$lib/client/saveContainer';
	import AddSectionMenu from '$lib/components/AddSectionMenu.svelte';
	import DemographicDataSection from '$lib/components/DemographicDataSection.svelte';
	import DraggableActionBar from '$lib/components/DraggableActionBar.svelte';
	import EditableChapterSection from '$lib/components/EditableChapterSection.svelte';
	import EditableCustomCollection from '$lib/components/EditableCustomCollection.svelte';
	import EditableEffectCollection from '$lib/components/EditableEffectCollection.svelte';
	import EditableFileCollection from '$lib/components/EditableFileCollection.svelte';
	import EditableGoalCollection from '$lib/components/EditableGoalCollection.svelte';
	import EditableHtmlSection from '$lib/components/EditableHtmlSection.svelte';
	import EditableImageSection from '$lib/components/EditableImageSection.svelte';
	import EditableIndicatorCollection from '$lib/components/EditableIndicatorCollection.svelte';
	import EditableIndicatorDashboard from '$lib/components/EditableIndicatorDashboard.svelte';
	import EditableIndicatorListFigures from '$lib/components/EditableIndicatorListFigures.svelte';
	import EditableInlineHelpSection from '$lib/components/EditableInlineHelpSection.svelte';
	import EditableMapSection from '$lib/components/EditableMapSection.svelte';
	import EditableMeasureCollection from '$lib/components/EditableMeasureCollection.svelte';
	import EditableObjectiveCollection from '$lib/components/EditableObjectiveCollection.svelte';
	import EditableProgramCollection from '$lib/components/EditableProgramCollection.svelte';
	import EditableProgramPartSection from '$lib/components/EditableProgramPartSection.svelte';
	import EditableProgressSection from '$lib/components/EditableProgressSection.svelte';
	import EditableRelationCollection from '$lib/components/EditableRelationCollection.svelte';
	import EditableResourceCollection from '$lib/components/EditableResourceCollection.svelte';
	import EditableResourceDataCollection from '$lib/components/EditableResourceDataCollection.svelte';
	import EditableSummarySection from '$lib/components/EditableSummarySection.svelte';
	import EditableTaskCollection from '$lib/components/EditableTaskCollection.svelte';
	import EditableTextSection from '$lib/components/EditableTextSection.svelte';
	import EditableTeaserCollection from '$lib/components/EditableTeaserCollection.svelte';
	import EditableTeaserSection from '$lib/components/EditableTeaserSection.svelte';
	import IgniteVideoSection from '$lib/components/IgniteVideoSection.svelte';
	import ReadonlyAdministrativeAreaBasicDataSection from '$lib/components/ReadonlyAdministrativeAreaBasicDataSection.svelte';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		type Container,
		isAdministrativeAreaBasicDataContainer,
		isChapterContainer,
		isContainerWithProgress,
		isContainerWithSummary,
		isCustomCollectionContainer,
		isDemographicDataContainer,
		isEffectCollectionContainer,
		isFileCollectionContainer,
		isGoalCollectionContainer,
		isGoalContainer,
		isHtmlContainer,
		isIgniteVideoContainer,
		isImageContainer,
		isIndicatorCollectionContainer,
		isIndicatorDashboardContainer,
		isIndicatorListContainer,
		isIndicatorListFiguresContainer,
		isInlineHelpTextContainer,
		isKnowledgeContainer,
		isMapContainer,
		isMeasureCollectionContainer,
		isMeasureContainer,
		isObjectiveCollectionContainer,
		isOrganizationalUnitContainer,
		isOrganizationContainer,
		isProgramCollectionContainer,
		isProgramContainer,
		isProgressContainer,
		isRelationCollectionContainer,
		isResourceCollectionContainer,
		isResourceDataCollectionContainer,
		isRuleContainer,
		isSimpleMeasureContainer,
		isSummaryContainer,
		isTaskCollectionContainer,
		isTeaserCollectionContainer,
		isTeaserLikeContainer,
		isTextContainer,
		payloadTypes
	} from '$lib/models';
	import type { SectionChoice } from '$lib/sectionCatalog';
	import { ability, mayCreateContainer } from '$lib/stores';

	interface Props {
		container: Container<AnyPayload> & { [SHADOW_ITEM_MARKER_PROPERTY_NAME]?: string };
		editable?: boolean;
		handleAddSection: (choice: SectionChoice) => void;
		heading?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		parentContainer: Container<AnyPayload>;
		preview?: boolean;
		relatedContainers: Container<AnyPayload>[];
		sortable?: boolean;
		templateAvailability?: TemplateAvailability;
	}

	let {
		container = $bindable(),
		editable: editableOverride,
		handleAddSection,
		heading = 'h2',
		parentContainer = $bindable(),
		preview = false,
		relatedContainers = $bindable(),
		sortable = true,
		templateAvailability
	}: Props = $props();

	const editMode = getEditModeContext();

	let editable = $derived(editableOverride ?? editMode.editable);
	let isShadowItem = $derived(SHADOW_ITEM_MARKER_PROPERTY_NAME in container);
	let isInlineHelpSection = $derived(isInlineHelpTextContainer(container));

	const handleSubmit = autoSave(2000);

	function stopPropagation(fn: (event: Event) => void) {
		return function (this: Event, event: Event) {
			event.stopPropagation();
			fn.call(this, event);
		};
	}

	function autoSave(delay: number) {
		let timer: ReturnType<typeof setTimeout>;

		return (container: Container<AnyPayload>) => (event: SubmitEvent) => {
			event.preventDefault();
			clearTimeout(timer);
			timer = setTimeout(async () => {
				const response = await saveContainer(container);
				if (response.ok) {
					const updatedContainer = await response.json();
					container.revision = updatedContainer.revision;
					await invalidate('app:containers');
				} else {
					const error = await response.json();
					alert(error.message);
				}
			}, delay);
		};
	}
</script>

{#snippet content()}
	<section
		class="details-section"
		class:details-section--inline-help={isInlineHelpSection && editable}
	>
		<!-- The add menu is offered to anyone who may create sections here — text
			is its unconditional first option — while sorting requires the update
			grant on the section itself. -->
		{#if editable && ($ability.can('update', container) || $mayCreateContainer(payloadTypes.enum.text, parentContainer))}
			<DraggableActionBar {container} draggable={sortable && $ability.can('update', container)}>
				{#snippet actions()}
					<AddSectionMenu
						bind:relatedContainers
						bind:parentContainer
						compact
						{handleAddSection}
						{templateAvailability}
					/>
				{/snippet}
			</DraggableActionBar>
		{/if}

		{#if isAdministrativeAreaBasicDataContainer(container) && (isOrganizationContainer(parentContainer) || isOrganizationalUnitContainer(parentContainer))}
			<ReadonlyAdministrativeAreaBasicDataSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isGoalContainer(container) && isProgramContainer(parentContainer)}
			<EditableProgramPartSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
				{preview}
			/>
		{:else if isKnowledgeContainer(container) && isProgramContainer(parentContainer)}
			<EditableProgramPartSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
				{preview}
			/>
		{:else if isMeasureContainer(container) && isProgramContainer(parentContainer)}
			<EditableProgramPartSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
				{preview}
			/>
		{:else if isRuleContainer(container) && isProgramContainer(parentContainer)}
			<EditableProgramPartSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
				{preview}
			/>
		{:else if isSimpleMeasureContainer(container) && isProgramContainer(parentContainer)}
			<EditableProgramPartSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
				{preview}
			/>
		{:else if isChapterContainer(container)}
			<EditableChapterSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
			/>
		{:else if isCustomCollectionContainer(container)}
			<EditableCustomCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isDemographicDataContainer(container) && isOrganizationalUnitContainer(parentContainer)}
			<DemographicDataSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isEffectCollectionContainer(container) && (isGoalContainer(parentContainer) || isMeasureContainer(parentContainer) || isSimpleMeasureContainer(parentContainer))}
			<EditableEffectCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isFileCollectionContainer(container)}
			<EditableFileCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isGoalCollectionContainer(container)}
			<EditableGoalCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isHtmlContainer(container)}
			<EditableHtmlSection bind:container bind:parentContainer bind:relatedContainers {editable} />
		{:else if isIndicatorCollectionContainer(container)}
			<EditableIndicatorCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isIndicatorDashboardContainer(container)}
			<EditableIndicatorDashboard
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isIndicatorListFiguresContainer(container) && isIndicatorListContainer(parentContainer)}
			<EditableIndicatorListFigures
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isMapContainer(container) && (isOrganizationContainer(parentContainer) || isOrganizationalUnitContainer(parentContainer))}
			<EditableMapSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isMeasureCollectionContainer(container)}
			<EditableMeasureCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isObjectiveCollectionContainer(container) && isGoalContainer(parentContainer)}
			<EditableObjectiveCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isProgramCollectionContainer(container)}
			<EditableProgramCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isProgressContainer(container) && isContainerWithProgress(parentContainer)}
			<EditableProgressSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isRelationCollectionContainer(container)}
			<EditableRelationCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isResourceDataCollectionContainer(container) && createFeatureDecisions(page.data.features).useResourcePlanning()}
			<EditableResourceDataCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isResourceCollectionContainer(container)}
			<EditableResourceCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isSummaryContainer(container) && isContainerWithSummary(parentContainer)}
			<EditableSummarySection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
			/>
		{:else if isTaskCollectionContainer(container)}
			<EditableTaskCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				fetchDisabled={preview}
				{heading}
			/>
		{:else if isInlineHelpTextContainer(container) && editable}
			<EditableInlineHelpSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={!isShadowItem}
			/>
		{:else if isTextContainer(container) && !isInlineHelpSection}
			<EditableTextSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				editable={editable && !isShadowItem}
				{heading}
			/>
		{:else if isTeaserLikeContainer(container)}
			<EditableTeaserSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isImageContainer(container)}
			<EditableImageSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isIgniteVideoContainer(container)}
			<IgniteVideoSection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				{heading}
			/>
		{:else if isTeaserCollectionContainer(container)}
			<EditableTeaserCollection
				bind:container
				bind:parentContainer
				bind:relatedContainers
				{editable}
				fetchDisabled={isShadowItem || preview}
				{heading}
			/>
		{/if}
	</section>
{/snippet}

<form
	oninput={editable ? stopPropagation(requestSubmit) : undefined}
	onsubmit={editable ? handleSubmit(container) : undefined}
	novalidate
>
	{@render content()}
</form>

<style>
	.details-section {
		position: relative;
	}

	.details-section--inline-help {
		background: var(--color-yellow-025);
		border: 1px solid var(--color-yellow-200);
	}
</style>
