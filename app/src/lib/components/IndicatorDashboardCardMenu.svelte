<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ArrowLeft from '~icons/flowbite/arrow-left-outline';
	import ArrowRight from '~icons/flowbite/arrow-right-outline';
	import ArrowUpRightFromSquare from '~icons/flowbite/arrow-up-right-from-square-outline';
	import ArrowsRepeat from '~icons/flowbite/arrows-repeat-outline';
	import ChartMixed from '~icons/flowbite/chart-mixed-outline';
	import ChevronRight from '~icons/flowbite/chevron-right-outline';
	import ImageOutline from '~icons/flowbite/image-outline';
	import InfoCircle from '~icons/flowbite/info-circle-outline';
	import Star from '~icons/flowbite/star-outline';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import tooltip from '$lib/attachments/tooltip';
	import CascadingMenu from '$lib/components/CascadingMenu.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import {
		type CardData,
		hasSeries,
		shownSeries,
		shownView,
		yearsOf
	} from '$lib/indicatorDashboardCard';
	import { heightIcons, widthIcons } from '$lib/indicatorDashboardIcons';
	import { listViewOf } from '$lib/indicatorDashboardList';
	import {
		type IndicatorDashboardItem,
		indicatorDashboardHeights,
		indicatorDashboardSeries,
		type IndicatorDashboardSeries,
		indicatorDashboardViews,
		indicatorDashboardWidths
	} from '$lib/models';

	interface Props {
		card: CardData;
		count: number;
		// Whether the card is wide enough for the icon beside a stat
		iconFits: boolean;
		item: IndicatorDashboardItem;
		// Where the list a card shows opens; only cards of lists have it.
		listURL?: string;
		onchange: (patch: Partial<IndicatorDashboardItem>, event: Event) => void;
		onmove: (offset: -1 | 1, event: Event) => void;
		onremove: (event: Event) => void;
		onreplace: () => void;
		// Of the card among the cards, starting at 0
		position: number;
	}

	let {
		card,
		count,
		iconFits,
		item,
		listURL,
		onchange,
		onmove,
		onremove,
		onreplace,
		position
	}: Props = $props();

	const years = $derived(yearsOf(card).length);

	const shown = $derived(shownSeries(item.series, card));

	// Series without data stay visible, disabled, and say why instead of what they show. The last
	// series shown stays on, so that the card always shows something.
	const seriesOptions = $derived(
		indicatorDashboardSeries.options.map((value) => {
			const available = years > 0 && hasSeries(value, card);
			const checked = available && shown.includes(value);
			return {
				checked,
				description: available
					? $_(`indicator_dashboard.series_description.${value}`)
					: seriesReason(value),
				disabled: !available || (checked && shown.length === 1),
				label: $_(`indicator_dashboard.series.${value}`),
				locked: checked && shown.length === 1,
				value
			};
		})
	);

	function seriesReason(value: IndicatorDashboardSeries) {
		if (years === 0) {
			return $_('indicator.no_data');
		}
		switch (value) {
			case indicatorDashboardSeries.enum.actual:
				return $_('indicator_dashboard.reason.no_actual');
			case indicatorDashboardSeries.enum.objective:
				return $_('indicator_dashboard.reason.no_objective');
			case indicatorDashboardSeries.enum.effects:
				return $_('indicator_dashboard.reason.no_effects');
		}
	}

	function toggleSeries(value: IndicatorDashboardSeries, on: boolean, event: Event) {
		onchange({ series: on ? [...shown, value] : shown.filter((s) => s !== value) }, event);
	}

	// The menu shows the series in a menu of their own, which replaces the menu while it is open.
	// The focus goes to the first switch that can be used, or else to the group, so that it stays
	// in the menu. Back in the menu, it goes to the item of the series; a menu closed meanwhile
	// leaves the focus alone when it opens again.
	let returnFocus = false;

	function focusChosen(node: HTMLElement) {
		(node.querySelector<HTMLInputElement>('input:enabled') ?? node).focus();
		returnFocus = true;
		const panel = node.closest('.dropdown-panel');
		return () => {
			queueMicrotask(() => {
				if (!panel?.isConnected) {
					returnFocus = false;
				}
			});
		};
	}

	function focusOnReturn(node: HTMLElement) {
		if (returnFocus) {
			node.focus();
			returnFocus = false;
		}
	}

	// A card of one indicator shows a stat or a chart, a card of a list a tile or a table.
	const viewOptions = $derived(
		(listURL
			? [indicatorDashboardViews.enum.stat, indicatorDashboardViews.enum.table]
			: [indicatorDashboardViews.enum.stat, indicatorDashboardViews.enum.chart]
		).map((value) => ({
			disabled: years === 0 || (years === 1 && value === indicatorDashboardViews.enum.chart),
			label: $_(`indicator_dashboard.view.${value}`),
			value
		}))
	);

	function reasonFor(
		options: Array<{ disabled: boolean; label: string; value: string }>,
		reason: (value: string) => string
	) {
		if (years === 0) {
			return $_('indicator.no_data');
		}
		const lines = options
			.filter(({ disabled }) => disabled)
			.map(({ label, value }) =>
				$_('indicator_dashboard.disabled_option', {
					values: { option: label, reason: reason(value) }
				})
			);
		return lines.length > 0 ? lines.join('\n') : undefined;
	}

	const id = $props.id();

	// The card decides whether it is wide enough for an icon beside the stat, so that the switch
	// and the card agree.
	const iconReason = $derived(
		iconFits
			? undefined
			: $_('indicator_dashboard.disabled_option', {
					values: {
						option: $_('indicator_dashboard.show_icon'),
						reason: $_('indicator_dashboard.reason.icon_width')
					}
				})
	);
</script>

<CascadingMenu strategy="fixed" title={$_('container_settings_dropdown.title')}>
	{#snippet children(subMenu: string, openSubMenu: (title: string) => void)}
		{#if subMenu === ''}
			{@render main(openSubMenu)}
		{:else}
			<div
				aria-label={$_('indicator_dashboard.series')}
				class="series-options"
				role="group"
				tabindex="-1"
				{@attach focusChosen}
			>
				{#each seriesOptions as option (option.value)}
					<label
						class="cascading-menu-item series-option"
						{@attach option.locked && tooltip($_('indicator_dashboard.series.locked'))}
					>
						<span>
							<strong id="{id}-series-{option.value}">{option.label}</strong>
							<!-- The description is read as such, rather than as part of the name. -->
							<small aria-hidden="true" id="{id}-series-{option.value}-description">
								{option.description}
							</small>
						</span>
						<input
							aria-describedby="{id}-series-{option.value}-description"
							aria-labelledby="{id}-series-{option.value}"
							checked={option.checked}
							class="toggle"
							disabled={option.disabled}
							onchange={(event) => toggleSeries(option.value, event.currentTarget.checked, event)}
							type="checkbox"
						/>
					</label>
				{/each}
			</div>
		{/if}
	{/snippet}
</CascadingMenu>

{#snippet main(openSubMenu: (title: string) => void)}
	<!-- A binary indicator shows yes or no only, so there is neither data nor view to choose. -->
	{#if !card.binary}
		<button
			class="cascading-menu-item"
			onclick={() => openSubMenu($_('indicator_dashboard.series'))}
			type="button"
			{@attach focusOnReturn}
		>
			<ChartMixed />
			<span>
				<strong>{$_('indicator_dashboard.series')}</strong>
				<small>{shown.map((s) => $_(`indicator_dashboard.series.${s}`)).join(', ')}</small>
			</span>
			<ChevronRight />
		</button>
		<div class="cascading-menu-divider" role="presentation"></div>
	{/if}
	{#if !card.binary}
		<ViewToggle
			disabledReason={reasonFor(viewOptions, () => $_('indicator_dashboard.reason.single_year'))}
			label={$_('indicator_dashboard.view')}
			name="{item.object}-view"
			onchange={(view, event) => onchange({ view }, event)}
			options={viewOptions}
			value={listURL ? listViewOf(item.view) : shownView(item.view, card)}
		/>
	{/if}
	<!-- Fitting the height keeps the height a card has alone in its row. It has no icon, so that
	     the toggle fits into the menu. A list is as high as its rows need. -->
	{#if !listURL}
		<ViewToggle
			label={$_('indicator_dashboard.height')}
			name="{item.object}-height"
			onchange={(height, event) =>
				onchange(height === 'fit' ? { fitHeight: true } : { fitHeight: false, height }, event)}
			options={[
				...indicatorDashboardHeights.options.map((value) => ({
					icon: heightIcons[value],
					label: $_(`indicator_dashboard.height.${value}`),
					value
				})),
				{ label: $_('indicator_dashboard.height.fit'), value: 'fit' as const }
			]}
			value={item.fitHeight ? 'fit' : item.height}
		/>
	{/if}
	<ViewToggle
		label={$_('indicator_dashboard.width')}
		name="{item.object}-width"
		onchange={(width, event) => onchange({ width }, event)}
		options={indicatorDashboardWidths.options.map((value) => ({
			icon: widthIcons[value],
			label: $_(`indicator_dashboard.width.${value}`),
			value
		}))}
		value={item.width}
	/>

	<div class="cascading-menu-divider" role="presentation"></div>

	{#if listURL}
		<label class="button cascading-menu-item">
			<Star />
			<span id="{id}-show-lead">{$_('indicator_dashboard.show_lead')}</span>
			<input
				aria-labelledby="{id}-show-lead"
				checked={item.showLead}
				class="toggle"
				onchange={(event) => onchange({ showLead: event.currentTarget.checked }, event)}
				type="checkbox"
			/>
		</label>
		<a class="cascading-menu-item" href={listURL}>
			<ArrowUpRightFromSquare />
			<strong>{$_('indicator_dashboard.open_list')}</strong>
		</a>

		<div class="cascading-menu-divider" role="presentation"></div>
	{:else if shownView(item.view, card) === indicatorDashboardViews.enum.stat}
		<!-- The info button inside the label stays out of the name of the switch. -->
		<label class="button cascading-menu-item">
			<ImageOutline />
			<span class="show-icon-label" id="{id}-show-icon">
				{$_('indicator_dashboard.show_icon')}
			</span>
			{#if iconReason}
				<button
					class="action-button action-button--padding-tight show-icon-info"
					type="button"
					{@attach tooltip(iconReason)}
				>
					<InfoCircle />
				</button>
				<span class="is-visually-hidden" id="{id}-show-icon-reason">{iconReason}</span>
			{/if}
			<input
				aria-describedby={iconReason ? `${id}-show-icon-reason` : undefined}
				aria-labelledby="{id}-show-icon"
				checked={item.showIcon}
				class="toggle"
				disabled={iconReason !== undefined}
				onchange={(event) => onchange({ showIcon: event.currentTarget.checked }, event)}
				type="checkbox"
			/>
		</label>

		<div class="cascading-menu-divider" role="presentation"></div>
	{/if}

	<button
		aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowUp"
		class="cascading-menu-item"
		disabled={position === 0}
		onclick={(event) => onmove(-1, event)}
		type="button"
	>
		<ArrowLeft />
		<strong>{$_('indicator_dashboard.move_forward')}</strong>
		<kbd>{$_('indicator_dashboard.move_forward.shortcut')}</kbd>
	</button>
	<button
		aria-keyshortcuts="Alt+ArrowRight Alt+ArrowDown"
		class="cascading-menu-item"
		disabled={position === count - 1}
		onclick={(event) => onmove(1, event)}
		type="button"
	>
		<ArrowRight />
		<strong>{$_('indicator_dashboard.move_back')}</strong>
		<kbd>{$_('indicator_dashboard.move_back.shortcut')}</kbd>
	</button>

	<div class="cascading-menu-divider" role="presentation"></div>

	{#if !listURL}
		<button class="cascading-menu-item" onclick={onreplace} type="button">
			<ArrowsRepeat />
			<strong>{$_('indicator_dashboard.replace')}</strong>
		</button>
	{/if}
	<!-- The card goes away with its menu. -->
	<button class="cascading-menu-item" onclick={onremove} type="button">
		<TrashBin />
		<strong>{$_('remove')}</strong>
	</button>
{/snippet}

<style>
	/* Descriptions wrap rather than run out of the menu; the switch stays at the end. */
	.series-option > span {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.125rem;
		min-width: 0;
		white-space: normal;
	}

	.series-option strong {
		color: var(--color-text-default);
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.25;
	}

	.series-option small {
		color: var(--color-text-muted);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.series-option:has(input:disabled:not(:checked)) strong {
		color: var(--color-text-disabled);
	}

	/* The info button follows the label, the switch stays at the end. */
	.show-icon-label:has(+ .show-icon-info) {
		flex: 0 1 auto;
	}

	.show-icon-info {
		color: var(--color-icon-subtle);
		margin-right: auto;
	}
</style>
