<script lang="ts">
	import { _ } from 'svelte-i18n';
	import { imageLibraryAttribution } from '$lib/imageLibrary';
	import transformFileURL from '$lib/transformFileURL';
	import type { AnyPayload, Container } from '$lib/models';

	interface Props {
		editable?: boolean;
		container: Container<AnyPayload> & { payload: { cover?: string; coverSource?: string } };
		// The address of a picture of the image library, which takes the place of the cover
		picture?: string;
	}

	let { container = $bindable(), editable = false, picture }: Props = $props();

	// A picture the library cannot deliver, for example after a change of the package, gives way to
	// the uploaded cover.
	let failed = $state<string>();
</script>

{#if picture && picture !== failed}
	<div class="cover-section">
		<img alt={$_('cover')} class="cover" onerror={() => (failed = picture)} src={picture} />
		<span class="cover-source">
			{$_('image_source')}: {$_('image_library.credit', {
				values: { attribution: imageLibraryAttribution }
			})}
		</span>
	</div>
{:else if container.payload.cover}
	<div class="cover-section">
		<img alt={$_('cover')} class="cover" src={transformFileURL(container.payload.cover)} />
		{#if editable}
			<label class="cover-source">
				{$_('image_source')}:
				<input bind:value={container.payload.coverSource} name="coverSource" type="text" />
			</label>
		{:else if container.payload.coverSource}
			<span class="cover-source">
				{$_('image_source')}: {container.payload.coverSource}
			</span>
		{/if}
	</div>
{/if}

<style>
	.cover {
		width: 100%;
		height: 15rem;
		object-fit: cover;
		z-index: 1;
	}

	.cover-section {
		position: relative;
	}

	.cover-source {
		background-color: rgba(255, 255, 255, 0.85);
		bottom: 0;
		color: var(--color-gray-500);
		font-size: 0.75rem;
		font-weight: 400;
		padding: 0.125rem 0.25rem;
		position: absolute;
		right: 0;
	}

	input {
		border: none;
		border-radius: 4px;
		display: inline;
		color: inherit;
		field-sizing: content;
		font-size: inherit;
		font-weight: inherit;
		padding: 0.125rem 0.25rem;
		min-height: revert;
		min-width: 4rem;
		width: fit-content;
	}
</style>
