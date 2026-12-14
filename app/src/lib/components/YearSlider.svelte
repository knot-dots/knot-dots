<script lang="ts">
	interface Props {
		disabled?: boolean;
		label: string;
		value: number;
		// The years to choose from, in order. The slider steps from one to the next, so that years
		// without data in between are skipped.
		years: number[];
	}

	let { disabled = false, label, value = $bindable(), years }: Props = $props();

	const id = $props.id();

	const index = $derived(Math.max(0, years.indexOf(value)));

	const progress = $derived(years.length > 1 ? index / (years.length - 1) : 0);
</script>

<div class={['year-slider', disabled && 'is-disabled']}>
	<label for={id}>{label}</label>
	<input
		aria-valuetext={String(value)}
		{disabled}
		{id}
		max={years.length - 1}
		min="0"
		oninput={(event) => (value = years[event.currentTarget.valueAsNumber])}
		step="1"
		style:--progress={progress}
		type="range"
		value={index}
	/>
	<!-- The input names the year to screen readers. -->
	<span aria-hidden="true" class="year">{value}</span>
</div>

<style>
	/* Range inputs have no standard pseudo-elements for their parts, so the track and the thumb
	   are styled for each engine. */
	.year-slider {
		--rail: var(--color-border-default);
		--range: var(--color-accent-on-default);
		--thumb-border: var(--color-accent-on-default);

		align-items: center;
		display: flex;
		gap: 0.75rem;
		height: 2.25rem;
	}

	.year-slider.is-disabled {
		--range: var(--color-background-accent-disabled);
		--thumb-border: var(--color-text-disabled);
	}

	label {
		color: var(--color-text-default);
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.year {
		color: var(--color-text-strong);
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		line-height: 1.5;
	}

	.is-disabled :is(label, .year) {
		color: var(--color-text-disabled);
	}

	input {
		appearance: none;
		background: transparent;
		cursor: pointer;
		flex: 1;
		height: 2.25rem;
		margin: 0;
		min-width: 0;
		padding: 0;
	}

	input:disabled {
		cursor: default;
	}

	input:focus-visible {
		outline: none;
	}

	/* The range reaches the center of the thumb, which moves within the track by its width. */
	input::-webkit-slider-runnable-track {
		background: linear-gradient(
			to right,
			var(--range) calc(12px + (100% - 24px) * var(--progress)),
			var(--rail) 0
		);
		border-radius: 4px;
		height: 4px;
	}

	input::-moz-range-track {
		background: var(--rail);
		border-radius: 4px;
		height: 4px;
	}

	input::-moz-range-progress {
		background: var(--range);
		border-radius: 4px;
		height: 4px;
	}

	input::-webkit-slider-thumb {
		appearance: none;
		background: white;
		border: 2px solid var(--thumb-border);
		border-radius: 50%;
		box-sizing: border-box;
		height: 24px;
		margin-top: -10px;
		width: 24px;
	}

	input::-moz-range-thumb {
		background: white;
		border: 2px solid var(--thumb-border);
		border-radius: 50%;
		box-sizing: border-box;
		height: 24px;
		width: 24px;
	}

	input:focus-visible::-webkit-slider-thumb {
		box-shadow: 0 0 0 4px var(--focus-color);
	}

	input:focus-visible::-moz-range-thumb {
		box-shadow: 0 0 0 4px var(--focus-color);
	}
</style>
