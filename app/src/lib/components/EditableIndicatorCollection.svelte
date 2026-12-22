<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Plus from '~icons/knotdots/plus';
	import tooltip from '$lib/attachments/tooltip';
	import Carousel from '$lib/components/Carousel.svelte';
	import ContainerSettingsDropdown from '$lib/components/ContainerSettingsDropdown.svelte';
	import NewIndicatorCard from '$lib/components/NewIndicatorCard.svelte';
	import {
		type AnyPayload,
		type Container,
		containerOfType,
		type IndicatorCollectionPayload,
		isActualDataContainer,
		isBinaryIndicatorContainer,
		isEffectContainer,
		isGoalContainer,
		isIndicatorContainer,
		isIndicatorListContainer,
		isMeasureContainer,
		isObjectiveContainer,
		type NewContainer,
		payloadTypes,
		predicates
	} from '$lib/models';
	import { mayCreateContainer, newContainer } from '$lib/stores';

	interface Props {
		container: Container<IndicatorCollectionPayload>;
		editable?: boolean;
		heading: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		parentContainer: Container<AnyPayload>;
		relatedContainers: Container<AnyPayload>[];
	}

	let {
		container = $bindable(),
		editable = false,
		heading,
		parentContainer = $bindable(),
		relatedContainers = $bindable()
	}: Props = $props();

	let actualDataContainers = $derived(relatedContainers.filter(isActualDataContainer));

	let effectContainers = $derived(relatedContainers.filter(isEffectContainer));

	let objectiveContainers = $derived(relatedContainers.filter(isObjectiveContainer));

	let indicators = $derived(
		relatedContainers.filter((c) => isBinaryIndicatorContainer(c) || isIndicatorContainer(c))
	);

	// A list shows its own indicators in its order. They are chosen in the list, not added here.
	let items = $derived(
		isIndicatorListContainer(parentContainer)
			? parentContainer.payload.item.flatMap((guid) => indicators.filter((c) => c.guid === guid))
			: indicators.filter((item) =>
					[
						actualDataContainers.some(({ payload }) => payload.indicator === item.guid),
						effectContainers.some(({ relation }) =>
							relation.some(
								({ object, predicate }) =>
									object === item.guid && predicate === predicates.enum['is-measured-by']
							)
						),
						objectiveContainers.some(({ relation }) =>
							relation.some(
								({ object, predicate }) =>
									object === item.guid && predicate === predicates.enum['is-objective-for']
							)
						)
					].some(Boolean)
				)
	);

	let mayAddItem = $derived(
		!isIndicatorListContainer(parentContainer) &&
			$mayCreateContainer(payloadTypes.enum.indicator, parentContainer)
	);

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

	function addItem() {
		$newContainer = containerOfType(payloadTypes.enum.indicator, parentContainer) as NewContainer;

		createContainerDialog.getElement().showModal();
	}
</script>

<header>
	<svelte:element this={heading} class="details-heading">{$_('indicators')}</svelte:element>

	{#if editable}
		<ul class="inline-actions is-visible-on-hover">
			{#if mayAddItem}
				<li>
					<button
						class="action-button action-button--size-l"
						onclick={addItem}
						type="button"
						{@attach tooltip($_('add_item'))}
					>
						<Plus />
					</button>
				</li>
			{/if}

			<li>
				<ContainerSettingsDropdown bind:container bind:parentContainer bind:relatedContainers />
			</li>
		</ul>
	{/if}
</header>

<Carousel {addItem} {items} mayAddItem={mayAddItem && editable}>
	{#snippet itemSnippet(item)}
		<NewIndicatorCard
			container={item}
			ignoreBulkActionContext
			relatedContainers={[
				...actualDataContainers.filter(({ payload }) => payload.indicator === item.guid),
				...effectContainers.filter(({ relation }) =>
					relation.some(
						({ object, predicate }) =>
							object === item.guid && predicate === predicates.enum['is-measured-by']
					)
				),
				...objectiveContainers.filter(({ relation }) =>
					relation.some(
						({ object, predicate }) =>
							object === item.guid && predicate === predicates.enum['is-objective-for']
					)
				),
				...relatedContainers.filter(isGoalContainer),
				...relatedContainers.filter(isMeasureContainer)
			]}
		/>
	{/snippet}
</Carousel>
