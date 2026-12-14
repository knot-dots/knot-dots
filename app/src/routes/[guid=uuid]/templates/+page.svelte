<script lang="ts">
	import FullscreenLayout from '$lib/components/FullscreenLayout.svelte';
	import PageLayout from '$lib/components/PageLayout.svelte';
	import TemplatesWorkspace from '$lib/components/TemplatesWorkspace.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PageLayout>
	<TemplatesWorkspace
		container={data.currentOrganizationalUnit ?? data.currentOrganization}
		containers={data.containers}
		facets={data.facets}
	>
		{#snippet layout(header, main)}
			<FullscreenLayout {header} {main} />
		{/snippet}
	</TemplatesWorkspace>
</PageLayout>
