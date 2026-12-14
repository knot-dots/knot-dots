<script lang="ts">
	import { resource } from 'runed';
	import { _ } from 'svelte-i18n';
	import { page } from '$app/state';
	import { filterCategoryContext } from '$lib/categoryOptions';
	import fetchSuggestedContainers from '$lib/client/fetchSuggestedContainers';
	import CreateNewButton from '$lib/components/CreateNewButton.svelte';
	import LazyLoadSentinel from '$lib/components/LazyLoadSentinel.svelte';
	import SearchToolbar from '$lib/components/SearchToolbar.svelte';
	import SingleChoiceSelectableCardSet from '$lib/components/SingleChoiceSelectableCardSet.svelte';
	import SuggestedIndicatorBody from '$lib/components/SuggestedIndicatorBody.svelte';
	import SuggestedIndicatorFooter from '$lib/components/SuggestedIndicatorFooter.svelte';
	import {
		type ActualDataPayload,
		type BinaryIndicatorPayload,
		type Container,
		type GoalPayload,
		type IndicatorPayload,
		type MeasurePayload,
		payloadTypes,
		type SimpleMeasurePayload
	} from '$lib/models';
	import type { ObjectiveOrEffectType } from '$lib/objectiveOrEffectCreation';
	import { DEFAULT_PAGE_SIZE } from '$lib/pagination';

	interface Props {
		onCreateNew?: () => void;
		// Also receives what the card of the chosen indicator showed.
		onSelect: (
			container: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>,
			suggestion: { actualData: Container<ActualDataPayload>[]; relevance: number }
		) => void;
		target: Container<GoalPayload | MeasurePayload | SimpleMeasurePayload>;
		// The type of the objective or effect the indicator is chosen for.
		type: ObjectiveOrEffectType;
	}

	let { onCreateNew, onSelect, target, type }: Props = $props();

	const categoryContext = $derived(
		filterCategoryContext(page.data.categoryContext, [payloadTypes.enum.indicator])
	);

	let filter = $state<Record<string, string[]>>({
		...Object.fromEntries(categoryContext.keys.map((k) => [k, []])),
		indicatorCategory: [],
		indicatorType: []
	});

	let terms = $state('');

	function fetchPage(
		query: Parameters<typeof fetchSuggestedContainers>[1],
		offset: number,
		init?: RequestInit
	) {
		return fetchSuggestedContainers(target.guid, query, { limit: DEFAULT_PAGE_SIZE, offset }, init);
	}

	// The first page keeps its query, which the pages loaded on scrolling
	// continue even while the filters are being changed.
	const searchResource = resource(
		[() => $state.snapshot(filter), () => terms],
		async (_, __, { signal }) => {
			const query = {
				...$state.snapshot(filter),
				// The cards show the actual data of the current organizational unit.
				actualDataOrganizationalUnit: page.data.currentOrganizationalUnit
					? [page.data.currentOrganizationalUnit.guid]
					: [],
				organization: [page.data.currentOrganization.guid],
				terms
			};
			return { ...(await fetchPage(query, 0, { signal })), query };
		},
		{
			debounce: 300
		}
	);

	type SuggestionPage = Awaited<ReturnType<typeof fetchSuggestedContainers>>;

	// Pages loaded on scrolling, which belong to the first page they continue
	// and are dropped along with it once the filters change.
	let morePages = $state.raw<{ first: SuggestionPage; pages: SuggestionPage[] }>();

	let loadingMore = $state(false);

	let pages = $derived(
		searchResource.current
			? [
					searchResource.current,
					...(morePages?.first === searchResource.current ? morePages.pages : [])
				]
			: []
	);

	// The ranking is computed anew for every page, so a page repeats suggestions
	// of the previous one if the ranking has changed in between.
	let suggestions = $derived([
		...new Map(
			pages.flatMap((p) => p.suggestions).map((s) => [s.indicator.guid, s] as const)
		).values()
	]);

	let options = $derived(suggestions.map(({ indicator }) => indicator));

	let relevanceByGuid = $derived(
		new Map(suggestions.map(({ indicator, relevance }) => [indicator.guid, relevance]))
	);

	let actualDataByGuid = $derived(
		new Map(suggestions.map(({ actualData, indicator }) => [indicator.guid, actualData]))
	);

	function select(indicator: Container<BinaryIndicatorPayload> | Container<IndicatorPayload>) {
		onSelect(indicator, {
			actualData: actualDataByGuid.get(indicator.guid) ?? [],
			relevance: relevanceByGuid.get(indicator.guid) ?? 0
		});
	}

	let facets = $derived(searchResource.current?.facets ?? new Map<string, Map<string, number>>());

	let nextOffset = $derived(pages.at(-1)?.page.nextOffset ?? null);

	async function loadMore() {
		const first = searchResource.current;
		if (!first || loadingMore || nextOffset === null) {
			return;
		}

		loadingMore = true;
		try {
			const next = await fetchPage(first.query, nextOffset);
			if (searchResource.current === first) {
				morePages = {
					first,
					pages: [...(morePages?.first === first ? morePages.pages : []), next]
				};
			}
		} finally {
			loadingMore = false;
		}
	}
</script>

<SearchToolbar bind:filter bind:terms {categoryContext} {facets}>
	{#snippet extraPrimaryContent()}
		{#if onCreateNew}
			<CreateNewButton
				label={$_(`create_objective_or_effect_dialog.create_with_new_indicator.${type}`)}
				onclick={onCreateNew}
				variant="button"
			/>
		{/if}
	{/snippet}
</SearchToolbar>

<div class="search-result">
	<SingleChoiceSelectableCardSet onSelect={select} {options}>
		{#snippet leading()}
			{#if onCreateNew}
				<CreateNewButton
					label={$_(`create_objective_or_effect_dialog.create_new.${type}`)}
					onclick={onCreateNew}
					variant="card"
				/>
			{/if}
		{/snippet}

		<!-- Cards show the actual data of an indicator instead of its summary. -->
		{#snippet optionBody(option)}
			<SuggestedIndicatorBody
				actualData={actualDataByGuid.get(option.guid) ?? []}
				container={option}
			/>
		{/snippet}

		{#snippet optionFooter(option)}
			<SuggestedIndicatorFooter
				container={option}
				relevance={relevanceByGuid.get(option.guid) ?? 0}
			/>
		{/snippet}
	</SingleChoiceSelectableCardSet>

	<LazyLoadSentinel hasMore={nextOffset !== null} loading={loadingMore} onLoadMore={loadMore} />
</div>

<style>
	.search-result {
		margin-top: 1rem;
		overflow-y: auto;
	}
</style>
