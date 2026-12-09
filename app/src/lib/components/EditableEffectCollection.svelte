<script lang="ts">
	import { _ } from 'svelte-i18n';
	import Plus from '~icons/knotdots/plus';
	import tooltip from '$lib/attachments/tooltip';
	import Carousel from '$lib/components/Carousel.svelte';
	import ContainerSettingsDropdown from '$lib/components/ContainerSettingsDropdown.svelte';
	import ObjectiveOrEffectCard from '$lib/components/ObjectiveOrEffectCard.svelte';
	import {
		getCreateObjectiveOrEffectDialogContext,
		hasCreateObjectiveOrEffectDialogContext
	} from '$lib/contexts/createObjectiveOrEffectDialog.svelte';
	import type { CreatedObjectiveOrEffect } from '$lib/objectiveOrEffectCreation';
	import {
		type AnyPayload,
		type Container,
		type EffectCollectionPayload,
		type GoalPayload,
		isEffectContainer,
		type MeasurePayload,
		payloadTypes,
		predicates,
		type SimpleMeasurePayload
	} from '$lib/models';
	import { hasPart } from '$lib/relations';
	import { mayCreateContainer } from '$lib/stores';

	interface Props {
		container: Container<EffectCollectionPayload>;
		editable?: boolean;
		heading: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		parentContainer: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>;
		relatedContainers: Container<AnyPayload>[];
	}

	let {
		container = $bindable(),
		editable = false,
		heading,
		parentContainer = $bindable(),
		relatedContainers = $bindable()
	}: Props = $props();

	let items = $derived(
		parentContainer ? hasPart(parentContainer, relatedContainers.filter(isEffectContainer)) : []
	);

	// The dialog is provided by the page layout, which embedded views lack.
	const createObjectiveOrEffectDialog = hasCreateObjectiveOrEffectDialogContext()
		? getCreateObjectiveOrEffectDialogContext()
		: undefined;

	let mayAddItem = $derived(
		editable &&
			createObjectiveOrEffectDialog !== undefined &&
			$mayCreateContainer(payloadTypes.enum.effect, container)
	);

	function addItem() {
		if (!parentContainer) {
			return;
		}

		// This component may show another container once the effect is created.
		const parent = parentContainer;

		createObjectiveOrEffectDialog?.open({
			onCreated: (created) => onCreated(parent, created),
			target: parent,
			type: payloadTypes.enum.effect
		});
	}

	// Items are found through the relations of the parent container, which are
	// also sent along when it is saved; without the new relation saving it would
	// detach the effect again.
	function onCreated(
		parent: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>,
		{ indicator, item }: CreatedObjectiveOrEffect
	) {
		parent.relation = [
			...parent.relation,
			{
				object: parent.guid,
				position: 0,
				predicate: predicates.enum['is-part-of'],
				subject: item.guid
			}
		];

		if (parent === parentContainer) {
			relatedContainers = [
				...relatedContainers.filter(({ guid }) => guid !== item.guid && guid !== indicator.guid),
				item,
				indicator
			];
		}
	}
</script>

<header>
	<svelte:element this={heading} class="details-heading">{$_('effects')}</svelte:element>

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

<Carousel {addItem} {items} {mayAddItem}>
	{#snippet itemSnippet(item)}
		<ObjectiveOrEffectCard
			container={item}
			ignoreBulkActionContext
			relatedContainers={relatedContainers.filter(({ relation }) =>
				relation.some(({ object, subject }) => [object, subject].includes(item.guid))
			)}
		/>
	{/snippet}
</Carousel>
