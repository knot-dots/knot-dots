<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ContainerSettingsDropdown from '$lib/components/ContainerSettingsDropdown.svelte';
	import IndicatorListView from '$lib/components/IndicatorListView.svelte';
	import {
		type AnyPayload,
		type Container,
		type IndicatorListFiguresPayload,
		type IndicatorListPayload,
		isBinaryIndicatorContainer,
		isIndicatorContainer
	} from '$lib/models';

	interface Props {
		container: Container<IndicatorListFiguresPayload>;
		editable?: boolean;
		heading: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
		parentContainer: Container<IndicatorListPayload>;
		relatedContainers: Container<AnyPayload>[];
	}

	let {
		container = $bindable(),
		editable = false,
		heading,
		parentContainer = $bindable(),
		relatedContainers = $bindable()
	}: Props = $props();

	// In the order of the list. Indicators gone or hidden from the user are left out.
	let indicators = $derived.by(() => {
		const related = relatedContainers.filter(
			(c) => isIndicatorContainer(c) || isBinaryIndicatorContainer(c)
		);
		return parentContainer.payload.item.flatMap((indicator) =>
			related.filter(({ guid }) => guid === indicator)
		);
	});
</script>

{#snippet actions()}
	{#if editable}
		<ul class="inline-actions is-visible-on-hover">
			<li>
				<ContainerSettingsDropdown bind:container bind:parentContainer bind:relatedContainers />
			</li>
		</ul>
	{/if}
{/snippet}

<!-- The list chooses its indicators and what they show, each viewer the view. -->
<svelte:element this={heading} class="is-visually-hidden">{container.payload.title}</svelte:element>

{#if indicators.length > 0}
	<IndicatorListView {actions} container={parentContainer} {indicators} {relatedContainers} />
{:else if editable}
	<div class="empty">
		<p>{$_('indicator_dashboard.empty')}</p>
		{@render actions()}
	</div>
{/if}

<style>
	.empty {
		align-items: center;
		color: var(--color-text-subtle);
		display: flex;
		gap: 0.5rem;
		justify-content: space-between;
	}
</style>
