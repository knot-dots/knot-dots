<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ChevronLeft from '~icons/flowbite/chevron-left-outline';
	import { goto } from '$app/navigation';
	import tooltip from '$lib/attachments/tooltip';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';

	const overlayLoader = getOverlayLoaderContext();

	async function navigateBack() {
		overlayLoader.history = overlayLoader.history.slice(0, overlayLoader.history.length - 1);
		const newParams = overlayLoader.history[overlayLoader.history.length - 1] as URLSearchParams;
		await goto(`#${newParams.toString()}`);
	}
</script>

{#if overlayLoader.history.length > 1}
	<button class="action-button" onclick={navigateBack} {@attach tooltip($_('back'))}>
		<ChevronLeft />
	</button>
{/if}

<style>
	button {
		flex-shrink: 0;
	}
</style>
