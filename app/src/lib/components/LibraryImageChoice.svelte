<script lang="ts">
	import { resource } from 'runed';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import MotifChoice from '$lib/components/MotifChoice.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import {
		changeLibraryPicture,
		drawsMotif,
		imageLibraryAttribution,
		type LibraryPicture,
		libraryImageURL,
		type PickerDirectory,
		pickerSchema,
		shownImageSet,
		suitsImageSet
	} from '$lib/imageLibrary';
	import { sdgNumbers } from '$lib/libraryImage';
	import type { Container, IndicatorPayload } from '$lib/models';

	// The choice of a picture from the image library for an indicator: motif, image set, picture color
	// and motion. It loads what choosing needs when the panel around it opens; the browser keeps the
	// answer, as it belongs to one version of the package. Every choice is an input inside the form
	// of the detail view, so the form saves it like any other property.
	interface Props {
		container: Container<IndicatorPayload>;
		version: string;
	}

	let { container = $bindable(), version }: Props = $props();

	const id = $props.id();

	const directoryQuery = resource(
		() => version,
		async (version, _, { signal }) => {
			const response = await fetch(`/image-library/${version}?schema=${pickerSchema}`, { signal });
			return response.ok ? ((await response.json()) as PickerDirectory) : undefined;
		}
	);

	let directory = $derived(directoryQuery.current);
	let image = $derived(container.payload.libraryImage);
	let sdg = $derived(sdgNumbers(container.payload.category, page.data.categoryContext));

	// The image set the picture shows, whose color groups and motion the picker offers
	let imageSet = $derived(directory && image ? shownImageSet(directory, image) : undefined);
	let colorGroups = $derived(
		directory && imageSet ? directory.colorGroups.filter((g) => suitsImageSet(g, imageSet)) : []
	);
	let animated = $derived(
		image && imageSet
			? directory?.motifs.find(({ id }) => id === image.motif)?.animatedIn.includes(imageSet.id)
			: undefined
	);

	function choose(change: Partial<LibraryPicture>) {
		const motif = change.motif ?? image?.motif;
		if (directory && motif) {
			container.payload.libraryImage = changeLibraryPicture(directory, { ...image, motif }, change);
		}
	}
</script>

<div class="library-image">
	{#if !directory}
		<p class="hint">
			{directoryQuery.loading ? $_('image_library.loading') : $_('image_library.unavailable')}
		</p>
	{:else}
		{#if image}
			<img
				alt={$_('image_library.preview')}
				class="preview"
				src={libraryImageURL(image, 'quadrat', { sdg, version })}
			/>

			<label class="field">
				<span class="label">{$_('image_library.image_set')}</span>
				<select onchange={(event) => choose({ imageSet: event.currentTarget.value || undefined })}>
					<option selected={!image.imageSet} value="">{$_('image_library.default')}</option>
					{#each directory.imageSets as s (s.id)}
						<option selected={image.imageSet === s.id} value={s.id}>
							{drawsMotif(s, image.motif)
								? s.name
								: $_('image_library.image_set.not_for_motif', { values: { imageSet: s.name } })}
						</option>
					{/each}
				</select>
			</label>
		{/if}

		<MotifChoice
			{directory}
			{image}
			onchange={(motif) =>
				motif ? choose({ motif }) : (container.payload.libraryImage = undefined)}
			{sdg}
			{version}
		/>

		{#if image}
			<div>
				<ViewToggle
					label={$_('image_library.motion')}
					name="{id}-motion"
					onchange={(value) => choose({ motion: value === '' ? undefined : value === 'on' })}
					options={[
						{ label: $_('image_library.default'), value: '' },
						{ label: $_('image_library.motion.on'), value: 'on' },
						{ label: $_('image_library.motion.off'), value: 'off' }
					]}
					value={image.motion === undefined ? '' : image.motion ? 'on' : 'off'}
				/>
				{#if animated === false}
					<p class="hint">{$_('image_library.motion.not_animated')}</p>
				{/if}
			</div>

			<!-- The color of the picture: the automatic tone, or one tone of a color group that suits the image set -->
			<fieldset class="picture-color">
				<legend class="label">{$_('image_library.picture_color')}</legend>
				<label>
					<input
						checked={!image.tone}
						name="{id}-color"
						onchange={() => choose({ colorGroup: undefined, tone: undefined })}
						type="radio"
					/>
					{$_('image_library.default')}
				</label>
				{#each colorGroups as group (group.id)}
					<div class="tones" role="group" aria-label={group.name}>
						<span class="group-name">{group.name}</span>
						{#each group.tones as tone (tone.id)}
							<label class="tone" title={tone.name}>
								<input
									aria-label={tone.name}
									checked={image.colorGroup === group.id && image.tone === tone.id}
									class="is-visually-hidden"
									name="{id}-color"
									onchange={() => choose({ colorGroup: group.id, tone: tone.id })}
									type="radio"
								/>
								<span class="swatch" style:background-color={tone.background}></span>
							</label>
						{/each}
					</div>
				{/each}
			</fieldset>
		{/if}

		<p class="hint">
			{$_('image_library.license', { values: { attribution: imageLibraryAttribution } })}
		</p>
	{/if}
</div>

<style>
	.library-image {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 0.75rem;
		width: min(90vw, 28rem);
	}

	.label {
		color: var(--color-gray-500);
		font-size: 0.875rem;
		font-weight: 500;
		padding: 0;
	}

	.hint {
		color: var(--color-gray-500);
		font-size: 0.75rem;
	}

	.preview {
		aspect-ratio: 1;
		border-radius: 8px;
		width: 8rem;
	}

	/* An input-select of the Design-Bibliothek */
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.field select {
		font-size: 0.875rem;
		width: 100%;
	}

	.picture-color {
		border: none;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		min-width: 0;
		padding: 0;
	}

	.tones {
		align-items: center;
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}

	.group-name {
		font-size: 0.75rem;
		width: 100%;
	}

	.tone {
		cursor: pointer;
		display: inline-flex;
	}

	/* A Color Swatch of the Design-Bibliothek */
	.swatch {
		border: 1px solid var(--color-gray-200);
		border-radius: 50%;
		height: 1.5rem;
		width: 1.5rem;
	}

	.tone:has(input:checked) .swatch {
		outline: 2px solid var(--color-primary-700);
		outline-offset: 1px;
	}

	.tone:has(input:focus-visible) .swatch {
		outline: 2px solid var(--color-primary-700);
		outline-offset: 2px;
	}
</style>
