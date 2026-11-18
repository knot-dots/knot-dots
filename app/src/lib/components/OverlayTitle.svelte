<script lang="ts">
	import { page } from '$app/state';
	import { overlayKey, overlayURL, payloadTypes } from '$lib/models';
	import { getOverlayContext } from '$lib/contexts/overlay.svelte';

	const overlay = getOverlayContext();
</script>

{#if overlay.current?.container}
	<a
		class={['truncated', overlay.current?.key === overlayKey.enum.view ? 'is-active' : '']}
		href={overlayURL(page.url, overlayKey.enum.view, overlay.current.container.guid)}
	>
		{#if overlay.current.container.payload.type === payloadTypes.enum.organization || overlay.current.container.payload.type === payloadTypes.enum.organizational_unit}
			{overlay.current.container.payload.name}
		{:else}
			{overlay.current.container.payload.title}
		{/if}
	</a>
{/if}

<style>
	a {
		color: var(--color-text-strong);
		display: inline-block;
		flex-shrink: 1;
		font-size: 0.875rem;
		padding: 0 0.5rem;
	}
</style>
