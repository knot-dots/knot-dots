<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { _ } from 'svelte-i18n';
	import autoSave from '$lib/client/autoSave';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import CreateAnotherButton from '$lib/components/CreateAnotherButton.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import CreateTemplateButton from '$lib/components/CreateTemplateButton.svelte';
	import EditableContainerDetailView from '$lib/components/EditableContainerDetailView.svelte';
	import EditableFormattedText from '$lib/components/EditableFormattedText.svelte';
	import Header from '$lib/components/Header.svelte';
	import RelationButton from '$lib/components/RelationButton.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { type AnyPayload, type Container, type GoalPayload, predicates } from '$lib/models';
	import { ability } from '$lib/stores';

	interface Props {
		container: Container<GoalPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container = $bindable(), layout, revisions, sections }: Props = $props();

	const editMode = getEditModeContext();

	let guid = $derived(container.guid);

	let organization = $derived(container.organization);

	let relatedContainersQuery = resource(
		[() => guid, () => organization],
		async ([guid, organization], _, { signal }) =>
			fetchRelatedContainers(
				guid,
				{
					organization: [organization],
					relationType: [
						predicates.enum['is-consistent-with'],
						predicates.enum['is-equivalent-to'],
						predicates.enum['is-inconsistent-with'],
						predicates.enum['is-measured-by'],
						predicates.enum['is-objective-for'],
						predicates.enum['is-part-of'],
						predicates.enum['is-part-of-category'],
						predicates.enum['is-section-of']
					]
				},
				'alpha',
				{ signal }
			)
	);

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		onSuccess: relatedContainersQuery.refetch,
		selected: new SvelteSet<string>()
	});

	let relatedContainers = $derived(relatedContainersQuery.current ?? sections);

	// the settings in the header and the form below save the same container
	const handleSubmit = $derived(autoSave(container, 2000));
</script>

{#snippet header()}
	<Header review>
		{#snippet settings()}
			<SettingsDropdown bind:container onchange={() => handleSubmit()} {relatedContainers} />
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<EditableContainerDetailView bind:container {relatedContainers} {revisions} save={handleSubmit}>
		{#snippet data()}
			{#key container.guid}
				<EditableFormattedText
					editable={editMode.editable && $ability.can('update', container)}
					label={$_('description')}
					bind:value={container.payload.description}
				/>
			{/key}
		{/snippet}

		{#snippet sections()}
			<Sections bind:container {relatedContainers} />
		{/snippet}

		{#snippet footer()}
			<footer class="footer-action-bar">
				<RelationButton {container} />
				<CreateAnotherButton {container} {relatedContainers} />
				<CreateCopyButton {container} />
				<CreateTemplateButton {container} />
			</footer>
		{/snippet}
	</EditableContainerDetailView>
{/snippet}

{@render layout(header, main)}
