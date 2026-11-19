<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import ProgramTableWorkspace from '$lib/components/ProgramTableWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import { isProgramContainer } from '$lib/models';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	{#if isProgramContainer(data.container)}
		<ProgramTableWorkspace container={data.container} containers={data.containers}>
			{#snippet layout(header, main)}
				<FullscreenLayout {header} {main} />
			{/snippet}
		</ProgramTableWorkspace>
	{/if}
</PageLayout>
