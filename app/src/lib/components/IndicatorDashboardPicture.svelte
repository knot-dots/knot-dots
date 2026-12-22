<script lang="ts">
	import { type IndicatorScene, sceneDefinition, sceneState } from '$lib/indicatorScenes';

	interface Props {
		scene: IndicatorScene;
		value: number;
	}

	let { scene, value }: Props = $props();

	// Milliseconds between two units that change, and that each of them takes
	const stagger = 25;
	const duration = 350;

	// Below this height in pixels, the pieces around the scene would be too small to recognize.
	const compactBelow = 170;

	const id = $props.id();

	let height = $state(0);

	const name = $derived(scene.name);

	const definition = $derived(sceneDefinition(name));

	// The file is part of the application. Its IDs must not repeat when a page shows it twice.
	const drawing = $derived(
		definition.load().then(({ default: svg }) => svg.replaceAll('SCENE', `scene-${id}`))
	);

	const compact = $derived(height > 0 && height < compactBelow);

	const { level, units } = $derived(sceneState(scene, value));

	// The units change one after the other, the last ones first when the value falls.
	function showUnits(node: HTMLElement) {
		const changed = [...node.querySelectorAll<SVGElement>('[data-unit]')].filter(
			(unit) => unit.classList.contains('is-on') !== Number(unit.dataset.unit) < units
		);
		const falling = changed.some((unit) => unit.classList.contains('is-on'));
		changed
			.toSorted((a, b) => (Number(a.dataset.unit) - Number(b.dataset.unit)) * (falling ? -1 : 1))
			.forEach((unit, i) => {
				unit.style.setProperty('--delay', `${i * stagger}ms`);
				unit.classList.toggle('is-on');
			});
		node.style.setProperty('--level', `${-level}px`);
		node.style.setProperty(
			'--level-duration',
			`${Math.max(changed.length * stagger + duration, 2 * duration)}ms`
		);
	}

	function showPart(node: HTMLElement) {
		const svg = node.querySelector('svg');
		const full = svg?.getAttribute('viewBox');
		if (!svg || !full || !compact) {
			return;
		}
		svg.setAttribute('viewBox', definition.compactViewBox);
		return () => svg.setAttribute('viewBox', full);
	}

	// A scale with labels has one set of them for each step.
	const factor = $derived(scene.step / definition.steps[0]);
</script>

<!-- The card names the value next to the picture. -->
<div aria-hidden="true" bind:clientHeight={height} class="picture">
	{#await drawing then svg}
		<div
			class={['drawing', `drawing--${name}`, `drawing--factor-${factor}`, compact && 'is-compact']}
			{@attach showUnits}
			{@attach showPart}
		>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html svg}
		</div>
	{/await}
</div>

<style>
	.picture {
		min-height: 0;
		min-width: 0;
		position: relative;
	}

	.drawing {
		inset: 0;
		position: absolute;
	}

	.drawing > :global(svg) {
		display: block;
		height: 100%;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2.6px;
		width: 100%;
	}

	/* A shape without a role for its area is a line. */
	.drawing :global(:is(path, circle)) {
		fill: none;
	}

	.is-compact :global(.outside) {
		display: none;
	}

	/* The colors by role. A color set, such as that of a corporate design, sets the variables on
	   any element around the picture; the drawings stay the same. */
	.drawing :global(.f-accent) {
		fill: var(--scene-accent, #f8d078);
	}

	.drawing :global(.f-accent-dark) {
		fill: var(--scene-accent-dark, #dcae4f);
	}

	.drawing :global(.f-accent-light) {
		fill: var(--scene-accent-light, #fbe3ac);
	}

	.drawing :global(.f-dark) {
		fill: var(--scene-dark, #3a5252);
	}

	.drawing :global(.f-data-1) {
		fill: var(--scene-data-1, #f8d078);
	}

	.drawing :global(.f-data-1-dark) {
		fill: var(--scene-data-1-dark, #dcae4f);
	}

	.drawing :global(.f-data-1-light) {
		fill: var(--scene-data-1-light, #fbe3ac);
	}

	.drawing :global(.f-data-2) {
		fill: var(--scene-data-2, #127684);
	}

	.drawing :global(.f-data-2-light) {
		fill: var(--scene-data-2-light, #5fa9b3);
	}

	.drawing :global(.f-decor) {
		fill: var(--scene-decor, #60a4aa);
	}

	.drawing :global(.f-decor-dark) {
		fill: var(--scene-decor-dark, #3e8991);
	}

	.drawing :global(.f-decor-light) {
		fill: var(--scene-decor-light, #7dbdc4);
	}

	.drawing :global(.f-edge) {
		fill: var(--scene-edge, #96c9d6);
	}

	.drawing :global(.f-ground) {
		fill: var(--scene-ground, #daeef5);
	}

	.drawing :global(.f-metal) {
		fill: var(--scene-metal, #b1bbbd);
	}

	.drawing :global(.f-outline) {
		fill: var(--scene-outline, #161510);
	}

	.drawing :global(.f-paper) {
		fill: var(--scene-paper, #ffffff);
	}

	.drawing :global(.f-shadow) {
		fill: var(--scene-shadow, #96c9d6);
	}

	.drawing :global(.f-skin) {
		fill: var(--scene-skin, #daeef5);
	}

	.drawing :global(.f-wall) {
		fill: var(--scene-wall, #e5e9ec);
	}

	.drawing :global(.f-wall-shade) {
		fill: var(--scene-wall-shade, #c6cace);
	}

	.drawing :global(.s-metal) {
		stroke: var(--scene-metal, #b1bbbd);
	}

	.drawing :global(.s-outline) {
		stroke: var(--scene-outline, #161510);
	}

	.drawing :global(.s-paper) {
		stroke: var(--scene-paper, #ffffff);
	}

	/* What shows the value */
	.drawing :global(.level) {
		transform: translateY(var(--level, 0));
		transition: transform var(--level-duration, 0s) ease-in-out;
	}

	.drawing--child_poverty :global([data-unit] .f-data-2) {
		transition: fill 0.35s var(--delay, 0s);
	}

	.drawing--child_poverty :global(.is-on .f-data-2) {
		fill: var(--scene-data-3, #d9573a);
	}

	.drawing--tax_revenue :global([data-unit]) {
		opacity: 0;
		transform: translateY(-24px);
		transition:
			opacity 0.2s var(--delay, 0s),
			transform 0.35s var(--delay, 0s) ease-in;
	}

	.drawing--tax_revenue :global([data-unit].is-on) {
		opacity: 1;
		transform: none;
	}

	.drawing--factor-1 :global([data-factor]:not([data-factor='1'])),
	.drawing--factor-2 :global([data-factor]:not([data-factor='2'])) {
		display: none;
	}

	/* What moves for itself, whatever the value */
	.drawing :global(.drift) {
		animation: drift 14s ease-in-out infinite alternate;
	}

	.drawing :global(.sway) {
		animation: sway 5s ease-in-out infinite alternate;
	}

	.drawing :global(.coin) {
		animation: coin 4.6s ease-in infinite;
	}

	.drawing :global(.drop) {
		animation: drop 2.4s cubic-bezier(0.5, 0, 0.9, 0.6) infinite;
	}

	@keyframes drift {
		from {
			transform: translateX(-10px);
		}

		to {
			transform: translateX(10px);
		}
	}

	@keyframes sway {
		from {
			transform: rotate(-1deg);
		}

		to {
			transform: rotate(1deg);
		}
	}

	/* Hovers over the slot, falls, rests for a moment and sinks in */
	@keyframes coin {
		0% {
			opacity: 0;
			transform: translateY(-76px);
		}

		7%,
		10% {
			opacity: 1;
			transform: translateY(-76px);
		}

		30%,
		36% {
			transform: translateY(-19px);
		}

		62%,
		100% {
			transform: translateY(26px);
		}
	}

	/* Falls from the tap, 276 px above the bottom of the glass, to the water */
	@keyframes drop {
		0% {
			opacity: 1;
			transform: none;
		}

		54% {
			opacity: 1;
			transform: translateY(calc(252px + var(--level, 0px)));
		}

		55%,
		100% {
			opacity: 0;
			transform: translateY(calc(252px + var(--level, 0px)));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.drawing :global(*) {
			animation: none !important;
			transition: none !important;
		}

		/* At rest, the coin sticks out of the slot. */
		.drawing :global(.coin) {
			transform: translateY(-4px);
		}
	}
</style>
