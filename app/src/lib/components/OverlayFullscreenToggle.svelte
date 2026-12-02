<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Maximize from '~icons/knotdots/maximize';
	import Minimize from '~icons/knotdots/minimize';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import { getLastOverlayContext } from '$lib/contexts/lastOverlay';
	import { getOverlayContext } from '$lib/contexts/overlay';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { relationsRouteId } from '$lib/overlays';

	const overlay = getOverlayContext();

	const viewParams = getViewParamsContext();

	let fullScreen = getContext<{ enabled: boolean }>('overlayFullScreen');

	let lastOverlay = getLastOverlayContext();

	// the relations have no page to show them in full screen
	let href = $derived(overlay.data.routeId === relationsRouteId ? '' : viewParams.pathname);
</script>

{#if href}
	<a
		{@attach tooltip($_('full_screen'))}
		class="action-button"
		aria-label={$_('full_screen')}
		{href}
		onclick={() => {
			lastOverlay.url = page.url;
			lastOverlay.pageTitle = page.data.title;
		}}
	>
		<Maximize />
	</a>
{:else}
	<button
		class="action-button"
		aria-label={$_('full_screen')}
		onclick={() => (fullScreen.enabled = !fullScreen.enabled)}
		{@attach tooltip($_('full_screen'))}
	>
		{#if fullScreen.enabled}<Minimize />{:else}<Maximize />{/if}
	</button>
{/if}

<style>
	.action-button {
		flex-shrink: 0;
	}
</style>
