<script lang="ts">
	import { IsInViewport, resource } from 'runed';
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { SvelteMap } from 'svelte/reactivity';
	import { type DndEvent, dragHandle, dragHandleZone } from 'svelte-dnd-action';
	import { createDisclosure } from 'svelte-headlessui';
	import { _ } from 'svelte-i18n';
	import { z } from 'zod';
	import Close from '~icons/knotdots/close';
	import DragHandle from '~icons/knotdots/draghandle';
	import { page } from '$app/state';
	import { filterCategoryContext } from '$lib/categoryOptions';
	import fetchContainerPage from '$lib/client/fetchContainerPage';
	import InlineFilterDropDown from '$lib/components/InlineFilterDropDown.svelte';
	import PickerDialog from '$lib/components/PickerDialog.svelte';
	import SelectableCard from '$lib/components/SelectableCard.svelte';
	import {
		binaryIndicatorPayload,
		type BinaryIndicatorPayload,
		type Container,
		createContainerSchema,
		indicatorListPayload,
		type IndicatorListPayload,
		indicatorPayload,
		type IndicatorPayload,
		isIndicatorListContainer,
		type PayloadType,
		payloadTypes
	} from '$lib/models';
	import { sortIcons } from '$lib/theme/models';

	type Item = Container<BinaryIndicatorPayload | IndicatorListPayload | IndicatorPayload>;

	interface Props {
		dialog?: HTMLDialogElement;
		// Indicators shown but not selectable, such as those a dashboard shows already
		disabled?: string[];
		// Says on each disabled indicator why it cannot be selected
		disabledReason?: string;
		// Offers to insert two indicators or more as one combined card rather than separate ones.
		insertAs?: boolean;
		// Items that stay selectable but carry a note, such as those a dashboard shows already
		marked?: string[];
		markedReason?: string;
		// The fewest items the selection may be confirmed with
		minimum?: number;
		// false lets one indicator be selected only
		multiple?: boolean;
		// Gets the items selected as well, as far as they are loaded, and whether the indicators
		// among them go into one combined card.
		onconfirm: (selected: string[], items: Item[], options: { combined: boolean }) => Promise<void>;
		// The selection is in order, the first indicator being the lead.
		ordered?: boolean;
		payloadType?: PayloadType[];
		title: string;
		value?: string[];
	}

	let {
		dialog = $bindable(),
		disabled = [],
		disabledReason,
		insertAs = false,
		marked = [],
		markedReason,
		minimum = 0,
		multiple = true,
		onconfirm,
		ordered = false,
		payloadType = [payloadTypes.enum.binary_indicator, payloadTypes.enum.indicator],
		title,
		value = []
	}: Props = $props();

	const id = $props.id();

	let selected = $state<string[]>([]);

	let combined = $state(false);

	let applying = $state(false);

	let filterBar = createDisclosure({ label: $_('filters'), expanded: true });

	let sortBar = createDisclosure({ label: $_('sort') });

	const categoryContext = $derived(filterCategoryContext(page.data.categoryContext, payloadType));

	let filter = $state<Record<string, string[]>>({
		...Object.fromEntries(categoryContext.keys.map((k) => [k, []])),
		indicatorCategory: [],
		indicatorType: []
	});

	let sort = $state('alpha');

	let terms = $state('');

	let knownIndicators = new SvelteMap<string, Item>();

	let activeFilters = $derived(
		Object.values(filter).reduce((acc, v) => acc + (v.length > 0 ? 1 : 0), 0)
	);

	const mode = 'select';

	const inViewport = new IsInViewport(() => dialog);

	// Every time the dialog opens, the selection starts from the given value, so changes that
	// were not applied are dropped. A new value arriving while the dialog is open leaves the
	// selection in progress alone.
	$effect(() => {
		if (inViewport.current) {
			selected = untrack(() => [...value]);
			combined = false;
		}
	});

	const indicatorsSchema = z.array(
		createContainerSchema(
			z.discriminatedUnion('type', [binaryIndicatorPayload, indicatorListPayload, indicatorPayload])
		)
	);

	// The indicators selected, apart from lists, which always come as cards of their own
	const selectedIndicators = $derived(
		selected.filter((guid) => {
			const item = knownIndicators.get(guid);
			return !item || !isIndicatorListContainer(item);
		})
	);

	const offersInsertAs = $derived(insertAs && selectedIndicators.length > 1);

	// The order of the selection counts where it is the order of a list.
	const sortable = $derived(ordered || (offersInsertAs && combined));

	// What the selection list shows, rearranged while an item is dragged
	let selectionItems = $derived(selected.map((guid) => ({ guid })));

	function considerOrder(event: CustomEvent<DndEvent<{ guid: string }>>) {
		selectionItems = event.detail.items;
	}

	function finalizeOrder(event: CustomEvent<DndEvent<{ guid: string }>>) {
		selected = event.detail.items.map(({ guid }) => guid);
	}

	const searchResource = resource(
		[() => $state.snapshot(filter), () => sort, () => terms, () => inViewport.current],
		async ([filter, sort, terms, inViewport], _, { signal }) => {
			if (!inViewport) return undefined;

			const query = new URLSearchParams([
				...filter.indicatorCategory.map((v) => ['indicatorCategory', v]),
				...filter.indicatorType.map((v) => ['indicatorType', v]),
				...payloadType.map((t) => ['payloadType', t]),
				['sort', sort],
				['terms', terms],
				...categoryContext.keys.flatMap((k) => (k in filter ? filter[k].map((v) => [k, v]) : []))
			]);

			const result = await fetchContainerPage({
				fetch,
				limit: 10_000,
				offset: 0,
				query,
				signal
			});
			return {
				containers: indicatorsSchema.parse(result.containers),
				facets: result.facets,
				hasMore: result.page.hasMore,
				nextOffset: result.page.nextOffset
			};
		},
		{
			debounce: 300,
			lazy: true
		}
	);

	// The given indicators may lie outside the current filters, so they are fetched separately
	// to keep them visible in the selection panel.
	const valueResource = resource(
		[() => value, () => inViewport.current],
		async ([value, inViewport], _, { signal }) => {
			if (!inViewport) return undefined;
			if (value.length === 0) return [];

			const result = await fetchContainerPage({
				fetch,
				limit: value.length,
				offset: 0,
				query: new URLSearchParams([
					...value.map((guid) => ['guid', guid]),
					...payloadType.map((t) => ['payloadType', t])
				]),
				signal
			});
			return indicatorsSchema.parse(result.containers);
		},
		{ lazy: true }
	);

	$effect(() => {
		for (const indicator of [
			...(valueResource.current ?? []),
			...(searchResource.current?.containers ?? [])
		]) {
			knownIndicators.set(indicator.guid, indicator);
		}
	});

	let facets = $derived(
		searchResource.current
			? new Map([
					...[...searchResource.current.facets].filter(([k]) => categoryContext.keys.includes(k)),
					[
						'indicatorCategory',
						searchResource.current.facets.get('indicatorCategory') ?? new Map<string, number>()
					],
					[
						'indicatorType',
						searchResource.current.facets.get('indicatorType') ?? new Map<string, number>()
					]
				])
			: new Map<string, Map<string, number>>()
	);

	function resetFilters() {
		for (const key in filter) {
			filter[key] = [];
		}
	}

	function selectAll() {
		selected = [
			...new Set([
				...selected,
				...(searchResource.current?.containers ?? [])
					.map(({ guid }) => guid)
					.filter((guid) => !disabled.includes(guid))
			])
		];
	}

	function unselectAll() {
		const results = new Set((searchResource.current?.containers ?? []).map(({ guid }) => guid));
		selected = selected.filter((guid) => !results.has(guid));
	}

	async function apply() {
		applying = true;
		try {
			await onconfirm(
				selected,
				selected.flatMap((guid) => knownIndicators.get(guid) ?? []),
				{ combined: offersInsertAs && combined }
			);
		} finally {
			applying = false;
		}
	}

	function onchange(event: Event & { currentTarget: HTMLInputElement }) {
		if (!multiple) {
			selected = event.currentTarget.checked ? [event.currentTarget.value] : [];
			return;
		}
		selected = event.currentTarget.checked
			? [...selected, event.currentTarget.value]
			: selected.filter((guid) => guid !== event.currentTarget.value);
	}
</script>

{#snippet reason()}
	<span class="badge badge--gray">{disabledReason}</span>
{/snippet}

{#snippet note()}
	<span class="badge badge--gray">{markedReason}</span>
{/snippet}

<PickerDialog
	bind:dialog
	bind:terms
	{activeFilters}
	{filterBar}
	{sortBar}
	onResetFilters={resetFilters}
	{title}
>
	{#snippet filterContent()}
		{#each facets.entries() as [key, foci] (key)}
			{@const options =
				categoryContext.options[key]?.map((option) => ({
					...option,
					count: foci.get(option.value) ?? 0,
					subOptions: option.subOptions?.map((sub) => ({
						...sub,
						count: foci.get(sub.value) ?? 0
					}))
				})) ??
				[...foci.entries()]
					.map(([k, v]) => ({
						count: v,
						label: $_(k),
						value: k,
						subOptions: undefined
					}))
					.toSorted((a, b) =>
						a.label.localeCompare(b.label, undefined, {
							numeric: true,
							sensitivity: 'base'
						})
					)}
			{#if options.some(({ count, subOptions }) => count > 0 || subOptions?.some(({ count }) => count > 0))}
				<InlineFilterDropDown
					bind:value={() => filter[key] ?? [], (v) => (filter[key] = v)}
					{key}
					label={categoryContext.labels.get(key)}
					{mode}
					{options}
				/>
			{/if}
		{/each}
	{/snippet}

	{#snippet sortContent()}
		{@const sortOptions = [
			[$_('sort_alphabetically'), 'alpha'],
			[$_('sort_modified'), 'modified']
		]}
		<legend class="is-visually-hidden">{$_('sort')}</legend>
		<span aria-hidden="true">{$_('sort')}</span>
		{#each sortOptions as [label, value] (value)}
			{@const Icon = sortIcons.get(value)}
			<label class="sort-option">
				<input type="radio" {value} bind:group={sort} />
				<Icon />
				{label}
			</label>
		{/each}
	{/snippet}

	{#snippet commands()}
		{#if multiple}
			<label>
				<input
					onclick={(e) => (e.currentTarget.checked ? selectAll() : unselectAll())}
					type="checkbox"
				/>
				{$_('select_all')}
			</label>
		{/if}
	{/snippet}

	{#snippet main()}
		<div class="result">
			{#if searchResource.current}
				<ul class="catalog">
					{#each searchResource.current.containers as item (item.guid)}
						{@const isDisabled = disabled.includes(item.guid)}
						<li>
							<SelectableCard
								--height="100%"
								checked={selected.includes(item.guid)}
								container={item}
								disabled={isDisabled}
								footer={isDisabled && disabledReason
									? reason
									: marked.includes(item.guid) && markedReason
										? note
										: undefined}
								inputType={multiple ? 'checkbox' : 'radio'}
								name="{id}-indicator"
								{onchange}
							/>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/snippet}

	{#snippet selection()}
		<div class="selection-panel">
			{#if offersInsertAs}
				<fieldset class="insert-as">
					<legend>{$_('indicator_dashboard.insert_as')}</legend>
					<label>
						<input bind:group={combined} name="{id}-insert-as" type="radio" value={false} />
						{$_('indicator_dashboard.insert_as.separate')}
					</label>
					<label>
						<input bind:group={combined} name="{id}-insert-as" type="radio" value={true} />
						{$_('indicator_dashboard.insert_as.combined')}
					</label>
				</fieldset>
			{/if}

			<div class="selection-actions">
				<button
					class="selection-clear"
					disabled={selected.length === 0}
					onclick={() => (selected = [])}
					type="button"
				>
					<Close />
					<span>{$_('picker_dialog.clear')}</span>
				</button>
				<button
					class="button-primary system-primary selection-apply"
					disabled={applying ||
						selected.length < minimum ||
						(selected.length === 0 && value.length === 0)}
					onclick={apply}
					type="button"
				>
					{$_('picker_dialog.confirm', { values: { count: selected.length } })}
				</button>
			</div>

			{#if selected.length > 0}
				<ul
					class="selection-list"
					onconsider={considerOrder}
					onfinalize={finalizeOrder}
					use:dragHandleZone={{
						dragDisabled: !sortable,
						dropTargetStyle: {},
						flipDurationMs: 100,
						items: selectionItems
					}}
				>
					{#each selectionItems as { guid } (guid)}
						{@const item = knownIndicators.get(guid)}
						<li
							animate:flip={{ duration: 100 }}
							class="selection-item"
							hidden={!item && !valueResource.current}
						>
							{#if sortable}
								<span class="drag-handle" use:dragHandle>
									<DragHandle />
								</span>
							{/if}
							<input id="{id}-selected-{guid}" checked type="checkbox" value={guid} {onchange} />
							<label for="{id}-selected-{guid}">
								{item ? item.payload.title : $_('picker_dialog.unavailable')}
							</label>
							{#if sortable && guid === selectedIndicators[0]}
								<span class="badge badge--gray lead">{$_('indicator_dashboard.lead')}</span>
							{/if}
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

	.sort-option {
		border-radius: 8px;
		gap: 0;
		padding: 0.5rem 0.625rem;
	}

	.sort-option > input {
		appearance: none;
	}

	.sort-option > :global(svg) {
		height: 1rem;
		margin-right: 0.375rem;
		width: 1rem;
	}

	.sort-option:focus-within,
	.sort-option:hover {
		background-color: var(--color-primary-100);
	}

	.sort-option:has(> input:active) {
		background-color: var(--color-primary-300);
		color: var(--color-primary-700);
	}

	.sort-option:has(> input:checked) {
		background-color: var(--color-primary-100);
		color: var(--color-primary-700);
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

	.insert-as {
		border: none;
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
	}

	.insert-as legend {
		color: var(--color-gray-700);
		font-size: 0.75rem;
		font-weight: 500;
		line-height: 1.5;
		padding: 0;
	}

	.insert-as label {
		align-items: center;
		border-radius: 8px;
		color: var(--color-text-default);
		display: flex;
		font-size: 0.875rem;
		font-weight: 500;
		gap: 0.5rem;
		min-height: 2.5rem;
		padding: 0.5rem;
	}

	.insert-as input {
		accent-color: var(--color-primary-700);
		margin: 0;
	}

	.selection-item {
		align-items: center;
		background: var(--color-gray-050);
		border-radius: 8px;
		display: flex;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
	}

	.selection-item[hidden] {
		display: none;
	}

	.selection-item:has(.drag-handle) {
		padding: 0.375rem 0.375rem 0.375rem 0.75rem;
	}

	.drag-handle {
		color: var(--color-gray-500);
		cursor: grab;
		display: flex;
		flex-shrink: 0;
	}

	.drag-handle :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
	}

	.selection-item .lead {
		flex-shrink: 0;
		margin-left: auto;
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
