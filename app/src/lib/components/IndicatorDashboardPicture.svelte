<script lang="ts">
	import {
		type IndicatorScene,
		type SceneSize,
		sceneDefinition,
		sceneState
	} from '$lib/indicatorScenes';

	interface Props {
		scene: IndicatorScene;
		size: SceneSize;
		value: number;
	}

	let { scene, size, value }: Props = $props();

	// Milliseconds between two units that change, and that each of them takes
	const stagger = 60;
	const duration = 350;

	const id = $props.id();

	const name = $derived(scene.name);

	const source = $derived(sceneDefinition(name).sizes[size]);

	// The file is part of the application. Its IDs must not repeat when a page shows it twice.
	const drawing = $derived(
		source.load().then(({ default: svg }) => svg.replaceAll('SCENE', `scene-${id}`))
	);

	const { level, units } = $derived(sceneState(scene, size, value));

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
		<div class={['drawing', `drawing--${name}`, `drawing--factor-${factor}`]} {@attach showUnits}>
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

	/* What is around the data stays pale, so that the data stand out. */
	.drawing :global(.context) {
		opacity: var(--scene-context-opacity, 0.35);
	}

	/* The colors by role. A color set, such as that of a corporate design, sets the variables on
	   any element around the picture; the drawings stay the same. */
	.drawing :global(.f-accent) {
		fill: var(--scene-accent, #f8d078);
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

	.drawing :global(.f-data-3) {
		fill: var(--scene-data-3, #d9573a);
	}

	.drawing :global(.f-decor) {
		fill: var(--scene-decor, #60a4aa);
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

	/* A child that does not count is as pale as what is around it. */
	.drawing--child_poverty :global([data-unit] :is(path, circle)) {
		transition:
			fill 0.35s var(--delay, 0s),
			stroke 0.35s var(--delay, 0s);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .s-outline) {
		stroke: var(--scene-rest-outline, #8ea5aa);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) :is(.f-dark, .f-data-3)) {
		fill: var(--scene-rest, #d3e2e6);
	}

	.drawing--child_poverty :global([data-unit]:not(.is-on) .f-skin) {
		fill: var(--scene-paper, #ffffff);
	}

	.drawing--child_poverty :global([data-unit] .f-shadow) {
		fill: var(--scene-ground, #daeef5);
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

	/* Falls from the tap, 248 px above the bottom of the glass, to the water */
	@keyframes drop {
		0% {
			opacity: 1;
			transform: none;
		}

		54% {
			opacity: 1;
			transform: translateY(calc(224px + var(--level, 0px)));
		}

		55%,
		100% {
			opacity: 0;
			transform: translateY(calc(224px + var(--level, 0px)));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.drawing :global(*) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
