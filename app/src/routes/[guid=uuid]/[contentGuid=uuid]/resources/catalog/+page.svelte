<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import ResourcesWorkspace from '$lib/components/ResourcesWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	<ResourcesWorkspace containers={data.containers} facets={data.facets}>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</ResourcesWorkspace>
</PageLayout>
