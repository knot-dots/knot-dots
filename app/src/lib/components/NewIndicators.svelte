<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import {
		type DndEvent,
		dndzone,
		type Item,
		SHADOW_ITEM_MARKER_PROPERTY_NAME,
		TRIGGERS
	} from 'svelte-dnd-action';
	import Plus from '~icons/knotdots/plus';
	import { browser } from '$app/environment';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import createComparisonData from '$lib/client/createComparisonData.svelte';
	import IndicatorPicker from '$lib/components/IndicatorPicker.svelte';
	import KommunalAtlasPicker from '$lib/components/KommunalAtlasPicker.svelte';
	import NewIndicatorCard from '$lib/components/NewIndicatorCard.svelte';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import { communeKeyCandidates } from '$lib/kommunalAtlas';
	import {
		type BinaryIndicatorPayload,
		type Container,
		containerOfType,
		findConnected,
		indicatorCategories,
		type IndicatorPayload,
		isActualDataContainer,
		isBinaryIndicatorContainer,
		isContainerWithEffect,
		isContainerWithObjective,
		isIndicatorContainer,
		type NewContainer,
		payloadTypes,
		predicates,
		units
	} from '$lib/models';
	import { relationsRouteId } from '$lib/overlays';
	import { ability, dragged, mayCreateContainer, newContainer } from '$lib/stores';

	const overlayLoader = getOverlayLoaderContext();

	interface Props {
		compare?: boolean;
		containers: Container[];
	}

	let { compare = false, containers }: Props = $props();

	const editMode = getEditModeContext();

	let selectedContainer = $derived.by(() => {
		if (page.url.searchParams.has('related-to')) {
			return containers
				.filter(isIndicatorContainer)
				.find(({ guid }) => guid === page.url.searchParams.get('related-to'));
		} else {
			return undefined;
		}
	});

	let items = $derived.by(() => {
		if (selectedContainer) {
			const connectedContainers = findConnected(
				selectedContainer,
				containers.filter((c) => isIndicatorContainer(c) || isBinaryIndicatorContainer(c)),
				[predicates.enum['is-affected-by']]
			);
			return containers
				.filter((c) => isIndicatorContainer(c) || isBinaryIndicatorContainer(c))
				.filter((c) => connectedContainers.has(c))
				.map((container) => ({ guid: container.guid, container }));
		} else {
			return containers
				.filter((c) => isIndicatorContainer(c) || isBinaryIndicatorContainer(c))
				.map((container) => ({ guid: container.guid, container }));
		}
	});

	const comparisonData = createComparisonData({
		enabled: () => compare,
		indicatorGuids: () =>
			items
				.map(({ container }) => container)
				.filter(isIndicatorContainer)
				.map(({ guid }) => guid)
	});

	let comparisonDataMap = $derived(comparisonData.comparisonDataMap);

	let parent = $derived(page.data.currentOrganizationalUnit ?? page.data.currentOrganization);

	let dialog = $state<HTMLDialogElement>();

	// Indicators of the Kommunal-Atlas are offered for administrative areas, which
	// have an official key
	let mayImportFromKommunalAtlas = $derived(
		createFeatureDecisions(page.data.features).useKommunalAtlas() &&
			communeKeyCandidates(parent.payload).length > 0 &&
			$mayCreateContainer(payloadTypes.enum.indicator, parent) &&
			$mayCreateContainer(payloadTypes.enum.actual_data, parent)
	);

	// In state, so that the picker notices the dialog and loads the catalog once it opens
	let kommunalAtlasDialog = $state() as HTMLDialogElement;

	async function performImport(selected: string[]) {
		const response = await fetch(
			`/${(page.data.currentOrganizationalUnit ?? page.data.currentOrganization).guid}/import-actual-data`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams(selected.map((guid) => ['indicator', guid]))
			}
		);
		if (response.ok) {
			await invalidate('app:containers');
			dialog?.close();
		} else {
			alert($_('indicator_picker.import_failed'));
			console.log(await response.json());
		}
	}

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

	function createCustomIndicator() {
		const container = containerOfType(
			payloadTypes.enum.indicator,
			page.data.currentOrganizationalUnit ?? page.data.currentOrganization
		) as NewContainer<IndicatorPayload>;

		container.payload.title = '';
		container.payload.unit = units.enum['unit.cubic_meter'];
		container.payload.indicatorCategory = [indicatorCategories.enum['indicator_category.custom']];

		$newContainer = container;

		createContainerDialog.getElement().showModal();
	}

	function createBinaryIndicator() {
		const container = containerOfType(
			payloadTypes.enum.binary_indicator,
			page.data.currentOrganizationalUnit ?? page.data.currentOrganization
		) as NewContainer<BinaryIndicatorPayload>;

		container.payload.title = '';
		container.payload.indicatorCategory = [indicatorCategories.enum['indicator_category.custom']];

		$newContainer = container;

		createContainerDialog.getElement().showModal();
	}

	let shouldIgnoreDndEvents = $state(false);

	function handleDndConsider(
		event: CustomEvent<
			DndEvent<{
				guid: string;
				container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
			}>
		>
	) {
		const { trigger, id } = event.detail.info;
		if (trigger === TRIGGERS.DRAG_STARTED) {
			const idx = items.findIndex((item) => item.guid === id);
			const newId = `${id}_copy_${Math.round(Math.random() * 100000)}`;
			dragged.set(items[idx].container);
			// the line below was added in order to be compatible with version svelte-dnd-action 0.7.4 and above
			event.detail.items = event.detail.items.filter(
				(item: Item) => !item[SHADOW_ITEM_MARKER_PROPERTY_NAME]
			);
			event.detail.items.splice(idx, 0, { ...items[idx], guid: newId });
			items = event.detail.items;
			shouldIgnoreDndEvents = true;
		} else if (!shouldIgnoreDndEvents) {
			items = event.detail.items;
		} else {
			items = [...items];
		}
	}

	function handleDndFinalize(
		event: CustomEvent<
			DndEvent<{
				guid: string;
				container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
			}>
		>
	) {
		if (!shouldIgnoreDndEvents) {
			items = event.detail.items;
		} else {
			items = [...items];
			shouldIgnoreDndEvents = false;
		}
	}
</script>

<div class="indicators">
	{#if ($mayCreateContainer(payloadTypes.enum.indicator, parent) || $mayCreateContainer(payloadTypes.enum.binary_indicator, parent)) && editMode.editable}
		<p>
			{#if $mayCreateContainer(payloadTypes.enum.actual_data, parent)}
				<button
					class="button button-xs button-primary system-primary"
					onclick={() => dialog?.showModal()}
					type="button"
				>
					{$_('indicators.activate_selected')}
				</button>
			{/if}

			{#if mayImportFromKommunalAtlas}
				<button
					class="button button-xs"
					type="button"
					onclick={() => kommunalAtlasDialog.showModal()}
				>
					{$_('kommunal_atlas.import')}
				</button>
			{/if}

			{#if $mayCreateContainer(payloadTypes.enum.indicator, parent)}
				<button class="button button-xs" type="button" onclick={createCustomIndicator}>
					<Plus />
					{$_('indicators.create_custom')}
				</button>
			{/if}

			{#if $mayCreateContainer(payloadTypes.enum.binary_indicator, parent)}
				<button class="button button-xs" type="button" onclick={createBinaryIndicator}>
					<Plus />
					{$_('indicators.create_binary')}
				</button>
			{/if}
		</p>
	{/if}

	{#if browser && !matchMedia('(pointer: coarse)').matches && overlayLoader.current?.routeId === relationsRouteId && $ability.can('update', overlayLoader.current.container)}
		<ul
			use:dndzone={{ items, dropFromOthersDisabled: true, centreDraggedOnCursor: true }}
			onconsider={handleDndConsider}
			onfinalize={handleDndFinalize}
		>
			{#each items as { guid, container } (guid)}
				{@const relatedContainers = [
					...containers
						.filter(isActualDataContainer)
						.filter(({ payload }) => payload.indicator === guid),
					...containers
						.filter(({ relation }) =>
							relation.some(
								({ object, predicate }) =>
									object === guid &&
									(predicate === predicates.enum['is-measured-by'] ||
										predicate === predicates.enum['is-objective-for'])
							)
						)
						.filter((c) => c.guid !== guid),
					...containers.filter(isContainerWithEffect),
					...containers.filter(isContainerWithObjective)
				]}
				<li>
					<NewIndicatorCard
						--height="100%"
						areas
						{compare}
						{comparisonDataMap}
						{container}
						{relatedContainers}
					/>
				</li>
			{/each}
		</ul>
	{:else}
		<ul>
			{#each items as { guid, container } (guid)}
				{@const relatedContainers = [
					...containers
						.filter(isActualDataContainer)
						.filter(({ payload }) => payload.indicator === guid),
					...containers
						.filter(({ relation }) =>
							relation.some(
								({ object, predicate }) =>
									object === guid &&
									(predicate === predicates.enum['is-measured-by'] ||
										predicate === predicates.enum['is-objective-for'])
							)
						)
						.filter((c) => c.guid !== guid),
					...containers.filter(isContainerWithEffect),
					...containers.filter(isContainerWithObjective)
				]}
				<li>
					<NewIndicatorCard
						--height="100%"
						areas
						{compare}
						{comparisonDataMap}
						{container}
						{relatedContainers}
					/>
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#if $mayCreateContainer(payloadTypes.enum.actual_data, parent)}
	<IndicatorPicker bind:dialog onconfirm={performImport} title={$_('indicator_picker.title')} />
{/if}

{#if mayImportFromKommunalAtlas}
	<KommunalAtlasPicker bind:dialog={kommunalAtlasDialog} scope={parent.guid} />
{/if}

<style>
	div {
		flex: 1;
		height: 100%;
		overflow-y: auto;
		padding: 1.5rem;
	}

	p {
		display: flex;
		gap: 0.5rem;
		margin-bottom: 1.5rem;
	}

	ul {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 1.5rem;
	}

	li {
		width: 19.5rem;
	}

	.button {
		align-items: center;
		display: inline-flex;
		gap: 0.5rem;
	}
</style>
