<script lang="ts">
	import { untrack } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { applicationState } from '$lib/stores';
	import { getTemplateEditing } from '$lib/templateEditing';

	const templateEditing = getTemplateEditing();

	// A template is edited only in the context of its home, see isEditableIn in
	// $lib/templateScopes. While the view shows one that is edited elsewhere, edit
	// mode is off, and the toggle shows and changes the edit mode to return to
	// afterwards. Each view has its own toggle, the page only while no overlay is
	// open, see Header.
	let editModeAfterwards = $state(false);

	$effect(() => {
		if (!templateEditing.readOnly) {
			return;
		}
		// Only readOnly decides when this runs, not the application state it changes.
		untrack(() => {
			editModeAfterwards = $applicationState.containerDetailView.editable ?? false;
			$applicationState.containerDetailView.editable = false;
		});
		return () => {
			untrack(() => {
				if (editModeAfterwards) {
					$applicationState.containerDetailView.editable = true;
				}
			});
		};
	});

	let editable = $derived(
		templateEditing.readOnly
			? editModeAfterwards
			: ($applicationState.containerDetailView.editable ?? false)
	);

	function setEditable(value: boolean) {
		if (templateEditing.readOnly) {
			editModeAfterwards = value;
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
