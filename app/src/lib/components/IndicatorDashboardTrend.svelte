<script lang="ts">
	import { _ } from 'svelte-i18n';
	import ArrowRight from '~icons/flowbite/arrow-right-outline';
	import tooltip from '$lib/attachments/tooltip';
	import type { Trend } from '$lib/indicatorDashboardCard';

	interface Props {
		// 16 px beside numbers smaller than 30 px, 24 px beside larger ones
		size: 'sm' | 'md';
		trend: Trend;
		year: number;
	}

	let { size, trend, year }: Props = $props();

	// Says only which way the value went, without judging it.
	const text = $derived(
		[
			$_(`indicator_dashboard.trend.${trend.direction}`),
			...(trend.comparedTo === year - 1
				? []
				: [
						$_('indicator_dashboard.trend.compared_to', {
							values: { year: String(trend.comparedTo) }
						})
					])
		].join(', ')
	);
</script>

<span
	class={['trend', `trend--${size}`, `trend--${trend.direction}`]}
	role="img"
	aria-label={text}
	{@attach tooltip(text)}
>
	<ArrowRight aria-hidden="true" />
</span>

<style>
	.trend {
		color: var(--color-icon-subtle);
		display: inline-flex;
		flex-shrink: 0;
	}

	.trend--sm {
		height: 1rem;
		width: 1rem;
	}

	.trend--md {
		height: 1.5rem;
		width: 1.5rem;
	}

	.trend > :global(svg) {
		height: 100%;
		width: 100%;
	}

	.trend--up > :global(svg) {
		transform: rotate(-45deg);
	}

	.trend--down > :global(svg) {
		transform: rotate(45deg);
	}
</style>
