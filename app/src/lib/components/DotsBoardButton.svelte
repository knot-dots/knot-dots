<script lang="ts">
	import { _ } from 'svelte-i18n';
	import Dots from '~icons/knotdots/dots';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createFeatureDecisions } from '$lib/features';
	import { organizationHrefFor } from '$lib/organizationURLs';
	import { ability } from '$lib/stores';
	import { getVisibleWorkspaces } from '$lib/workspaces';

	let organizationContext = $derived(
		page.data.currentOrganizationalUnit ?? page.data.currentOrganization
	);

	let visible = $derived(
		getVisibleWorkspaces({
			organization: page.data.currentOrganization,
			organizationalUnit: page.data.currentOrganizationalUnit,
			features: createFeatureDecisions(page.data.features),
			ability: $ability
		}).findIndex(({ key }) => key == 'overview') > -1
	);
</script>

{#if visible && !page.params.contentGuid}
	<a
		class="dropdown-button"
		href={organizationHrefFor(
			resolve('/[guid=uuid]/dots', { guid: organizationContext.guid }),
			organizationContext.organization,
			page.data
		)}
	>
		<Dots />
		<span class="is-visually-hidden">{$_('dots')}</span>
	</a>
{/if}

<style>
	a {
		display: none;
		height: 2rem;
		width: auto;
	}

	a > :global(svg) {
		max-width: none;
	}

	@container (min-width: 30rem) {
		a {
			display: inline-flex;
		}
	}

	@layer visually-hidden {
		@container (min-width: 60rem) {
			.is-visually-hidden {
				all: revert-layer;
			}
		}
	}
</style>
