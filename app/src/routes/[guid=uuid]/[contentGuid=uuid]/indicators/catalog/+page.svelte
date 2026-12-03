<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import IndicatorsWorkspace from '$lib/components/IndicatorsWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	<IndicatorsWorkspace containers={data.containers}>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</IndicatorsWorkspace>
</PageLayout>
