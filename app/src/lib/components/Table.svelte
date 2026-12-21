<script lang="ts">
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { page } from '$app/state';
	import autoSave from '$lib/client/autoSave';
	import { filterCategoryContext } from '$lib/categoryOptions';
	import requestSubmit from '$lib/client/requestSubmit';
	import EditableRow from '$lib/components/EditableRow.svelte';
	import { getEditModeContext } from '$lib/contexts/editMode.svelte';
	import type { ActualDataPayload, AnyPayload, Container } from '$lib/models';

	interface Props {
		columns: Array<{ heading: string; key: string }>;
		footer?: Snippet;
		rows: Container<AnyPayload>[];
		actualDataContainers?: Container<ActualDataPayload>[];
	}

	let { columns, footer, rows: originalRows, actualDataContainers = [] }: Props = $props();

	const editMode = getEditModeContext();

	function ensureAllCategoriesArePresent(container: Container<AnyPayload>): Container<AnyPayload> {
		if ('category' in container.payload) {
			const initialCategory = Object.fromEntries(
				filterCategoryContext(page.data.categoryContext, [container.payload.type]).keys.map(
					(key) => [key, []]
				)
			);
			return {
				...container,
				payload: {
					...container.payload,
					category: { ...initialCategory, ...container.payload.category }
				}
			};
		} else {
			return container;
		}
	}

	let rows = $derived(
		originalRows.map((row) => {
			let _ = $state(ensureAllCategoriesArePresent(row));
			return _;
		})
	);
</script>

<div class="table-wrapper table-wrapper--with-end-padding">
	<div class="table" role="table">
		<div class="table-head" role="rowgroup">
			<div class="row">
				<div class="cell cell--action" role="columnheader"></div>
				{#each columns as { heading, key } (key)}
					<div class="cell" role="columnheader">{heading}</div>
				{/each}
			</div>
		</div>

		<div class="table-body" role="rowgroup">
			{#each rows as row, i (row.guid)}
				<form
					animate:flip={{ duration: 100 }}
					class="row"
					oninput={requestSubmit}
					onsubmit={autoSave(row, 2000)}
					novalidate
					role="row"
				>
					<EditableRow
						columns={columns.map(({ key }) => key)}
						bind:container={rows[i]}
						editable={editMode.editable}
						{actualDataContainers}
					/>
				</form>
			{/each}
		</div>
	</div>
	{#if footer}
		{@render footer()}
	{/if}
</div>

<style>
	.table-wrapper {
		height: calc(100% - 3rem);
	}

	.table {
		position: relative;
		width: fit-content;
	}

	.table-head .cell {
		position: sticky;
		top: 0;
		white-space: nowrap;
		z-index: 1;
	}
</style>
