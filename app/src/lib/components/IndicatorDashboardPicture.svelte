<script lang="ts">
	import {
		type IndicatorScene,
		type SceneSize,
		sceneDefinition,
		sceneState
	} from '$lib/indicatorScenes';
	import type { IndicatorDashboardPictureStyle } from '$lib/models';

	interface Props {
		scene: IndicatorScene;
		size: SceneSize;
		style: IndicatorDashboardPictureStyle;
		value: number;
	}

	let { scene, size, style, value }: Props = $props();

	// Milliseconds between two units that change, and that each of them takes
	const stagger = 60;
	const duration = 350;

	const id = $props.id();

	const name = $derived(scene.name);

	const source = $derived(sceneDefinition(name).sizes[size]);

	// The file is part of the application. Its IDs must not repeat when a page shows it twice.
	const drawing = $derived(
		source.styles[style].load().then(({ default: svg }) => svg.replaceAll('SCENE', `scene-${id}`))
	);

	const { level, units } = $derived(sceneState(scene, size, style, value));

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

	// A scale with labels has one set of them for each step.
	const factor = $derived(scene.steps[size] / source.steps[0]);
</script>

<!-- The card names the value next to the picture. -->
<div aria-hidden="true" class="picture">
	{#await drawing then svg}
		<div
			class={['drawing', `drawing--${name}`, `drawing--${style}`, `drawing--factor-${factor}`]}
			{@attach showUnits}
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
		stroke-width: 3.2px;
		width: 100%;
	}

	/* A shape without a role for its area is a line. */
	.drawing :global(:is(path, circle)) {
		fill: none;
	}

	/* What is around the data has softer colors, so that the data stand out. They are mixed rather
	   than transparent, so that the parts can overlap. */
	.drawing :global(.context) {
		--outline: var(--scene-dark, #3a5252);
		--strength: var(--scene-context-strength, 75%);
	}

	/* The colors by role. A color set, such as that of a corporate design, sets the variables on
	   any element around the picture; the drawings stay the same. */
	.drawing :global(.f-accent) {
		fill: color-mix(
			in srgb,
			var(--scene-accent, #f8d078) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-dark) {
		fill: color-mix(
			in srgb,
			var(--scene-dark, #3a5252) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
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

	.drawing :global(.f-data-2-dark) {
		fill: var(--scene-data-2-dark, #0b5561);
	}

	.drawing :global(.f-data-2-light) {
		fill: var(--scene-data-2-light, #5fa9b3);
	}

	.drawing :global(.f-data-3) {
		fill: var(--scene-data-3, #d9573a);
	}

	.drawing :global(.f-decor) {
		fill: color-mix(
			in srgb,
			var(--scene-decor, #60a4aa) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-decor-light) {
		fill: color-mix(
			in srgb,
			var(--scene-decor-light, #7dbdc4) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-edge) {
		fill: color-mix(
			in srgb,
			var(--scene-edge, #96c9d6) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-ground) {
		fill: color-mix(
			in srgb,
			var(--scene-ground, #daeef5) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-metal) {
		fill: color-mix(
			in srgb,
			var(--scene-metal, #b1bbbd) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-outline) {
		fill: color-mix(
			in srgb,
			var(--outline, var(--scene-outline, #161510)) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-paper) {
		fill: var(--scene-paper, #ffffff);
	}

	.drawing :global(.f-shadow) {
		fill: color-mix(
			in srgb,
			var(--scene-shadow, #96c9d6) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-skin) {
		fill: var(--scene-skin, #daeef5);
	}

	.drawing :global(.f-wall) {
		fill: color-mix(
			in srgb,
			var(--scene-wall, #e5e9ec) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.f-wall-shade) {
		fill: color-mix(
			in srgb,
			var(--scene-wall-shade, #c6cace) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.s-metal) {
		stroke: color-mix(
			in srgb,
			var(--scene-metal, #b1bbbd) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.s-outline) {
		stroke: color-mix(
			in srgb,
			var(--outline, var(--scene-outline, #161510)) var(--strength, 100%),
			var(--scene-paper, #ffffff)
		);
	}

	.drawing :global(.s-paper) {
		stroke: var(--scene-paper, #ffffff);
	}

	/* What shows the value */
	.drawing :global(.level) {
		transform: translateY(var(--level, 0));
		transition: transform var(--level-duration, 0s) ease-in-out;
	}

	/* A child that does not count has softer colors, as what is around it. */
	.drawing--child_poverty :global([data-unit] :is(path, circle)) {
		transition:
			fill 0.35s var(--delay, 0s),
			stroke 0.35s var(--delay, 0s);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .s-outline) {
		stroke: var(--scene-rest-outline, #748f95);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .f-data-3) {
		fill: var(--scene-rest, #c3d8dd);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .f-dark) {
		fill: var(--scene-rest-dark, #a8c3ca);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .f-skin) {
		fill: var(--scene-rest-light, #dce9ec);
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
	.drawing :global(.drop) {
		animation: drop 2.4s cubic-bezier(0.5, 0, 0.9, 0.6) infinite;
	}

	/* Falls from the tap, 226 px above the bottom of the glass, to the water */
	@keyframes drop {
		0% {
			opacity: 1;
			transform: none;
		}

		54% {
			opacity: 1;
			transform: translateY(calc(202px + var(--level, 0px)));
		}

		55%,
		100% {
			opacity: 0;
			transform: translateY(calc(202px + var(--level, 0px)));
		}
	}

	/* The line style has one color for everything, on the color of the card. Its line is as thin at
	   any size. */
	.drawing--line > :global(svg) {
		stroke-width: 1.3px;
	}

	.drawing--line :global(path) {
		vector-effect: non-scaling-stroke;
	}

	.drawing--line :global(text) {
		font-size: 12.5px;
		font-weight: 500;
	}

	.drawing--line :global(:is(.f-line, text)) {
		fill: var(--scene-line, #127684);
	}

	.drawing--line :global(.s-line) {
		stroke: var(--scene-line, #127684);
	}

	/* A child that does not count is an outline, one that counts is filled. */
	.drawing--line :global(.unit-area) {
		fill: var(--scene-paper, #ffffff);
		stroke: var(--scene-line, #127684);
	}

	.drawing--line :global(.unit-detail) {
		stroke: var(--scene-line, #127684);
	}

	.drawing--line :global(.is-on .unit-area) {
		fill: var(--scene-line, #127684);
		stroke: var(--scene-paper, #ffffff);
	}

	.drawing--line :global(.is-on .unit-detail) {
		stroke: var(--scene-paper, #ffffff);
	}

	.drawing--line :global(.drop) {
		animation-name: drop-line;
	}

	/* Falls from the tap, 129 px above the bottom of the glass */
	@keyframes drop-line {
		0% {
			opacity: 1;
			transform: none;
		}

		54% {
			opacity: 1;
			transform: translateY(calc(129px + var(--level, 0px)));
		}

		55%,
		100% {
			opacity: 0;
			transform: translateY(calc(129px + var(--level, 0px)));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.drawing :global(*) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
