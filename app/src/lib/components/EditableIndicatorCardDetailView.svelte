<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import Card from '$lib/components/Card.svelte';
	import Carousel from '$lib/components/Carousel.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import Header from '$lib/components/Header.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import {
		type AnyPayload,
		type Container,
		type IndicatorCardPayload,
		isBinaryIndicatorContainer,
		isIndicatorContainer
	} from '$lib/models';

	interface Props {
		container: Container<IndicatorCardPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
	}

	let { container = $bindable(), layout, revisions }: Props = $props();

	let guid = $derived(container.guid);

	// The indicator of the card comes with its data.
	let relatedContainersQuery = resource([() => guid], async ([guid], _, { signal }) =>
		fetchRelatedContainers(
			guid,
			{
				organization: [page.data.currentOrganization.guid],
				organizationalUnit: page.data.currentOrganizationalUnit
					? [page.data.currentOrganizationalUnit.guid]
					: []
			},
			'alpha',
			{ signal }
		)
	);

	let relatedContainers = $derived(relatedContainersQuery.current ?? []);

	let indicator = $derived(
		relatedContainers.find(
			(c) =>
				c.guid === container.payload.indicator &&
				(isIndicatorContainer(c) || isBinaryIndicatorContainer(c))
		)
	);
</script>

{#snippet header()}
	<Header sortOptions={[]} workspaceOptions={[]}>
		{#snippet settings()}
			<SettingsDropdown {container} {relatedContainers} />
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<EditableContainerDetailView bind:container {relatedContainers} {revisions}>
		{#snippet data()}
			{#if indicator}
				<section class="details-section">
					<header>
						<h2 class="details-heading">{$_('indicator')}</h2>
					</header>
					<Carousel addItem={() => {}} items={[indicator]}>
						{#snippet itemSnippet(item)}
							<Card
								container={item}
								ignoreBulkActionContext
								relatedContainers={relatedContainers.filter((c) => c.guid !== item.guid)}
							/>
						{/snippet}
					</Carousel>
				</section>
			{/if}
		{/snippet}

		{#snippet footer()}
			<footer class="footer-action-bar">
				<CreateCopyButton {container} />
			</footer>
		{/snippet}
	</EditableContainerDetailView>
{/snippet}

{@render layout(header, main)}
