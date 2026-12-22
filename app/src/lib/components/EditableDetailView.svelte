<script lang="ts">
	import { Collapsible } from 'melt/builders';
	import type { Snippet } from 'svelte';
	import EditableBinaryIndicatorDetailView from '$lib/components/EditableBinaryIndicatorDetailView.svelte';
	import EditableCategoryDetailView from '$lib/components/EditableCategoryDetailView.svelte';
	import EditableEffectDetailView from '$lib/components/EditableEffectDetailView.svelte';
	import EditableEventDetailView from '$lib/components/EditableEventDetailView.svelte';
	import EditableGoalDetailView from '$lib/components/EditableGoalDetailView.svelte';
	import EditableHelpDetailView from '$lib/components/EditableHelpDetailView.svelte';
	import EditableIndicatorCardDetailView from '$lib/components/EditableIndicatorCardDetailView.svelte';
	import EditableIndicatorDetailView from '$lib/components/EditableIndicatorDetailView.svelte';
	import EditableIndicatorListDetailView from '$lib/components/EditableIndicatorListDetailView.svelte';
	import EditableKnowledgeDetailView from '$lib/components/EditableKnowledgeDetailView.svelte';
	import EditableMeasureDetailView from '$lib/components/EditableMeasureDetailView.svelte';
	import EditableOrganizationDetailView from '$lib/components/EditableOrganizationDetailView.svelte';
	import EditableOrganizationalUnitDetailView from '$lib/components/EditableOrganizationalUnitDetailView.svelte';
	import EditableObjectiveDetailView from '$lib/components/EditableObjectiveDetailView.svelte';
	import EditablePageDetailView from '$lib/components/EditablePageDetailView.svelte';
	import EditablePostDetailView from '$lib/components/EditablePostDetailView.svelte';
	import EditableProgramDetailView from '$lib/components/EditableProgramDetailView.svelte';
	import EditableReportDetailView from '$lib/components/EditableReportDetailView.svelte';
	import EditableResourceDetailView from '$lib/components/EditableResourceDetailView.svelte';
	import EditableResourceDataDetailView from '$lib/components/EditableResourceDataDetailView.svelte';
	import EditableResourceV2DetailView from '$lib/components/EditableResourceV2DetailView.svelte';
	import EditableRuleDetailView from '$lib/components/EditableRuleDetailView.svelte';
	import EditableTaskDetailView from '$lib/components/EditableTaskDetailView.svelte';
	import EditableTeaserDetailView from '$lib/components/EditableTeaserDetailView.svelte';
	import EditableTextDetailView from '$lib/components/EditableTextDetailView.svelte';
	import EditableTermDetailView from '$lib/components/EditableTermDetailView.svelte';
	import { setDetailViewContext } from '$lib/contexts/detailView';
	import {
		type AnyPayload,
		type Container,
		isBinaryIndicatorContainer,
		isCategoryContainer,
		isContainerWithEffect,
		isEffectContainer,
		isEventContainer,
		isGoalContainer,
		isHelpContainer,
		isIndicatorCardContainer,
		isIndicatorContainer,
		isIndicatorListContainer,
		isKnowledgeContainer,
		isObjectiveContainer,
		isOrganizationalUnitContainer,
		isOrganizationContainer,
		isPageContainer,
		isPostContainer,
		isProgramContainer,
		isReportContainer,
		isResourceContainer,
		isResourceDataContainer,
		isResourceV2Container,
		isRuleContainer,
		isTaskContainer,
		isTeaserContainer,
		isTermContainer,
		isTextContainer
	} from '$lib/models';

	interface Props {
		container: Container<AnyPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions?: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container: originalContainer, layout, revisions = [], sections }: Props = $props();

	let container = $derived.by(() => {
		let _ = $state(originalContainer);
		return _;
	});

	setDetailViewContext({ properties: new Collapsible() });
</script>

{#if isBinaryIndicatorContainer(container)}
	<EditableBinaryIndicatorDetailView bind:container {layout} {revisions} {sections} />
{:else if isEffectContainer(container)}
	<EditableEffectDetailView bind:container {layout} {revisions} {sections} />
{:else if isEventContainer(container)}
	<EditableEventDetailView bind:container {layout} {revisions} {sections} />
{:else if isGoalContainer(container)}
	<EditableGoalDetailView bind:container {layout} {revisions} {sections} />
{:else if isHelpContainer(container)}
	<EditableHelpDetailView bind:container {layout} {revisions} {sections} />
{:else if isCategoryContainer(container)}
	<EditableCategoryDetailView bind:container {layout} {revisions} />
{:else if isIndicatorContainer(container)}
	<EditableIndicatorDetailView bind:container {layout} {revisions} {sections} />
{:else if isIndicatorCardContainer(container)}
	<EditableIndicatorCardDetailView bind:container {layout} {revisions} />
{:else if isIndicatorListContainer(container)}
	<EditableIndicatorListDetailView bind:container {layout} {revisions} {sections} />
{:else if isKnowledgeContainer(container)}
	<EditableKnowledgeDetailView bind:container {layout} {revisions} {sections} />
{:else if isContainerWithEffect(container)}
	<EditableMeasureDetailView bind:container {layout} {revisions} {sections} />
{:else if isObjectiveContainer(container)}
	<EditableObjectiveDetailView bind:container {layout} {revisions} {sections} />
{:else if isOrganizationalUnitContainer(container)}
	<EditableOrganizationalUnitDetailView bind:container {layout} {sections} />
{:else if isOrganizationContainer(container)}
	<EditableOrganizationDetailView bind:container {layout} {sections} />
{:else if isPageContainer(container)}
	<EditablePageDetailView bind:container {layout} {revisions} {sections} />
{:else if isPostContainer(container)}
	<EditablePostDetailView bind:container {layout} {revisions} {sections} />
{:else if isProgramContainer(container)}
	<EditableProgramDetailView bind:container {layout} {revisions} />
{:else if isReportContainer(container)}
	<EditableReportDetailView bind:container {layout} {revisions} {sections} />
{:else if isResourceContainer(container)}
	<EditableResourceDetailView bind:container {layout} {revisions} />
{:else if isResourceV2Container(container)}
	<EditableResourceV2DetailView bind:container {layout} {revisions} {sections} />
{:else if isResourceDataContainer(container)}
	<EditableResourceDataDetailView bind:container {layout} {revisions} {sections} />
{:else if isRuleContainer(container)}
	<EditableRuleDetailView bind:container {layout} {revisions} {sections} />
{:else if isTermContainer(container)}
	<EditableTermDetailView bind:container {layout} {revisions} />
{:else if isTaskContainer(container)}
	<EditableTaskDetailView bind:container {layout} {revisions} {sections} />
{:else if isTeaserContainer(container)}
	<EditableTeaserDetailView bind:container {layout} {revisions} />
{:else if isTextContainer(container)}
	<EditableTextDetailView bind:container {layout} {revisions} />
{/if}
