<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { _, number } from 'svelte-i18n';
	import Minus from '~icons/heroicons/minus-small-solid';
	import Plus from '~icons/knotdots/plus';
	import tooltip from '$lib/attachments/tooltip';

	// Rows of a year with one value per column. The years follow each other
	// without gaps, so rows are added and removed at either end. A column of
	// values that are only shown, such as the actual data of an indicator, may
	// follow the editable ones.
	interface Props {
		columns: string[];
		// Called once a value was changed or a row removed, for example to save.
		onchange?: (event: Event) => void;
		shown?: { heading: string; values: Map<number, number> };
		value: Array<[number, ...number[]]>;
	}

	let { columns, onchange, shown, value = $bindable() }: Props = $props();

	let columnCount = $derived(columns.length + (shown ? 3 : 2));

	// The first value of a new row is focused.
	let addedYear = $state<number>();

	const focus: Attachment<HTMLInputElement> = (input) => {
		input.focus();
		input.select();
	};

	function newRow(year: number): [number, ...number[]] {
		return [year, ...columns.map(() => 0)];
	}

	// The value is replaced rather than changed in place throughout, so that it
	// can be bound to a getter and a setter.

	function prependRow() {
		addedYear = value[0][0] - 1;
		value = [newRow(addedYear), ...value];
	}

	function appendRow() {
		addedYear = value.length === 0 ? new Date().getFullYear() : value[value.length - 1][0] + 1;
		value = [...value, newRow(addedYear)];
	}

	function removeRow(index: number, event: Event) {
		value = value.toSpliced(index, 1);
		onchange?.(event);
	}

	// Values may be entered with a decimal comma.
	function updateValue(index: number, column: number, event: Event) {
		const parsed = parseFloat((event.currentTarget as HTMLInputElement).value.replace(',', '.'));
		if (Object.is(parsed, value[index][column + 1])) {
			return;
		}
		const row: [number, ...number[]] = [...value[index]];
		row[column + 1] = parsed;
		value = value.with(index, row);
		onchange?.(event);
	}

	// Enter takes the value instead of submitting an enclosing form.
	function takeValueOnEnter(index: number, column: number, event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			updateValue(index, column, event);
		}
	}
</script>

<table class="values">
	<thead>
		<tr>
			<th class="column-heading" scope="col">{$_('indicator.table.year')}</th>
			{#each columns as heading, column (column)}
				<th class="column-heading" scope="col">{heading}</th>
			{/each}
			{#if shown}
				<th class="column-heading" scope="col">{shown.heading}</th>
			{/if}
			<td></td>
		</tr>
	</thead>
	<tbody>
		{#if value.length > 0}
			<tr>
				<td colspan={columnCount}>
					<button
						class="row-button"
						onclick={prependRow}
						type="button"
						{@attach tooltip($_('append_row'))}
					>
						<Plus />
					</button>
				</td>
			</tr>
		{/if}

		{#each value as row, index (row[0])}
			<tr>
				<th class="year" scope="row">{row[0]}</th>
				{#each columns as heading, column (column)}
					{@const cell = row[column + 1]}
					<td class="focus-indicator">
						<input
							aria-label="{heading} {row[0]}"
							class="value-input"
							inputmode="decimal"
							onchange={(event) => updateValue(index, column, event)}
							onkeydown={(event) => takeValueOnEnter(index, column, event)}
							type="text"
							value={Number.isNaN(cell) ? '' : cell}
							{@attach row[0] === addedYear && column === 0 && focus}
						/>
					</td>
				{/each}
				{#if shown}
					{@const shownValue = shown.values.get(row[0])}
					<td class="shown">{shownValue === undefined ? '' : $number(shownValue)}</td>
				{/if}
				<td>
					{#if index === 0 || index === value.length - 1}
						<button
							class="row-button"
							onclick={(event) => removeRow(index, event)}
							type="button"
							{@attach tooltip($_('delete_row'))}
						>
							<Minus />
						</button>
					{/if}
				</td>
			</tr>
		{/each}

		<tr>
			<td colspan={columnCount}>
				<button
					class="row-button"
					onclick={appendRow}
					type="button"
					{@attach tooltip($_('append_row'))}
				>
					<Plus />
				</button>
			</td>
		</tr>
	</tbody>
</table>

<style>
	.values {
		width: fit-content;
	}

	.column-heading {
		color: var(--color-gray-600);
		font-weight: 400;
	}

	.year {
		color: var(--color-text-strong);
		font-weight: 400;
	}

	.shown {
		text-align: right;
	}

	.value-input {
		background-color: transparent;
		border: none;
		border-radius: 0;
		line-height: 1.5;
		padding: 0;
		text-align: right;
		width: 100%;
	}

	/* The focus ring is shown around the cell instead. */
	.value-input:focus {
		outline-style: none;
	}

	.row-button {
		--button-active-background: transparent;
		--button-hover-background: transparent;
		--padding-x: 0;
		--padding-y: 0;

		border: none;
		color: var(--color-icon-subtle);
		display: block;
	}
</style>
