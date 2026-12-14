import type { DatabasePool } from 'slonik';
import { filterVisible } from '$lib/authorization';
import {
	buildCategoryFacetsWithCounts,
	filterCategoryContext,
	type CategoryContext
} from '$lib/categoryOptions';
import {
	type Container,
	filterOrganizationalUnits,
	fromCounts,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	type PayloadType,
	templatablePayloadTypes
} from '$lib/models';
import {
	getAllRelatedOrganizationalUnitContainers,
	getIncludedTemplateGuids
} from '$lib/server/db';
import { getManyContainersWithES } from '$lib/server/elasticsearch';
import { withInclusionsIn } from '$lib/server/templateInclusion';
import type { User } from '$lib/stores';
import { extractCustomCategoryFilters } from '$lib/utils/customCategoryFilters';

const allowedTemplateTypes = new Set<PayloadType>(templatablePayloadTypes);

export async function fetchTemplates({
	pool,
	user,
	url,
	rawCategoryContext,
	currentOrganization,
	currentOrganizationalUnit,
	availableIn,
	includedIn
}: {
	pool: DatabasePool;
	user: User;
	url: URL;
	rawCategoryContext: CategoryContext;
	currentOrganization: Container<OrganizationPayload>;
	currentOrganizationalUnit: Container<OrganizationalUnitPayload> | null | undefined;
	availableIn?: string;
	/** The scope whose included templates to list along with its own, see is-included-in. */
	includedIn?: string;
}) {
	let subordinateOrganizationalUnits: string[] = [];

	const requestedTypes = url.searchParams
		.getAll('type')
		.filter((value): value is PayloadType => allowedTemplateTypes.has(value as PayloadType));
	const typeFilter: PayloadType[] =
		requestedTypes.length > 0 ? requestedTypes : [...templatablePayloadTypes];

	const categoryContext = filterCategoryContext(rawCategoryContext, typeFilter);
	const customCategories = extractCustomCategoryFilters(url, categoryContext.keys);

	if (currentOrganizationalUnit) {
		const relatedOrganizationalUnits = await pool.connect(
			getAllRelatedOrganizationalUnitContainers(currentOrganizationalUnit.guid)
		);
		subordinateOrganizationalUnits = relatedOrganizationalUnits
			.filter(({ payload }) => payload.level > currentOrganizationalUnit.payload.level)
			.map(({ guid }) => guid);
	}

	const includedTemplates = includedIn
		? await pool.connect(getIncludedTemplateGuids(includedIn))
		: [];

	const esResult = await getManyContainersWithES(
		currentOrganization.payload.default ? [] : [currentOrganization.guid],
		{
			availableIn,
			customCategories,
			// Included templates pass the organization and organizational unit through includeGuids.
			includeGuids: includedTemplates,
			includedTemplates,
			template: true,
			templateRoot: true,
			terms: url.searchParams.get('terms') ?? '',
			type: typeFilter
		},
		url.searchParams.get('sort') ?? '',
		{ customCategoryKeys: categoryContext.keys, includeFacets: true }
	);
	const data = esResult.facets;

	// Included templates come from elsewhere, so the organizational unit filter keeps them.
	const visible = filterVisible(esResult.containers, user);
	const inScope = new Set(
		filterOrganizationalUnits(
			visible,
			url,
			subordinateOrganizationalUnits,
			currentOrganizationalUnit ?? undefined
		).map(({ guid }) => guid)
	);
	const containers = visible.filter(
		({ guid }) => inScope.has(guid) || includedTemplates.includes(guid)
	);
	// Whether a template is included is up to the database, which the search index follows later.
	const marked = includedIn
		? withInclusionsIn(includedIn, includedTemplates, containers)
		: containers;

	const facets = new Map<string, Map<string, number>>([
		...((!currentOrganization.payload.default ? [['included', new Map()]] : []) as Array<
			[string, Map<string, number>]
		>)
	]);

	const customFacets = buildCategoryFacetsWithCounts(
		categoryContext.options,
		data ? Object.fromEntries(Object.entries(data)) : {}
	);
	for (const [key, values] of customFacets.entries()) {
		facets.set(key, values);
	}

	facets.set('type', fromCounts([...templatablePayloadTypes] as string[], data?.type));

	return { containers: marked, facets };
}
