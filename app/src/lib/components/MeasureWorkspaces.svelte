<script lang="ts">
	import { type Component } from 'svelte';
	import type { SvelteHTMLElements } from 'svelte/elements';
	import { createMenu } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { createPopperActions } from 'svelte-popperjs';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronUp from '~icons/flowbite/chevron-up-outline';
	import Column from '~icons/flowbite/column-outline';
	import ClipboardCheck from '~icons/knotdots/clipboard-check';
	import Compass from '~icons/knotdots/compass';
	import LandingPage from '~icons/knotdots/landing-page';
	import Objects from '~icons/knotdots/objects';
	import Template from '~icons/knotdots/template';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		type Container,
		overlayKey,
		overlayURL,
		paramsFromFragment
	} from '$lib/models';
	import { isMeasureTemplateScope } from '$lib/templateScopes';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	const overlay = hasOverlayContext();

	const workspacesLeft: Record<string, Record<string, string>> = {
		all: {
			monitoring: '/all/monitoring',
			page: '/'
		},
		iooi: {
			board: '/iooi/board'
		},
		tasks: {
			status: '/tasks/status'
		},
		templates: {
			catalog: '/templates/catalog'
		}
	};

	const workspacesRight: Record<string, Record<string, string>> = {
		monitoring: {
			all: '/all/monitoring'
		},
		status: {
			tasks: '/tasks/status'
		},
		page: {
			all: '/'
		},
		catalog: {
			templates: '/templates/catalog'
		}
	};

	let selectedContext = page.data.currentOrganizationalUnit ?? page.data.currentOrganization;

	let selectedItem = $derived.by(() => {
		if (overlay) {
			const params = paramsFromFragment(page.url);

			if (params.has('measure-iooi')) {
				return ['iooi', 'board'];
			} else if (params.has('measure-monitoring')) {
				return ['all', 'monitoring'];
			} else if (params.has('tasks')) {
				return ['tasks', 'status'];
			} else if (params.has('templates')) {
				return ['templates', 'catalog'];
			} else {
				return ['all', 'page'];
			}
		} else {
			const pathnameWithoutContextSegments = page.url.pathname.split('/').slice(3);

			if (pathnameWithoutContextSegments.length == 2) {
				return pathnameWithoutContextSegments;
			} else {
				return ['all', 'page'];
			}
		}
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
			value: workspacesLeft.all[selectedItem[1]] ?? '/all/monitoring'
		},
		...(createFeatureDecisions(page.data.features).useIOOI()
			? [
					{
						exists: true,
						icon: Column,
						label: $_('workspace.iooi'),
						value: workspacesLeft.iooi[selectedItem[1]] ?? '/iooi/board'
					}
				]
			: []),
		{
			exists: true,
			icon: ClipboardCheck,
			label: $_('workspace.tasks.title'),
			value: workspacesLeft.tasks[selectedItem[1]] ?? '/tasks/status'
		},
		...(isMeasureTemplateScope(container) &&
		createFeatureDecisions(page.data.features).useTemplateWorkspaces()
			? [
					{
						exists: true,
						icon: Template,
						label: $_('workspace.templates.title'),
						value: '/templates/catalog'
					}
				]
			: [])
	]);

	let rightOptions: Option[] = $derived([
		...(selectedItem[0] === 'templates'
			? [
					{
						exists: true,
						icon: Template,
						label: $_('workspace.view.catalog'),
						value: '/templates/catalog'
					}
				]
			: []),
		{
			exists: selectedItem[0] in workspacesRight.page,
			icon: LandingPage,
			label: $_('workspace.view.page'),
			value: workspacesRight.page[selectedItem[0]] ?? '/all/page'
		},

		{
			exists: selectedItem[0] in workspacesRight.status,
			icon: Column,
			label: $_('workspace.view.status'),
			value: workspacesRight.status[selectedItem[0]] ?? '/tasks/status'
		},

		{
			exists: selectedItem[0] in workspacesRight.monitoring,
			icon: Compass,
			label: $_('workspace.view.monitoring'),
			value: workspacesRight.monitoring[selectedItem[0]] ?? '/all/monitoring'
		}
	]);

	function currentPath(url: URL) {
		if (overlay) {
			const params = paramsFromFragment(url);

			if (params.has('measure-iooi')) {
				return '/iooi/board';
			} else if (params.has('measure-monitoring')) {
				return '/all/monitoring';
			} else if (params.has('tasks')) {
				return '/tasks/status';
			} else if (params.has('templates')) {
				return '/templates/catalog';
			} else {
				return '/';
			}
		} else {
			return '/' + (url.pathname.split('/').slice(3).join('/') ?? '');
		}
	}

	const leftMenu = createMenu({
		selected: currentPath(page.url)
	});

	const rightMenu = createMenu({
		selected: currentPath(page.url)
	});

	function handleChange(url: URL, container: Container<AnyPayload>) {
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

			if (selected[0] === 'templates' && selected[1] === 'catalog') {
				goto(
					overlay
						? overlayURL(url, overlayKey.enum.templates, container.guid)
						: resolve('/[guid=uuid]/[contentGuid=uuid]/templates/catalog', {
								guid: selectedContext.guid,
								contentGuid: container.guid
							})
				);
			} else if (selected[0] == 'iooi' && selected[1] == 'board') {
				if (overlay) {
					goto(overlayURL(url, overlayKey.enum['measure-iooi'], container.guid));
				} else {
					goto(
						resolve('/[guid=uuid]/[contentGuid=uuid]/iooi/board', {
							guid: selectedContext.guid,
							contentGuid: container.guid
						})
					);
				}
			} else if (selected[0] == 'all' && selected[1] == 'monitoring') {
				if (overlay) {
					goto(overlayURL(url, overlayKey.enum['measure-monitoring'], container.guid));
				} else {
					goto(
						resolve('/[guid=uuid]/[contentGuid=uuid]/all/monitoring', {
							guid: selectedContext.guid,
							contentGuid: container.guid
						})
					);
				}
			} else if (selected[0] == 'tasks' && selected[1] == 'status') {
				if (overlay) {
					goto(overlayURL(url, overlayKey.enum.tasks, container.guid));
				} else {
					goto(
						resolve('/[guid=uuid]/[contentGuid=uuid]/tasks/status', {
							guid: selectedContext.guid,
							contentGuid: container.guid
						})
					);
				}
			} else {
				if (overlay) {
					goto(overlayURL(url, overlayKey.enum.view, container.guid));
				} else {
					goto(
						resolve('/[guid=uuid]/[contentGuid=uuid]', {
							guid: selectedContext.guid,
							contentGuid: container.guid
						})
					);
				}
			}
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
	{@const selected = options.find(({ value }) => value === currentPath(page.url))}
	<div class="dropdown" use:popperRef>
		<button
			class="dropdown-button"
			onchange={handleChange(page.url, container)}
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
