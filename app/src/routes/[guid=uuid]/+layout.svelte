<script lang="ts">
	import OrganizationContextLayout from '$lib/components/OrganizationContextLayout.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<OrganizationContextLayout {children} />
