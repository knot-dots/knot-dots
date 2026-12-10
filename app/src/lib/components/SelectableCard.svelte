<script lang="ts">
	import { resource } from 'runed';
	import type { Snippet } from 'svelte';
	import { _, date } from 'svelte-i18n';
	import Lightbulb from '~icons/flowbite/lightbulb-solid';
	import { page } from '$app/state';
	import EffectChart from '$lib/components/EffectChart.svelte';
	import ObjectiveChart from '$lib/components/ObjectiveChart.svelte';
	import Progress from '$lib/components/Progress.svelte';
	import StackedProgress from '$lib/components/StackedProgress.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import { getComputedProgressContext } from '$lib/contexts/computedProgress';
	import {
		type AnyPayload,
		computeProgressSegments,
		type Container,
		isContainerWithIcon,
		isContainerWithProgress,
		isEffectContainer,
		isGoalContainer,
		isIndicatorContainer,
		isObjectiveContainer,
		isOrganizationalUnitContainer,
		isProgressContainer,
		isResourceContainer,
		isSimpleMeasureContainer,
		isTaskContainer,
		predicates,
		progressMeasurement
	} from '$lib/models';
	import { hasPart } from '$lib/relations';
	import type { Status } from '$lib/models';
	import { statusColors, statusIcons } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	interface Props {
		// Replaces the content shown for the container.
		body?: Snippet;
		checked?: boolean;
		container: Container<AnyPayload>;
		disabled?: boolean;
		footer?: Snippet;
		inputType?: 'checkbox' | 'radio';
		name?: string;
		onchange: (event: Event & { currentTarget: HTMLInputElement }) => void;
		relatedContainers?: Container<AnyPayload>[];
	}

	let {
		body,
		checked = false,
		container,
		disabled = false,
		footer,
		inputType = 'checkbox',
		name = 'item',
		onchange,
		relatedContainers = []
	}: Props = $props();

	let label: HTMLLabelElement;

	const id = crypto.randomUUID();

	const computedProgressLoader = getComputedProgressContext();

	function computedProgressSectionFor(parentGuid: string) {
		return (candidate: Container<AnyPayload>) =>
			isProgressContainer(candidate) &&
			candidate.payload.measurement === progressMeasurement.enum.subordinateObjects &&
			candidate.relation.some(
				({ object, predicate }) =>
					predicate === predicates.enum['is-section-of'] && object === parentGuid
			);
	}

	// The card only knows that sections exist, not of which kind; the server
	// filters this over-selection down to computed progress sections.
	let isComputedProgressCandidate = $derived(
		isContainerWithProgress(container) &&
			container.payload.progress == null &&
			container.relation.some(
				({ object, predicate }) =>
					predicate === predicates.enum['is-section-of'] && object === container.guid
			)
	);

	let progressPoolQuery = resource(
		[
			() =>
				isComputedProgressCandidate &&
				!relatedContainers.some(computedProgressSectionFor(container.guid))
					? container
					: undefined
		],
		async ([container]) =>
			container && computedProgressLoader ? computedProgressLoader.load(container.guid) : undefined
	);

	let progressPool = $derived(
		relatedContainers.some(computedProgressSectionFor(container.guid))
			? relatedContainers
			: progressPoolQuery.current
	);

	let progressSection = $derived(progressPool?.find(computedProgressSectionFor(container.guid)));

	let computedProgressSegments = $derived(
		progressSection && isProgressContainer(progressSection) && progressPool
			? computeProgressSegments(container, progressPool, progressSection.payload.objectType)
			: undefined
	);

	function handleClick(event: MouseEvent) {
		if (label == event.target || label.control == event.target) {
			return;
		}
		const isTextSelected = window.getSelection()?.toString();
		if (!isTextSelected) {
			label.click();
		}
	}

	function handleKeyUp(event: KeyboardEvent) {
		if (event.key == 'Enter') {
			label.click();
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article class="card" onclick={handleClick} onkeyup={handleKeyUp} tabindex="-1">
	<header>
		<h3>
			{#if inputType === 'checkbox'}
				<input
					{checked}
					class="is-visually-hidden"
					{disabled}
					{id}
					{name}
					{onchange}
					type="checkbox"
					value={container.guid}
				/>
			{:else}
				<input
					{checked}
					class="is-visually-hidden"
					{disabled}
					{id}
					{name}
					{onchange}
					type="radio"
					value={container.guid}
				/>
			{/if}

			{#if isContainerWithIcon(container) && container.payload.icon}
				<img alt="" class="card-icon" src={transformFileURL(container.payload.icon)} />
			{/if}

			<label bind:this={label} for={id}>
				{#if 'title' in container.payload}
					{container.payload.title.replace(
						/@current_organizational_unit_name/g,
						page.data.currentOrganizationalUnit?.payload.name ?? ''
					)}
				{:else if 'name' in container.payload}
					{container.payload.name}
				{/if}
			</label>
		</h3>
	</header>

	<div class="body">
		{#if body}
			{@render body()}
		{:else if isIndicatorContainer(container)}
			<Summary {container} />
			<p class="badges">
				{#each container.payload.indicatorCategory as indicatorCategory (indicatorCategory)}
					<span class="badge badge--indigo">{$_(indicatorCategory)}</span>
				{/each}
			</p>
		{:else if isEffectContainer(container)}
			{@const indicator = relatedContainers.find(isIndicatorContainer)}
			{#if indicator}
				<EffectChart {container} {relatedContainers} />
			{/if}
		{:else if isGoalContainer(container)}
			{@const effect = hasPart(container, relatedContainers.filter(isEffectContainer))[0]}
			{@const indicator = relatedContainers
				.filter(isIndicatorContainer)
				.find(
					({ guid }) =>
						(effect?.relation.findIndex(
							({ object, predicate }) =>
								predicate === predicates.enum['is-measured-by'] && object === guid
						) ?? -1) > -1
				)}
			{#if indicator && effect}
				<EffectChart container={effect} {relatedContainers} />
			{:else}
				<Summary {container} />
			{/if}
		{:else if isObjectiveContainer(container)}
			{@const indicator = relatedContainers.find(isIndicatorContainer)}
			{#if indicator}
				<ObjectiveChart {container} {relatedContainers} />
			{/if}
		{:else if isSimpleMeasureContainer(container)}
			<Progress value={container.payload.progress} />
		{:else if isResourceContainer(container)}
			<Summary {container} />
			<p>
				{container.payload.amount}
				{container.payload.unit},
				{container.payload.fulfillmentDate
					? $date(new Date(container.payload.fulfillmentDate), { format: 'medium' })
					: ''}
			</p>
		{:else if 'image' in container.payload && container.payload.image}
			<img
				alt={$_('cover_image')}
				class={{ ['coat-of-arms']: isOrganizationalUnitContainer(container) }}
				loading="lazy"
				src={transformFileURL(container.payload.image)}
			/>
		{:else if 'summary' in container.payload || ('description' in container.payload && !isTaskContainer(container))}
			<Summary {container} />
		{/if}
	</div>

	<footer>
		{#if footer}
			{@render footer()}
		{:else if computedProgressSegments}
			<StackedProgress segments={computedProgressSegments} />
		{:else if isContainerWithProgress(container) && container.payload.progress != null && !isSimpleMeasureContainer(container)}
			<Progress value={container.payload.progress} />
		{:else if 'status' in container.payload}
			{@const status = container.payload.status as Status}
			{@const StatusIcon = statusIcons.get(status) ?? Lightbulb}
			<span class="badge badge--{statusColors.get(status)}">
				<StatusIcon />
				{$_(status)}
			</span>
		{:else if 'programType' in container.payload}
			{@const programType = container.payload.programType as string}
			<span class="badge badge--indigo">{$_(programType)}</span>
		{:else if 'indicatorType' in container.payload}
			<span></span>
		{/if}
	</footer>
</article>

<style>
	.card {
		background: #ffffff;
		border: 1px solid var(--color-gray-200);
		border-radius: var(--card-border-radius);
		box-shadow: var(--shadow-sm);
		display: flex;
		flex-direction: column;
		gap: 1rem;
		height: var(--height, auto);
		hyphens: auto;
		justify-content: flex-end;
		padding: 1rem;
		width: 100%;
		word-break: break-word;
	}

	.card:hover {
		background-color: var(--color-gray-100);
	}

	.card:has(input:checked) {
		background-color: var(--color-primary-050);
		border-color: var(--color-primary-700);
	}

	.card:has(input:checked):hover {
		border-color: var(--hover-border-color, var(--color-hover-neutral));
	}

	.card:has(input:disabled) {
		background-color: var(--color-background-accent-disabled);
		box-shadow: none;
		cursor: not-allowed;
	}

	/* The footer may say why, so it keeps its contrast. */
	.card:has(input:disabled) > :not(footer) {
		opacity: 0.6;
	}

	:global(#dnd-action-dragged-el .card) {
		cursor: inherit;
	}

	header {
		align-items: flex-start;
		display: flex;
	}

	header h3 {
		align-items: center;
		color: var(--color-gray-900);
		display: flex;
		gap: 0.75rem;
		font-size: 1rem;
		font-weight: 600;
		margin-bottom: 0;
	}

	header :global(svg) {
		height: 1.5rem;
		width: 1.5rem;
	}

	.card-icon {
		flex-shrink: 0;
		height: 1.5rem;
		width: 1.5rem;
	}

	.body {
		color: var(--color-gray-500);
		display: flex;
		font-size: 0.875rem;
		font-weight: 400;
		flex-direction: column;
		flex-grow: 1;
	}

	img {
		object-fit: contain;
	}

	.coat-of-arms {
		align-self: flex-end;
		margin: 0 auto;
		height: 7rem;
	}

	.badges {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	footer {
		align-items: flex-end;
		display: flex;
		flex-direction: row;
		flex-shrink: 1;
		gap: 12px;
		justify-content: space-between;
		margin-top: auto;
	}

	footer :global(.progress) {
		flex-grow: 1;
	}

	footer :global(button) {
		flex-shrink: 0;
		margin-left: auto;
	}

	@container style(--card-style: carousel) {
		.card {
			display: grid;
			grid-row: inherit;
			grid-template-rows: inherit;
		}

		header {
			grid-row: 1 / 2;
		}

		.body {
			grid-row: 2 / 3;
		}

		footer {
			grid-row: 3 / 4;
		}
	}
</style>
