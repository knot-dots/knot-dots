<script lang="ts" module>
	import { type Container } from '$lib/models';
</script>

<script lang="ts" generics="Item extends Container">
	import type { Snippet } from 'svelte';
	import { dndzone } from 'svelte-dnd-action';
	import { _ } from 'svelte-i18n';
	import CirclePlus from '~icons/flowbite/circle-plus-solid';
	import ChevronDown from '~icons/flowbite/chevron-down-outline';
	import ChevronUp from '~icons/flowbite/chevron-up-outline';
	import { SvelteSet } from 'svelte/reactivity';

	interface Props {
		addItem: (event: Event) => void;
		handleSort?: (items: Item[]) => void;
		items: Item[];
		itemSnippet: Snippet<[Item]>;
		mayAddItem?: boolean;
		titles?: string[];
	}

	let { addItem, handleSort, items, itemSnippet, mayAddItem = false, titles }: Props = $props();

	let openItems = new SvelteSet<string>();

	function toggle(guid: string) {
		if (openItems.has(guid)) {
			openItems.delete(guid);
		} else {
			openItems.add(guid);
		}
	}

	function onconsider(event: CustomEvent) {
		items = event.detail.items;
	}

	function onfinalize(event: CustomEvent) {
		items = event.detail.items;
		handleSort?.(items);
	}
</script>

{#if mayAddItem}
	{@const type = crypto.randomUUID()}
	<ul
		class="accordion-list"
		{onconsider}
		{onfinalize}
		use:dndzone={{ dropTargetStyle: {}, flipDurationMs: 100, items, type }}
	>
		{#each items as item, idx (item.guid)}
			<li class="accordion-item">
				<button
					class="accordion-header"
					onclick={() => toggle(item.guid)}
					type="button"
					aria-expanded={openItems.has(item.guid)}
				>
					<span class="accordion-title">{titles?.[idx] || item.payload.title}</span>
					{#if openItems.has(item.guid)}
						<ChevronUp />
					{:else}
						<ChevronDown />
					{/if}
				</button>

				{#if openItems.has(item.guid)}
					<div class="accordion-content">
						{@render itemSnippet(item)}
					</div>
				{/if}
			</li>
		{/each}

		{#if mayAddItem}
			<li>
				<button aria-label={$_('add_item')} class="card" onclick={addItem} type="button">
					<CirclePlus />
				</button>
			</li>
		{/if}
	</ul>
{:else if items.length > 0}
	<ul class="accordion-list">
		{#each items as item, idx (item.guid)}
			<li class="accordion-item">
				<button
					class="accordion-header"
					onclick={() => toggle(item.guid)}
					type="button"
					aria-expanded={openItems.has(item.guid)}
				>
					<span class="accordion-title">{titles?.[idx] || item.payload.title}</span>
					{#if openItems.has(item.guid)}
						<ChevronUp />
					{:else}
						<ChevronDown />
					{/if}
				</button>

				{#if openItems.has(item.guid)}
					<div class="accordion-content">
						{@render itemSnippet(item)}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.accordion-list {
		margin-top: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.accordion-item {
		display: flex;
		flex-direction: column;
		background: #ffffff;
		border-bottom: 1px solid var(--color-gray-200);
	}

	.accordion-header {
		align-items: center;
		background: none;
		border: none;
		cursor: pointer;
		display: flex;
		justify-content: space-between;
		padding: 1rem 0;
		width: 100%;
		text-align: left;
	}

	.accordion-header:hover {
		background-color: var(--color-background-accent-hover);
	}

	.accordion-title {
		font-weight: 600;
	}

	.accordion-header :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
		color: var(--color-gray-500);
	}

	.accordion-list :global(.card) {
		padding: 0;
		background: transparent;
		border: none;
		box-shadow: none;
		cursor: pointer;
		display: grid;
		width: 100%;
	}
	.accordion-list :global(.card header h3) {
		display: none;
	}

	.card :global(svg) {
		height: 2.25rem;
		width: 2.25rem;
	}
</style>
