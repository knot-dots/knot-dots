<script lang="ts">
	import { setContext } from 'svelte';
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import IOOIWorkspace from '$lib/components/IOOIWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import {
		isGoalContainer,
		isMeasureContainer,
		isSimpleMeasureContainer,
		predicates
	} from '$lib/models';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	setContext('relationOverlay', {
		enabled: true,
		predicates: [predicates.enum['contributes-to']]
	});
</script>

<PageLayout>
	{#if isGoalContainer(data.container) || isMeasureContainer(data.container) || isSimpleMeasureContainer(data.container)}
		<IOOIWorkspace container={data.container} containers={data.containers}>
			{#snippet layout(header, main)}
				<FullscreenLayout {header} {main} />
			{/snippet}
		</IOOIWorkspace>
	{/if}
</PageLayout>
