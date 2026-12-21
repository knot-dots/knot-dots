<script lang="ts">
	import { _, number } from 'svelte-i18n';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import IndicatorDashboardTrend from '$lib/components/IndicatorDashboardTrend.svelte';
	import YearValueBar from '$lib/components/YearValueBar.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { type CardData, hasBar, numberFormat } from '$lib/indicatorDashboardCard';
	import type { ListValue } from '$lib/indicatorDashboardList';
	import {
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorPayload,
		isIndicatorContainer,
		payloadTypes
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { payloadTypeIcons } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	interface Props {
		card: CardData;
		indicator: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
		// What the indicator shows in the year
		shows: ListValue;
		// The title of a row, which may leave out the beginning all titles of its list share
		title: string;
		// A row of the list, or its lead indicator in a head of two columns or of three
		type: 'lead' | 'lead-large' | 'row';
		year: number | undefined;
	}

	let { card, indicator, shows, title, type, year }: Props = $props();

	const { scale, trend, value } = $derived(shows);

	const overlayLoader = getOverlayLoaderContext();

	const overlayContext = hasOverlayContext();

	const unit = $derived(isIndicatorContainer(indicator) ? $_(indicator.payload.unit) : '');

	const format = (n: number) => $number(n, numberFormat(n));

	const caption = $derived.by(() => {
		if (!value) {
			return $_('indicator_dashboard.no_value', { values: { year: String(year) } });
		}
		const label = $_(`indicator_dashboard.${value.kind}_value`, {
			values: { year: String(year) }
		});
		return value.kind === 'objective' || value.objective === undefined
			? label
			: $_('indicator_dashboard.caption', {
					values: {
						label,
						objective: $_('indicator_dashboard.objective', {
							values: { value: `${format(value.objective)} ${unit}`.trim() }
						})
					}
				});
	});

	function updateOverlayHistory() {
		if (!overlayContext) {
			overlayLoader.history = [];
		}
	}

	const TypeIcon = $derived(payloadTypeIcons.get(payloadTypes.enum.indicator));
</script>

{#snippet figure()}
	{#if card.binary}
		<span class="figure">
			<span class="number">
				{card.booleanValue === undefined ? '–' : card.booleanValue ? $_('yes') : $_('no')}
			</span>
		</span>
	{:else if value && year !== undefined}
		<span class="figure">
			{#if trend}
				<IndicatorDashboardTrend size={type === 'row' ? 'sm' : 'md'} {trend} {year} />
			{:else if value.kind === 'objective' && type === 'row'}
				<span class="objective-label">{$_('indicator_dashboard.series.objective')}</span>
			{/if}
			<span class="number">{format(value.value)}</span>
		</span>
		{#if unit}
			<span class="unit">{unit}</span>
		{/if}
	{:else}
		<span class="figure"><span class="number">–</span></span>
	{/if}
{/snippet}

{#if type === 'row'}
	<a
		class="row"
		draggable="false"
		href={overlayURL(page.data, indicator.guid)}
		onclick={updateOverlayHistory}
	>
		{#if indicator.payload.icon}
			<img
				alt=""
				class="row-icon"
				draggable="false"
				src={transformFileURL(indicator.payload.icon)}
			/>
		{:else}
			<span class="row-icon row-icon--type"><TypeIcon aria-hidden="true" /></span>
		{/if}
		<span class="row-text">
			<span class="row-title" {@attach tooltip(indicator.payload.title)}>{title}</span>
			<span class="value">
				{@render figure()}
				{#if value && hasBar(value)}
					<span class="row-bar">
						<YearValueBar {scale} type="bullet" {value} />
					</span>
				{/if}
			</span>
		</span>
	</a>
{:else}
	<a
		class={['lead', `lead--${type}`]}
		draggable="false"
		href={overlayURL(page.data, indicator.guid)}
		onclick={updateOverlayHistory}
	>
		<span class="lead-title" {@attach tooltip(indicator.payload.title)}>
			{indicator.payload.title}
		</span>
		<span class="value">{@render figure()}</span>
		{#if !card.binary}
			<span class="caption">{caption}</span>
		{/if}
		{#if value && hasBar(value)}
			<YearValueBar {scale} type="bullet" {value} />
		{/if}
	</a>
{/if}

<style>
	.lead {
		border-radius: 0.5rem;
		color: inherit;
		display: flex;
		flex-direction: column;
		padding: 0.5rem 1rem 1rem;
		text-decoration: none;
	}

	.lead-title {
		color: var(--color-text-default);
		display: -webkit-box;
		font-size: 0.875rem;
		line-clamp: 2;
		line-height: 1.5;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.lead .value {
		gap: 0.5rem;
	}

	.lead--lead .number {
		font-size: 1.875rem;
		line-height: 1.25;
	}

	.lead--lead .unit {
		font-size: 1.125rem;
		line-height: 1;
	}

	.lead--lead-large .number {
		font-size: 4.5rem;
		line-height: 1;
	}

	.lead--lead-large .unit {
		font-size: 1.5rem;
		line-height: 1;
	}

	/* The arrow is centered on the medium number and at the top of the digits of the large one. */
	.lead--lead-large .figure {
		align-items: flex-start;
	}

	.lead--lead-large .figure > :global(.trend) {
		margin-top: 0.5rem;
	}

	.caption {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.5;
		overflow: hidden;
		padding-block: 0.25rem 0.375rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Rows keep their content at the top when they grow with the grid. */
	.row {
		align-items: flex-start;
		border-bottom: 1px solid var(--color-border-system-muted);
		border-radius: 0.5rem;
		color: inherit;
		display: flex;
		gap: 0.75rem;
		height: var(--list-row-height, 3.8125rem);
		padding: 0.25rem 0.5rem;
		text-decoration: none;
	}

	/* Centered on the two lines of title and value */
	.row-icon {
		flex-shrink: 0;
		height: 2.25rem;
		margin-top: 0.25rem;
		object-fit: contain;
		width: 2.25rem;
	}

	.row-icon--type {
		align-items: center;
		color: var(--color-icon-subtle);
		display: flex;
		justify-content: center;
	}

	.row-icon--type > :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
	}

	.row-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.row-title {
		color: var(--color-text-default);
		font-size: 0.875rem;
		line-height: 1.5;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.value {
		align-items: baseline;
		display: flex;
		gap: 0.25rem;
		min-width: 0;
		white-space: nowrap;
	}

	/* The number gives the baseline, so that the unit beside it stands on the same line. */
	.figure {
		align-items: center;
		display: flex;
		flex-shrink: 0;
		gap: 0.375rem;
	}

	.figure > .number {
		align-self: baseline;
	}

	.lead .figure {
		gap: 0.5rem;
	}

	.number {
		color: var(--color-text-strong);
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.5;
	}

	.unit {
		color: var(--color-text-subtle);
		flex: 1;
		font-size: 0.75rem;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.objective-label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.row-bar {
		align-self: center;
		flex-shrink: 0;
		margin-left: auto;
		width: 6rem;
	}

	.lead:focus-visible,
	.row:focus-visible {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	@media (hover: hover) {
		.lead:hover,
		.row:hover {
			background-color: var(--color-background-accent-hover);
		}
	}
</style>
