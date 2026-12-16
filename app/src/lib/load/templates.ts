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
	templateWorkspaces = false
}: {
	pool: DatabasePool;
	user: User;
	url: URL;
	rawCategoryContext: CategoryContext;
	currentOrganization: Container<OrganizationPayload>;
	currentOrganizationalUnit: Container<OrganizationalUnitPayload> | null | undefined;
	availableIn?: string;
	/**
	 * Whether template workspaces are used, see useTemplateWorkspaces. Then the templates listed
	 * are the ones offered for the objects created in the scope, the program or measure of
	 * availableIn, or else the current organizational unit or organization: those it provides or
	 * that were created in it, and those included in it. Otherwise an organization or
	 * organizational unit lists the templates of its subordinate organizational units too, as the
	 * filter for them says.
	 */
	templateWorkspaces?: boolean;
}) {
	let subordinateOrganizationalUnits: string[] = [];
	const scope = availableIn ?? currentOrganizationalUnit?.guid ?? currentOrganization.guid;

	const requestedTypes = url.searchParams
		.getAll('type')
		.filter((value): value is PayloadType => allowedTemplateTypes.has(value as PayloadType));
	const typeFilter: PayloadType[] =
		requestedTypes.length > 0 ? requestedTypes : [...templatablePayloadTypes];

	const categoryContext = filterCategoryContext(rawCategoryContext, typeFilter);
	const customCategories = extractCustomCategoryFilters(url, categoryContext.keys);

	if (currentOrganizationalUnit && !templateWorkspaces) {
		const relatedOrganizationalUnits = await pool.connect(
			getAllRelatedOrganizationalUnitContainers(currentOrganizationalUnit.guid)
		);
		subordinateOrganizationalUnits = relatedOrganizationalUnits
			.filter(({ payload }) => payload.level > currentOrganizationalUnit.payload.level)
			.map(({ guid }) => guid);
	}

	const includedTemplates = templateWorkspaces
		? await pool.connect(getIncludedTemplateGuids(scope))
		: [];

	const esResult = await getManyContainersWithES(
		currentOrganization.payload.default && !templateWorkspaces ? [] : [currentOrganization.guid],
		{
			availableIn,
			customCategories,
			// Included templates pass the organization and organizational unit through includeGuids.
			includeGuids: includedTemplates,
			includedTemplates,
			// The own templates of an organizational unit were created in it, those of an organization
			// outside of its organizational units.
			...(templateWorkspaces && !availableIn
				? {
						organizationalUnits: currentOrganizationalUnit ? [currentOrganizationalUnit.guid] : null
					}
				: {}),
			template: true,
			templateRoot: true,
			terms: url.searchParams.get('terms') ?? '',
			type: typeFilter
		},
		url.searchParams.get('sort') ?? '',
		{ customCategoryKeys: categoryContext.keys, includeFacets: true }
	);
	const data = esResult.facets;

	const visible = filterVisible(esResult.containers, user);
	// Whether a template is included is up to the database, which the search index follows later.
	const containers = templateWorkspaces
		? withInclusionsIn(scope, includedTemplates, visible)
		: filterOrganizationalUnits(
				visible,
				url,
				subordinateOrganizationalUnits,
				currentOrganizationalUnit ?? undefined
			);

	const facets = new Map<string, Map<string, number>>([
		...((!currentOrganization.payload.default && !templateWorkspaces
			? [['included', new Map()]]
			: []) as Array<[string, Map<string, number>]>)
	]);

	const customFacets = buildCategoryFacetsWithCounts(
		categoryContext.options,
		data ? Object.fromEntries(Object.entries(data)) : {}
	);
	for (const [key, values] of customFacets.entries()) {
		facets.set(key, values);
	}

	facets.set('type', fromCounts([...templatablePayloadTypes] as string[], data?.type));

	return { containers, facets };
}
