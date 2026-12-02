<script lang="ts">
	import { resource } from 'runed';
	import { type Snippet } from 'svelte';
	import { _, date } from 'svelte-i18n';
	import Lightbulb from '~icons/flowbite/lightbulb-solid';
	import Adopt from '~icons/knotdots/adopt';
	import Relation from '~icons/knotdots/relation';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import tooltip from '$lib/attachments/tooltip';
	import BooleanValueToggle from '$lib/components/BooleanValueToggle.svelte';
	import EffectChart from '$lib/components/EffectChart.svelte';
	import ObjectiveChart from '$lib/components/ObjectiveChart.svelte';
	import Progress from '$lib/components/Progress.svelte';
	import StackedProgress from '$lib/components/StackedProgress.svelte';
	import Summary from '$lib/components/Summary.svelte';
	import Tendency from '$lib/components/Tendency.svelte';
	import { getBulkActionContext } from '$lib/contexts/bulkAction';
	import { getComputedProgressContext } from '$lib/contexts/computedProgress';
	import { hasOverlayContext } from '$lib/contexts/overlay';
	import { getOverlayLoaderContext } from '$lib/contexts/overlayLoader.svelte';
	import { getViewParamsContext } from '$lib/contexts/viewParams';
	import { createFeatureDecisions } from '$lib/features';
	import {
		type AnyPayload,
		computeProgressSegments,
		type Container,
		findAncestors,
		isActualDataContainer,
		isBinaryIndicatorContainer,
		isContainerWithBody,
		isContainerWithDescription,
		isContainerWithEffect,
		isContainerWithIcon,
		isContainerWithObjective,
		isContainerWithProgress,
		isContainerWithSummary,
		isEffectContainer,
		isGoalContainer,
		isIndicatorContainer,
		isObjectiveContainer,
		isPartOf,
		isProgressContainer,
		isQuoteContainer,
		isResourceContainer,
		isSimpleMeasureContainer,
		isTaskContainer,
		isTeaserContainer,
		predicates,
		progressMeasurement,
		type Status
	} from '$lib/models';
	import { overlayTargetOf, overlayURL, relationsRouteId } from '$lib/overlays';
	import { applicationState } from '$lib/stores';
	import { predicateIcons, statusColors, statusIcons } from '$lib/theme/models';
	import transformFileURL from '$lib/transformFileURL';

	const overlayLoader = getOverlayLoaderContext();

	interface Props {
		// Color of the decorative glow near the top right corner
		auraColor?: string;
		body?: Snippet;
		button?: Snippet;
		container: Container<AnyPayload>;
		footer?: Snippet;
		href?: () => string;
		ignoreBulkActionContext?: boolean;
		maxSummaryLength?: number;
		onclick?: (event: Event) => void;
		relatedContainers?: Container<AnyPayload>[];
		showRelationFilter?: boolean;
		// Rendered next to the title, e.g. a status icon
		titleAside?: Snippet;
		titleOverride?: boolean;
	}

	let {
		auraColor,
		body,
		button,
		container,
		footer,
		href,
		ignoreBulkActionContext = false,
		onclick,
		maxSummaryLength,
		relatedContainers = [],
		showRelationFilter = false,
		titleAside,
		titleOverride = false
	}: Props = $props();

	const overlayContext = hasOverlayContext();

	const viewParams = getViewParamsContext();

	const bulkActionContext = getBulkActionContext();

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

	let title = $derived(
		'title' in container.payload
			? container.payload.title.replace(
					/@current_organizational_unit_name/g,
					page.data.currentOrganizationalUnit?.payload.name ?? ''
				)
			: 'name' in container.payload
				? container.payload.name
				: undefined
	);

	// The organization or organizational unit responsible for a container that
	// entered the current context from elsewhere, e.g. by adoption: another
	// organization, or within the organization a unit outside the current
	// unit and its subordinates. On the default organization foreign
	// containers are the norm, so no badge is shown there.
	let foreignScopeName = $derived.by(() => {
		if (
			!createFeatureDecisions(page.data.features).useAdoptions() ||
			page.data.currentOrganization === undefined ||
			page.data.currentOrganization.payload.default
		) {
			return undefined;
		}
		if (container.organization !== page.data.currentOrganization.guid) {
			return page.data.organizations.find(({ guid }) => guid === container.organization)?.payload
				.name;
		}
		const currentUnit = page.data.currentOrganizationalUnit;
		const unit = page.data.organizationalUnits.find(
			({ guid }: Container<AnyPayload>) => guid === container.organizational_unit
		);
		if (
			!currentUnit ||
			!unit ||
			unit.guid === currentUnit.guid ||
			findAncestors(unit, page.data.organizationalUnits, [predicates.enum['is-part-of']]).some(
				({ guid }) => guid === currentUnit.guid
			)
		) {
			return undefined;
		}
		return unit.payload.name;
	});

	let relatedTo = $derived(viewParams.current.get('related-to'));

	let selected = $derived.by(() => {
		if (overlayLoader.current?.routeId === relationsRouteId) {
			return overlayLoader.current.container;
		} else if (!overlayContext && relatedTo && page.data.containers) {
			return page.data.containers.find(({ guid }: Container) => guid == relatedTo);
		} else if (!overlayContext && page.data.container) {
			return page.data.container;
		} else {
			return undefined;
		}
	});

	function applyRelationFilter() {
		return async (event: Event) => {
			event.stopPropagation();

			const params = new URLSearchParams(viewParams.current);
			if (relatedTo === container.guid) {
				params.delete('related-to');
			} else {
				params.set('related-to', container.guid);
			}
			await goto(viewParams.href(params));
		};
	}

	// Whether the overlay shows this container.
	let active = $derived(
		overlayLoader.target?.route.id === '/[guid=uuid]/[contentGuid=uuid]' &&
			overlayLoader.target.guid === container.guid
	);

	function computeHref(url: URL) {
		const target = overlayTargetOf(url);

		// Check for overlay indicators/resources
		if (
			target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog' ||
			page.route.id === '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog'
		) {
			return overlayURL(page.data, container.guid, '/[guid=uuid]/[contentGuid=uuid]', [
				[
					'program',
					target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/indicators/catalog'
						? target.guid
						: (page.params.contentGuid as string)
				]
			]);
		} else if (
			target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/resources/catalog' ||
			page.route.id === '/[guid=uuid]/[contentGuid=uuid]/resources/catalog'
		) {
			return overlayURL(page.data, container.guid, '/[guid=uuid]/[contentGuid=uuid]', [
				[
					'program',
					target?.route.id === '/[guid=uuid]/[contentGuid=uuid]/resources/catalog'
						? target.guid
						: (page.params.contentGuid as string)
				]
			]);
		}

		return overlayURL(page.data, container.guid);
	}

	let previewLink: HTMLAnchorElement;

	function handleClick(event: MouseEvent) {
		if (!previewLink || previewLink.contains(event.target as Node)) {
			return;
		}
		const isTextSelected = window.getSelection()?.toString();
		if (!isTextSelected) {
			previewLink.click();
		}
	}

	function handleKeyUp(event: KeyboardEvent) {
		// the browser already follows the link if Enter is pressed on it
		if (event.key == 'Enter' && !previewLink?.contains(event.target as Node)) {
			previewLink?.click();
		}
	}

	function updateOverlayHistory(event: MouseEvent) {
		if (!overlayContext) {
			overlayLoader.history = [(event.currentTarget as HTMLAnchorElement).hash.substring(1)];
		}
	}

	// Clicking the link of the container shown in the overlay closes the
	// overlay. The link must not change its target for that: SvelteKit updates
	// page.url before the browser follows a link to a fragment, so the browser
	// would follow the changed target and the address bar would no longer
	// match page.url.
	function handleLinkClick(event: MouseEvent) {
		const opensElsewhere =
			event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

		if (active && !href && !opensElsewhere) {
			event.preventDefault();
			goto('#', { keepFocus: true, noScroll: true });
		} else {
			updateOverlayHistory(event);
		}
	}

	const highlightColorMap = new Map<string, string>([
		[predicates.enum['contributes-to'], 'var(--color-contributes-to)'],
		[predicates.enum['is-affected-by'], 'var(--color-is-affected-by)'],
		[predicates.enum['is-concrete-target-of'], 'var(--color-is-concrete-target-of)'],
		[predicates.enum['is-consistent-with'], 'var(--color-is-consistent-with)'],
		[predicates.enum['is-duplicate-of'], 'var(--color-is-duplicate-of)'],
		[predicates.enum['is-equivalent-to'], 'var(--color-is-equivalent-to)'],
		[predicates.enum['implies'], 'var(--color-implies)'],
		[predicates.enum['is-inconsistent-with'], 'var(--color-is-inconsistent-with)'],
		[predicates.enum['is-prerequisite-for'], 'var(--color-is-prerequisite-for)'],
		[predicates.enum['is-sub-target-of'], 'var(--color-is-sub-target-of)'],
		[predicates.enum['is-superordinate-of'], 'var(--color-is-superordinate-of)']
	]);

	function highlightColor(a: Container<AnyPayload>, b: Container) {
		return a.relation
			.filter((r) => a.guid != b.guid && (r.object === b.guid || r.subject === b.guid))
			.map(({ predicate }) => highlightColorMap.get(predicate))
			.pop();
	}

	function relationIcon(a: Container<AnyPayload>, b: Container) {
		return a.relation
			.filter((r) => a.guid != b.guid && (r.object === b.guid || r.subject === b.guid))
			.map(({ predicate }) => predicateIcons.get(predicate))
			.pop();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article
	tabindex="-1"
	{title}
	data-sveltekit-keepfocus
	class="card"
	class:is-active={active}
	class:is-highlighted={selected && highlightColor(container, selected)}
	style:--highlight-color={selected && highlightColor(container, selected)}
	style:--aura-color={auraColor}
	onclick={handleClick}
	onkeyup={handleKeyUp}
>
	{#if !isTeaserContainer(container)}
		<header>
			<h3>
				{#if $applicationState.containerDetailView.editable && bulkActionContext && !ignoreBulkActionContext}
					<label class="is-visible-on-hover" onclick={(e) => e.stopPropagation()}>
						<input
							{@attach bulkActionContext.registerTarget}
							bind:checked={
								() => bulkActionContext.selected.has(container.guid),
								() =>
									bulkActionContext.selected.has(container.guid)
										? bulkActionContext.selected.delete(container.guid)
										: bulkActionContext.selected.add(container.guid)
							}
							name={bulkActionContext.name}
							oninput={(e) => e.stopPropagation()}
							type="checkbox"
						/>
						<span class="is-visually-hidden">{$_('bulk_actions_select')}</span>
					</label>
				{/if}

				{#if isContainerWithIcon(container) && container.payload.icon}
					<img alt="" class="card-icon" src={transformFileURL(container.payload.icon)} />
				{/if}

				<a
					href={href ? href() : computeHref(page.url)}
					bind:this={previewLink}
					onclick={(e) => {
						if (onclick) {
							onclick(e);
						} else {
							handleLinkClick(e);
						}
					}}
				>
					{#if titleOverride && isObjectiveContainer(container)}
						{@const goal = relatedContainers
							.filter(isContainerWithObjective)
							.find(
								(candidate) =>
									container.relation.findIndex(
										({ object, predicate, subject }) =>
											container.guid === subject &&
											candidate.guid === object &&
											predicate === predicates.enum['is-part-of']
									) > -1
							)}
						{#if goal}
							{title} ({container.payload.title})
						{/if}
					{:else if titleOverride && isEffectContainer(container)}
						{@const measure = findAncestors(container, relatedContainers, [
							predicates.enum['is-part-of']
						]).find(isContainerWithEffect)}
						{#if measure}
							{title} ({container.payload.title})
						{/if}
					{:else}
						{title}
					{/if}
				</a>
			</h3>
			{#if titleAside}
				<span>
					{@render titleAside()}
				</span>
			{/if}
			{#if selected && relationIcon(container, selected)}
				{@const RelationIcon = relationIcon(container, selected)}
				<span>
					<RelationIcon />
				</span>
			{/if}
		</header>
	{/if}
	<div class="body">
		{#if body}
			{@render body()}
		{:else if isBinaryIndicatorContainer(container)}
			{@const actualDataContainer = relatedContainers.find(isActualDataContainer)}
			<Summary {container} />
			{#if actualDataContainer}
				<BooleanValueToggle checked={actualDataContainer.payload.booleanValue} disabled />
			{/if}
		{:else if isEffectContainer(container)}
			{#if relatedContainers.find(isIndicatorContainer) && container.payload.plannedValues.length > 0}
				<EffectChart {container} {relatedContainers} />
			{:else if container.payload.booleanValue !== undefined}
				<Summary {container} />
				<BooleanValueToggle checked={container.payload.booleanValue} disabled />
			{:else}
				<Tendency {container} />
			{/if}
		{:else if isGoalContainer(container)}
			{@const effect = relatedContainers.filter(isEffectContainer).find(isPartOf(container))}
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
				<Summary {container} maxLength={maxSummaryLength} />
			{/if}
		{:else if isObjectiveContainer(container)}
			{#if container.payload.wantedValues.length > 0 && relatedContainers.find(isIndicatorContainer)}
				<ObjectiveChart {container} {relatedContainers} />
			{:else if container.payload.booleanValue !== undefined}
				<Summary {container} />
				<BooleanValueToggle checked={container.payload.booleanValue} disabled />
			{:else}
				<Tendency {container} />
			{/if}
		{:else if isTeaserContainer(container)}
			{#if 'image' in container.payload && container.payload.image}
				<p>
					<img alt={$_('cover_image')} src={transformFileURL(container.payload.image)} />
				</p>
			{/if}
			{#if !isQuoteContainer(container)}
				<header>
					<h3>
						<a
							href={href ? href() : computeHref(page.url)}
							bind:this={previewLink}
							onclick={handleLinkClick}>{container.payload.title}</a
						>
					</h3>
				</header>
			{/if}
			<Summary {container} maxLength={maxSummaryLength} />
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
			<img alt={$_('cover_image')} src={transformFileURL(container.payload.image)} />
		{:else if isContainerWithSummary(container) || ((isContainerWithDescription(container) || isContainerWithBody(container)) && !isTaskContainer(container))}
			<Summary {container} />
		{/if}
	</div>

	<footer>
		{#if foreignScopeName}
			<span class="badge" title={foreignScopeName}>
				<Adopt />
				<span class="truncated">{foreignScopeName}</span>
			</span>
		{/if}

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

		{#if button}
			{@render button()}
		{:else if showRelationFilter}
			<button
				class="button-relation button-relation--square"
				class:is-active={relatedTo === container.guid}
				onclick={applyRelationFilter()}
				{@attach tooltip($_('show_relations'))}
			>
				<Relation />
			</button>
		{/if}
	</footer>
</article>

<style>
	.card {
		/* Decorative glow near the top right corner, see target-check-aura in Figma */
		background: radial-gradient(
				circle at calc(100% - 20px) 20px,
				var(--aura-color, transparent) 30px,
				transparent 170px
			)
			#ffffff;
		border: 1px solid var(--color-gray-200);
		border-radius: var(--card-border-radius);
		box-shadow: var(--shadow-sm);
		cursor: pointer;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		height: var(--height, auto);
		hyphens: auto;
		justify-content: flex-end;
		padding: 1rem;
		position: relative;
		width: 100%;
		word-break: break-word;
	}

	.card:hover {
		background-color: var(--color-gray-100);
	}

	.card.is-active {
		background-color: var(--color-primary-050);
		border-color: var(--color-primary-700);
	}

	.card.is-highlighted {
		border-color: var(--highlight-color, var(--color-gray-200));
		border-width: 3px;
		padding: calc(1rem - 2px);
	}

	.card.is-highlighted:hover {
		border-color: var(--hover-border-color, var(--color-hover-neutral));
	}

	:global(#dnd-action-dragged-el .card) {
		cursor: inherit;
	}

	:global(#dnd-action-dragged-el .card:hover) {
		background: #ffffff;
	}

	header {
		align-items: flex-start;
		display: flex;
	}

	header h3 {
		align-items: start;
		color: var(--color-gray-900);
		display: flex;
		font-size: 1rem;
		font-weight: 600;
		gap: 0.75rem;
		margin-bottom: 0;
	}

	header span {
		flex-shrink: 0;
		margin-left: auto;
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

	label:has(input[type='checkbox']) {
		--offset: -0.5rem;

		aspect-ratio: 1 / 1;
		background-color: var(--color-white);
		border: solid 1px var(--color-gray-200);
		border-radius: 6px;
		box-shadow: var(--shadow-sm);
		left: calc(var(--offset));
		position: absolute;
		top: calc(var(--offset));
		width: 1.5rem;
	}

	input[type='checkbox'] {
		margin: auto;
	}

	.body {
		color: var(--color-gray-500);
		display: flex;
		flex-direction: column;
		flex-grow: 1;
		font-size: 0.875rem;
		font-weight: 400;
	}

	img {
		object-fit: contain;
	}

	footer {
		align-items: flex-end;
		display: flex;
		flex-direction: row;
		flex-shrink: 1;
		flex-wrap: wrap;
		gap: 12px;
	}

	.badge {
		max-width: 100%;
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
			justify-content: initial;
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

	@media (hover: hover) {
		.card:hover {
			--is-visible-on-hover-visibility: visible;
		}

		label:has(input[type='checkbox']:checked) {
			--is-visible-on-hover-visibility: visible;
		}
	}
</style>
