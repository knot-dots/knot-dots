<script lang="ts">
	import {
		type IndicatorScene,
		type SceneSize,
		loadDrawing,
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

	const definition = $derived(sceneDefinition(scene.name));

	// The file is part of the application. Its IDs must not repeat when a page shows it twice.
	const drawing = $derived(
		loadDrawing(scene.name, style, size).then((svg) => svg.replaceAll('SCENE', `scene-${id}`))
	);

	const { level, sign, units } = $derived(sceneState(scene, size, style, value));

	// Whether a value has the unit, among those of its direction
	function isOn({ dataset }: SVGElement) {
		return Number(dataset.unit) < units && (!dataset.sign || dataset.sign === sign);
	}

	// The units change one after the other, the last ones first when the value falls. A unit may have
	// several parts, such as a figure and its shadow, which change together.
	function showUnits(node: HTMLElement) {
		const parts = [...node.querySelectorAll<SVGElement>('[data-unit]')];
		const changed = parts.filter((part) => part.classList.contains('is-on') !== isOn(part));
		const falling = changed.some((part) => part.classList.contains('is-on'));
		const order = [...new Set(changed.map(({ dataset }) => Number(dataset.unit)))].toSorted(
			(a, b) => (a - b) * (falling ? -1 : 1)
		);
		for (const part of changed) {
			part.style.setProperty('--delay', `${order.indexOf(Number(part.dataset.unit)) * stagger}ms`);
			part.classList.toggle('is-on');
		}
		for (const part of parts) {
			part.classList.toggle('is-last', isOn(part) && Number(part.dataset.unit) === units - 1);
		}
		node.style.setProperty('--level', `${-level}px`);
		node.style.setProperty(
			'--level-duration',
			`${Math.max(order.length * stagger + duration, 2 * duration)}ms`
		);
	}

	const factor = $derived(scene.steps[size] / definition.sizes[size].steps[0]);
</script>

<!-- The card names the value next to the picture. -->
<div aria-hidden="true" class="picture">
	{#await drawing then svg}
		<div
			class={[
				'drawing',
				`drawing--${style}`,
				definition.kind === 'count' && `drawing--rest-${definition.rest}`
			]}
			data-factor={factor}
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
		stroke-width: 2.6px;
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

	/* The colors by role, --fill of an area and --line of a line. A color set, such as that of a
	   corporate design, sets the variables on any element around the picture; the drawings stay the
	   same. */
	.drawing--isometric :global([class*='f-']) {
		fill: color-mix(in srgb, var(--fill) var(--strength, 100%), var(--scene-paper, #ffffff));
	}

	.drawing--isometric :global([class*='s-']) {
		stroke: color-mix(in srgb, var(--line) var(--strength, 100%), var(--scene-paper, #ffffff));
	}

	.drawing--isometric :global(.f-accent) {
		--fill: var(--scene-accent, #f8d078);
	}

	.drawing--isometric :global(.s-accent) {
		--line: var(--scene-accent, #f8d078);
	}

	.drawing--isometric :global(.f-accent-dark) {
		--fill: var(--scene-accent-dark, #dcae4f);
	}

	.drawing--isometric :global(.s-accent-dark) {
		--line: var(--scene-accent-dark, #dcae4f);
	}

	.drawing--isometric :global(.f-accent-light) {
		--fill: var(--scene-accent-light, #fbe3ac);
	}

	.drawing--isometric :global(.s-accent-light) {
		--line: var(--scene-accent-light, #fbe3ac);
	}

	.drawing--isometric :global(.f-dark) {
		--fill: var(--scene-dark, #3a5252);
	}

	.drawing--isometric :global(.s-dark) {
		--line: var(--scene-dark, #3a5252);
	}

	.drawing--isometric :global(.f-data-1) {
		--fill: var(--scene-data-1, #f8d078);
	}

	.drawing--isometric :global(.s-data-1) {
		--line: var(--scene-data-1, #f8d078);
	}

	.drawing--isometric :global(.f-data-1-dark) {
		--fill: var(--scene-data-1-dark, #dcae4f);
	}

	.drawing--isometric :global(.s-data-1-dark) {
		--line: var(--scene-data-1-dark, #dcae4f);
	}

	.drawing--isometric :global(.f-data-1-light) {
		--fill: var(--scene-data-1-light, #fbe3ac);
	}

	.drawing--isometric :global(.s-data-1-light) {
		--line: var(--scene-data-1-light, #fbe3ac);
	}

	.drawing--isometric :global(.f-data-2) {
		--fill: var(--scene-data-2, #127684);
	}

	.drawing--isometric :global(.s-data-2) {
		--line: var(--scene-data-2, #127684);
	}

	.drawing--isometric :global(.f-data-2-dark) {
		--fill: var(--scene-data-2-dark, #0b5561);
	}

	.drawing--isometric :global(.s-data-2-dark) {
		--line: var(--scene-data-2-dark, #0b5561);
	}

	.drawing--isometric :global(.f-data-2-light) {
		--fill: var(--scene-data-2-light, #5fa9b3);
	}

	.drawing--isometric :global(.s-data-2-light) {
		--line: var(--scene-data-2-light, #5fa9b3);
	}

	.drawing--isometric :global(.f-data-3) {
		--fill: var(--scene-data-3, #d9573a);
	}

	.drawing--isometric :global(.s-data-3) {
		--line: var(--scene-data-3, #d9573a);
	}

	.drawing--isometric :global(.f-data-3-dark) {
		--fill: var(--scene-data-3-dark, #ad3f26);
	}

	.drawing--isometric :global(.s-data-3-dark) {
		--line: var(--scene-data-3-dark, #ad3f26);
	}

	.drawing--isometric :global(.f-data-3-light) {
		--fill: var(--scene-data-3-light, #ee937c);
	}

	.drawing--isometric :global(.s-data-3-light) {
		--line: var(--scene-data-3-light, #ee937c);
	}

	.drawing--isometric :global(.f-data-4) {
		--fill: var(--scene-data-4, #5b3f96);
	}

	.drawing--isometric :global(.s-data-4) {
		--line: var(--scene-data-4, #5b3f96);
	}

	.drawing--isometric :global(.f-data-4-dark) {
		--fill: var(--scene-data-4-dark, #432c72);
	}

	.drawing--isometric :global(.s-data-4-dark) {
		--line: var(--scene-data-4-dark, #432c72);
	}

	.drawing--isometric :global(.f-data-4-light) {
		--fill: var(--scene-data-4-light, #9580c4);
	}

	.drawing--isometric :global(.s-data-4-light) {
		--line: var(--scene-data-4-light, #9580c4);
	}

	.drawing--isometric :global(.f-decor) {
		--fill: var(--scene-decor, #60a4aa);
	}

	.drawing--isometric :global(.s-decor) {
		--line: var(--scene-decor, #60a4aa);
	}

	.drawing--isometric :global(.f-decor-dark) {
		--fill: var(--scene-decor-dark, #3e8991);
	}

	.drawing--isometric :global(.s-decor-dark) {
		--line: var(--scene-decor-dark, #3e8991);
	}

	.drawing--isometric :global(.f-decor-light) {
		--fill: var(--scene-decor-light, #7dbdc4);
	}

	.drawing--isometric :global(.s-decor-light) {
		--line: var(--scene-decor-light, #7dbdc4);
	}

	.drawing--isometric :global(.f-edge) {
		--fill: var(--scene-edge, #96c9d6);
	}

	.drawing--isometric :global(.s-edge) {
		--line: var(--scene-edge, #96c9d6);
	}

	.drawing--isometric :global(.f-ground) {
		--fill: var(--scene-ground, #daeef5);
	}

	.drawing--isometric :global(.s-ground) {
		--line: var(--scene-ground, #daeef5);
	}

	.drawing--isometric :global(.f-metal) {
		--fill: var(--scene-metal, #b1bbbd);
	}

	.drawing--isometric :global(.s-metal) {
		--line: var(--scene-metal, #b1bbbd);
	}

	.drawing--isometric :global(.f-outline) {
		--fill: var(--outline, var(--scene-outline, #161510));
	}

	.drawing--isometric :global(.s-outline) {
		--line: var(--outline, var(--scene-outline, #161510));
	}

	.drawing--isometric :global(.f-paper) {
		--fill: var(--scene-paper, #ffffff);
	}

	.drawing--isometric :global(.s-paper) {
		--line: var(--scene-paper, #ffffff);
	}

	.drawing--isometric :global(.f-shadow) {
		--fill: var(--scene-shadow, #96c9d6);
	}

	.drawing--isometric :global(.s-shadow) {
		--line: var(--scene-shadow, #96c9d6);
	}

	.drawing--isometric :global(.f-skin) {
		--fill: var(--scene-skin, #daeef5);
	}

	.drawing--isometric :global(.s-skin) {
		--line: var(--scene-skin, #daeef5);
	}

	.drawing--isometric :global(.f-wall) {
		--fill: var(--scene-wall, #e5e9ec);
	}

	.drawing--isometric :global(.s-wall) {
		--line: var(--scene-wall, #e5e9ec);
	}

	.drawing--isometric :global(.f-wall-shade) {
		--fill: var(--scene-wall-shade, #c6cace);
	}

	.drawing--isometric :global(.s-wall-shade) {
		--line: var(--scene-wall-shade, #c6cace);
	}

	/* What shows the value */
	.drawing :global(.level) {
		transform: translateY(var(--level, 0));
		transition: transform var(--level-duration, 0s) ease-in-out;
	}

	/* The rest of a whole keeps its volume in three soft colors. */
	.drawing--rest-visible :global([data-unit] :is(path, circle)) {
		transition:
			fill 0.35s var(--delay, 0s),
			stroke 0.35s var(--delay, 0s);
	}

	.drawing--isometric.drawing--rest-visible :global([data-unit]:not(.is-on) [class*='f-']) {
		--fill: var(--scene-rest, #c3d8dd);
	}

	.drawing--isometric.drawing--rest-visible
		:global([data-unit]:not(.is-on) :is(.f-paper, .f-skin, .f-wall, [class*='-light'])) {
		--fill: var(--scene-rest-light, #dce9ec);
	}

	.drawing--isometric.drawing--rest-visible
		:global([data-unit]:not(.is-on) :is(.f-dark, .f-metal, .f-wall-shade, [class$='-dark'])) {
		--fill: var(--scene-rest-dark, #a8c3ca);
	}

	.drawing--isometric.drawing--rest-visible :global([data-unit]:not(.is-on) [class*='s-']) {
		--line: var(--scene-rest-outline, #748f95);
	}

	/* Units of a number fall into place and leave none behind. */
	.drawing--rest-hidden :global([data-unit]) {
		opacity: 0;
		transform: translateY(-24px);
		transition:
			opacity 0.2s var(--delay, 0s),
			transform 0.35s var(--delay, 0s) ease-in;
	}

	.drawing--rest-hidden :global(.context [data-unit]) {
		transform: none;
	}

	.drawing--rest-hidden :global([data-unit].is-on) {
		opacity: 1;
		transform: none;
	}

	/* What only units that count have, those that do not, or the last one that does */
	.drawing :global([data-unit]:not(.is-on) .when-on),
	.drawing :global([data-unit].is-on .when-off),
	.drawing :global([data-unit]:not(.is-last) .when-last) {
		display: none;
	}

	/* A scale with labels has one set of them for each step. */
	.drawing[data-factor='1'] :global(g[data-factor]:not([data-factor='1'])),
	.drawing[data-factor='2'] :global(g[data-factor]:not([data-factor='2'])),
	.drawing[data-factor='4'] :global(g[data-factor]:not([data-factor='4'])),
	.drawing[data-factor='5'] :global(g[data-factor]:not([data-factor='5'])),
	.drawing[data-factor='10'] :global(g[data-factor]:not([data-factor='10'])) {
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

	.drawing--line :global(.f-paper) {
		fill: var(--scene-paper, #ffffff);
	}

	.drawing--line :global(.s-paper) {
		stroke: var(--scene-paper, #ffffff);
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

	/* A second color for the units of negative values */
	.drawing--line :global(.f-minus) {
		fill: var(--scene-line-minus, #c4472b);
	}

	.drawing--line :global(.s-minus) {
		stroke: var(--scene-line-minus, #c4472b);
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
