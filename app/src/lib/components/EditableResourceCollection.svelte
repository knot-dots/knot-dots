<script lang="ts">
	import createCreationTemplateAvailability from '$lib/client/createCreationTemplateAvailability.svelte';
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Plus from '~icons/knotdots/plus';
	import Card from '$lib/components/Card.svelte';
	import Carousel from '$lib/components/Carousel.svelte';
	import ContainerSettingsDropdown from '$lib/components/ContainerSettingsDropdown.svelte';
	import {
		type AnyPayload,
		type Container,
		containerOfType,
		type NewContainer,
		payloadTypes,
		predicates,
		type ResourceCollectionPayload
	} from '$lib/models';
	import { hasMeasurePart, hasPart } from '$lib/relations';
	import { mayCreateContainer, newContainer } from '$lib/stores';
	import tooltip from '$lib/attachments/tooltip';

	interface Props {
		container: Container<ResourceCollectionPayload>;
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

	let items = $derived.by(() => {
		if (!parentContainer) {
			return [];
		}
		const resources = relatedContainers.filter(
			({ payload }) => payload.type == payloadTypes.enum.resource
		);
		const parts = new Set([
			...hasMeasurePart(parentContainer, resources),
			...hasPart(parentContainer, resources)
		]);
		return resources.filter((resource) => parts.has(resource));
	});

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

	const templateAvailability = createCreationTemplateAvailability(() =>
		editable ? createItem() : undefined
	);

	function createItem() {
		if (!parentContainer) {
			return;
		}

		const item = containerOfType(payloadTypes.enum.resource, parentContainer) as NewContainer;

		item.relation = [
			{ object: parentContainer.guid, position: 0, predicate: predicates.enum['is-part-of'] },
			{
				object: parentContainer.guid,
				position: 0,
				predicate: predicates.enum['is-part-of-measure']
			}
		];

		return item;
	}

	function addItem() {
		if (!templateAvailability.has(payloadTypes.enum.resource)) return;
		$newContainer = createItem();
		createContainerDialog.getElement().showModal();
	}
</script>

<header>
	<svelte:element this={heading} class="details-heading">{$_('resources')}</svelte:element>

	{#if editable}
		<ul class="inline-actions is-visible-on-hover">
			{#if $mayCreateContainer(payloadTypes.enum.resource, container) && templateAvailability.has(payloadTypes.enum.resource)}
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

<Carousel
	{addItem}
	{items}
	mayAddItem={$mayCreateContainer(payloadTypes.enum.resource, container) &&
		editable &&
		templateAvailability.has(payloadTypes.enum.resource)}
>
	{#snippet itemSnippet(item)}
		<Card
			container={item}
			ignoreBulkActionContext
			relatedContainers={relatedContainers.filter(({ relation }) =>
				relation.some(({ object, subject }) => [object, subject].includes(item.guid))
			)}
		/>
	{/snippet}
</Carousel>
