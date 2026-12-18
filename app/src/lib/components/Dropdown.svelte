<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createPopover } from 'svelte-headlessui';
	import { createPopperActions } from 'svelte-popperjs';

	interface Props {
		button?: Snippet<[ReturnType<typeof createPopover>]>;
		panel?: Snippet<[ReturnType<typeof createPopover>]>;
		label?: string;
		offset?: [number, number];
		// fixed keeps the panel out of scrolling (clipping) containers
		strategy?: 'absolute' | 'fixed';
	}

	let { button, panel, label, offset = [0, 4], strategy = 'absolute' }: Props = $props();

	const popover = createPopover({
		get label() {
			return label;
		}
	});

	const [popperRef, popperContent] = createPopperActions({
		placement: 'bottom-start',
		strategy
	});

	let reference = $state<HTMLElement>();

	// Popper keeps the panel within the elements that clip it, but does not count overflow: clip,
	// with which modal dialogs keep focusing their content from scrolling them.
	const clippingDialog = $derived.by(() => {
		const dialog = reference?.closest('dialog');
		return dialog && getComputedStyle(dialog).overflowX === 'clip' ? dialog : undefined;
	});

	const extraOptions = $derived({
		modifiers: [
			{ name: 'offset', options: { offset } },
			...(clippingDialog
				? [{ name: 'preventOverflow', options: { boundary: clippingDialog, padding: 8 } }]
				: [])
		]
	});
</script>

<div bind:this={reference} class="dropdown" use:popperRef>
	{#if button}
		{@render button(popover)}
	{:else}
		<button class="dropdown-button" type="button" use:popover.button>
			{label}
		</button>
	{/if}

	{#if $popover.expanded}
		<div class="dropdown-panel" use:popover.panel use:popperContent={extraOptions}>
			{@render panel?.(popover)}
		</div>
	{/if}
</div>
