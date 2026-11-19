<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Maximize from '~icons/knotdots/maximize';
	import Minimize from '~icons/knotdots/minimize';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import { getLastOverlayContext } from '$lib/contexts/lastOverlay';
	import { getOverlayContext } from '$lib/contexts/overlay';
	import { overlayPagePath } from '$lib/overlays';

	const overlay = getOverlayContext();

	let fullScreen = getContext<{ enabled: boolean }>('overlayFullScreen');

	let lastOverlay = getLastOverlayContext();

	let href = $derived(
		overlayPagePath(overlay.data.key, overlay.data.container.guid, page.data) ?? ''
	);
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
