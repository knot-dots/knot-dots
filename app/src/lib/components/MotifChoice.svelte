<script lang="ts">
	import { _ } from 'svelte-i18n';
	import SearchInput from '$lib/components/SearchInput.svelte';
	import {
		drawsMotif,
		findMotifs,
		type LibraryPicture,
		libraryImageURL,
		motifLabel,
		type PickerDirectory
	} from '$lib/imageLibrary';

	// The motif of a library picture as tiles with a search, each tile selected like a SelectableCard
	// (Design-Bibliothek). Every tile is a radio button, so the form around saves the choice. The
	// first choice shows no picture of the library.
	interface Props {
		directory: PickerDirectory;
		// The picture chosen so far, whose image set and colors the tiles show
		image: LibraryPicture | undefined;
		onchange: (motif: string | undefined) => void;
		// The SDG numbers the automatic tone of the tiles follows
		sdg: number[];
		version: string;
	}

	let { directory, image, onchange, sdg, version }: Props = $props();

	const name = $props.id();
	let value = $derived(image?.motif);

	// A set that draws only some motifs offers only those, so that every tile shows a picture of it,
	// and the motif chosen so far.
	let imageSet = $derived(directory.imageSets.find(({ id }) => id === image?.imageSet));
	let offered = $derived(
		imageSet
			? directory.motifs.filter(({ id }) => drawsMotif(imageSet, id) || id === value)
			: directory.motifs
	);

	let search = $state('');
	let found = $derived(findMotifs(offered, search));
</script>

<fieldset class="motifs-field">
	<legend class="label">{$_('image_library.motif')}</legend>
	<label>
		<input checked={value === undefined} {name} onchange={() => onchange(undefined)} type="radio" />
		{$_('image_library.motif.none')}
	</label>
	<!-- Searching changes nothing, so it must not make the form save, neither by typing nor by Enter;
	     the listeners only catch what bubbles up from the search field. -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		oninput={(event) => event.stopPropagation()}
		onkeydown={(event) => {
			if (event.key === 'Enter') event.preventDefault();
		}}
		role="search"
	>
		<SearchInput bind:value={search} />
	</div>
	<div class="motifs">
		{#each found as motif (motif.id)}
			<label class="motif" title={motifLabel(motif)}>
				<input
					checked={value === motif.id}
					{name}
					onchange={() => onchange(motif.id)}
					type="radio"
					value={motif.id}
				/>
				<img
					alt=""
					height="40"
					loading="lazy"
					src={libraryImageURL({ ...image, motif: motif.id }, 'icon', {
						sdg,
						version
					})}
					width="40"
				/>
				<span class="truncated">{motifLabel(motif)}</span>
			</label>
		{:else}
			<p class="hint">{$_('image_library.no_motif')}</p>
		{/each}
	</div>
</fieldset>

<style>
	.motifs-field {
		border: none;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		min-width: 0;
		padding: 0;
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

	.motifs {
		display: grid;
		gap: 0.5rem;
		grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
		max-height: 16rem;
		overflow-y: auto;
		padding: 2px;
	}

	.motif {
		align-items: center;
		border: 1px solid var(--color-gray-200);
		border-radius: 8px;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		font-size: 0.75rem;
		gap: 0.25rem;
		max-width: 100%;
		padding: 0.5rem;
		position: relative;
	}

	/* Hover and selection as in SelectableCard */
	.motif:hover {
		background-color: var(--color-gray-100);
	}

	.motif:has(input:checked) {
		background-color: var(--color-primary-050);
		border-color: var(--color-primary-700);
	}

	.motif:has(input:focus-visible) {
		outline: 2px solid var(--color-primary-700);
		outline-offset: 2px;
	}

	.motif input {
		opacity: 0;
		pointer-events: none;
		position: absolute;
	}

	.motif img {
		border-radius: 4px;
		height: 2.5rem;
		width: 2.5rem;
	}

	.motif span {
		max-width: 100%;
	}
</style>
