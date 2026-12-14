<script lang="ts">
	import { _ } from 'svelte-i18n';
	import { getOverlayContext, hasOverlayContext } from '$lib/contexts/overlay';
	import { applicationState } from '$lib/stores';

	const overlay = hasOverlayContext() ? getOverlayContext() : undefined;

	// An included template stays read-only, so the toggle changes the edit mode to return to once
	// it is no longer shown, see Overlay.
	let editable = $derived(
		overlay?.includedIn
			? overlay.editModeAfterwards
			: ($applicationState.containerDetailView.editable ?? false)
	);

	function setEditable(value: boolean) {
		if (overlay?.includedIn) {
			overlay.editModeAfterwards = value;
		} else {
			$applicationState.containerDetailView.editable = value;
		}
	}
</script>

<label>
	<input
		class="toggle"
		type="checkbox"
		bind:checked={() => editable, setEditable}
		value={editable ? $_('on') : $_('off')}
	/>
	<span class="is-visually-hidden">{$_('edit_mode')}</span>
</label>

<style>
	.toggle {
		--height: 1.5rem;
		--padding: 0.25rem;
		--width: 4.5rem;

		background-color: var(--color-gray-050);
		border: solid 1px var(--color-gray-200);
		position: relative;
	}

	.toggle::after {
		color: var(--color-gray-500);
		content: attr(value);
		position: absolute;
		right: var(--padding);
		text-align: center;
		text-transform: capitalize;
		top: calc(var(--height) / 2 - 0.5em);
		width: calc(var(--width) - var(--height));
	}

	.toggle::before {
		background-color: var(--color-gray-200);
		background-image: url(/src/lib/assets/icons/edit-mode-off.svg);
		background-position: calc(var(--height) / 2 - 0.375rem) center;
		background-repeat: no-repeat;
	}

	.toggle:checked {
		background-color: var(--color-green-050);
		border: solid 1px var(--color-green-200);
	}

	.toggle:checked::after {
		color: var(--color-green-500);
		left: var(--padding);
	}

	.toggle:checked::before {
		background-color: var(--color-green-500);
		background-image: url(/src/lib/assets/icons/edit-mode-on.svg);
	}
</style>
