<script lang="ts">
	import type { Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import autoSave from '$lib/client/autoSave';
	import requestSubmit from '$lib/client/requestSubmit';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import ColorDropdown from '$lib/components/ColorDropdown.svelte';
	import CoverUpload from '$lib/components/CoverUpload.svelte';
	import EditableCoverSection from '$lib/components/EditableCoverSection.svelte';
	import EditableLogo from '$lib/components/EditableLogo.svelte';
	import EditableProgress from '$lib/components/EditableProgress.svelte';
	import LibraryImageDropdown from '$lib/components/LibraryImageDropdown.svelte';
	import PropertiesBar from '$lib/components/PropertiesBar.svelte';
	import PropertiesPanel from '$lib/components/PropertiesPanel.svelte';
	import { indicatorImageURL, shownImageLibraryVersion } from '$lib/libraryImage';
	import {
		type AnyPayload,
		type Container,
		helpSlugForDetailView,
		isContainerWithColor,
		isContainerWithCover,
		isContainerWithIcon,
		isIndicatorContainer,
		isSimpleMeasureContainer
	} from '$lib/models';
	import { ability, applicationState } from '$lib/stores';
	import { backgroundColors } from '$lib/theme/models';

	interface Props {
		container: Container;
		data?: Snippet;
		footer?: Snippet;
		relatedContainers: Array<Container<AnyPayload>>;
		revisions: Array<Container<AnyPayload>>;
		// Saves the container. A view that also saves it from outside of this
		// form passes its handler, so that the two do not save at the same time.
		save?: ReturnType<typeof autoSave>;
		sections?: Snippet;
	}

	let {
		container = $bindable(),
		data,
		footer,
		relatedContainers,
		revisions,
		save,
		sections
	}: Props = $props();

	const handleSubmit = $derived(save ?? autoSave(container, 2000));
	const detailViewHelpSlug = $derived(helpSlugForDetailView(container.payload.type));

	let editable = $derived(
		Boolean($applicationState.containerDetailView.editable) && $ability.can('update', container)
	);

	// An indicator may show a picture of the image library as its cover and icon, for those with the
	// feature flag, while the installation names a package version.
	let version = $derived(shownImageLibraryVersion(page.data.features));
	let coverURL = $derived(
		isIndicatorContainer(container)
			? indicatorImageURL(container.payload, 'cover', page.data.categoryContext, version)
			: undefined
	);
	let iconURL = $derived(
		isIndicatorContainer(container)
			? indicatorImageURL(container.payload, 'icon', page.data.categoryContext, version)
			: undefined
	);
	// An icon the library cannot deliver gives way to the uploaded one.
	let failedIcon = $state<string>();
</script>

<div class="content-details">
	<article class="details">
		<div class="details-scroll-wrapper">
			<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
				{#if isContainerWithCover(container)}
					<EditableCoverSection bind:container {editable} picture={coverURL} />
				{/if}

				{#if isContainerWithColor(container)}
					<div
						class="details-section stage stage--{container.payload.color
							? backgroundColors.get(container.payload.color)
							: 'white'}"
					>
						<div class="stage-buttons wide">
							{#if editable && version && isIndicatorContainer(container)}
								<LibraryImageDropdown bind:container {version} />
							{/if}
							<!-- A picture of the library takes the place of the cover while it is chosen. -->
							{#if isContainerWithCover(container) && !coverURL}
								<CoverUpload
									{editable}
									label={$_('add_cover')}
									bind:value={container.payload.cover}
								/>
							{/if}
							<ColorDropdown
								buttonStyle="button"
								bind:value={container.payload.color}
								label={$_('highlight')}
								{editable}
							/>
						</div>
					</div>
				{/if}

				<header
					class="details-section stage stage--{'color' in container.payload &&
					container.payload.color
						? backgroundColors.get(container.payload.color)
						: 'white'}"
				>
					<div class="details-header">
						{#if iconURL && iconURL !== failedIcon}
							<img
								alt=""
								class="library-icon"
								onerror={() => (failedIcon = iconURL)}
								src={iconURL}
							/>
						{:else if isContainerWithIcon(container)}
							{#if $applicationState.containerDetailView.editable || container.payload.icon}
								<EditableLogo
									{editable}
									allowedFileTypes={['image/svg+xml']}
									bind:value={container.payload.icon}
								/>
							{/if}
						{/if}
						{#if editable}
							<h1
								class="details-title"
								contenteditable="plaintext-only"
								bind:textContent={container.payload.title}
								onkeydown={(e) => (e.key === 'Enter' ? e.preventDefault() : null)}
							></h1>
						{:else}
							<h1 class="details-title" contenteditable="false">
								{container.payload.title.replace(
									/@current_organizational_unit_name/g,
									page.data.currentOrganizationalUnit?.payload.name ?? ''
								)}
							</h1>
						{/if}
					</div>

					<PropertiesBar
						bind:container
						{editable}
						{relatedContainers}
						{revisions}
						showPropertiesTrigger
					/>

					{#if isSimpleMeasureContainer(container)}
						<EditableProgress {editable} bind:value={container.payload.progress} />
					{/if}
				</header>

				{@render data?.()}
			</form>

			{@render sections?.()}
		</div>

		<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
			<PropertiesPanel bind:container {editable} {relatedContainers} {revisions} />
		</form>
	</article>

	{#if detailViewHelpSlug}
		<ContextTabs slug={detailViewHelpSlug} />
	{/if}
</div>

{@render footer?.()}

<style>
	form {
		display: contents;
	}

	.library-icon {
		height: var(--logo-height, 3rem);
		width: var(--logo-height, 3rem);
	}

	.details-header {
		align-items: center;
		display: flex;
		gap: 0.75rem;
		margin-bottom: 0.375rem;
	}

	.details-header :global(.logo),
	.details-header :global(.logo-upload) {
		--logo-height: 2.5rem;
		flex-shrink: 0;
	}

	.details-title {
		flex-grow: 1;
		margin: 0;
		min-height: 3rem;
	}
</style>
