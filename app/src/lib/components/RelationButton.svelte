<script lang="ts">
	import { getContext, hasContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Relation from '~icons/knotdots/relation';
	import { page } from '$app/state';
	import { getOverlayContext, hasOverlayContext } from '$lib/contexts/overlay';
	import { type AnyPayload, type Container } from '$lib/models';
	import { overlayURL, relationsRouteId } from '$lib/overlays';
	import { ability } from '$lib/stores';
	import tooltip from '$lib/attachments/tooltip';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	let mayShowRelationButton =
		hasContext('relationOverlay') &&
		(getContext('relationOverlay') as { enabled: boolean }).enabled;

	const overlay = hasOverlayContext() ? getOverlayContext() : undefined;
</script>

<!-- Included templates are changed where they come from. -->
{#if mayShowRelationButton && !overlay?.includedIn && $ability.can('update', container)}
	<a
		class="button button-relation"
		href={overlayURL(page.data, container.guid, relationsRouteId)}
		{@attach tooltip($_('relations'))}
	>
		<Relation />
		{$_('relations')}
	</a>
{/if}
