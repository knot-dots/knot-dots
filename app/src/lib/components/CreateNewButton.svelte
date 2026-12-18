<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Plus from '~icons/knotdots/plus';

	// Starts creating something new instead of choosing among existing ones: as a button in the
	// toolbar of a catalog, or as its first card.
	interface Props extends HTMLButtonAttributes {
		label: string;
		variant: 'button' | 'card';
	}

	let { label, variant, ...attributes }: Props = $props();
</script>

{#if variant === 'card'}
	<button class="create-new" type="button" {...attributes}>
		<span>{label}</span>
		<Plus />
	</button>
{:else}
	<button class="create-new-button" type="button" {...attributes}>
		<Plus />
		{label}
	</button>
{/if}

<style>
	.create-new-button {
		--button-border-color: transparent;
		--button-hover-border-color: transparent;
		--padding-x: 0.5rem;

		color: var(--color-primary-700);
	}

	.create-new-button > :global(svg) {
		height: 1rem;
		width: 1rem;
	}

	.create-new {
		align-items: flex-start;
		background-color: var(--color-primary-050);
		border: 1px solid var(--color-primary-200);
		border-radius: var(--card-border-radius);
		color: var(--color-primary-700);
		display: flex;
		flex-direction: column;
		font-weight: 600;
		height: 100%;
		min-height: 10rem;
		padding: 1rem;
		text-align: start;
		width: 100%;
	}

	.create-new:hover {
		background-color: var(--color-primary-100);
	}

	.create-new > :global(svg) {
		align-self: center;
		height: 1.5rem;
		margin-block: auto;
		width: 1.5rem;
	}
</style>
