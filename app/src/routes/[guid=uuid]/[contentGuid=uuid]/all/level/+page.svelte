<script lang="ts">
	import { setContext } from 'svelte';
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import ChaptersWorkspace from '$lib/components/ChaptersWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import { isProgramContainer, predicates } from '$lib/models';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	setContext('relationOverlay', {
		enabled: true,
		predicates: [
			predicates.enum['is-consistent-with'],
			predicates.enum['is-equivalent-to'],
			predicates.enum['is-inconsistent-with'],
			predicates.enum['contributes-to']
		]
	});
</script>

<PageLayout>
	{#if isProgramContainer(data.container)}
		<ChaptersWorkspace container={data.container} containers={data.containers}>
			{#snippet layout(header, main)}
				<FullscreenLayout {header} {main} />
			{/snippet}
		</ChaptersWorkspace>
	{/if}
</PageLayout>
