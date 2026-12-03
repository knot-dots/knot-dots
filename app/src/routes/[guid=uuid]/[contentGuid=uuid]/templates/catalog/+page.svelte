<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import TemplatesWorkspace from '$lib/components/TemplatesWorkspace.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import { isTemplateScope } from '$lib/templateScopes';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	{#if isTemplateScope(data.container)}
		<TemplatesWorkspace
			container={data.container}
			containers={data.containers}
			facets={data.facets}
		>
			{#snippet layout(header, main)}
				<FullscreenLayout {header} {main} />
			{/snippet}
		</TemplatesWorkspace>
	{/if}
</PageLayout>
