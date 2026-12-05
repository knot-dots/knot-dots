<script lang="ts">
	import { createMenu } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { createPopperActions } from 'svelte-popperjs';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronUp from '~icons/flowbite/chevron-up-outline';
	import ColumnSolid from '~icons/flowbite/column-solid';
	import Grid from '~icons/flowbite/grid-solid';
	import TableRow from '~icons/flowbite/table-row-solid';
	import ChartBar from '~icons/knotdots/chart-bar';
	import Level from '~icons/knotdots/level';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { WorkspaceNavigation } from '$lib/client/createWorkspaceNavigation';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { type WorkspaceRouteId, type WorkspaceViewKey } from '$lib/workspaces';

	interface Props {
		// Where the view is among its workspaces, see WorkspacesMegaMenu.
		navigation: WorkspaceNavigation;
	}

	let { navigation }: Props = $props();

	const VIEW_META: Record<WorkspaceViewKey, { icon: typeof Grid; labelKey: string }> = {
		catalog: { icon: Grid, labelKey: 'workspace.view.catalog' },
		level: { icon: Level, labelKey: 'workspace.view.level' },
		status: { icon: ColumnSolid, labelKey: 'workspace.view.status' },
		table: { icon: TableRow, labelKey: 'workspace.view.table' },
		monitoring: { icon: ChartBar, labelKey: 'workspace.view.monitoring' }
	};

	const overlay = hasOverlayContext();

	const viewParams = getViewParamsContext();

	// The workspaces of an organization or organizational unit are never shown
	// in the overlay, so their views cannot be switched from within it.
	let isOffered = $derived(!(overlay && navigation.belongToOrganizationContext));

	let viewOptions = $derived.by(() => {
		const workspace = navigation.current;
		if (!workspace) return [];
		return (
			Object.entries(workspace.views) as Array<[WorkspaceViewKey | 'default', WorkspaceRouteId]>
		)
			.filter(([key]) => key !== 'default')
			.map(([key, routeId]) => {
				const meta = VIEW_META[key as WorkspaceViewKey];
				return {
					key,
					routeId,
					icon: meta.icon,
					label: $_(meta.labelKey)
				};
			});
	});

	let currentView = $derived(viewOptions.find((v) => v.routeId === navigation.routeId));

	const menu = createMenu({});

	function handleChange(event: Event) {
		const detail = (event as CustomEvent).detail;
		if (!detail.selected || detail.selected === currentView?.routeId) {
			return;
		}

		menu.close();

		// Another view shows the same objects, so it keeps the filters and the
		// sort order.
		const params = new URLSearchParams(viewParams.current);
		params.delete('related-to');
		const href = navigation.href(detail.selected, params);

		// A page keeps the overlay that is open above it.
		goto(overlay ? href : `${href}${page.url.hash}`);
	}

	const [popperRef, popperContent] = createPopperActions({
		placement: 'bottom-start',
		strategy: 'absolute'
	});
	const extraOpts = { modifiers: [{ name: 'offset', options: { offset: [0, 4] } }] };
</script>

{#if isOffered && viewOptions.length > 1}
	<div class="dropdown" use:popperRef>
		<button class="dropdown-button" onchange={handleChange} type="button" use:menu.button>
			{#if currentView}
				<currentView.icon />
				<span>{currentView.label}</span>
			{:else}
				<span>{$_('workspace.view.label')}</span>
			{/if}
			{#if $menu.expanded}<ChevronUp />{:else}<ChevronDown />{/if}
		</button>
		{#if $menu.expanded}
			<ul class="dropdown-panel menu" use:menu.items use:popperContent={extraOpts}>
				{#each viewOptions as option (option.key)}
					<li class="menu-item" class:menu-item--selected={option.key === currentView?.key}>
						<button type="button" use:menu.item={{ value: option.routeId }}>
							<option.icon />
							<span>{option.label}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<style>
	.dropdown {
		--dropdown-button-border-radius: calc(infinity * 1px);
		--dropdown-button-border-width: 1px;
		--dropdown-button-default-border-color: var(--color-gray-200);
		--dropdown-button-default-color: var(--color-gray-900);
		--dropdown-button-padding: 0.375rem 0.5rem;
	}

	.dropdown-panel {
		border-radius: 16px;
		gap: 0;
	}

	.menu-item > button {
		color: var(--color-gray-700);
	}

	.menu-item > button > :global(svg) {
		color: var(--color-gray-500);
	}
</style>
