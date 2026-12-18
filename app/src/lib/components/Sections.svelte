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
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import {
		type AnyPayload,
		backgroundColor,
		type Container,
		container as containerSchema,
		containerOfType,
		createTemplateInstanceOf,
		isChapterContainer,
		isContainer,
		isContainerWithColor,
		isContainerWithTitle,
		isTaskCollectionContainer,
		type NewContainer,
		type PayloadType,
		payloadTypes,
		predicates,
		type TemplatePayload
	} from '$lib/models';
	import { becomesPartOfProgram, type SectionChoice } from '$lib/sectionCatalog';
	import { ability } from '$lib/stores';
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

	const editMode = getEditModeContext();

	let editable = $derived(editableOverride ?? editMode.editable);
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

	// Puts the sections in the given order, numbering their relations to the container both in
	// the sections and in the container, and saves the order. The state changes before the first
	// await, so that a caller can wait for the sections to render while the order is saved.
	async function handleSort(orderedSections: Container[]) {
		const positionedSections = orderedSections.map((section, position) => ({
			...section,
			relation: [
				{
					object: container.guid,
					position,
					predicate: predicates.enum['is-section-of'],
					subject: section.guid
				},
				...section.relation.filter(
					({ predicate }) => predicate !== predicates.enum['is-section-of']
				)
			]
		}));
		const guids = new Set(positionedSections.map(({ guid }) => guid));

		container.relation = [
			...positionedSections.map(({ relation }) => relation[0]),
			...container.relation.filter(
				({ predicate }) => predicate !== predicates.enum['is-section-of']
			)
		];
		relatedContainers = [
			...relatedContainers.filter(({ guid }) => !guids.has(guid)),
			...positionedSections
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

	/** The relations of a section of the type at the position, which may make it part of the program. */
	function sectionRelations(type: PayloadType, position: number) {
		return [
			{ object: container.guid, position, predicate: predicates.enum['is-section-of'] },
			...(becomesPartOfProgram(container, type)
				? [
						{
							object: container.guid,
							position: 0,
							predicate: predicates.enum['is-part-of-program']
						}
					]
				: [])
		];
	}

	// A copy of the template is placed and owned like a new section of its type. The template
	// has to be available in the program that the copy becomes part of.
	function copyTemplate(template: Container<TemplatePayload>, position: number) {
		const type = template.payload.type;
		const { managed_by, organization, organizational_unit } = containerOfType(type, container);
		return copyContainer(
			{
				operation: 'template-instance',
				availableIn: becomesPartOfProgram(container, type) ? container.guid : null,
				rootPayload: createTemplateInstanceOf(template, organization, organizational_unit).payload,
				rootPlacement: sectionRelations(type, position).map(({ object, position, predicate }) => ({
					parentGuid: object,
					position,
					predicate
				})),
				sourceGuid: template.guid,
				targetManagedByGuid: managed_by[0],
				targetOrganizationGuid: organization,
				targetOrganizationalUnitGuid: organizational_unit
			},
			false
		);
	}

	/** A section of the type at the position, with the payload preset by the properties given. */
	function newSection(type: PayloadType, position: number, preset: Partial<AnyPayload> = {}) {
		const newContainer = containerOfType(type, container) as NewContainer;
		Object.assign(newContainer.payload, preset);
		newContainer.relation = sectionRelations(type, position);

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

		if (isContainerWithTitle(newContainer) && !newContainer.payload.title) {
			newContainer.payload.title = '';
		}

		return newContainer;
	}

	function createAddSectionHandler(position: number) {
		return async (choice: SectionChoice) => {
			const response =
				choice.kind === 'template'
					? await copyTemplate(choice.template, position)
					: await saveContainer(newSection(choice.type, position, choice.payload), false);
			const result = containerSchema.safeParse(await response.json());
			if (!result.success) {
				return;
			}

			const saving = handleSort(sections.toSpliced(position, 0, result.data));

			await tick();

			const sectionElement = document.getElementById(`section-${result.data.guid}`);
			if (sectionElement) {
				sectionElement.scrollIntoView({ behavior: 'smooth', block: 'center' });

				const titleElement = sectionElement.querySelector<HTMLElement>(
					'[contenteditable="plaintext-only"], input:not([type="hidden"]), textarea, [contenteditable="true"]'
				);
				titleElement?.focus();
			}

			await saving;
		};
	}

	function handleDndConsider(event: CustomEvent<DndEvent<Container>>) {
		sections = event.detail.items;
	}

	async function handleDndFinalize(event: CustomEvent<DndEvent<Container>>) {
		await handleSort(event.detail.items);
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
			class={isContainerWithColor(section) &&
			section.payload.color &&
			section.payload.color != backgroundColor.enum['color.white']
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
