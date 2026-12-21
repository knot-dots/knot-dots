<script lang="ts">
	import { resource } from 'runed';
	import type { Attachment } from 'svelte/attachments';
	import { _ } from 'svelte-i18n';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { filterCategoryContext } from '$lib/categoryOptions';
	import fetchContainerPage from '$lib/client/fetchContainerPage';
	import { includeTemplate, templateOriginName } from '$lib/client/templateInclusion';
	import CreateTemplateMenu from '$lib/components/CreateTemplateMenu.svelte';
	import LazyLoadSentinel from '$lib/components/LazyLoadSentinel.svelte';
	import OrganizationFilterDropDown from '$lib/components/OrganizationFilterDropDown.svelte';
	import SearchToolbar from '$lib/components/SearchToolbar.svelte';
	import SingleChoiceSelectableCardSet from '$lib/components/SingleChoiceSelectableCardSet.svelte';
	import { type AnyPayload, type Container, type PayloadType } from '$lib/models';
	import { DEFAULT_PAGE_SIZE } from '$lib/pagination';

	// Adds a template to the workspace of an organization, organizational unit, program or measure:
	// one from elsewhere, included as a read-only reference, or a blank one created there.
	interface Props {
		// The types of the blank templates the user may create.
		createTypes: PayloadType[];
		// The types of the templates the user may include.
		includeTypes: PayloadType[];
		onclose: () => void;
		oncreate: (payloadType: PayloadType) => void;
		scope: Container<AnyPayload>;
	}

	let { createTypes, includeTypes, onclose, oncreate, scope }: Props = $props();

	let dialog: HTMLDialogElement | undefined;

	const categoryContext = $derived(filterCategoryContext(page.data.categoryContext, includeTypes));

	// The toolbar adds the categories to the filter once they are chosen.
	let filter = $state<Record<string, string[]>>({ type: [] });

	// The templates come from any organization, unless the scope's own or others are chosen.
	let organizationScope = $state<'current' | 'all' | 'explicit'>('all');
	let includeSubordinateOrganizationalUnits = $state(true);
	let checkedOrganizations = $state<string[]>([]);
	// Selecting single organizational units is not offered because the API
	// combines organization and organizational unit filters with AND.
	let checkedOrganizationalUnits = $state<string[]>([]);

	function resetOrganizationScope() {
		organizationScope = 'all';
		includeSubordinateOrganizationalUnits = true;
		checkedOrganizations = [];
	}

	function organizationScopeParams(
		scopeType: typeof organizationScope,
		includeSubordinates: boolean,
		organizations: string[]
	): Array<[string, string]> {
		switch (scopeType) {
			case 'current':
				return [
					['organization', scope.organization],
					// The empty string selects templates without an organizational unit.
					...(includeSubordinates ? [] : [['organizationalUnit', ''] as [string, string]])
				];
			case 'explicit':
				return organizations.map((guid): [string, string] => ['organization', guid]);
			case 'all':
				return [];
		}
	}

	let terms = $state('');

	let includingGuid = $state<string>();

	let errorMessage = $state<string>();

	function fetchPage(query: URLSearchParams, offset: number, init?: { signal?: AbortSignal }) {
		return fetchContainerPage({
			fetch,
			limit: DEFAULT_PAGE_SIZE,
			offset,
			query,
			signal: init?.signal
		});
	}

	// The first page keeps its query, which the pages loaded on scrolling
	// continue even while the filters are being changed.
	const searchResource = resource(
		[
			() => $state.snapshot(filter),
			() => terms,
			() => organizationScope,
			() => includeSubordinateOrganizationalUnits,
			() => [...checkedOrganizations]
		],
		async ([filter, terms, scopeType, includeSubordinates, organizations], _, { signal }) => {
			if (includeTypes.length === 0) {
				return undefined;
			}
			const query = new URLSearchParams([
				['includableIn', scope.guid],
				['template', 'true'],
				...organizationScopeParams(scopeType, includeSubordinates, organizations)
			]);
			for (const type of filter.type.length > 0 ? filter.type : includeTypes) {
				query.append('type', type);
			}
			for (const key of categoryContext.keys) {
				for (const value of filter[key] ?? []) {
					query.append(key, value);
				}
			}
			if (terms) {
				query.set('terms', terms);
			}
			return { ...(await fetchPage(query, 0, { signal })), query };
		},
		{
			debounce: 300
		}
	);

	type TemplatePage = NonNullable<typeof searchResource.current>;

	// Pages loaded on scrolling, which belong to the first page they continue
	// and are dropped along with it once the filters change.
	let morePages = $state.raw<{ first: TemplatePage; pages: TemplatePage[] }>();

	let loadingMore = $state(false);

	let pages = $derived(
		searchResource.current
			? [
					searchResource.current,
					...(morePages?.first === searchResource.current ? morePages.pages : [])
				]
			: []
	);

	let options = $derived([
		...new Map(pages.flatMap((p) => p.containers).map((c) => [c.guid, c] as const)).values()
	]);

	// Only the types and the categories of templates are offered as filters, besides the
	// organizations.
	let facets = $derived(
		new Map(
			[...(searchResource.current?.facets ?? new Map<string, Map<string, number>>())]
				.filter(([key]) => key === 'type' || categoryContext.keys.includes(key))
				.map(([key, foci]) => [
					key,
					key === 'type'
						? new Map([...foci].filter(([type]) => includeTypes.includes(type as PayloadType)))
						: foci
				])
		)
	);

	// The organizations with templates to include, and those chosen, with the number of templates
	// in each, which choosing organizations leaves alone.
	let organizationOptions = $derived.by(() => {
		const counts = searchResource.current?.facets.get('organization') ?? new Map<string, number>();
		return page.data.organizations
			.filter(({ guid }) => (counts.get(guid) ?? 0) > 0 || checkedOrganizations.includes(guid))
			.map(({ guid, payload }) => ({
				count: counts.get(guid) ?? 0,
				label: payload.name,
				value: guid
			}))
			.toSorted((a, b) => a.label.localeCompare(b.label));
	});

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
					pages: [
						...(morePages?.first === first ? morePages.pages : []),
						{ ...next, query: first.query }
					]
				};
			}
		} finally {
			loadingMore = false;
		}
	}

	const showModal: Attachment<HTMLDialogElement> = (element) => {
		element.showModal();
	};

	async function include(template: Container<AnyPayload>) {
		if (includingGuid) {
			return;
		}

		includingGuid = template.guid;
		errorMessage = undefined;
		try {
			if (!(await includeTemplate(scope.guid, template.guid))) {
				errorMessage = $_('template_inclusion.error');
			}
		} catch (caught) {
			errorMessage =
				caught instanceof Error && caught.message ? caught.message : $_('template_inclusion.error');
		}
		includingGuid = undefined;
		if (errorMessage) {
			return;
		}

		dialog?.close();
		await invalidateAll();
	}

	function create(payloadType: PayloadType) {
		dialog?.close();
		oncreate(payloadType);
	}

	// The arrow keys check the radio button of the next card, which fires change, but only a click,
	// Enter or Space includes a template.
	let movingWithArrowKeys = false;

	function radioButtonOf(event: KeyboardEvent) {
		return event.target instanceof HTMLInputElement && event.target.type === 'radio'
			? event.target
			: undefined;
	}

	function onkeydown(event: KeyboardEvent) {
		const radioButton = radioButtonOf(event);
		if (!radioButton) {
			return;
		}
		if (event.key.startsWith('Arrow')) {
			movingWithArrowKeys = true;
		} else if ((event.key === 'Enter' || event.key === ' ') && radioButton.checked) {
			// A checked radio button does not change again, so its template is included here.
			const option = options.find(({ guid }) => guid === radioButton.value);
			if (option) {
				event.preventDefault();
				include(option);
			}
		}
	}

	function onkeyup(event: KeyboardEvent) {
		if (event.key.startsWith('Arrow')) {
			movingWithArrowKeys = false;
		}
	}

	function select(option: Container<AnyPayload>) {
		if (!movingWithArrowKeys) {
			include(option);
		}
	}
</script>

<dialog
	aria-labelledby="include-template-dialog-title"
	bind:this={dialog}
	{@attach showModal}
	oncancel={(event) => {
		if (includingGuid) {
			event.preventDefault();
		}
	}}
	onclose={(event) => {
		// Menus inside, such as the one asking for the type of a new template, close with a close
		// event of their own that bubbles up to here.
		if (event.target === event.currentTarget) {
			onclose();
		}
	}}
	oninput={(event) => event.stopPropagation()}
	{onkeydown}
	{onkeyup}
>
	<div class="layout">
		<header>
			<h2 class="truncated" id="include-template-dialog-title">
				{$_('template_inclusion.dialog_title')}
			</h2>

			<button disabled={!!includingGuid} onclick={() => dialog?.close()} type="button">
				{$_('cancel')}
			</button>
		</header>

		{#if errorMessage}
			<p class="error" role="alert">{errorMessage}</p>
		{/if}

		<SearchToolbar
			bind:filter
			bind:terms
			{categoryContext}
			extraActiveFilters={organizationScope === 'all' ? 0 : 1}
			{facets}
			onResetFilters={resetOrganizationScope}
		>
			{#snippet extraFilterContent()}
				<OrganizationFilterDropDown
					allowAll
					bind:scope={organizationScope}
					bind:includeSubordinateOrganizationalUnits
					bind:organizationValue={checkedOrganizations}
					bind:organizationalUnitValue={checkedOrganizationalUnits}
					mode="select"
					options={organizationOptions}
				/>
			{/snippet}

			{#snippet extraPrimaryContent()}
				{#if createTypes.length > 0}
					<CreateTemplateMenu
						label={$_('template_inclusion.new_template')}
						onselect={create}
						payloadTypes={createTypes}
						variant="button"
					/>
				{/if}
			{/snippet}
		</SearchToolbar>

		<div class="search-result">
			<SingleChoiceSelectableCardSet
				onSelect={select}
				{options}
				value={options.find(({ guid }) => guid === includingGuid)}
			>
				{#snippet leading()}
					{#if createTypes.length > 0}
						<CreateTemplateMenu
							label={$_('template_inclusion.create_new')}
							onselect={create}
							payloadTypes={createTypes}
							variant="card"
						/>
					{/if}
				{/snippet}

				{#snippet optionFooter(option)}
					{@const origin = templateOriginName(option, page.data)}
					{#if origin}
						<span class="badge" title={origin}>
							<span class="truncated">{origin}</span>
						</span>
					{/if}
				{/snippet}
			</SingleChoiceSelectableCardSet>

			{#if searchResource.current && options.length === 0}
				<p class="empty">{$_('template_inclusion.empty')}</p>
			{/if}

			<LazyLoadSentinel hasMore={nextOffset !== null} loading={loadingMore} onLoadMore={loadMore} />
		</div>
	</div>
</dialog>

<style>
	/* Sized like CreateObjectiveOrEffectDialog, whose first step this resembles. */
	dialog {
		background-color: var(--color-surface-container);
		border: solid 1px var(--color-border-raised);
		border-radius: 24px;
		box-shadow: var(--shadow-2xl);
		color: var(--color-text-subtle);
		container-type: inline-size;
		height: calc(100vh - 1rem);
		/* clip instead of hidden: focusing the visually hidden radio button of a
		   card near the bottom edge must not scroll the dialog box itself */
		overflow: clip;
		padding: 0.75rem;
		width: calc(100vw - 1rem);
	}

	dialog::backdrop {
		backdrop-filter: blur(12px) brightness(0.75);
	}

	@media (min-width: 48rem) {
		dialog {
			height: calc(100vh - 3rem);
			padding: 1.5rem;
			width: calc(100vw - 10rem);
		}
	}

	/* Not .content, whose global rules let the header grow in a wide dialog. */
	.layout {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	header {
		align-items: center;
		display: flex;
		gap: 0.5rem;
		margin-bottom: 1rem;
	}

	header > button {
		color: var(--color-text-strong);
	}

	h2 {
		color: var(--color-text-strong);
		flex: 1 1 auto;
		font-size: 1.125rem;
		font-weight: 600;
		min-width: 0;
	}

	.search-result {
		margin-top: 1rem;
		overflow-y: auto;
	}

	.empty {
		padding: 1rem 0;
	}

	.error {
		background-color: var(--color-red-050);
		border: solid 1px var(--color-red-200);
		border-radius: 8px;
		color: var(--color-red-900);
		margin-bottom: 1rem;
		padding: 0.5rem 0.75rem;
	}
</style>
