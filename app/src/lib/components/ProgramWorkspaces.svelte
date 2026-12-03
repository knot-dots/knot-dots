<script lang="ts">
	import { type Component } from 'svelte';
	import type { SvelteHTMLElements } from 'svelte/elements';
	import { createMenu } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { createPopperActions } from 'svelte-popperjs';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronUp from '~icons/flowbite/chevron-up-outline';
	import ColumnSolid from '~icons/flowbite/column-solid';
	import Grid from '~icons/flowbite/grid-solid';
	import TableRow from '~icons/flowbite/table-row-solid';
	import ChartBar from '~icons/knotdots/chart-bar';
	import Clipboard from '~icons/knotdots/clipboard-simple';
	import Compass from '~icons/knotdots/compass';
	import LandingPage from '~icons/knotdots/landing-page';
	import Level from '~icons/knotdots/level';
	import Objects from '~icons/knotdots/objects';
	import Resources from '~icons/knotdots/resources_v2';
	import Template from '~icons/knotdots/template';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { type AnyPayload, type Container } from '$lib/models';
	import { createFeatureDecisions } from '$lib/features';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	const viewParams = getViewParamsContext();

	const workspacesLeft: Record<string, Record<string, string>> = {
		all: {
			level: '/all/level',
			monitoring: '/all/monitoring',
			page: '/',
			table: '/all/table'
		},
		indicators: {
			catalog: '/indicators/catalog'
		},
		measures: {
			status: '/measures/status'
		},
		resources: {
			catalog: '/resources/catalog'
		},
		templates: {
			catalog: '/templates/catalog'
		}
	};

	const workspacesRight: Record<string, Record<string, string>> = {
		catalog: {
			indicators: '/indicators/catalog',
			resources: '/resources/catalog',
			templates: '/templates/catalog'
		},
		level: {
			all: '/all/level'
		},
		monitoring: {
			all: '/all/monitoring'
		},
		status: {
			measures: '/measures/status'
		},
		page: {
			all: '/'
		},
		table: {
			all: '/all/table'
		}
	};

	let selectedContext = page.data.currentOrganizationalUnit ?? page.data.currentOrganization;

	// Returns the path of the workspace shown, without the segments of the
	// organization and the container.
	function currentPath() {
		return `/${viewParams.pathname.split('/').slice(3).join('/')}`;
	}

	let selectedItem = $derived.by(() => {
		const segments = currentPath().split('/').slice(1);
		return segments.length == 2 ? segments : ['all', 'page'];
	});

	interface Option {
		exists: boolean;
		icon: Component<SvelteHTMLElements['svg']>;
		label: string;
		value: string;
	}

	let leftOptions: Option[] = $derived([
		{
			exists: true,
			icon: Objects,
			label: $_('workspace.all.title'),
			value: workspacesLeft.all[selectedItem[1]] ?? '/all/level'
		},
		{
			exists: true,
			icon: Clipboard,
			label: $_('workspace.measures.title'),
			value: workspacesLeft.measures[selectedItem[1]] ?? '/measures/status'
		},
		...(createFeatureDecisions(page.data.features).useTemplateWorkspaces()
			? [
					{
						exists: true,
						icon: Template,
						label: $_('workspace.templates.title'),
						value: workspacesLeft.templates[selectedItem[1]] ?? '/templates/catalog'
					}
				]
			: []),
		...(createFeatureDecisions(page.data.features).useResourcePlanning()
			? [
					{
						exists: true,
						icon: Resources,
						label: $_('workspace.resources.title'),
						value: workspacesLeft.resources[selectedItem[1]] ?? '/resources/catalog'
					}
				]
			: []),
		...(selectedContext.payload.visibleWorkspaces.includes('indicators')
			? [
					{
						exists: true,
						icon: ChartBar,
						label: $_('workspace.indicators.title'),
						value: workspacesLeft.indicators[selectedItem[1]] ?? '/indicators/catalog'
					}
				]
			: [])
	]);

	let rightOptions: Option[] = $derived([
		{
			exists: selectedItem[0] in workspacesRight.page,
			icon: LandingPage,
			label: $_('workspace.view.page'),
			value: workspacesRight.page[selectedItem[0]] ?? '/'
		},
		{
			exists: selectedItem[0] in workspacesRight.status,
			icon: ColumnSolid,
			label: $_('workspace.view.status'),
			value: workspacesRight.status[selectedItem[0]] ?? '/measures/status'
		},
		{
			exists: selectedItem[0] in workspacesRight.level,
			icon: Level,
			label: $_('workspace.view.level'),
			value: workspacesRight.level[selectedItem[0]] ?? '/all/level'
		},
		{
			exists: selectedItem[0] in workspacesRight.monitoring,
			icon: Compass,
			label: $_('workspace.view.monitoring'),
			value: workspacesRight.monitoring[selectedItem[0]] ?? '/all/monitoring'
		},
		{
			exists: selectedItem[0] in workspacesRight.catalog,
			icon: Grid,
			label: $_('workspace.view.catalog'),
			value: workspacesRight.catalog[selectedItem[0]] ?? '/indicators/catalog'
		},
		{
			exists: selectedItem[0] in workspacesRight.table,
			icon: TableRow,
			label: $_('workspace.view.table'),
			value: workspacesRight.table[selectedItem[0]] ?? '/all/table'
		}
	]);

	const leftMenu = createMenu({
		selected: currentPath()
	});

	const rightMenu = createMenu({
		selected: currentPath()
	});

	const workspacePaths = [
		'/all/level',
		'/all/monitoring',
		'/all/table',
		'/indicators/catalog',
		'/measures/status',
		'/resources/catalog',
		'/templates/catalog'
	];

	function handleChange(container: Container<AnyPayload>) {
		return (event: Event) => {
			const detail = (event as CustomEvent).detail;

			if (!detail.selected) {
				return;
			}

			const selected: [string, string] =
				detail.selected === '/' ? ['all', 'page'] : detail.selected.split('/').slice(1, 3);

			if (selected.every((v, i) => v === selectedItem[i])) {
				return;
			}

			const pathname = resolve('/[guid=uuid]/[contentGuid=uuid]', {
				guid: selectedContext.guid,
				contentGuid: container.guid
			});

			// in an overlay the workspace opens in the overlay
			goto(
				viewParams.link(
					workspacePaths.includes(detail.selected) ? `${pathname}${detail.selected}` : pathname
				)
			);
		};
	}
</script>

{#snippet dropdown(
	menu: ReturnType<typeof createMenu>,
	menuExpanded: boolean,
	menuActive: string,
	options: Option[]
)}
	{@const [popperRef, popperContent] = createPopperActions({
		placement: 'bottom',
		strategy: 'absolute'
	})}
	{@const extraOpts = {
		modifiers: [{ name: 'offset', options: { offset: [0, 4] } }]
	}}
	{@const selected = options.find(({ value }) => value === currentPath())}
	<div class="dropdown" use:popperRef>
		<button
			class="dropdown-button"
			onchange={handleChange(container)}
			type="button"
			use:menu.button
		>
			{#if selected?.icon}
				<selected.icon />
			{/if}
			<span class="is-visually-hidden is-visually-hidden--mobile-only">
				{selected?.label ?? $_('workspaces')}
			</span>
			{#if menuExpanded}<ChevronUp />{:else}<ChevronDown />{/if}
		</button>
		{#if menuExpanded}
			<div class="dropdown-panel" use:menu.items use:popperContent={extraOpts}>
				<ul class="menu">
					{#each options as option (option.value)}
						<li
							class="menu-item"
							class:menu-item--active={option.value === menuActive}
							class:menu-item--muted={!option.exists}
							class:menu-item--selected={option.value === selected?.value}
						>
							<button type="button" use:menu.item={{ value: option.value }}>
								{#if 'icon' in option}
									<option.icon />
								{/if}
								<span>{option.label}</span>
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</div>
{/snippet}

<div class="dropdown-group">
	{@render dropdown(leftMenu, $leftMenu.expanded, $leftMenu.active, leftOptions)}
	{@render dropdown(rightMenu, $rightMenu.expanded, $rightMenu.active, rightOptions)}
</div>

<style>
	.dropdown {
		flex-shrink: 0;
	}

	.dropdown-panel {
		max-height: calc(100vh - 8rem);
		max-width: revert;
	}

	.menu-item.menu-item--muted > button {
		--icon-color: var(--color-gray-400);

		color: var(--color-gray-400);
		gap: 0.625rem;
	}

	.menu-item.menu-item--selected > button {
		--icon-color: var(--color-primary-700);

		background-color: var(--color-primary-100);
		color: var(--color-primary-700);
	}

	.dropdown-group {
		display: none;
		flex-direction: row;
		margin-left: auto;
	}

	@container (min-width: 30rem) {
		.dropdown-group {
			display: flex;
		}
	}

	.dropdown-group > .dropdown:first-child > .dropdown-button {
		border-bottom-right-radius: 0;
		border-top-right-radius: 0;
	}

	.dropdown-group > .dropdown:last-child > .dropdown-button {
		border-bottom-left-radius: 0;
		border-top-left-radius: 0;
	}

	@layer visually-hidden {
		@container (min-width: 60rem) {
			.is-visually-hidden {
				all: revert-layer;
			}
		}
	}
</style>
