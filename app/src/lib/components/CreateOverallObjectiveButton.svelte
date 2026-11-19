<script lang="ts">
	import { _ } from 'svelte-i18n';
	import Plus from '~icons/knotdots/plus';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import createObjective from '$lib/client/createObjective';
	import {
		type Container,
		containerOfType,
		findOverallObjective,
		type IndicatorPayload,
		overlayKey,
		payloadTypes
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { ability } from '$lib/stores';
	import tooltip from '$lib/attachments/tooltip';

	interface Props {
		container: Container<IndicatorPayload>;
		relatedContainers: Container[];
	}

	let { container, relatedContainers }: Props = $props();

	function createOverallObjective(c: Container<IndicatorPayload>) {
		return async () => {
			const objective = await createObjective(c, c);
			await goto(overlayURL(page.data, overlayKey.enum.view, objective.guid), {
				invalidateAll: true
			});
		};
	}
</script>

{#if !findOverallObjective(container, relatedContainers) && $ability.can('create', containerOfType(payloadTypes.enum.objective, container))}
	<button
		type="button"
		onclick={createOverallObjective(container)}
		{@attach tooltip($_('overall_objective'))}
	>
		<Plus />{$_('overall_objective')}
	</button>
{/if}
