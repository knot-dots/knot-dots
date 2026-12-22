<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ArrowLeft from '~icons/flowbite/arrow-left-outline';
	import ArrowRight from '~icons/flowbite/arrow-right-outline';
	import ArrowUpRightFromSquare from '~icons/flowbite/arrow-up-right-from-square-outline';
	import ChartLineUp from '~icons/flowbite/chart-line-up-outline';
	import ChartMixed from '~icons/flowbite/chart-mixed-outline';
	import ChevronRight from '~icons/flowbite/chevron-right-outline';
	import ImageOutline from '~icons/flowbite/image-outline';
	import InfoCircle from '~icons/flowbite/info-circle-outline';
	import Star from '~icons/flowbite/star-outline';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import CascadingMenu from '$lib/components/CascadingMenu.svelte';
	import IndicatorDashboardSeriesOptions, {
		createFocusReturn
	} from '$lib/components/IndicatorDashboardSeriesOptions.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import { createFeatureDecisions } from '$lib/features';
	import { type CardData, shownSeries, shownView, yearsOf } from '$lib/indicatorDashboardCard';
	import { heightIcons, widthIcons } from '$lib/indicatorDashboardIcons';
	import { listViewOf } from '$lib/indicatorDashboardList';
	import {
		type IndicatorDashboardItem,
		indicatorDashboardHeights,
		indicatorDashboardPictureStyles,
		indicatorDashboardViews,
		indicatorDashboardWidths
	} from '$lib/models';

	interface Props {
		card: CardData;
		count: number;
		// Whether the card is wide enough for the icon beside a stat
		iconFits: boolean;
		// What the card shows: the title of its indicator or how many indicators its list has
		indicators: string;
		item: IndicatorDashboardItem;
		// Where the list a card shows opens; only cards of lists have it.
		listURL?: string;
		onchange: (patch: Partial<IndicatorDashboardItem>, event: Event) => void;
		onmove: (offset: -1 | 1, event: Event) => void;
		// Opens the choice of the indicators of the card.
		// Left out for those who may not change which indicators the card shows
		onindicators?: () => void;
		onremove: (event: Event) => void;
		// Of the card among the cards, starting at 0
		position: number;
	}

	let {
		card,
		count,
		iconFits,
		indicators,
		item,
		listURL,
		onchange,
		onindicators,
		onmove,
		onremove,
		position
	}: Props = $props();

	const years = $derived(yearsOf(card).length);

	const shown = $derived(shownSeries(item.series, card));

	const focusReturn = createFocusReturn();

	// Without the feature, a card that has shown its picture since the page was loaded still offers
	// it, so that a change to another view can be taken back.
	let hasShownPicture = $state(false);

	$effect(() => {
		if (item.view === indicatorDashboardViews.enum.picture) {
			hasShownPicture = true;
		}
	});

	// The picture is offered for indicators with a scene.
	const offersPicture = $derived(
		card.scene !== undefined &&
			(hasShownPicture ||
				item.view === indicatorDashboardViews.enum.picture ||
				createFeatureDecisions(page.data.features).useIndicatorPictures())
	);

	// A card of one indicator shows a stat, a chart or a picture, a card of a list a tile or a table.
	const viewOptions = $derived(
		(listURL
			? [indicatorDashboardViews.enum.stat, indicatorDashboardViews.enum.table]
			: [
					indicatorDashboardViews.enum.stat,
					indicatorDashboardViews.enum.chart,
					...(offersPicture ? [indicatorDashboardViews.enum.picture] : [])
				]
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
			<IndicatorDashboardSeriesOptions
				{card}
				{focusReturn}
				onchange={(series, event) => onchange({ series }, event)}
				series={item.series}
			/>
		{/if}
	{/snippet}
</CascadingMenu>

{#snippet main(openSubMenu: (title: string) => void)}
	{#if onindicators}
		<button class="cascading-menu-item" onclick={onindicators} type="button">
			<ChartLineUp />
			<span>
				<strong>{$_('indicators')}</strong>
				<small>{indicators}</small>
			</span>
			<ChevronRight />
		</button>
	{/if}
	<!-- A binary indicator shows yes or no only, so there is neither data nor view to choose. -->
	{#if !card.binary}
		<button
			class="cascading-menu-item"
			onclick={() => openSubMenu($_('indicator_dashboard.series'))}
			type="button"
			{@attach focusReturn.back}
		>
			<ChartMixed />
			<span>
				<strong>{$_('indicator_dashboard.series')}</strong>
				<small>{shown.map((s) => $_(`indicator_dashboard.series.${s}`)).join(', ')}</small>
			</span>
			<ChevronRight />
		</button>
	{/if}
	<div class="cascading-menu-divider" role="presentation"></div>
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
	{#if shownView(item.view, card) === indicatorDashboardViews.enum.picture}
		<ViewToggle
			label={$_('indicator_dashboard.picture_style')}
			name="{item.object}-picture-style"
			onchange={(pictureStyle, event) => onchange({ pictureStyle }, event)}
			options={indicatorDashboardPictureStyles.options.map((value) => ({
				label: $_(`indicator_dashboard.picture_style.${value}`),
				value
			}))}
			value={item.pictureStyle ?? indicatorDashboardPictureStyles.enum.isometric}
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

	<!-- The card goes away with its menu. -->
	<button class="cascading-menu-item" onclick={onremove} type="button">
		<TrashBin />
		<strong>{$_('remove')}</strong>
	</button>
{/snippet}

<style>
	/* The info button follows the label, the switch stays at the end. */
	.show-icon-label:has(+ .show-icon-info) {
		flex: 0 1 auto;
	}

	.show-icon-info {
		color: var(--color-icon-subtle);
		margin-right: auto;
	}
</style>
