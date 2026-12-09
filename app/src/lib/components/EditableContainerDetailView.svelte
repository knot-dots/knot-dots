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
	import PropertiesBar from '$lib/components/PropertiesBar.svelte';
	import PropertiesPanel from '$lib/components/PropertiesPanel.svelte';
	import {
		type AnyPayload,
		type Container,
		helpSlugForDetailView,
		isContainerWithColor,
		isContainerWithCover,
		isContainerWithIcon,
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
</script>

<div class="content-details">
	<article class="details">
		<div class="details-scroll-wrapper">
			<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
				{#if isContainerWithCover(container)}
					<EditableCoverSection
						bind:container
						editable={$applicationState.containerDetailView.editable &&
							$ability.can('update', container)}
					/>
				{/if}

				{#if isContainerWithColor(container)}
					<div
						class="details-section stage stage--{container.payload.color
							? backgroundColors.get(container.payload.color)
							: 'white'}"
					>
						<div class="stage-buttons wide">
							{#if isContainerWithCover(container)}
								<CoverUpload
									editable={$applicationState.containerDetailView.editable &&
										$ability.can('update', container)}
									label={$_('add_cover')}
									bind:value={container.payload.cover}
								/>
							{/if}
							<ColorDropdown
								buttonStyle="button"
								bind:value={container.payload.color}
								label={$_('highlight')}
								editable={$applicationState.containerDetailView.editable &&
									$ability.can('update', container)}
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
						{#if isContainerWithIcon(container)}
							{#if $applicationState.containerDetailView.editable || container.payload.icon}
								<EditableLogo
									editable={$applicationState.containerDetailView.editable &&
										$ability.can('update', container)}
									allowedFileTypes={['image/svg+xml']}
									bind:value={container.payload.icon}
								/>
							{/if}
						{/if}
						{#if $applicationState.containerDetailView.editable && $ability.can('update', container)}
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
						editable={$applicationState.containerDetailView.editable &&
							$ability.can('update', container)}
						{relatedContainers}
						{revisions}
						showPropertiesTrigger
					/>

					{#if isSimpleMeasureContainer(container)}
						<EditableProgress
							editable={$applicationState.containerDetailView.editable &&
								$ability.can('update', container)}
							bind:value={container.payload.progress}
						/>
					{/if}
				</header>

				{@render data?.()}
			</form>

			{@render sections?.()}
		</div>

		<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
			<PropertiesPanel
				bind:container
				editable={$applicationState.containerDetailView.editable &&
					$ability.can('update', container)}
				{relatedContainers}
				{revisions}
			/>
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
