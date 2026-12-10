<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ArrowLeft from '~icons/flowbite/arrow-left-outline';
	import ArrowRight from '~icons/flowbite/arrow-right-outline';
	import ArrowsRepeat from '~icons/flowbite/arrows-repeat-outline';
	import ImageOutline from '~icons/flowbite/image-outline';
	import InfoCircle from '~icons/flowbite/info-circle-outline';
	import TrashBin from '~icons/flowbite/trash-bin-outline';
	import tooltip from '$lib/attachments/tooltip';
	import CascadingMenu from '$lib/components/CascadingMenu.svelte';
	import ViewToggle from '$lib/components/ViewToggle.svelte';
	import {
		type CardData,
		hasDataFor,
		shownData,
		shownView,
		yearsOf
	} from '$lib/indicatorDashboardCard';
	import { heightIcons, widthIcons } from '$lib/indicatorDashboardIcons';
	import {
		indicatorDashboardData,
		type IndicatorDashboardItem,
		indicatorDashboardHeights,
		indicatorDashboardViews,
		indicatorDashboardWidths
	} from '$lib/models';

	interface Props {
		card: CardData;
		count: number;
		item: IndicatorDashboardItem;
		onchange: (patch: Partial<IndicatorDashboardItem>, event: Event) => void;
		onmove: (offset: -1 | 1, event: Event) => void;
		onremove: (event: Event) => void;
		onreplace: () => void;
		// Of the card among the cards, starting at 0
		position: number;
	}

	let { card, count, item, onchange, onmove, onremove, onreplace, position }: Props = $props();

	const years = $derived(yearsOf(card).length);

	// Options without data stay visible, disabled, and the info button of their group names why.
	const dataOptions = $derived(
		indicatorDashboardData.options.map((value) => ({
			disabled: years === 0 || !hasDataFor(value, card),
			label: $_(`indicator_dashboard.data.${value}`),
			value
		}))
	);

	const viewOptions = $derived(
		indicatorDashboardViews.options.map((value) => ({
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

	// A pictogram beside the stat needs a card of 3 columns at least.
	const illustrationReason = $derived(
		item.width === indicatorDashboardWidths.enum['2/6']
			? $_('indicator_dashboard.disabled_option', {
					values: {
						option: $_('indicator_dashboard.show_illustration'),
						reason: $_('indicator_dashboard.reason.illustration_width')
					}
				})
			: undefined
	);
</script>

<CascadingMenu strategy="fixed" title={$_('container_settings_dropdown.title')}>
	<!-- A binary indicator shows yes or no only, so there is neither data nor view to choose. -->
	{#if !card.binary}
		<ViewToggle
			disabledReason={reasonFor(dataOptions, (value) =>
				value === indicatorDashboardData.enum.target
					? $_('indicator_dashboard.reason.no_objective')
					: $_('indicator_dashboard.reason.no_effects')
			)}
			label={$_('indicator_dashboard.data')}
			name="{item.indicator}-data"
			onchange={(data, event) => onchange({ data }, event)}
			options={dataOptions}
			value={shownData(item.data, card)}
			width="content"
		/>
		<ViewToggle
			disabledReason={reasonFor(viewOptions, () => $_('indicator_dashboard.reason.single_year'))}
			label={$_('indicator_dashboard.view')}
			name="{item.indicator}-view"
			onchange={(view, event) => onchange({ view }, event)}
			options={viewOptions}
			value={shownView(item.view, card)}
		/>
	{/if}
	<ViewToggle
		label={$_('indicator_dashboard.height')}
		name="{item.indicator}-height"
		onchange={(height, event) => onchange({ height }, event)}
		options={indicatorDashboardHeights.options.map((value) => ({
			icon: heightIcons[value],
			label: $_(`indicator_dashboard.height.${value}`),
			value
		}))}
		value={item.height}
	/>
	<ViewToggle
		label={$_('indicator_dashboard.width')}
		name="{item.indicator}-width"
		onchange={(width, event) => onchange({ width }, event)}
		options={indicatorDashboardWidths.options.map((value) => ({
			icon: widthIcons[value],
			label: $_(`indicator_dashboard.width.${value}`),
			value
		}))}
		value={item.width}
	/>

	<div class="cascading-menu-divider" role="presentation"></div>

	{#if shownView(item.view, card) === indicatorDashboardViews.enum.stat}
		<!-- The info button inside the label stays out of the name of the switch. -->
		<label class="button cascading-menu-item">
			<ImageOutline />
			<span class="illustration-label" id="{id}-illustration">
				{$_('indicator_dashboard.show_illustration')}
			</span>
			{#if illustrationReason}
				<button
					class="action-button action-button--padding-tight illustration-info"
					type="button"
					{@attach tooltip(illustrationReason)}
				>
					<InfoCircle />
				</button>
				<span class="is-visually-hidden" id="{id}-illustration-reason">{illustrationReason}</span>
			{/if}
			<input
				aria-describedby={illustrationReason ? `${id}-illustration-reason` : undefined}
				aria-labelledby="{id}-illustration"
				checked={item.showIllustration}
				class="toggle"
				disabled={illustrationReason !== undefined}
				onchange={(event) => onchange({ showIllustration: event.currentTarget.checked }, event)}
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

	<button class="cascading-menu-item" onclick={onreplace} type="button">
		<ArrowsRepeat />
		<strong>{$_('indicator_dashboard.replace')}</strong>
	</button>
	<!-- The card goes away with its menu. -->
	<button class="cascading-menu-item" onclick={onremove} type="button">
		<TrashBin />
		<strong>{$_('remove')}</strong>
	</button>
</CascadingMenu>

<style>
	/* The info button follows the label, the switch stays at the end. */
	.illustration-label:has(+ .illustration-info) {
		flex: 0 1 auto;
	}

	.illustration-info {
		color: var(--color-icon-subtle);
		margin-right: auto;
	}
</style>
