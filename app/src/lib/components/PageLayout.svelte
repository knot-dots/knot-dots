<script lang="ts">
	import { getContext, setContext, type Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import Overlay from '$lib/components/Overlay.svelte';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import CreateContainerDialog from '$lib/components/CreateContainerDialog.svelte';
	import CreateObjectiveOrEffectDialog from '$lib/components/CreateObjectiveOrEffectDialog.svelte';
	import NewCreateContainerDialog from '$lib/components/NewCreateContainerDialog.svelte';
	import {
		createCreateObjectiveOrEffectDialogContext,
		setCreateObjectiveOrEffectDialogContext
	} from '$lib/contexts/createObjectiveOrEffectDialog.svelte';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import { overlayWidth } from '$lib/stores';

	const overlayLoader = getOverlayLoaderContext();

	interface Props {
		children: Snippet;
		sidebar?: Snippet;
	}

	let { children, sidebar }: Props = $props();

	// svelte-ignore non_reactive_update
	let dialog: HTMLDialogElement;

	setContext('createContainerDialog', { getElement: () => dialog });

	const createObjectiveOrEffectDialog = setCreateObjectiveOrEffectDialogContext(
		createCreateObjectiveOrEffectDialogContext()
	);

	let sidebarExpanded = $derived(getContext<{ expanded: boolean }>('sidebar').expanded);
</script>

<div class="app-wrapper" style="--overlay-width-factor: {$overlayWidth}">
	<nav
		aria-label={$_('main_navigation_aria_label')}
		class={{ collapsed: sidebarExpanded === false, expanded: sidebarExpanded === true }}
	>
		{#if sidebar}
			{@render sidebar()}
		{:else}
			<Sidebar />
		{/if}
	</nav>

	{@render children()}

	{#if overlayLoader.current}
		<Overlay data={overlayLoader.current} />
	{/if}
</div>

{#if createFeatureDecisions(page.data.features).useNewCreateContainerDialog()}
	<NewCreateContainerDialog bind:dialog />
{:else}
	<CreateContainerDialog bind:dialog />
{/if}
{#if createObjectiveOrEffectDialog.request && page.state.createObjectiveOrEffect}
	<CreateObjectiveOrEffectDialog />
{/if}

<style>
	.app-wrapper {
		display: flex;
		flex-direction: row;
		height: 100vh;
		width: 100%;
	}

	nav {
		background-color: var(--color-white);
		display: none;
		flex-direction: column;
		flex-shrink: 0;
		font-size: 0.875rem;
		gap: 0.25rem;
		height: 100vh;
		left: 0;
		max-width: var(--sidebar-max-width);
		min-width: 0;
		padding: 0.25rem;
		position: fixed;
		top: 0;
		width: var(--sidebar-max-width);
		z-index: 4;
	}

	nav.expanded {
		display: flex;
	}

	@media (min-width: 60rem) {
		nav {
			position: static;
		}

		nav:not(.collapsed) {
			display: flex;
		}
	}
</style>
