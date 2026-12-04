<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { _ } from 'svelte-i18n';
	import { type DndEvent, dragHandleZone } from 'svelte-dnd-action';
	import copyContainer from '$lib/client/copyContainer';
	import type { TemplateAvailability } from '$lib/client/createScopedTemplateAvailability.svelte';
	import saveContainer from '$lib/client/saveContainer';
	import AddSectionMenu from '$lib/components/AddSectionMenu.svelte';
	import Section from '$lib/components/Section.svelte';
	import TableOfContents from '$lib/components/TableOfContents.svelte';
	import {
		type AnyPayload,
		type Container,
		container as containerSchema,
		containerOfType,
		createTemplateInstanceOf,
		isChapterContainer,
		isContainer,
		isContainerWithColor,
		isContainerWithTitle,
		isGoalContainer,
		isKnowledgeContainer,
		isMeasureContainer,
		isRelationCollectionContainer,
		isRuleContainer,
		isSimpleMeasureContainer,
		isStructuralCopyPredicate,
		isTaskCollectionContainer,
		isTextContainer,
		type NewContainer,
		payloadTypes,
		predicates,
		type TemplatePayload
	} from '$lib/models';
	import { ability, applicationState } from '$lib/stores';
	import { getTemplateScopeGuids } from '$lib/templateScopes';
	import { backgroundColors } from '$lib/theme/models';

	interface Props {
		container: Container<AnyPayload>;
		editable?: boolean;
		preview?: boolean;
		relatedContainers: Container<AnyPayload>[];
		sortable?: boolean;
		templateAvailability?: TemplateAvailability;
	}

	let {
		container = $bindable(),
		editable: editableOverride,
		preview = false,
		relatedContainers,
		sortable = true,
		templateAvailability
	}: Props = $props();

	let editable = $derived(editableOverride ?? $applicationState.containerDetailView.editable);
	let guid = $derived(container.guid);

	let sections = $derived.by(() => {
		return relatedContainers
			.filter(isContainer)
			.filter((c) => c.guid != guid)
			.filter(({ relation }) =>
				relation.some(
					({ object, predicate }) => object == guid && predicate == predicates.enum['is-section-of']
				)
			)
			.toSorted(
				(a, b) =>
					a.relation.find(
						({ object, predicate }) =>
							object == guid && predicate == predicates.enum['is-section-of']
					)!.position -
					b.relation.find(
						({ object, predicate }) =>
							object == guid && predicate == predicates.enum['is-section-of']
					)!.position
			)
			.map((c) => {
				let _: Container = $state(c); // $state() can only be used in an assignment
				return _;
			});
	});

	const type = crypto.randomUUID();

	async function handleSort(orderedSections: Container[]) {
		container.relation = [
			...orderedSections.map(({ guid }, index) => ({
				object: container.guid,
				position: index,
				predicate: predicates.enum['is-section-of'],
				subject: guid
			})),
			...container.relation.filter(
				({ predicate }) => predicate !== predicates.enum['is-section-of']
			)
		];
		relatedContainers = [
			...relatedContainers.filter(
				({ guid }) => !orderedSections.map(({ guid }) => guid).includes(guid)
			),
			...orderedSections
		];

		const url = `/container/${container.guid}/relation`;
		await fetch(url, {
			method: 'POST',
			body: JSON.stringify(
				container.relation.filter(({ predicate }) => predicate === predicates.enum['is-section-of'])
			),
			credentials: 'include',
			headers: {
				'Content-Type': 'application/json'
			}
		});
	}

	// A copy of the template takes the place of the new container, including its relations.
	function copyTemplate(template: Container<TemplatePayload>, newContainer: NewContainer) {
		return copyContainer(
			{
				operation: 'template-instance',
				availableIn: getTemplateScopeGuids(newContainer)[0] ?? null,
				rootPayload: createTemplateInstanceOf(
					template,
					newContainer.organization,
					newContainer.organizational_unit
				).payload,
				rootPlacement: newContainer.relation.flatMap(({ object, position, predicate }) =>
					object && isStructuralCopyPredicate(predicate)
						? [{ parentGuid: object, position, predicate }]
						: []
				),
				sourceGuid: template.guid,
				targetManagedByGuid: newContainer.managed_by[0],
				targetOrganizationGuid: newContainer.organization,
				targetOrganizationalUnitGuid: newContainer.organizational_unit
			},
			false
		);
	}

	function createAddSectionHandler(position: number) {
		return async (event: Event) => {
			const payloadType = payloadTypes.safeParse((event as CustomEvent).detail.selected?.type).data;
			const template: Container<TemplatePayload> | undefined = (event as CustomEvent).detail
				.selected?.template;

			if (!payloadType) {
				return;
			}

			const newContainer = containerOfType(payloadType, container) as NewContainer;

			newContainer.relation = [
				{
					object: container.guid,
					position: position,
					predicate: predicates.enum['is-section-of']
				}
			];

			if (
				[
					isGoalContainer,
					isKnowledgeContainer,
					isMeasureContainer,
					isRuleContainer,
					isSimpleMeasureContainer
				].some((typePredicate) => typePredicate(newContainer))
			) {
				newContainer.relation.push({
					object: container.guid,
					position: 0,
					predicate: predicates.enum['is-part-of-program']
				});
			}

			// Handle resource data collections with resourceDataType
			if (
				payloadType === payloadTypes.enum.resource_data_collection &&
				(event as CustomEvent).detail.selected.resourceDataType
			) {
				(newContainer.payload as { resourceDataType?: string }).resourceDataType = (
					event as CustomEvent
				).detail.selected.resourceDataType;
			}

			if (isTextContainer(newContainer) && (event as CustomEvent).detail.selected.textType) {
				newContainer.payload.textType = (event as CustomEvent).detail.selected.textType;
			}

			if (isChapterContainer(newContainer)) {
				newContainer.payload.number = String(
					parseInt(
						sections
							.slice(0, position)
							.filter(isChapterContainer)
							.at(-1)
							?.payload.number.split('.')
							.at(0) ?? '0'
					) + 1
				);
			}

			if (isTaskCollectionContainer(newContainer)) {
				newContainer.payload.title =
					container.payload.type === payloadTypes.enum.task ? $_('subtasks') : $_('tasks');
			}

			if (isRelationCollectionContainer(newContainer)) {
				const { payloadType, predicate, title } = (event as CustomEvent).detail.selected;
				newContainer.payload.payloadType = payloadType;
				newContainer.payload.predicate = predicate;
				newContainer.payload.title = title;
			}

			if (isContainerWithTitle(newContainer) && !newContainer.payload.title) {
				newContainer.payload.title = '';
			}

			const response = template
				? await copyTemplate(template, newContainer)
				: await saveContainer(newContainer, false);
			const result = containerSchema.safeParse(await response.json());
			if (!result.success) {
				return;
			}

			sections = [
				...sections.slice(0, position),
				result.data,
				...sections.slice(position).map((s, i) => ({
					...s,
					relation: [
						{
							object: container.guid,
							position: position + i + 1,
							predicate: predicates.enum['is-section-of'],
							subject: s.guid
						},
						...s.relation.filter(({ predicate }) => predicate !== predicates.enum['is-section-of'])
					]
				}))
			];

			await tick();

			const sectionElement = document.getElementById(`section-${result.data.guid}`);
			if (sectionElement) {
				sectionElement.scrollIntoView({ behavior: 'smooth', block: 'center' });

				const titleElement = sectionElement.querySelector<HTMLElement>(
					'[contenteditable="plaintext-only"], input:not([type="hidden"]), textarea, [contenteditable="true"]'
				);
				titleElement?.focus();
			}

			await handleSort(sections);
		};
	}

	function handleDndConsider(event: CustomEvent<DndEvent<Container>>) {
		sections = event.detail.items;
	}

	async function handleDndFinalize(event: CustomEvent<DndEvent<Container>>) {
		const orderedSections = event.detail.items.map((s, i) => ({
			...s,
			relation: [
				{
					object: container.guid,
					position: i,
					predicate: predicates.enum['is-section-of'],
					subject: s.guid
				},
				...s.relation.filter(({ predicate }) => predicate !== predicates.enum['is-section-of'])
			]
		}));

		await handleSort(orderedSections);
	}

	function heading(position: number) {
		const chapter = sections.slice(0, position).reverse().find(isChapterContainer);
		const level = Math.min((chapter?.payload.number.split('.').length ?? 0) + 2, 6);
		return `h${level}` as 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
	}
</script>

{#if editable && $ability.can('update', container) && sections.length === 0}
	<div class="details-section">
		<AddSectionMenu
			bind:relatedContainers
			bind:parentContainer={container}
			handleAddSection={createAddSectionHandler(0)}
			{templateAvailability}
		/>
	</div>
{/if}

{#if !preview}
	<TableOfContents {container} {editable} {handleSort} {sections} {sortable} />
{/if}

<ul
	use:dragHandleZone={{ dropTargetStyle: {}, flipDurationMs: 100, items: sections, type }}
	onconsider={handleDndConsider}
	onfinalize={handleDndFinalize}
>
	{#each sections as section, i (section.guid)}
		<li
			animate:flip={{ duration: 100 }}
			class={isContainerWithColor(section) && section.payload.color
				? `highlighted highlighted--${backgroundColors.get(section.payload.color)}`
				: undefined}
			id="section-{section.guid}"
		>
			<!-- eslint-disable-next-line svelte/no-unused-svelte-ignore -->
			<!-- svelte-ignore binding_property_non_reactive -->
			<Section
				bind:container={sections[i]}
				bind:parentContainer={container}
				bind:relatedContainers
				{editable}
				handleAddSection={createAddSectionHandler(i + 1)}
				heading={heading(i)}
				{preview}
				{sortable}
				{templateAvailability}
			/>
		</li>
	{/each}
</ul>

<style>
	.details-section {
		--dropdown-button-active-border-color: transparent;
		--dropdown-button-border-width: 1px;
		--dropdown-button-default-background: transparent;
		--dropdown-button-default-border-color: transparent;
		--dropdown-button-expanded-background: var(--color-primary-050);
		--dropdown-button-expanded-border-color: var(--color-primary-200);
		--dropdown-button-expanded-color: var(--color-primary-700);
		--dropdown-button-hover-border-color: transparent;
		--dropdown-button-icon-expanded-color: inherit;
	}

	@media (hover: hover) {
		li:hover {
			--is-visible-on-hover-transition: visibility 0s 0.3s linear;
			--is-visible-on-hover-visibility: visible;
		}
	}
</style>
