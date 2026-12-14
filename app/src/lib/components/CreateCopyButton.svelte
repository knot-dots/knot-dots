<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import CopyCat from '~icons/knotdots/copycat';
	import { page } from '$app/state';
	import { type AnyPayload, type Container, containerOfType, createRootCopyOf } from '$lib/models';
	import { selectContainerCopyLocation, type ContainerCopyLocation } from '$lib/containerCopy';
	import { getOverlayContext, hasOverlayContext } from '$lib/contexts/overlay';
	import { ability, applicationState, openContainerCopyDialog, user } from '$lib/stores';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

	const overlay = hasOverlayContext() ? getOverlayContext() : undefined;

	function canCreateAt(location: ContainerCopyLocation) {
		// creating happens within the location, whose computed grants decide
		const scope =
			page.data.organizationalUnits.find(
				({ guid }: { guid: string }) => guid === location.organizationalUnitGuid
			) ??
			page.data.organizations.find(
				({ guid }: { guid: string }) => guid === location.organizationGuid
			);
		return (
			scope !== undefined && $ability.can('create', containerOfType(container.payload.type, scope))
		);
	}

	let copyLocation = $derived.by(() =>
		selectContainerCopyLocation(
			{
				organizationGuid: page.data.currentOrganization.guid,
				organizationalUnitGuid: page.data.currentOrganizationalUnit?.guid ?? null
			},
			$user.grants.self['manage-users'][0],
			page.data.organizations,
			page.data.organizationalUnits,
			canCreateAt
		)
	);

	async function createCopy(container: Container<AnyPayload>) {
		const location = copyLocation;
		if (!location) {
			return;
		}

		const copy = createRootCopyOf(
			container,
			location.organizationGuid,
			location.organizationalUnitGuid,
			container.payload.visibility
		);

		if ('title' in container.payload && 'title' in copy.payload) {
			copy.payload.title = $_('copy_of', {
				values: { title: container.payload.title }
			});
		}

		openContainerCopyDialog(copy, {
			operation: 'copy',
			sourceGuid: container.guid,
			targetOrganizationGuid: location.organizationGuid,
			targetOrganizationalUnitGuid: location.organizationalUnitGuid
		});

		createContainerDialog.getElement().showModal();
	}
</script>

<!-- An included template, which is read-only, can be copied to change the copy. -->
{#if ($applicationState.containerDetailView.editable || overlay?.includedIn) && copyLocation}
	<button class="button-copycat" type="button" onclick={() => createCopy(container)}>
		<CopyCat />
		{$_('copy')}
	</button>
{/if}
