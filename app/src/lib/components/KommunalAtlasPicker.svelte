<script lang="ts">
	import { IsInViewport, resource } from 'runed';
	import { createDisclosure } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { z } from 'zod';
	import Close from '~icons/knotdots/close';
	import { invalidate } from '$app/navigation';
	import InlineFilterDropDown from '$lib/components/InlineFilterDropDown.svelte';
	import PickerDialog from '$lib/components/PickerDialog.svelte';
	import { getToastContext } from '$lib/contexts/toast';
	import { anyContainer } from '$lib/models';
	import { lastCreatedContainers } from '$lib/stores';

	interface Props {
		dialog: HTMLDialogElement;
		// The organization or organizational unit to import into
		scope: string;
	}

	let { dialog = $bindable(), scope }: Props = $props();

	const id = $props.id();

	const toast = getToastContext();

	const inViewport = new IsInViewport(() => dialog);

	let filterBar = createDisclosure({ label: $_('filter'), expanded: true });

	let sortBar = createDisclosure({ label: $_('sort') });

	// The topmost categories of the Kommunal-Atlas to show indicators of
	let categories = $state<string[]>([]);

	let terms = $state('');

	let selected = $state<string[]>([]);

	let importing = $state(false);

	const catalogSchema = z.array(
		z.object({
			category: z.array(z.string()),
			imported: z.boolean(),
			key: z.string(),
			title: z.string(),
			years: z.array(z.number())
		})
	);

	// The catalog is read from the API of the Kommunal-Atlas, so only while the dialog is open
	const catalog = resource(
		[() => inViewport.current, () => scope],
		async ([isOpen, scope], _, { signal }) => {
			if (!isOpen) {
				return undefined;
			}
			const response = await fetch(`/${scope}/indicators/kommunal-atlas`, { signal });
			if (!response.ok) {
				return { error: response.status === 404 ? 'not_shared' : 'unavailable' };
			}
			return { indicators: catalogSchema.parse(await response.json()) };
		}
	);

	function alphabetically(a: string, b: string) {
		return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
	}

	// The API lists indicators in no order a reader could follow
	let indicators = $derived(
		(catalog.current?.indicators ?? []).toSorted((a, b) => alphabetically(a.title, b.title))
	);

	let indicatorsByKey = $derived(
		new Map(indicators.map((indicator) => [indicator.key, indicator]))
	);

	let categoryOptions = $derived(
		[...new Set(indicators.flatMap(({ category }) => category.slice(0, 1)))]
			.toSorted(alphabetically)
			.map((name) => ({
				count: indicators.filter(({ category }) => category[0] === name).length,
				label: name,
				value: name
			}))
	);

	// The indicators the search terms and the filter leave
	let found = $derived.by(() => {
		const words = terms.toLocaleLowerCase().split(/\s+/).filter(Boolean);
		return indicators.filter(({ category, title }) => {
			const text = [title, ...category].join(' ').toLocaleLowerCase();
			return (
				(categories.length === 0 || categories.includes(category[0])) &&
				words.every((word) => text.includes(word))
			);
		});
	});

	let foundKeys = $derived(found.map(({ key }) => key));

	let selectedKeys = $derived(new Set(selected));

	let allSelected = $derived(
		foundKeys.length > 0 && foundKeys.every((key) => selectedKeys.has(key))
	);

	// A closed dialog forgets its selection and what it was searched for
	$effect(() => {
		if (!inViewport.current) {
			categories = [];
			selected = [];
			terms = '';
		}
	});

	function years(years: number[]) {
		return years.length > 1 ? `${Math.min(...years)}–${Math.max(...years)}` : years.join();
	}

	// An indicator has a checkbox on its card and, once selected, one in the
	// selection. The search hides cards, so the selection is kept here and not
	// read from the checkboxes that happen to be there.
	function onchange(event: Event & { currentTarget: HTMLInputElement }) {
		const { checked, value } = event.currentTarget;
		selected = checked ? [...selected, value] : selected.filter((key) => key !== value);
	}

	function selectAll() {
		selected = [...new Set([...selected, ...foundKeys])];
	}

	function unselectAll() {
		const keys = new Set(foundKeys);
		selected = selected.filter((key) => !keys.has(key));
	}

	async function importSelected() {
		if (selected.length === 0 || importing) {
			return;
		}
		importing = true;
		try {
			const response = await fetch(`/${scope}/indicators/kommunal-atlas`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams(selected.map((key) => ['indicator', key]))
			});
			if (!response.ok) {
				toast({ heading: $_('kommunal_atlas.error.import_failed'), status: 'error' });
				return;
			}
			// The workspace reads indicators from the search index, which has new ones
			// a moment later, so it is told what the import created.
			const created = z.array(anyContainer).parse(await response.json());
			lastCreatedContainers.update(
				(map) =>
					new Map([...map, ...created.map((container) => [container.guid, container] as const)])
			);
			await invalidate('app:containers');
			dialog.close();
		} finally {
			importing = false;
		}
	}
</script>

<PickerDialog
	bind:dialog
	bind:terms
	activeFilters={categories.length > 0 ? 1 : 0}
	{filterBar}
	{sortBar}
	onResetFilters={() => (categories = [])}
	title={$_('kommunal_atlas.picker.title')}
>
	{#snippet commands()}
		<label>
			<input
				checked={allSelected}
				disabled={importing || foundKeys.length === 0}
				type="checkbox"
				onchange={(event) => (event.currentTarget.checked ? selectAll() : unselectAll())}
			/>
			{$_('select_all')}
		</label>
	{/snippet}

	{#snippet filterContent()}
		<InlineFilterDropDown
			key="category"
			label={$_('kommunal_atlas.picker.category')}
			mode="select"
			options={categoryOptions}
			bind:value={categories}
		/>
	{/snippet}

	{#snippet sortContent()}
		<!-- No sorting options needed -->
	{/snippet}

	{#snippet main()}
		<div class="result">
			{#if catalog.current?.error}
				<p>{$_(`kommunal_atlas.error.${catalog.current.error}`)}</p>
			{:else if !catalog.current}
				<p>{$_('loading')}</p>
			{:else if indicators.length === 0}
				<p>{$_('kommunal_atlas.picker.empty')}</p>
			{:else}
				<ul class="catalog">
					{#each found as indicator (indicator.key)}
						<li>
							<label class="card">
								<span class="card-title">
									<input
										checked={selectedKeys.has(indicator.key)}
										class="is-visually-hidden"
										disabled={importing}
										name="{id}-indicator"
										type="checkbox"
										value={indicator.key}
										{onchange}
									/>
									{indicator.title}
								</span>
								<span class="card-body">{indicator.category.join(' › ')}</span>
								<span class="card-footer">
									<span>{years(indicator.years)}</span>
									{#if indicator.imported}
										<span class="badge badge--indigo">{$_('kommunal_atlas.picker.imported')}</span>
									{/if}
								</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/snippet}

	{#snippet selection()}
		<div class="selection-panel">
			<div class="selection-actions">
				<button
					class="selection-clear"
					disabled={importing || selected.length === 0}
					onclick={() => (selected = [])}
					type="button"
				>
					<Close />
					<span>{$_('picker_dialog.clear')}</span>
				</button>
				<button
					class="button-primary system-primary selection-apply"
					disabled={importing || selected.length === 0}
					onclick={importSelected}
					type="button"
				>
					{$_('kommunal_atlas.picker.confirm', { values: { count: selected.length } })}
				</button>
			</div>

			{#if selected.length > 0}
				<ul class="selection-list">
					{#each selected as key (key)}
						{@const selectionId = `${id}-selected-${key}`}
						<li class="selection-item">
							<input
								id={selectionId}
								checked
								disabled={importing}
								type="checkbox"
								value={key}
								{onchange}
							/>
							<label for={selectionId}>{indicatorsByKey.get(key)?.title}</label>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/snippet}
</PickerDialog>

<style>
	.result {
		display: flex;
		flex-direction: column;
		min-height: 1px;
	}

	.catalog {
		margin-top: 1rem;
	}

	.card {
		background: var(--color-white);
		border: 1px solid var(--color-gray-200);
		border-radius: var(--card-border-radius);
		box-shadow: var(--shadow-sm);
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		height: 100%;
		hyphens: auto;
		padding: 1rem;
		word-break: break-word;
	}

	.card:hover {
		background-color: var(--color-gray-100);
	}

	.card:has(input:focus-visible) {
		outline: 2px solid var(--color-primary-700);
		outline-offset: 2px;
	}

	.card:has(input:checked) {
		background-color: var(--color-primary-050);
		border-color: var(--color-primary-700);
	}

	.card:has(input:disabled) {
		background-color: var(--color-background-accent-disabled);
		box-shadow: none;
		cursor: not-allowed;
	}

	.card-title {
		color: var(--color-gray-900);
		font-size: 1rem;
		font-weight: 600;
	}

	.card-body,
	.card-footer {
		color: var(--color-gray-500);
		font-size: 0.875rem;
		font-weight: 400;
	}

	.card-footer {
		align-items: flex-end;
		display: flex;
		gap: 0.75rem;
		justify-content: space-between;
		margin-top: auto;
	}

	.selection-panel {
		background: var(--color-white);
		border: 1px solid var(--color-gray-100);
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 0;
		overflow: hidden;
		padding: 0.5rem;
	}

	.selection-actions {
		align-items: center;
		display: flex;
		gap: 0.25rem;
		width: 100%;
	}

	.selection-actions button {
		height: 2.3125rem;
		justify-content: center;
		white-space: nowrap;
	}

	.selection-clear {
		--icon-color: var(--color-gray-900);

		border-color: var(--color-gray-200);
		color: var(--color-gray-900);
		flex: 1 1 auto;
	}

	.selection-clear:hover:not(:disabled),
	.selection-clear:active:not(:disabled) {
		border-color: var(--color-gray-200);
		color: var(--color-gray-900);
	}

	.selection-clear :global(svg) {
		height: 1rem;
		width: 1rem;
	}

	.selection-apply {
		flex: 1 1 auto;
		min-width: 0;
	}

	.selection-list {
		display: none;
	}

	.selection-item {
		align-items: center;
		background: var(--color-gray-050);
		border-radius: 8px;
		display: flex;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
	}

	.selection-item input {
		accent-color: var(--color-primary-700);
	}

	.selection-item label {
		color: var(--color-gray-800);
		font-size: 0.875rem;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@container (min-width: 48rem) {
		.selection-list {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			margin: 0;
			overflow: auto;
			padding: 0;
		}
	}
</style>
