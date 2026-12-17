<script lang="ts">
	import { getContext } from 'svelte';
	import { _ } from 'svelte-i18n';
	import Template from '~icons/knotdots/template';
	import { page } from '$app/state';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { type AnyPayload, type Container, containerOfType, createRootCopyOf } from '$lib/models';
	import { selectContainerCopyLocation, type ContainerCopyLocation } from '$lib/containerCopy';
	import { ability, openContainerCopyDialog, user } from '$lib/stores';

	interface Props {
		container: Container<AnyPayload>;
	}

	let { container }: Props = $props();

	const editMode = getEditModeContext();

	const createContainerDialog = getContext<{ getElement: () => HTMLDialogElement }>(
		'createContainerDialog'
	);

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

	function createTemplate() {
		const location = copyLocation;
		if (!location || !('template' in container.payload) || container.payload.template) {
			return;
		}

		const copy = createRootCopyOf(
			container,
			location.organizationGuid,
			location.organizationalUnitGuid,
			container.payload.visibility
		);
		if (!('template' in copy.payload)) {
			return;
		}
		copy.payload = { ...copy.payload, template: true };

		openContainerCopyDialog(copy, {
			operation: 'create-template',
			sourceGuid: container.guid,
			targetOrganizationGuid: location.organizationGuid,
			targetOrganizationalUnitGuid: location.organizationalUnitGuid
		});

		createContainerDialog.getElement().showModal();
	}
</script>

{#if editMode.editable && 'template' in container.payload && !container.payload.template && copyLocation}
	<button class="button-template" type="button" onclick={createTemplate}>
		<Template />
		{$_('create_template')}
	</button>
{/if}
