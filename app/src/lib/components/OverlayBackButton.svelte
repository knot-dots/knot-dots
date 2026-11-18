<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ChevronLeft from '~icons/flowbite/chevron-left-outline';
	import { goto } from '$app/navigation';
	import tooltip from '$lib/attachments/tooltip';
	import { getOverlayContext } from '$lib/contexts/overlay.svelte';

	const overlayData = getOverlayContext();

	async function navigateBack() {
		overlayData.history = overlayData.history.slice(0, overlayData.history.length - 1);
		const newParams = overlayData.history[overlayData.history.length - 1] as URLSearchParams;
		await goto(`#${newParams.toString()}`);
	}
</script>

{#if overlayData.history.length > 1}
	<button class="action-button" onclick={navigateBack} {@attach tooltip($_('back'))}>
		<ChevronLeft />
	</button>
{/if}

<style>
	button {
		flex-shrink: 0;
	}
</style>
