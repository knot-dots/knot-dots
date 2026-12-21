<script lang="ts">
	import { _, number } from 'svelte-i18n';
	import { textWidthIn } from '$lib/indicatorChart';
	import { type EffectStatus, numberFormat, type YearValue } from '$lib/indicatorDashboardCard';

	interface Props {
		// The scale the bar shares with the other years of its kind, from barScales
		scale: number;
		// A narrow bullet bar, or a tall one with the values in its segments and a labelled mark
		type: 'bullet' | 'tall';
		value: Exclude<YearValue, { kind: 'objective' }>;
	}

	let { scale: shared, type, value }: Props = $props();

	const colors: Record<EffectStatus | 'actual', string> = {
		actual: 'var(--indicator-color-own-base)',
		'status.done': 'var(--indicator-color-done)',
		'status.in_implementation': 'var(--indicator-color-in-implementation)',
		'status.in_planning': 'var(--indicator-color-in-planning)',
		'status.idea': 'var(--indicator-color-idea)'
	};

	const scale = $derived(shared || 1);

	// Falling values show as amounts.
	const segments = $derived(
		(value.kind === 'actual'
			? [{ color: colors.actual, value: value.value }]
			: value.segments.map((segment) => ({ color: colors[segment.status], value: segment.value }))
		).map((segment) => ({ ...segment, share: Math.abs(segment.value) / scale }))
	);

	const objectiveShare = $derived(
		value.objective === undefined ? undefined : Math.abs(value.objective) / scale
	);

	let track = $state<HTMLElement>();

	let width = $state(0);

	// A value shows in its segment only when it fits with 6 px on both sides.
	const textWidth = $derived(track && width > 0 ? textWidthIn(track) : undefined);

	function fits(text: string, share: number) {
		return textWidth !== undefined && textWidth(text) + 12 <= share * width;
	}

	const format = (n: number) => $number(n, numberFormat(n));
</script>

<div aria-hidden="true" class={['year-value-bar', `year-value-bar--${type}`]}>
	{#if type === 'tall' && value.objective !== undefined && objectiveShare !== undefined}
		<span
			class={['objective-label', objectiveShare < 0.5 && 'objective-label--start']}
			style:--share={objectiveShare}
		>
			{$_('indicator_dashboard.objective', { values: { value: format(value.objective) } })}
		</span>
	{/if}
	<div bind:clientWidth={width} bind:this={track} class="track">
		{#each segments as segment, i (i)}
			<span class="segment" style:background-color={segment.color} style:--share={segment.share}>
				{#if type === 'tall' && fits(format(segment.value), segment.share)}
					{format(segment.value)}
				{/if}
			</span>
		{/each}
		<span class="rest"></span>
	</div>
	{#if objectiveShare !== undefined}
		<span class="objective-mark" style:--share={objectiveShare}></span>
	{/if}
</div>

<style>
	.year-value-bar {
		position: relative;
	}

	.year-value-bar--bullet {
		height: 1rem;
	}

	.year-value-bar--tall {
		height: 3.25rem;
	}

	/* Segments and the rest keep 2 px apart. */
	.track {
		border-radius: 4px;
		display: flex;
		gap: 2px;
		left: 0;
		overflow: hidden;
		position: absolute;
		right: 0;
	}

	.year-value-bar--bullet .track {
		height: 10px;
		top: 3px;
	}

	.year-value-bar--tall .track {
		height: 1.75rem;
		top: 1.3125rem;
	}

	/* The indent keeps the value 6 px from the start without widening a narrow segment. */
	.segment {
		color: var(--color-text-strong);
		flex-shrink: 0;
		font-size: 0.875rem;
		font-weight: 500;
		line-height: 1.75rem;
		overflow: hidden;
		text-indent: 6px;
		white-space: nowrap;
		width: calc(var(--share) * 100%);
	}

	.rest {
		background-color: var(--color-border-default);
		flex: 1;
	}

	.objective-mark {
		background-color: var(--indicator-color-objective);
		left: calc(var(--share) * 100%);
		position: absolute;
		width: 2px;
	}

	.year-value-bar--bullet .objective-mark {
		height: 16px;
		top: 0;
	}

	.year-value-bar--tall .objective-mark {
		height: 2.375rem;
		top: 0.875rem;
	}

	/* The label ends at the mark, or starts there when the mark is in the first half. */
	.objective-label {
		color: var(--color-text-subtle);
		font-size: 0.75rem;
		line-height: 1.5;
		position: absolute;
		right: calc((1 - var(--share)) * 100% - 2px);
		top: 0;
		white-space: nowrap;
	}

	.objective-label--start {
		left: calc(var(--share) * 100%);
		right: auto;
	}
</style>
