<script lang="ts">
	import { page } from '$app/state';
	import { iconSources, shownImageLibraryVersion } from '$lib/libraryImage';
	import type { AnyPayload, Container } from '$lib/models';

	// The icon of a container on a card: the miniature of its picture from the image library, for
	// those who see the library, otherwise its uploaded icon, which also takes the place of a
	// miniature the library cannot deliver. Lists hold many cards, so it loads once it comes into view.
	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	let sources = $derived(
		iconSources(container, page.data.categoryContext, shownImageLibraryVersion(page.data.features))
	);
	let failed = $state<string>();
	let src = $derived(
		sources.library && sources.library !== failed ? sources.library : sources.upload
	);
</script>

{#if src}
	<img
		alt=""
		class="card-icon"
		height="24"
		loading="lazy"
		onerror={() => (failed = sources.library)}
		{src}
		width="24"
	/>
{/if}

<style>
	.card-icon {
		flex-shrink: 0;
		height: 1.5rem;
		width: 1.5rem;
	}
</style>
