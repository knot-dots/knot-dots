<script lang="ts">
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { createMenu } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { createPopperActions } from 'svelte-popperjs';
	import CreateNewButton from '$lib/components/CreateNewButton.svelte';
	import type { PayloadType } from '$lib/models';

	// Asks for the type of a blank template to create, from a button or the first card of a catalog.
	interface Props {
		label: string;
		onselect: (payloadType: PayloadType) => void;
		payloadTypes: PayloadType[];
		variant: 'button' | 'card';
	}

	let { label, onselect, payloadTypes, variant }: Props = $props();

	// The menu button is named by its label, which is visible on it and stays the same.
	const menu = createMenu({ label: untrack(() => label) });

	// Fixed, so that the scrolling catalog in a dialog does not cut the menu off.
	const [popperRef, popperContent] = createPopperActions({
		placement: 'bottom-start',
		strategy: 'fixed'
	});

	const extraOpts = {
		modifiers: [{ name: 'offset', options: { offset: [0, 4] } }]
	};

	function onchange(event: Event) {
		if (event instanceof CustomEvent && event.detail.selected) {
			onselect(event.detail.selected);
		}
	}
</script>

<div class="create-template-menu" class:card={variant === 'card'} use:popperRef>
	<CreateNewButton {label} {onchange} {variant} {@attach fromAction(menu.button)} />
	{#if $menu.expanded}
		<div class="dropdown-panel" use:menu.items use:popperContent={extraOpts}>
			<ul class="menu">
				{#each payloadTypes as payloadType (payloadType)}
					<li class="menu-item">
						<button type="button" use:menu.item={{ value: payloadType }}>
							{$_(payloadType)}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.create-template-menu {
		display: inline-block;
	}

	.create-template-menu.card {
		display: grid;
	}

	.dropdown-panel {
		z-index: 1;
	}
</style>
