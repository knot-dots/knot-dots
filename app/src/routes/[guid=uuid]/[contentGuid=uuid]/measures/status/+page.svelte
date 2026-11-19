<script lang="ts">
	import { setContext } from 'svelte';
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import MeasuresWorkspace from '$lib/components/MeasuresWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import { predicates } from '$lib/models';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	setContext('relationOverlay', {
		enabled: true,
		predicates: [
			predicates.enum['is-consistent-with'],
			predicates.enum['is-equivalent-to'],
			predicates.enum['is-inconsistent-with'],
			predicates.enum['is-prerequisite-for']
		]
	});
</script>

<PageLayout>
	<MeasuresWorkspace containers={data.containers}>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</MeasuresWorkspace>
</PageLayout>
