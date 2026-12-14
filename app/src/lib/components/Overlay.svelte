<script lang="ts">
	import { setContext, type Snippet, untrack } from 'svelte';
	import ChaptersWorkspace from '$lib/components/ChaptersWorkspace.svelte';
	import EditableDetailView from '$lib/components/EditableDetailView.svelte';
	import IndicatorsWorkspace from '$lib/components/IndicatorsWorkspace.svelte';
	import IOOIWorkspace from '$lib/components/IOOIWorkspace.svelte';
	import MeasureMonitoringWorkspace from '$lib/components/MeasureMonitoringWorkspace.svelte';
	import MeasuresWorkspace from '$lib/components/MeasuresWorkspace.svelte';
	import MembersOverlay from '$lib/components/MembersOverlay.svelte';
	import OverlayLayout from '$lib/components/OverlayLayout.svelte';
	import ProgramTableWorkspace from '$lib/components/ProgramTableWorkspace.svelte';
	import RelationOverlay from '$lib/components/RelationOverlay.svelte';
	import TeamOverlay from '$lib/components/TeamOverlay.svelte';
	import ResourcesWorkspace from '$lib/components/ResourcesWorkspace.svelte';
	import TasksWorkspace from '$lib/components/TasksWorkspace.svelte';
	import TemplatesWorkspace from '$lib/components/TemplatesWorkspace.svelte';
	import { setOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { createOverlayViewParams, setViewParamsContext } from '$lib/contexts/viewParams';
	import {
		getIncludingScopeGuids,
		isGoalContainer,
		isMeasureContainer,
		isProgramContainer,
		isSimpleMeasureContainer
	} from '$lib/models';
	import { type OverlayData, relationsRouteId } from '$lib/overlays';
	import { applicationState, overlayWidth } from '$lib/stores';
	import { isTemplateScope } from '$lib/templateScopes';

	interface Props {
		data: OverlayData;
	}

	let { data }: Props = $props();

	setViewParamsContext(createOverlayViewParams());

	const overlayLoader = getOverlayLoaderContext();

	// A template opened with includedIn=<scope> from a workspace that includes it.
	let includedIn = $derived.by(() => {
		const scope = overlayLoader.target?.url.searchParams.get('includedIn');
		return scope &&
			data.routeId === '/[guid=uuid]/[contentGuid=uuid]' &&
			getIncludingScopeGuids(data.container).includes(scope)
			? scope
			: undefined;
	});

	// The edit mode to return to once an included template is no longer shown.
	let editModeAfterwards = $state(false);

	setOverlayContext({
		get data() {
			return data;
		},
		get includedIn() {
			return includedIn;
		},
		get editModeAfterwards() {
			return editModeAfterwards;
		},
		set editModeAfterwards(value) {
			editModeAfterwards = value;
		}
	});

	// Included templates are read-only, so edit mode is off while one is shown,
	// and back on afterwards if it was on before, or if it was turned on meanwhile.
	let readOnly = $derived(includedIn !== undefined);

	$effect(() => {
		if (!readOnly) {
			return;
		}
		// Only readOnly decides when this runs, not the application state it changes.
		untrack(() => {
			editModeAfterwards = $applicationState.containerDetailView.editable ?? false;
			$applicationState.containerDetailView.editable = false;
		});
		return () => {
			untrack(() => {
				if (editModeAfterwards) {
					$applicationState.containerDetailView.editable = true;
				}
			});
		};
	});

	let fullScreen = $state({ enabled: false });

	setContext('overlayFullScreen', fullScreen);

	let offset = $state(0);

	function startExpand(event: MouseEvent) {
		event.preventDefault();
		offset = event.offsetX - 12;
		window.addEventListener('mousemove', expand);
	}

	function stopExpand() {
		window.removeEventListener('mousemove', expand);
	}

	function expand(event: MouseEvent) {
		$overlayWidth = (window.innerWidth - event.pageX + offset) / window.innerWidth;

		if ($overlayWidth * window.innerWidth < 320) {
			$overlayWidth = 320 / window.innerWidth;
		} else if ($overlayWidth * window.innerWidth > window.innerWidth - 400) {
			$overlayWidth = 1 - 400 / window.innerWidth;
		}
	}
</script>

{#snippet layout(header: Snippet, main: Snippet)}
	<OverlayLayout {header} {main} />
{/snippet}

{#snippet workspaceLayout(header: Snippet, content: Snippet)}
	<OverlayLayout {header}>
		{#snippet main()}
			<div class="content">{@render content()}</div>
		{/snippet}
	</OverlayLayout>
{/snippet}

<svelte:window onmouseup={stopExpand} />

<section class="overlay" class:overlay-fullscreen={fullScreen.enabled}>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="resize-handle" onmousedown={startExpand} role="separator"></div>
	{#if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/all/members'}
		<MembersOverlay
			admins={data.admins}
			adminTeams={data.adminTeams}
			container={data.container}
			grants={data.grants}
			inheritedSections={data.inheritedSections}
			mayManageOrganizationUsers={data.mayManageOrganizationUsers}
			teams={data.teams}
			users={data.users}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/all/level' && isProgramContainer(data.container)}
		<ChaptersWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/all/table' && isProgramContainer(data.container)}
		<ProgramTableWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/iooi/board' && (isGoalContainer(data.container) || isMeasureContainer(data.container) || isSimpleMeasureContainer(data.container))}
		<IOOIWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
		/>
	{:else if data.routeId === '/[guid=uuid]/team'}
		<TeamOverlay
			container={data.container}
			mayManage={data.mayManage}
			parent={data.parent}
			users={data.users}
		/>
	{:else if data.routeId === relationsRouteId}
		<RelationOverlay object={data.container} relatedContainers={data.relatedContainers} />
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/measures/status'}
		<MeasuresWorkspace layout={workspaceLayout} containers={data.containers} />
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/all/monitoring'}
		<MeasureMonitoringWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/tasks/status'}
		<TasksWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog'}
		<IndicatorsWorkspace layout={workspaceLayout} containers={data.containers} />
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/resources/catalog'}
		<ResourcesWorkspace
			layout={workspaceLayout}
			containers={data.containers}
			facets={data.facets}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]/templates/catalog' && isTemplateScope(data.container)}
		<TemplatesWorkspace
			layout={workspaceLayout}
			container={data.container}
			containers={data.containers}
			facets={data.facets}
		/>
	{:else if data.routeId === '/[guid=uuid]/[contentGuid=uuid]'}
		<EditableDetailView
			container={data.container}
			{layout}
			revisions={data.revisions}
			sections={data.sections}
		/>
	{/if}
</section>

<style>
	.overlay {
		background-color: white;
		border-radius: 24px 0 0 24px;
		box-shadow: 0px 12px 50px -12px rgba(0, 0, 0, 0.25);
		container: overlay / inline-size;
		display: flex;
		flex-direction: column;
		height: 100%;
		position: relative;
		width: 100%;
		z-index: 3;
	}

	.overlay.overlay-fullscreen {
		left: 0;
		position: absolute;
		top: 0;
		width: 100vw;
	}

	@media (min-width: 768px) {
		.overlay {
			flex: 0 0 calc(100vw * var(--overlay-width-factor));
		}
	}

	.resize-handle {
		background-image: url(/src/lib/assets/resize-handle.svg);
		background-position: 0 center;
		background-repeat: no-repeat;
		background-clip: border-box;
		border-right: solid 2px transparent;
		cursor: ew-resize;
		height: 100%;
		left: -0.75rem;
		min-width: 0;
		position: absolute;
		width: 0.75rem;
		z-index: 1;
	}

	.resize-handle:active,
	.resize-handle:hover {
		border-color: var(--focus-color);
	}
</style>
