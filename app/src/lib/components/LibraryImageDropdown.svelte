<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ImageIcon from '~icons/knotdots/placeholder-image';
	import Dropdown from '$lib/components/Dropdown.svelte';
	import LibraryImageChoice from '$lib/components/LibraryImageChoice.svelte';
	import type { Container, IndicatorPayload } from '$lib/models';

	// The button "Picture" on the stage of an indicator. Its panel, and with it the library, loads only
	// when it opens.
	interface Props {
		container: Container<IndicatorPayload>;
		version: string;
	}

	let { container = $bindable(), version }: Props = $props();
</script>

<Dropdown>
	{#snippet button(popover)}
		<button class="button action-button action-button--size-l" type="button" use:popover.button>
			<ImageIcon />
			{$_('image_library.button')}
		</button>
	{/snippet}

	{#snippet panel()}
		<LibraryImageChoice bind:container {version} />
	{/snippet}
</Dropdown>
