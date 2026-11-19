<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import MeasureMonitoringWorkspace from '$lib/components/MeasureMonitoringWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	<MeasureMonitoringWorkspace container={data.container} containers={data.containers}>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</MeasureMonitoringWorkspace>
</PageLayout>
