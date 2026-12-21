<script lang="ts">
	import { _ } from 'svelte-i18n';
	import Refresh from '~icons/flowbite/refresh-outline';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import Plus from '~icons/knotdots/plus';
	import PlaceholderImage from '~icons/knotdots/placeholder-image';
	import requestSubmit from '$lib/client/requestSubmit';
	import { uploadAsFormData } from '$lib/client/upload';
	import Dropdown from '$lib/components/Dropdown.svelte';
	import transformFileURL from '$lib/transformFileURL.js';

	interface Props {
		// Of the image, the logo unless given
		alt?: string;
		editable?: boolean;
		allowedFileTypes?: string[];
		value: string | undefined;
	}

	let {
		alt,
		editable = false,
		allowedFileTypes = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp', 'image/avif'],
		value = $bindable()
	}: Props = $props();

	let uploadInProgress = $state(false);

	const id = crypto.randomUUID();

	let input: HTMLInputElement | undefined = $state();

	function remove(event: Event) {
		value = undefined;
		requestSubmit(event);
	}

	async function upload(event: Event) {
		event.stopPropagation();
		const input = event.currentTarget as HTMLInputElement;
		const form = input.form;
		if (input.files instanceof FileList && input.files.length > 0) {
			try {
				uploadInProgress = true;
				value = await uploadAsFormData(input.files[0]);
				form?.requestSubmit();
			} catch (e) {
				console.log(e);
			} finally {
				uploadInProgress = false;
				// Allows choosing the same file again after removing it
				input.value = '';
			}
		}
	}
</script>

{#if editable}
	{#if value}
		<Dropdown --dropdown-panel-maxwidth="revert" --dropdown-panel-border-radius="16px">
			{#snippet button(popover)}
				<button class="dropdown-button" type="button" use:popover.button>
					<img alt={alt ?? $_('logo')} class="logo" src={transformFileURL(value!)} />
				</button>
			{/snippet}

			{#snippet panel(popover)}
				<button
					class="panel-button"
					onclick={() => {
						popover.close();
						input?.click();
					}}
					type="button"
				>
					<Refresh />{$_('upload.image.replace')}
				</button>
				<button class="panel-button" onclick={remove} type="button">
					<TrashBin />{$_('upload.image.remove')}
				</button>
			{/snippet}
		</Dropdown>
	{:else if uploadInProgress}
		<div class="logo-upload">
			<span class="loader system-primary" role="status"></span>
		</div>
	{:else}
		<label class="logo-upload" for={id}>
			<span class="is-visually-hidden">{$_('upload.image.choose')}</span>
			<PlaceholderImage />
			<Plus />
		</label>
	{/if}
	<input
		accept={allowedFileTypes.join(',')}
		bind:this={input}
		class="is-visually-hidden"
		{id}
		oninput={upload}
		type="file"
	/>
{:else if value}
	<img alt={alt ?? $_('logo')} class="logo" src={transformFileURL(value)} />
{/if}

<style>
	.logo {
		height: var(--logo-height, 3rem);
	}

	.logo-upload {
		border: 2px solid var(--color-gray-200);
		border-radius: 4px;
		display: grid;
		height: var(--logo-height, 3rem);
		padding: 0.375rem;
		place-content: center;
		width: var(--logo-height, 3rem);
	}

	label > :global(svg:first-of-type) {
		color: var(--color-gray-500);
		display: block;
	}

	label > :global(svg:last-of-type) {
		display: none;
	}

	label:hover {
		background-color: var(--color-gray-100);
		color: var(--color-gray-800);
	}

	label:hover > :global(svg:first-of-type) {
		display: none;
	}

	label:hover > :global(svg:last-of-type) {
		display: block;
	}

	.dropdown-button {
		--button-active-background: transparent;
		--button-background: transparent;
		--button-border-color: transparent;
		--button-hover-background: transparent;

		border: none;
		padding: 0;
	}

	.dropdown-button:global([aria-expanded]) {
		background-color: transparent;
	}

	.panel-button {
		--button-active-background: var(--color-gray-100);
		--button-hover-background: var(--color-gray-100);
		--padding-y: 0.5rem;
		--padding-x: 1rem;

		border: none;
		white-space: nowrap;
	}

	.panel-button > :global(svg) {
		color: var(--color-gray-800);
		max-width: none;
	}
</style>
