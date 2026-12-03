<script lang="ts">
	import { _ } from 'svelte-i18n';
	import Dots from '~icons/knotdots/dots';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createFeatureDecisions } from '$lib/features';
	import { ability } from '$lib/stores';
	import { getVisibleWorkspaces } from '$lib/workspaces';

	let context = $derived(page.data.currentOrganizationalUnit ?? page.data.currentOrganization);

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
	<a class="dropdown-button" href={resolve('/[guid=uuid]/dots', { guid: context.guid })}>
		<Dots />
		<span class="is-visually-hidden">{$_('dots')}</span>
	</a>
{:else}
	<span class="spacer"></span>
{/if}

<style>
	a {
		display: none;
		height: 2rem;
		margin-left: auto;
		width: auto;
	}

	a > :global(svg) {
		max-width: none;
	}

	.spacer {
		margin-left: auto;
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
