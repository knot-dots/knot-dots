<script lang="ts">
	import { resource } from 'runed';
	import { _ } from 'svelte-i18n';
	import LinkBreak from '~icons/flowbite/link-break-outline';
	import Link from '~icons/flowbite/link-outline';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import fetchContainers from '$lib/client/fetchContainers';
	import {
		fetchTemplateProviders,
		removeTemplateInclusion,
		templateOriginName,
		templateProviderGuids
	} from '$lib/client/templateInclusion';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import type { AnyPayload, Container } from '$lib/models';
	import { ability, mayCreateContainer } from '$lib/stores';
	import { isTemplateInclusionScope, isTemplateScope } from '$lib/templateScopes';

	// Shown in the header of an included template next to the edit mode toggle: where the
	// template comes from, and a button that takes it out of the workspace including it.
	interface Props {
		container: Container<AnyPayload>;
		scopeGuid: string;
	}

	let { container, scopeGuid }: Props = $props();

	const overlayLoader = getOverlayLoaderContext();

	// The scope is usually the organization, organizational unit or program of the page below.
	const scopeResource = resource(
		() => scopeGuid,
		async (guid, _, { signal }) => {
			const known = [
				page.data.currentOrganizationalUnit,
				page.data.currentOrganization,
				page.data.container
			].find((candidate) => candidate?.guid === guid);
			if (known) {
				return known as Container<AnyPayload>;
			}
			const [scope] = await fetchContainers({ guid: [guid] }, undefined, { signal });
			return scope;
		}
	);

	// Removing takes the permission to add templates to the scope, as on the server.
	let mayRemove = $derived.by(() => {
		const scope = scopeResource.current;
		if (!scope || !isTemplateInclusionScope(scope)) {
			return false;
		}
		return isTemplateScope(scope)
			? $ability.can('update', scope)
			: $mayCreateContainer(container.payload.type, scope);
	});

	const providersResource = resource(
		() => templateProviderGuids([container]).join(),
		(guids, _, { signal }) => fetchTemplateProviders(guids ? guids.split(',') : [], { signal })
	);

	let origin = $derived(templateOriginName(container, page.data, providersResource.current));

	let removing = $state(false);

	let failed = $state(false);

	async function remove() {
		removing = true;
		failed = false;
		try {
			failed = !(await removeTemplateInclusion(scopeGuid, container.guid));
		} catch {
			failed = true;
		}
		if (failed) {
			removing = false;
			return;
		}

		// Back to the workspace the template was opened from, which reloads without it.
		const history = overlayLoader.history.slice(0, -1);
		overlayLoader.history = history;
		const url = new URL(page.url);
		url.hash = history.at(-1) ?? '';
		await goto(url, { invalidateAll: true });
	}
</script>

{#if origin}
	{@const label = $_('template_inclusion.included_from', { values: { name: origin } })}
	<span class="badge badge--large">
		<Link />
		<span class="truncated">{label}</span>
	</span>
{/if}

{#if failed}
	<span class="error" role="alert">{$_('template_inclusion.remove_failed')}</span>
{/if}

{#if mayRemove}
	<!-- Styled like the review button of the header. -->
	<button
		class="button button-xs button-alternate"
		disabled={removing}
		onclick={remove}
		type="button"
	>
		<LinkBreak />
		<span>{$_('template_inclusion.remove')}</span>
	</button>
{/if}

<style>
	.badge {
		max-width: 16rem;
	}

	.button {
		--button-start-icon-color: var(--color-icon-default);

		color: var(--color-text-default);
	}

	.error {
		color: var(--color-red-700);
		font-size: 0.75rem;
	}
</style>
