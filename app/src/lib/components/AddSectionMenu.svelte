<script lang="ts">
	import { createMenu } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { createPopperActions } from 'svelte-popperjs';
	import Close from '~icons/knotdots/close';
	import Plus from '~icons/knotdots/plus';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import type { TemplateAvailability } from '$lib/client/createScopedTemplateAvailability.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import type { AnyPayload, Container } from '$lib/models';
	import {
		offeredSections,
		type SectionChoice,
		type SectionEntry,
		type SectionGroupKey,
		sectionGroups
	} from '$lib/sectionCatalog';
	import { mayCreateContainer } from '$lib/stores';
	import { workspaceModules } from '$lib/workspaces';

	interface Props {
		compact?: boolean;
		handleAddSection: (choice: SectionChoice) => void;
		parentContainer: Container<AnyPayload>;
		relatedContainers: Container<AnyPayload>[];
		templateAvailability?: TemplateAvailability;
	}

	let {
		compact = false,
		handleAddSection,
		parentContainer = $bindable(),
		relatedContainers = $bindable(),
		templateAvailability
	}: Props = $props();

	/** An entry as the menu shows it, labeled for a template with the template's title. */
	interface SectionOption {
		choice: SectionChoice;
		group: SectionGroupKey;
		icon: SectionEntry['icon'];
		key: string;
		label: string;
	}

	let menu = createMenu({ label: $_('add_section') });

	const [popperRef, popperContent] = createPopperActions({
		placement: 'bottom-start',
		strategy: 'absolute'
	});

	let extraOpts = $derived({
		modifiers: [{ name: 'offset', options: { offset: compact ? [-4, 8] : [0, 4] } }]
	});

	// The groups of the catalog, labeled and, for workspace modules, colored like them.
	let groups = $derived(
		sectionGroups.map(({ key }) => {
			const workspaceModule = workspaceModules.find((module) => module.key === key);
			return {
				colorClass: workspaceModule?.colorClass,
				key,
				label: workspaceModule ? $_(`workspace.module.${key}`) : $_(`section_group.${key}`)
			};
		})
	);

	let options = $derived(
		offeredSections(
			parentContainer,
			relatedContainers,
			createFeatureDecisions(page.data.features),
			page.data.currentOrganization
		)
			.filter(({ type }) => $mayCreateContainer(type, parentContainer))
			// Objects that are created from a template are offered once per template.
			.flatMap(({ group, icon, label, payload, type }): SectionOption[] => {
				const templates = templateAvailability?.templates(type);
				return templates === undefined
					? [{ choice: { kind: 'type', payload, type }, group, icon, key: label, label: $_(label) }]
					: templates.map((template) => ({
							choice: { kind: 'template', template },
							group,
							icon,
							key: template.guid,
							label: template.payload.title || $_(label)
						}));
			})
	);

	let visibleGroups = $derived(
		groups
			.map((group) => ({
				...group,
				options: options
					.filter((option) => option.group === group.key)
					.toSorted((a, b) => a.label.localeCompare(b.label))
			}))
			.filter(({ options }) => options.length > 0)
	);

	// The menu reports a choice when an item is selected and none when it closes.
	function handleChange(event: Event) {
		const choice = (event as CustomEvent<{ selected: SectionChoice | null }>).detail.selected;
		if (choice) {
			handleAddSection(choice);
		}
	}
</script>

<div class="dropdown" class:dropdown--compact={compact} use:popperRef>
	<button
		{@attach tooltip($_('add_section'))}
		class="dropdown-button"
		onchange={handleChange}
		type="button"
		use:menu.button
	>
		<Plus />
		<span class:is-visually-hidden={compact}>{$_('add_section')}</span>
	</button>

	{#if $menu.expanded}
		<div class="dropdown-panel" use:menu.items use:popperContent={extraOpts}>
			<div class="dropdown-panel-header">
				<p class="dropdown-panel-title">
					<span>{$_('add_section')}</span>
					<button class="action-button" onclick={() => menu.close()} type="button">
						<Close />
						<span class="is-visually-hidden">{$_('close')}</span>
					</button>
				</p>
			</div>

			<div class="groups">
				{#each visibleGroups as group (group.key)}
					<div class={['group', group.colorClass]}>
						{const id = crypto.randomUUID()}
						<p class="group-title" {id}>{group.label}</p>
						<ul class="menu" aria-labelledby={id} role="group">
							{#each group.options as option (option.key)}
								<li role="none">
									<button
										class={['menu-item', { 'menu-item--active': $menu.active === option.choice }]}
										type="button"
										use:menu.item={{ value: option.choice }}
									>
										<option.icon />
										{option.label}
									</button>
								</li>
							{/each}
						</ul>
					</div>
				{:else}
					<p class="no-results">{$_('filter.no_results')}</p>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.dropdown {
		--dropdown-button-border-radius: 16px;
		--dropdown-button-padding: 1rem;
		--dropdown-panel-background: var(--color-surface-container);
		--dropdown-panel-border-color: var(--color-border-raised);
		--dropdown-panel-border-radius: 16px;
		--dropdown-panel-gap: 0.25rem;
		--dropdown-panel-max-height: 22.5rem;
		--dropdown-panel-width: 13.75rem;

		color: var(--color-gray-700);
		width: fit-content;
	}

	.dropdown.dropdown--compact {
		--dropdown-button-border-radius: 4px;
		--dropdown-button-padding: 0.25rem;
	}

	.dropdown-panel-title {
		align-items: center;
		color: var(--color-text-default);
		display: flex;
		font-size: 0.75rem;
		font-weight: 600;
		justify-content: space-between;
		padding: 0 0 0 0.5rem;
	}

	.groups {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
	}

	.group-title {
		color: var(--color-text-accent-subtle);
		font-size: 0.75rem;
		font-weight: 500;
		padding: 0.75rem 0.5rem 0.25rem;
	}

	.menu {
		gap: 0;
	}

	.menu-item {
		align-items: center;
		border: none;
		border-radius: 8px;
		color: var(--color-text-default);
		cursor: default;
		display: flex;
		font-size: 0.875rem;
		font-weight: 500;
		gap: 0.5rem;
		min-height: 2.5rem;
		padding: 0.5rem;
		text-align: left;
		width: 100%;
	}

	.menu-item.menu-item--active {
		background-color: var(--color-background-accent-hover);
	}

	.menu-item :global(svg) {
		color: var(--color-icon-accent-default);
		flex-shrink: 0;
		height: 1rem;
		width: 1rem;
	}

	.no-results {
		color: var(--color-text-subtle);
		font-size: 0.875rem;
		padding: 0.5rem;
	}
</style>
