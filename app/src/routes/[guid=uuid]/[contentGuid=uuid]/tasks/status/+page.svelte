<script lang="ts">
	import { setContext } from 'svelte';
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import TasksWorkspace from '$lib/components/TasksWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import { predicates } from '$lib/models';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	setContext('relationOverlay', {
		enabled: true,
		predicates: [predicates.enum['is-prerequisite-for']]
	});
</script>

<PageLayout>
	<TasksWorkspace container={data.container} containers={data.containers}>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</TasksWorkspace>
</PageLayout>
