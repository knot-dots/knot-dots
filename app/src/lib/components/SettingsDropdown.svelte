<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronRight from '~icons/flowbite/chevron-right-outline';
	import Code from '~icons/flowbite/code-outline';
	import StarSolid from '~icons/flowbite/star-solid';
	import StarOutline from '~icons/flowbite/star-outline';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import Compare from '~icons/knotdots/compare';
	import IndicatorReview from '~icons/knotdots/indicator-review';
	import Users from '~icons/knotdots/users';
	import Workspaces from '~icons/knotdots/workspaces';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import deleteContainer from '$lib/client/deleteContainer';
	import saveContainer from '$lib/client/saveContainer';
	import CascadingMenu from '$lib/components/CascadingMenu.svelte';
	import ConfirmDeleteDialog from '$lib/components/ConfirmDeleteDialog.svelte';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { getFavoriteListContext } from '$lib/contexts/favoriteList';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { createFavoriteURL } from '$lib/favorites';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		type Container,
		isOrganizationalUnitContainer,
		isOrganizationContainer,
		isPageContainer,
		visibility
	} from '$lib/models';
	import { organizationURLFor } from '$lib/organizationURLs';
	import { contentPathname } from '$lib/overlays';
	import { ability, mayDeleteContainer } from '$lib/stores';
	import { chooseWorkspace, getConfigurableWorkspaces } from '$lib/workspaces';

	const overlayLoader = getOverlayLoaderContext();

	interface Props {
		container: Container<AnyPayload>;
		// Called after a setting of the container changed, so the caller can save it.
		onchange?: () => void;
		relatedContainers?: Container<AnyPayload>[];
		// Settings of the type of the container, which come first. Like the items of the menu,
		// they get the title of the open submenu and the functions to open a submenu and to
		// close the menu.
		settings?: Snippet<[string, (title: string) => void, () => void]>;
	}

	let { container = $bindable(), onchange, relatedContainers = [], settings }: Props = $props();

	const editMode = getEditModeContext();

	let codeVisible = $state(true);
	let copied = $state(false);

	let confirmDeleteDialog: HTMLDialogElement = $state(undefined!);

	let showCode = $derived(codeVisible);

	let embedURL = $derived(
		organizationURLFor(
			resolve('/[guid=uuid]/[contentGuid=uuid]/embed', {
				guid: container.organizational_unit ?? container.organization,
				contentGuid: container.guid
			}),
			container.organization,
			page.data
		).toString()
	);

	let containerTitle = $derived(
		'title' in container.payload ? container.payload.title : container.payload.name
	);

	let embedCode = $derived.by(() => {
		const escapedTitle = containerTitle.replaceAll('"', '&quot;');
		return `<!-- knot-dots Embed -->\n<iframe\n  src="${embedURL}"\n  style="width: 100%; height: clamp(700px, 85vh, 1400px); border: 0;"\n  title="${escapedTitle}"\n  loading="lazy">\n</iframe>`;
	});

	async function copyEmbedCode() {
		if (typeof navigator === 'undefined' || !navigator.clipboard) {
			return;
		}

		await navigator.clipboard.writeText(embedCode);
		copied = true;

		setTimeout(() => {
			copied = false;
		}, 2000);
	}

	const overlay = hasOverlayContext();

	const viewParams = getViewParamsContext();

	let membersURL = $derived(
		viewParams.link(
			contentPathname(container.guid, page.data, '/[guid=uuid]/[contentGuid=uuid]/all/members')
		)
	);

	async function handleDelete() {
		const response = await deleteContainer(container);
		if (response.ok) {
			if (overlay) {
				if (overlayLoader.history.length > 1) {
					overlayLoader.history = overlayLoader.history.slice(0, overlayLoader.history.length - 1);
					await goto(`#${overlayLoader.history[overlayLoader.history.length - 1]}`, {
						invalidateAll: true
					});
				} else {
					await goto('#', { invalidateAll: true });
				}
			} else {
				await goto(
					resolve('/[guid=uuid]', { guid: container.organizational_unit ?? container.organization })
				);
				await invalidateAll();
			}
		} else {
			const error = await response.json();
			alert(error.message);
		}
		confirmDeleteDialog.close();
	}

	let favoritesList = getFavoriteListContext();

	let href = $derived(createFavoriteURL(page));

	// Favorites of organizational units are toggled in the list of the organizational unit,
	// others in that of the organization.
	let favoriteListKey = $derived<'organization' | 'organizationalUnit'>(
		page.data.currentOrganizationalUnit ? 'organizationalUnit' : 'organization'
	);

	let isFavorite = $derived(favoritesList[favoriteListKey].findIndex((f) => f.href === href) > -1);

	let isPlatformFavorite = $derived(favoritesList.platform.findIndex((f) => f.href === href) > -1);

	async function toggleFavorite() {
		const key = favoriteListKey;
		const index = favoritesList[key].findIndex((f) => f.href === href);

		favoritesList[key] =
			index > -1
				? favoritesList[key].filter((_, i) => i !== index)
				: [...favoritesList[key], { href, title: page.data.title ?? $_('new_favorite') }];

		const organizationContext =
			page.data.currentOrganizationalUnit ?? page.data.currentOrganization;

		const response = await saveContainer({
			...organizationContext,
			payload: { ...organizationContext.payload, favorite: favoritesList[key] }
		});
		if (response.ok) {
			const updatedContainer = await response.json();
			organizationContext.revision = updatedContainer.revision;
		} else {
			const error = await response.json();
			alert(error.message);
		}
	}

	async function togglePlatformFavorite() {
		const index = favoritesList.platform.findIndex((f) => f.href === href);

		favoritesList.platform =
			index > -1
				? favoritesList.platform.filter((_, i) => i !== index)
				: [...favoritesList.platform, { href, title: page.data.title ?? $_('new_favorite') }];

		const response = await saveContainer({
			...page.data.defaultOrganization,
			payload: {
				...page.data.defaultOrganization.payload,
				platformFavorite: favoritesList.platform
			}
		});
		if (response.ok) {
			const updatedContainer = await response.json();
			page.data.defaultOrganization.revision = updatedContainer.revision;
		} else {
			const error = await response.json();
			alert(error.message);
		}
	}

	// A program, measure or goal chooses here which of its workspaces its menu
	// offers. An organization or organizational unit does so in its properties.
	let configurableWorkspaces = $derived(
		isOrganizationContainer(container) || isOrganizationalUnitContainer(container)
			? []
			: getConfigurableWorkspaces({
					organization: page.data.currentOrganization,
					organizationalUnit: page.data.currentOrganizationalUnit,
					owner: container,
					ability: $ability,
					features: createFeatureDecisions(page.data.features)
				})
	);

	function setWorkspaceVisible(key: string, visible: boolean) {
		if ('visibleWorkspaces' in container.payload) {
			container.payload.visibleWorkspaces = chooseWorkspace(container, key, visible);
			onchange?.();
		}
	}

	const items = $derived([
		{
			condition:
				$ability.can('manage-users', container) &&
				!isOrganizationContainer(container) &&
				!isOrganizationalUnitContainer(container),
			snippet: membersLink
		},
		{
			condition:
				!overlay &&
				page.data.title &&
				$ability.can(
					'update',
					page.data.currentOrganizationalUnit ?? page.data.currentOrganization
				),
			snippet: toggleFavoriteButton
		},
		{
			condition:
				!overlay && page.data.title && $ability.can('update', page.data.defaultOrganization),
			snippet: togglePlatformFavoriteButton
		},
		{
			condition:
				isPageContainer(container) && editMode.editable && $ability.can('update', container),
			snippet: pageActionToggles
		},
		{
			condition:
				configurableWorkspaces.length > 0 && editMode.editable && $ability.can('update', container),
			snippet: visibleWorkspacesMenu
		},
		{
			condition: container?.payload.visibility === visibility.enum.public,
			snippet: embedCodeMenu
		},
		{
			condition:
				editMode.editable &&
				$mayDeleteContainer(container) &&
				!isOrganizationContainer(container) &&
				!isOrganizationalUnitContainer(container),
			snippet: deleteButton
		}
	]);
</script>

{#snippet membersLink(openSubMenuTitle: string)}
	{#if openSubMenuTitle === ''}
		<a class="cascading-menu-item" href={membersURL}>
			<Users />
			<span>
				<strong>{$_('workspace.permissions.title')}</strong>
			</span>
		</a>

		<div class="cascading-menu-divider" role="presentation"></div>
	{/if}
{/snippet}

{#snippet toggleFavoriteButton(openSubMenuTitle: string)}
	{#if openSubMenuTitle === ''}
		<button class="cascading-menu-item" onclick={toggleFavorite} type="button">
			{#if isFavorite}
				<StarSolid />
				<span>
					<strong>{$_('remove_from_sidebar')}</strong>
				</span>
			{:else}
				<StarOutline />
				<span>
					<strong>{$_('add_to_sidebar')}</strong>
				</span>
			{/if}
		</button>
	{/if}
{/snippet}

{#snippet togglePlatformFavoriteButton(openSubMenuTitle: string)}
	{#if openSubMenuTitle === ''}
		<button class="cascading-menu-item" onclick={togglePlatformFavorite} type="button">
			{#if isPlatformFavorite}
				<StarSolid />
				<span>
					<strong>{$_('remove_from_platform_favorite')}</strong>
				</span>
			{:else}
				<StarOutline />
				<span>
					<strong>{$_('add_to_platform_favorite')}</strong>
				</span>
			{/if}
		</button>
	{/if}
{/snippet}

{#snippet pageActionToggles(openSubMenuTitle: string)}
	{#if openSubMenuTitle === '' && isPageContainer(container)}
		<div class="cascading-menu-divider" role="presentation"></div>

		<label class="button cascading-menu-item">
			<IndicatorReview />
			<span>{$_('page.settings.show_review')}</span>
			<input
				class="toggle"
				{onchange}
				type="checkbox"
				bind:checked={container.payload.showReview}
			/>
		</label>

		<label class="button cascading-menu-item">
			<Compare />
			<span>{$_('page.settings.show_compare')}</span>
			<input
				class="toggle"
				{onchange}
				type="checkbox"
				bind:checked={container.payload.showCompare}
			/>
		</label>

		<div class="cascading-menu-divider" role="presentation"></div>
	{/if}
{/snippet}

{#snippet visibleWorkspacesMenu(openSubMenuTitle: string, openSubMenu: (title: string) => void)}
	{#if openSubMenuTitle === ''}
		<button
			class="cascading-menu-item"
			onclick={() => openSubMenu($_('properties.subheading.visible_workspaces'))}
			type="button"
		>
			<Workspaces />
			<span>
				<strong>{$_('properties.subheading.visible_workspaces')}</strong>
			</span>
			<ChevronRight />
		</button>
	{:else if openSubMenuTitle === $_('properties.subheading.visible_workspaces')}
		{#each configurableWorkspaces as { workspace, visible } (workspace.key)}
			<label class="button cascading-menu-item">
				<workspace.icon />
				<span>{$_(`workspace.${workspace.key}.title`)}</span>
				<input
					checked={visible}
					class="toggle"
					onchange={(event) => setWorkspaceVisible(workspace.key, event.currentTarget.checked)}
					type="checkbox"
				/>
			</label>
		{/each}
	{/if}
{/snippet}

{#snippet embedCodeMenu(openSubMenuTitle: string, openSubMenu: (title: string) => void)}
	{#if openSubMenuTitle === ''}
		<button
			class="cascading-menu-item"
			onclick={() => openSubMenu($_('embed.menu_item_title'))}
			type="button"
		>
			<Code />
			<span>
				<strong>{$_('embed.menu_item_title')}</strong>
				<small>{$_('embed.menu_item_subtitle')}</small>
			</span>
			<ChevronRight />
		</button>
	{:else if openSubMenuTitle === $_('embed.menu_item_title')}
		<div class="embed-content">
			<p class="embed-description">{$_('embed.menu_item_subtitle')}</p>
			<button class="button button-xs copy-button" onclick={copyEmbedCode} type="button">
				{#if copied}
					{$_('embed.copied')}
				{:else}
					{$_('embed.copy_code')}
				{/if}
			</button>

			<div class="code-box">
				<button class="code-toggle" onclick={() => (codeVisible = !codeVisible)} type="button">
					<span class="code-toggle-icon" class:rotated={!codeVisible}>
						<ChevronDown />
					</span>
					<span>{$_('embed.show_code')}</span>
				</button>
				{#if showCode}
					<pre>{embedCode}</pre>
				{/if}
			</div>
		</div>
	{/if}
{/snippet}

{#snippet deleteButton(
	openSubMenuTitle: string,
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	openSubMenu: (title: string) => void,
	closeMenu: () => void
)}
	{#if openSubMenuTitle === ''}
		<div class="cascading-menu-divider" role="presentation"></div>

		<button
			class="cascading-menu-item system-danger"
			onclick={() => {
				closeMenu();
				confirmDeleteDialog.showModal();
			}}
			type="button"
		>
			<TrashBin />
			<span>
				<strong>{$_('delete')}</strong>
			</span>
		</button>
	{/if}
{/snippet}

{#if settings || items.some(({ condition }) => condition)}
	<CascadingMenu title={$_('container_settings_dropdown.title')}>
		{#snippet children(openSubMenuTitle, openSubMenu, closeMenu)}
			{#if settings}
				{@render settings(openSubMenuTitle, openSubMenu, closeMenu)}
				{#if openSubMenuTitle === '' && items.some(({ condition }) => condition)}
					<div class="cascading-menu-divider" role="presentation"></div>
				{/if}
			{/if}
			{#each items as { condition, snippet }, i (i)}
				{#if condition}
					{@render snippet(openSubMenuTitle, openSubMenu, closeMenu)}
				{/if}
			{/each}
		{/snippet}
	</CascadingMenu>
{/if}

<ConfirmDeleteDialog
	bind:dialog={confirmDeleteDialog}
	{container}
	handleSubmit={handleDelete}
	{relatedContainers}
/>

<style>
	.embed-content {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.embed-description {
		color: var(--color-gray-700);
		font-size: 0.75rem;
		line-height: 1.5;
		margin: 0;
		padding: 0 0.5rem;
	}

	.copy-button {
		--button-background: var(--color-white);
		--button-hover-background: var(--color-gray-100);
		--button-active-background: var(--color-gray-200);

		border: 1px solid var(--color-gray-200);
		justify-content: center;
		width: 100%;
	}

	.code-box {
		background: var(--color-gray-050);
		border: 1px solid var(--color-gray-200);
		border-radius: 0.25rem;
		overflow: hidden;
	}

	.code-toggle {
		align-items: center;
		background: transparent;
		border: none;
		color: var(--color-gray-700);
		display: flex;
		font-size: 0.75rem;
		font-weight: 500;
		gap: 0.5rem;
		padding: 0.5rem;
		width: 100%;
	}

	.code-toggle-icon {
		display: inline-flex;
	}

	.code-toggle-icon > :global(svg) {
		height: 0.75rem;
		transition: transform 0.2s ease;
		width: 0.75rem;
	}

	.code-toggle-icon.rotated > :global(svg) {
		transform: rotate(-90deg);
	}

	pre {
		color: var(--color-gray-600);
		font-family:
			ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New',
			monospace;
		font-size: 0.75rem;
		line-height: 1.5;
		margin: 0;
		max-width: 100%;
		overflow-x: auto;
		overflow-wrap: anywhere;
		padding: 0 0.5rem 0.5rem;
		word-break: break-word;
		white-space: pre-wrap;
	}

	.toggle {
		--height: 1rem;
		--width: 2.25rem;
	}
</style>
