<script lang="ts">
	import { getContext, hasContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Relation from '~icons/knotdots/relation';
	import { page } from '$app/state';
	import { type AnyPayload, type Container } from '$lib/models';
	import { overlayURL, relationsRouteId } from '$lib/overlays';
	import { ability } from '$lib/stores';
	import { getTemplateEditing } from '$lib/templateEditing';
	import tooltip from '$lib/attachments/tooltip';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	let mayShowRelationButton =
		hasContext('relationOverlay') &&
		(getContext('relationOverlay') as { enabled: boolean }).enabled;

	const templateEditing = getTemplateEditing();
</script>

<!-- Templates are changed only in the context of their home. -->
{#if mayShowRelationButton && !templateEditing.readOnly && $ability.can('update', container)}
	<a
		class="button button-relation"
		href={overlayURL(page.data, container.guid, relationsRouteId)}
		{@attach tooltip($_('relations'))}
	>
		<Relation />
		{$_('relations')}
	</a>
{/if}
