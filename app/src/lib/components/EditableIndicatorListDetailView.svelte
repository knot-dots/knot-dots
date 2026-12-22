<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import autoSave from '$lib/client/autoSave';
	import fetchRelatedContainers from '$lib/client/fetchRelatedContainers';
	import requestSubmit from '$lib/client/requestSubmit';
	import saveContainer from '$lib/client/saveContainer';
	import Card from '$lib/components/Card.svelte';
	import Carousel from '$lib/components/Carousel.svelte';
	import ColorDropdown from '$lib/components/ColorDropdown.svelte';
	import ContextTabs from '$lib/components/ContextTabs.svelte';
	import CoverUpload from '$lib/components/CoverUpload.svelte';
	import CreateCopyButton from '$lib/components/CreateCopyButton.svelte';
	import EditableCoverSection from '$lib/components/EditableCoverSection.svelte';
	import Editor from '$lib/components/Editor.svelte';
	import EditableLogo from '$lib/components/EditableLogo.svelte';
	import Header from '$lib/components/Header.svelte';
	import IndicatorListSettings from '$lib/components/IndicatorListSettings.svelte';
	import IndicatorPicker from '$lib/components/IndicatorPicker.svelte';
	import IndicatorListView from '$lib/components/IndicatorListView.svelte';
	import PropertiesBar from '$lib/components/PropertiesBar.svelte';
	import PropertiesPanel from '$lib/components/PropertiesPanel.svelte';
	import Sections from '$lib/components/Sections.svelte';
	import SettingsDropdown from '$lib/components/SettingsDropdown.svelte';
	import Viewer from '$lib/components/Viewer.svelte';
	import { setBulkActionContext } from '$lib/contexts/bulkAction';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { cardData, relatedTo } from '$lib/indicatorDashboardCard';
	import { combinedCardData } from '$lib/indicatorDashboardList';
	import {
		type AnyPayload,
		type Container,
		helpSlug,
		type IndicatorListPayload,
		isBinaryIndicatorContainer,
		isIndicatorContainer
	} from '$lib/models';
	import { ability } from '$lib/stores';
	import { backgroundColors } from '$lib/theme/models';

	interface Props {
		container: Container<IndicatorListPayload>;
		layout: Snippet<[Snippet, Snippet]>;
		revisions: Container<AnyPayload>[];
		sections: Container[];
	}

	let { container = $bindable(), layout, revisions, sections }: Props = $props();

	const editMode = getEditModeContext();

	const editable = $derived(editMode.editable && $ability.can('update', container));

	let guid = $derived(container.guid);

	// The indicators of the list come with their data, the sections of the list with them.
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

	setBulkActionContext({
		actions: ['visibility', 'delete'],
		onSuccess: relatedContainersQuery.refetch,
		selected: new SvelteSet<string>()
	});

	let relatedContainers = $derived(relatedContainersQuery.current ?? sections);

	// In the order of the list. Indicators gone or hidden from the user are left out.
	let indicators = $derived.by(() => {
		const related = relatedContainers.filter(
			(c) => isIndicatorContainer(c) || isBinaryIndicatorContainer(c)
		);
		return container.payload.item.flatMap((indicator) =>
			related.filter(({ guid }) => guid === indicator)
		);
	});

	// The data of the indicators of the list together, which the settings of the series need.
	let combined = $derived(
		combinedCardData(
			indicators.map((indicator) =>
				cardData(indicator, relatedTo(indicator.guid, relatedContainers))
			)
		)
	);

	const handleSubmit = $derived(autoSave(container, 2000));

	const color = $derived(
		container.payload.color ? backgroundColors.get(container.payload.color) : 'white'
	);

	// A pictogram stands on the stage as it is, a photo gets rounded corners.
	const isPhoto = $derived(
		container.payload.heroImage !== undefined && !container.payload.heroImage.endsWith('.svg')
	);

	const inOverlay = hasOverlayContext();

	let indicatorsDialog = $state<HTMLDialogElement>();

	// The indicators chosen are saved at once, so that their data can be loaded.
	async function saveIndicators(item: string[]) {
		const response = await saveContainer({
			...container,
			payload: { ...container.payload, item }
		});
		if (!response.ok) {
			const error = await response.json();
			alert(error.message);
			return;
		}
		const updatedContainer = await response.json();
		container.payload = updatedContainer.payload;
		container.revision = updatedContainer.revision;
		indicatorsDialog?.close();
		relatedContainersQuery.refetch();
	}
</script>

<!-- What the list shows of its indicators, set up where the list is set up -->
{#snippet listSettings(subMenu: string, openSubMenu: (title: string) => void)}
	<IndicatorListSettings
		card={combined}
		count={container.payload.item.length}
		onchange={(patch) => {
			container.payload = { ...container.payload, ...patch };
			handleSubmit();
		}}
		onindicators={() => indicatorsDialog?.showModal()}
		{openSubMenu}
		settings={{ series: container.payload.series, showLead: container.payload.showLead }}
		{subMenu}
	/>
{/snippet}

{#snippet header()}
	<Header>
		{#snippet settings()}
			<SettingsDropdown
				bind:container
				onchange={() => handleSubmit()}
				{relatedContainers}
				settings={editable ? listSettings : undefined}
			/>
		{/snippet}
	</Header>
{/snippet}

{#snippet main()}
	<div class="content-details">
		<article class="details">
			<div class="details-scroll-wrapper">
				<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
					<EditableCoverSection bind:container {editable} />
					<div class="details-section stage stage--{color}">
						<div class="stage-buttons wide">
							<CoverUpload
								{editable}
								label={$_('add_cover')}
								bind:value={container.payload.cover}
							/>
							<ColorDropdown
								buttonStyle="button"
								bind:value={container.payload.color}
								label={$_('highlight')}
								{editable}
							/>
						</div>
					</div>

					<!-- The hero image is beside title and description, aligned at the top. -->
					<header class={['details-section', 'stage', `stage--${color}`, 'list-stage']}>
						<div class="list-heading">
							<div class="details-header">
								{#if editMode.editable || container.payload.icon}
									<EditableLogo
										allowedFileTypes={['image/svg+xml']}
										bind:value={container.payload.icon}
										{editable}
									/>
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
										{container.payload.title}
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

							{#key container.guid}
								{#if editable}
									<Editor label={$_('description')} bind:value={container.payload.description} />
								{:else if container.payload.description}
									<Viewer value={container.payload.description} />
								{/if}
							{/key}
						</div>

						{#if editable || container.payload.heroImage}
							<div class={['hero', inOverlay && 'hero--overlay', isPhoto && 'hero--photo']}>
								<EditableLogo alt="" bind:value={container.payload.heroImage} {editable} />
								{#if editable && container.payload.heroImage}
									<label class="hero-source">
										{$_('image_source')}:
										<input
											bind:value={container.payload.heroImageSource}
											name="heroImageSource"
											type="text"
										/>
									</label>
								{:else if container.payload.heroImageSource}
									<span class="hero-source">
										{$_('image_source')}: {container.payload.heroImageSource}
									</span>
								{/if}
							</div>
						{/if}
					</header>
				</form>

				{#if indicators.length > 0}
					<section class={['details-section', `content-${color}`]}>
						<IndicatorListView {container} {indicators} {relatedContainers} />
					</section>
				{/if}

				{#if editable}
					<IndicatorPicker
						bind:dialog={indicatorsDialog}
						minimum={1}
						onconfirm={saveIndicators}
						ordered
						title={$_('indicators')}
						value={container.payload.item}
					/>
				{/if}

				<!-- The indicators in the order of the list, kept in the list rather than here -->
				{#if indicators.length > 0}
					<section class="details-section">
						<header>
							<h2 class="details-heading">{$_('indicators')}</h2>
						</header>
						<Carousel addItem={() => {}} items={indicators}>
							{#snippet itemSnippet(item)}
								<Card
									container={item}
									ignoreBulkActionContext
									relatedContainers={relatedContainers.filter(
										(c) => !isIndicatorContainer(c) && !isBinaryIndicatorContainer(c)
									)}
								/>
							{/snippet}
						</Carousel>
					</section>
				{/if}

				<Sections bind:container {relatedContainers} />
			</div>

			<form oninput={requestSubmit} onsubmit={handleSubmit} novalidate>
				<PropertiesPanel bind:container {editable} {relatedContainers} {revisions} />
			</form>
		</article>

		<ContextTabs slug={helpSlug.enum['indicator-list-view']} />
	</div>

	<footer class="footer-action-bar">
		<CreateCopyButton {container} />
	</footer>
{/snippet}

{@render layout(header, main)}

<style>
	form {
		display: contents;
	}

	.list-stage {
		align-items: flex-start;
		display: flex;
		gap: 1.5rem;
	}

	.list-heading {
		flex: 1;
		min-width: 0;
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

	/* A square image: 200 px on a page, 160 px in the overlay and 120 px above the title on phones */
	.hero {
		--logo-height: 12.5rem;

		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		gap: 0.25rem;
		width: var(--logo-height);
	}

	.hero--overlay {
		--logo-height: 10rem;
	}

	.hero :global(.logo) {
		object-fit: contain;
		width: var(--logo-height);
	}

	.hero--photo :global(.logo) {
		border-radius: 0.5rem;
		object-fit: cover;
	}

	.hero-source {
		color: var(--color-text-muted);
		font-size: 0.75rem;
	}

	.hero-source input {
		border: none;
		border-radius: 4px;
		color: inherit;
		display: inline;
		field-sizing: content;
		font-size: inherit;
		min-height: revert;
		min-width: 4rem;
		padding: 0.125rem 0.25rem;
		width: fit-content;
	}

	@media (max-width: 47.99rem) {
		.list-stage {
			flex-direction: column-reverse;
		}

		.hero {
			--logo-height: 7.5rem;
		}
	}
</style>
