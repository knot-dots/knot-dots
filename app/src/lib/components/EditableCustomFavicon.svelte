<script lang="ts">
	import { _ } from 'svelte-i18n';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import Upload from '~icons/flowbite/arrow-up-from-bracket-outline';
	import tooltip from '$lib/attachments/tooltip';
	import requestSubmit from '$lib/client/requestSubmit';
	import { uploadAsFormData } from '$lib/client/upload';
	import transformFileURL from '$lib/transformFileURL.js';

	interface Props {
		editable?: boolean;
		value: { type: string; url: string } | undefined;
	}

	let { editable = false, value = $bindable() }: Props = $props();

	let uploadInProgress = $state(false);

	const label = $_('custom_favicon');

	const id = crypto.randomUUID();

	function remove(event: Event) {
		value = undefined;
		requestSubmit(event);
	}

	async function upload(event: Event) {
		event.stopPropagation();
		const input = event.currentTarget as HTMLInputElement;
		if (input.files instanceof FileList && input.files.length > 0) {
			try {
				uploadInProgress = true;
				value = {
					type: input.files[0].type,
					url: await uploadAsFormData(input.files[0])
				};
				input.form?.requestSubmit();
			} catch (e) {
				console.log(e);
			} finally {
				uploadInProgress = false;
			}
		}
	}
</script>

{#if editable}
	<label class="label" for={id}>{label}</label>
	<div>
		<span class="value value--is-editable">
			{#if uploadInProgress}
				<span class="loader system-primary"></span>
			{:else if value}
				<img alt={label} src={transformFileURL(value.url)} />
				<button
					{@attach tooltip($_('upload.image.remove'))}
					class="button button-remove"
					onclick={remove}
					type="button"
				>
					<TrashBin />
				</button>
			{:else}
				{$_('empty')}
			{/if}
		</span>

		<label class="button button-upload" for={id}>
			<Upload />
			<span class="is-visually-hidden">{$_('upload.image.choose')}</span>
		</label>
		<input
			accept="image/png,image/svg+xml"
			class="is-visually-hidden"
			{id}
			oninput={upload}
			type="file"
		/>

		<p class="help">{$_('custom_favicon_help')}</p>
	</div>
{:else}
	<span class="label">{label}</span>
	<div>
		<span class="value">
			{#if value}
				<img alt={label} src={transformFileURL(value.url)} />
			{:else}
				{$_('empty')}
			{/if}
		</span>

		<p class="help">{$_('custom_favicon_help')}</p>
	</div>
{/if}

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	img {
		height: 1.5rem;
	}

	label {
		flex-shrink: 0;
	}

	.button-remove {
		--button-active-background: transparent;
		--button-hover-background: transparent;
		--padding-x: 0.375rem;
		--padding-y: 0.375rem;

		border: none;
	}

	.button-remove > :global(svg) {
		height: 0.75rem;
		width: 0.75rem;
	}

	.button-upload {
		--button-border-color: var(--color-primary-700);
		--button-hover-background: var(--color-primary-700);
		--padding-x: 0.75rem;
		--padding-y: 0.5rem;

		border: none;
		border-radius: 8px;
		color: var(--color-primary-700);
		font-size: 0.75rem;
	}

	.button-upload > :global(svg) {
		height: 1.25rem;
		width: 1.25rem;
	}

	.button-upload:hover {
		color: white;
	}

	.help {
		flex-basis: 100%;
		font-size: 0.75rem;
		font-weight: 400;
		margin-top: 0;
		padding-left: var(--form-control-padding-x);
	}

	.value {
		align-items: center;
		background-color: var(--form-control-background);
		border: var(--form-control-border);
		border-radius: var(--form-control-border-radius);
		display: flex;
		flex-grow: 1;
		gap: 0.5rem;
		justify-content: space-between;
		min-height: var(--form-control-min-height);
		padding: var(--form-control-padding-y) var(--form-control-padding-x);
	}

	.value:has(img) {
		padding: var(--form-control-padding-y);
	}

	.value.value--is-editable:hover {
		background-color: var(--color-background-system-hover);
	}
</style>
