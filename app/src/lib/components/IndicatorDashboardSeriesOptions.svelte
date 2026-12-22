<script module lang="ts">
	import type { Attachment } from 'svelte/attachments';

	// The series show in a menu of their own, which replaces the menu while it is open. Back in the
	// menu, the focus goes to the item that opened them; a menu closed meanwhile leaves the focus
	// alone when it opens again.
	export function createFocusReturn() {
		let pending = false;
		const away: Attachment<HTMLElement> = (node) => {
			pending = true;
			const panel = node.closest('.dropdown-panel');
			return () => {
				queueMicrotask(() => {
					if (!panel?.isConnected) {
						pending = false;
					}
				});
			};
		};
		const back: Attachment<HTMLElement> = (node) => {
			if (pending) {
				node.focus();
				pending = false;
			}
		};
		return { away, back };
	}
</script>

<script lang="ts">
	import { _ } from 'svelte-i18n';
	import tooltip from '$lib/attachments/tooltip';
	import {
		type CardData,
		hasSeries,
		isLastSeries,
		shownSeries,
		yearsOf
	} from '$lib/indicatorDashboardCard';
	import { indicatorDashboardSeries, type IndicatorDashboardSeries } from '$lib/models';

	interface Props {
		card: CardData;
		// From createFocusReturn, whose other half goes to the item that opens the series
		focusReturn: Pick<ReturnType<typeof createFocusReturn>, 'away'>;
		onchange: (series: IndicatorDashboardSeries[], event: Event) => void;
		series: IndicatorDashboardSeries[];
	}

	let { card, focusReturn, onchange, series }: Props = $props();

	const years = $derived(yearsOf(card).length);

	const shown = $derived(shownSeries(series, card));

	// Series without data stay visible, disabled, and say why instead of what they show. The last
	// series shown stays on, so that the card always shows something. Effects in the years of
	// actual values only show together with these.
	const options = $derived(
		indicatorDashboardSeries.options.map((value) => {
			const available = years > 0 && hasSeries(value, card, [...shown, value]);
			const checked = available && shown.includes(value);
			const locked = checked && isLastSeries(value, shown, card);
			return {
				checked,
				description: available
					? $_(`indicator_dashboard.series_description.${value}`)
					: reasonFor(value),
				disabled: !available || locked,
				label: $_(`indicator_dashboard.series.${value}`),
				locked,
				value
			};
		})
	);

	function reasonFor(value: IndicatorDashboardSeries) {
		if (years === 0) {
			return $_('indicator.no_data');
		}
		switch (value) {
			case indicatorDashboardSeries.enum.actual:
				return $_('indicator_dashboard.reason.no_actual');
			case indicatorDashboardSeries.enum.objective:
				return $_('indicator_dashboard.reason.no_objective');
			case indicatorDashboardSeries.enum.effects:
				return card.effects.length > 0
					? $_('indicator_dashboard.reason.effects_with_actual')
					: $_('indicator_dashboard.reason.no_effects');
		}
	}

	function toggle(value: IndicatorDashboardSeries, on: boolean, event: Event) {
		onchange(on ? [...shown, value] : shown.filter((s) => s !== value), event);
	}

	// The focus goes to the first switch that can be used, or else to the group, so that it stays
	// in the menu.
	const focusFirst: Attachment<HTMLElement> = (node) => {
		(node.querySelector<HTMLInputElement>('input:enabled') ?? node).focus();
	};

	const id = $props.id();
</script>

<div
	aria-label={$_('indicator_dashboard.series')}
	class="series-options"
	role="group"
	tabindex="-1"
	{@attach focusFirst}
	{@attach focusReturn.away}
>
	{#each options as option (option.value)}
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
				onchange={(event) => toggle(option.value, event.currentTarget.checked, event)}
				type="checkbox"
			/>
		</label>
	{/each}
</div>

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
</style>
