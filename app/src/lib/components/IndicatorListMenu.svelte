<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ChartMixed from '~icons/flowbite/chart-mixed-outline';
	import ChevronRight from '~icons/flowbite/chevron-right-outline';
	import Star from '~icons/flowbite/star-outline';
	import CascadingMenu from '$lib/components/CascadingMenu.svelte';
	import IndicatorDashboardSeriesOptions, {
		createFocusReturn
	} from '$lib/components/IndicatorDashboardSeriesOptions.svelte';
	import { type CardData, shownSeries } from '$lib/indicatorDashboardCard';
	import type { IndicatorListPayload } from '$lib/models';

	type Settings = Pick<IndicatorListPayload, 'series' | 'showLead'>;

	interface Props {
		// The data of all indicators of the list together
		card: CardData;
		onchange: (patch: Partial<Settings>, event: Event) => void;
		settings: Settings;
	}

	let { card, onchange, settings }: Props = $props();

	const shown = $derived(shownSeries(settings.series, card));

	const focusReturn = createFocusReturn();

	const id = $props.id();
</script>

<!-- What the list shows of its indicators; the view is up to each viewer. -->
<CascadingMenu strategy="fixed" title={$_('container_settings_dropdown.title')}>
	{#snippet children(subMenu: string, openSubMenu: (title: string) => void)}
		{#if subMenu === ''}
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
				<div class="cascading-menu-divider" role="presentation"></div>
			{/if}
			<label class="button cascading-menu-item">
				<Star />
				<span id="{id}-show-lead">{$_('indicator_dashboard.show_lead')}</span>
				<input
					aria-labelledby="{id}-show-lead"
					checked={settings.showLead}
					class="toggle"
					onchange={(event) => onchange({ showLead: event.currentTarget.checked }, event)}
					type="checkbox"
				/>
			</label>
		{:else}
			<IndicatorDashboardSeriesOptions
				{card}
				{focusReturn}
				onchange={(series, event) => onchange({ series }, event)}
				series={settings.series}
			/>
		{/if}
	{/snippet}
</CascadingMenu>
