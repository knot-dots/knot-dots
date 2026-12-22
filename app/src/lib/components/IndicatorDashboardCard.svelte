<script lang="ts">
	import { type Snippet } from 'svelte';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import IndicatorDashboardChart from '$lib/components/IndicatorDashboardChart.svelte';
	import IndicatorDashboardStat from '$lib/components/IndicatorDashboardStat.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import TargetCheck from '$lib/components/TargetCheck.svelte';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { getReviewContext } from '$lib/contexts/review.svelte';
	import { indicatorActualDataContainers } from '$lib/indicatorActualData';
	import {
		type CardData,
		chartData,
		comparesWith,
		comparisonLines,
		type NumberSize
	} from '$lib/indicatorDashboardCard';
	import { rowsByHeight } from '$lib/indicatorDashboardLayout';
	import { sceneSizeOf } from '$lib/indicatorScenes';
	import {
		type ActualDataPayload,
		type AnyPayload,
		type BinaryIndicatorPayload,
		type Container,
		type IndicatorDashboardItem,
		type IndicatorDashboardSeries,
		indicatorDashboardViews,
		type IndicatorPayload,
		isBinaryIndicatorContainer
	} from '$lib/models';
	import { overlayURL } from '$lib/overlays';
	import { reviewIndicator } from '$lib/reviewStatus';
	import { compareState } from '$lib/stores';
	import { reviewStatusAuraColor } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	const overlayLoader = getOverlayLoaderContext();

	interface Props {
		// What the card shows, computed once for the indicator
		card: CardData;
		// Actual data of the municipalities chosen for comparison
		comparisonContainers?: Container<ActualDataPayload>[];
		container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>;
		height: IndicatorDashboardItem['height'];
		pictureStyle?: IndicatorDashboardItem['pictureStyle'];
		relatedContainers: Container<AnyPayload>[];
		series: IndicatorDashboardSeries[];
		// Beside the title row, outside of the area that opens the indicator. It learns whether
		// the card is wide enough for the icon beside a stat.
		settings?: Snippet<[boolean]>;
		showIcon: boolean;
		// The size of the number of a stat
		size: NumberSize;
		view: IndicatorDashboardItem['view'];
	}

	let {
		card,
		comparisonContainers,
		container,
		height,
		pictureStyle,
		relatedContainers,
		series,
		settings,
		showIcon,
		size,
		view
	}: Props = $props();

	// Shows only while the card is wide enough for the icon beside a stat, so that the menu and
	// the card decide alike.
	let iconProbeWidth = $state(0);

	const chart = $derived(chartData(series, card));

	// A small card has no room for a picture and shows the value only.
	const scene = $derived(
		view === indicatorDashboardViews.enum.picture && sceneSizeOf(height) ? card.scene : undefined
	);

	const ownActualData = $derived(
		indicatorActualDataContainers(container.guid, relatedContainers)[0]
	);

	const comparison = $derived(
		view === 'chart' && comparesWith(card, height, series) && comparisonContainers
			? comparisonLines(
					container.guid,
					comparisonContainers,
					$compareState.selectedMunicipalities,
					$compareState.colorAssignments,
					ownActualData && (ownActualData.organizational_unit ?? ownActualData.organization)
				)
			: []
	);

	const overlayContext = hasOverlayContext();

	const review = getReviewContext();

	const reviewStatus = $derived(
		reviewIndicator(
			container,
			relatedContainers,
			review.objectivesByIndicator.get(container.guid) ?? []
		)?.status
	);

	const auraColor = $derived(reviewStatus && reviewStatusAuraColor(reviewStatus));

	const source = $derived(ownActualData?.payload.source);

	let link = $state<HTMLAnchorElement>();

	// Only the title row opens the indicator, all of it rather than just the title. The body stays
	// free for interacting with the chart.
	function openFromTitleRow(event: MouseEvent) {
		if (!link || link.contains(event.target as Node) || window.getSelection()?.toString()) {
			return;
		}
		link.click();
	}

	function updateOverlayHistory() {
		if (!overlayContext) {
			overlayLoader.history = [];
		}
	}
</script>

<article
	class={[
		'card',
		`card--rows-${rowsByHeight[height]}`,
		scene && 'card--picture',
		overlayLoader.target?.route.id === '/[guid=uuid]/[contentGuid=uuid]' &&
			overlayLoader.target.guid === container.guid &&
			'is-active'
	]}
	style:--aura-color={auraColor}
>
	<div class="top">
		<!-- The link takes the keyboard; the rest of the row only widens the target for pointers. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<header class="title-row" onclick={openFromTitleRow}>
			<h3>
				{#if container.payload.icon}
					<img
						alt=""
						class="title-icon"
						draggable="false"
						src={transformFileURL(container.payload.icon)}
					/>
				{/if}
				<a
					bind:this={link}
					class="title"
					draggable="false"
					href={overlayURL(page.data, container.guid)}
					onclick={updateOverlayHistory}
					title={container.payload.title}
				>
					{container.payload.title}
				</a>
				{#if reviewStatus}
					<TargetCheck status={reviewStatus} />
				{/if}
			</h3>
			{#if height === '4/4' && !scene}
				<div class="description">
					<Summary {container} />
				</div>
			{/if}
		</header>

		{#if settings}
			<div class="settings">
				{@render settings(iconProbeWidth > 0)}
			</div>
			<span aria-hidden="true" bind:clientWidth={iconProbeWidth} class="icon-probe"></span>
		{/if}
	</div>

	<div class="card-content">
		<div class="card-main">
			<div class="body">
				{#if view !== 'chart' || isBinaryIndicatorContainer(container)}
					<IndicatorDashboardStat
						{card}
						{container}
						{height}
						{pictureStyle}
						{scene}
						{series}
						{size}
					/>
				{:else}
					<IndicatorDashboardChart {chart} {comparison} {container} {height} />
				{/if}
			</div>

			{#if height !== '1/4' && source}
				<footer>{$_('indicator.source')}: {source}</footer>
			{/if}
		</div>

		{#if view === 'stat' && height !== '1/4' && showIcon && container.payload.icon}
			<div class="stat-icon">
				<img alt="" draggable="false" src={transformFileURL(container.payload.icon)} />
			</div>
		{/if}
	</div>
</article>

<style>
	.card {
		background: radial-gradient(
				circle at calc(100% - 20px) 20px,
				var(--aura-color, transparent) 30px,
				transparent 170px
			)
			var(--color-surface-accent-default);
		border: 1px solid var(--color-border-accent-subtle);
		border-radius: var(--card-border-radius);
		box-shadow: var(--shadow-sm);
		container: card / inline-size;
		display: flex;
		flex-direction: column;
		height: 100%;
		isolation: isolate;
		overflow: hidden;
		padding: 0.5rem;
		position: relative;
	}

	/* An open menu lies above the cards that follow. */
	.card:has(.settings :global([aria-expanded='true'])) {
		z-index: 1;
	}

	.top {
		align-items: flex-start;
		display: flex;
	}

	.card--rows-1 .top {
		align-items: center;
	}

	/* A large stat keeps room below title and description for two lines of each, so the values of
	   cards side by side line up: the padding of 1 rem, two lines of title of 1.5 rem, the gap of
	   0.5 rem and two lines of description of 1.125 rem. */
	.card--rows-4:not(.card--picture):has(:global(.stat)) .top {
		min-height: 6.75rem;
	}

	.top > .title-row {
		flex: 1;
		min-width: 0;
	}

	/* The menu button is 28 px, centered on the title line of 24 px with 8 px padding. */
	.settings {
		flex-shrink: 0;
		padding-top: 6px;
	}

	.card--rows-1 .settings {
		padding-top: 0;
	}

	/* The title takes the whole row. The menu button only shows while the title row is hovered or
	   focused, or its menu is open, and then takes room from the title. */
	@media (hover: hover) {
		.top:not(:hover, :focus-within) > .settings:not(:has(:global([aria-expanded='true']))) {
			display: none;
		}
	}

	.settings :global(.dropdown-button) {
		--dropdown-button-border-radius: 4px;
		--dropdown-button-expanded-background: var(--color-background-accent-expanded);
		--dropdown-button-padding: 0.25rem;
	}

	/* The indicator is open in the overlay, as in Card. */
	.card.is-active {
		background-color: var(--color-primary-050);
		border-color: var(--color-primary-700);
	}

	/* Overrides the headers of .details-section, which the dashboard is part of. */
	.title-row {
		align-items: stretch;
		border-radius: 0.5rem;
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0;
		padding: 0.5rem;
	}

	/* A small card keeps its title at the top and its stat at the bottom, 16 px from the edges. */
	.card--rows-1 .body {
		justify-content: flex-end;
		padding-bottom: 0.5rem;
	}

	.title-row:has(.title:focus-visible) {
		outline: 2px solid var(--focus-color);
		outline-offset: -2px;
	}

	h3 {
		align-items: center;
		display: flex;
		font-size: 1rem;
		font-weight: 500;
		gap: 0.75rem;
		line-height: 1.5;
		margin: 0;
	}

	.card--rows-1 h3 {
		font-size: 0.875rem;
		font-weight: 400;
	}

	.title-icon {
		flex-shrink: 0;
		height: 1.5rem;
		width: 1.5rem;
	}

	.title {
		color: var(--color-text-strong);
		display: -webkit-box;
		flex: 1;
		line-clamp: 2;
		min-width: 0;
		overflow: hidden;
		text-decoration: none;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	/* Medium cards have room for a chart only below a title on one line. */
	.card--rows-2 .title,
	.card--rows-1 .title {
		line-clamp: 1;
		-webkit-line-clamp: 1;
	}

	.card--rows-1 .title {
		color: var(--color-text-default);
	}

	.title:focus-visible {
		outline: none;
	}

	.description {
		color: var(--color-text-default);
		font-size: 0.75rem;
		line-height: 1.5;
	}

	.description :global(p) {
		display: -webkit-box;
		line-clamp: 2;
		margin: 0;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	/* A stat on a card of 32 rem and more shows the icon of its indicator in a square beside
	   it, as high as the content at most, while the content keeps 280 px. On a dashboard of
	   1076 px, a card of three columns has 32 rem inside its border and padding. */
	.card-content {
		container-type: size;
		display: flex;
		flex: 1;
		gap: 1rem;
		min-height: 0;
	}

	.card-main {
		container-type: inline-size;
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		min-width: 0;
	}

	.stat-icon {
		display: none;
	}

	.icon-probe {
		display: none;
		height: 0;
		position: absolute;
		width: 1px;
	}

	@container card (min-width: 32rem) {
		.icon-probe {
			display: block;
		}

		.card-main:has(+ .stat-icon) {
			min-width: 280px;
		}

		.stat-icon {
			align-self: flex-end;
			aspect-ratio: 1;
			display: flex;
			flex: 1 1 0;
			max-width: 100cqh;
			padding: 0.5rem;
		}
	}

	.stat-icon img {
		height: 100%;
		object-fit: contain;
		width: 100%;
	}

	.body {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		padding-inline: 0.5rem;
	}

	footer {
		color: var(--color-text-muted);
		font-size: 0.75rem;
		font-weight: 500;
		line-height: 1.5;
		overflow: hidden;
		padding: 0.5rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (hover: hover) {
		.title-row:hover {
			background-color: var(--color-background-accent-hover);
		}
	}
</style>
