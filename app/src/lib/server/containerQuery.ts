import { error } from '@sveltejs/kit';
import { Roarr as log } from 'roarr';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import { adopterScope } from '$lib/adoptions';
import defineAbilityFor, { filterVisible } from '$lib/authorization';
import {
	buildCategoryFacetsWithCounts,
	type CategoryContext,
	filterCategoryContext
} from '$lib/categoryOptions';
import { containerGroup, matchesContainerGroup } from '$lib/containerGroups';
import {
	administrativeTypes,
	type AnyPayload,
	computeFacetCount,
	type Container,
	findDescendants,
	fromCounts,
	indicatorCategories,
	indicatorTypes,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	levels,
	payloadTypes,
	predicates,
	programTypes,
	resourceCategories,
	resourceUnits,
	status,
	taskCategories
} from '$lib/models';
import { createFeatureDecisions } from '$lib/features';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '$lib/pagination';
import { loadCategoryContext } from '$lib/server/categoryOptions';
import { loadApplicationContext } from '$lib/server/applicationContext';
import {
	getAdoptedContainerGuids,
	getAllRelatedContainers,
	getContainerByGuid,
	getIncludedTemplateGuids,
	getManyContainers,
	getManyOrganizationContainers
} from '$lib/server/db';
import { getManyContainersWithES } from '$lib/server/elasticsearch';
import { withInclusionsIn } from '$lib/server/templateInclusion';
import type { User } from '$lib/stores';
import { isTemplateInclusionScope } from '$lib/templateScopes';
import { extractCustomCategoryFilters } from '$lib/utils/customCategoryFilters';
import { type DatabaseConnection, NotFoundError } from 'slonik';

type Connect = <T>(fn: (connection: DatabaseConnection) => Promise<T>) => Promise<T>;

export type ContainerV2Response = {
	containers: Container<AnyPayload>[];
	page: {
		limit: number;
		offset: number;
		total: number;
		hasMore: boolean;
		nextOffset: number | null;
	};
	facets: Record<string, Record<string, number>>;
};

export type ContainerGroupsV2Response = {
	facets: ContainerV2Response['facets'];
	groups: Pick<ContainerV2Response, 'containers' | 'page'>[];
};

const querySchema = z.object({
	administrativeType: z.array(administrativeTypes).default([]),
	assignee: z.array(z.uuid()).default([]),
	availableIn: z.array(z.uuid()).max(1).default([]),
	categoryMatch: z.array(z.enum(['any', 'all'])).default(['all']),
	contextGuid: z.array(z.uuid()).default([]),
	excludeRelation: z.array(predicates).default([]),
	facets: z.array(z.stringbool()).default([]),
	federalState: z.array(z.string()).default([]),
	guid: z.array(z.uuid()).default([]),
	hierarchyLevel: z.array(z.coerce.number().int().gte(1).lte(6)).default([]),
	includableIn: z.array(z.uuid()).max(1).default([]),
	includedIn: z.array(z.uuid()).max(1).default([]),
	indicator: z.array(z.uuid()).default([]),
	indicatorCategory: z.array(indicatorCategories).default([]),
	indicatorType: z.array(indicatorTypes).default([]),
	included: z.array(z.enum(['subordinate_organizational_units'])).default([]),
	level: z.array(levels).default([]),
	limit: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
	member: z.array(z.uuid()).default([]),
	offset: z.coerce.number().int().nonnegative().default(0),
	organization: z
		.array(z.uuid())
		.default([])
		.or(
			z
				.array(z.literal('ANY'))
				.length(1)
				.transform(() => undefined)
		),
	organizationalUnit: z
		.array(z.uuid())
		.or(
			z
				.array(z.literal(''))
				.length(1)
				.transform(() => null)
		)
		.default([]),
	programType: z.array(programTypes).default([]),
	relatedTo: z.array(z.uuid()).default([]),
	relationType: z.array(predicates).default([predicates.enum['is-part-of']]),
	resource: z.array(z.string()).default([]),
	resourceCategory: z.array(resourceCategories).default([]),
	sort: z.array(z.enum(['alpha', 'date', 'modified', 'priority', 'relevance'])).default(['alpha']),
	status: z.array(status).default([]),
	taskCategory: z.array(taskCategories).default([]),
	template: z.array(z.stringbool()).default([]),
	templateRoot: z.array(z.stringbool()).max(1).default([]),
	terms: z.array(z.string()).default([]),
	type: z.array(payloadTypes).default([])
});

type ContainerQueryParams = Omit<
	z.infer<typeof querySchema>,
	| 'availableIn'
	| 'categoryMatch'
	| 'contextGuid'
	| 'facets'
	| 'includableIn'
	| 'includedIn'
	| 'sort'
	| 'template'
	| 'templateRoot'
	| 'terms'
> & {
	availableIn: string | undefined;
	categoryMatch: 'any' | 'all';
	contextGuid: string | undefined;
	facets: boolean;
	/** The scope for which to find the templates it could include, see is-included-in. */
	includableIn: string | undefined;
	/** The scope whose included templates to find along with the others, see is-included-in. */
	includedIn: string | undefined;
	sort: 'alpha' | 'date' | 'modified' | 'priority' | 'relevance';
	template: boolean;
	templateRoot: boolean | undefined;
	terms: string;
};

function parseContainerQuery(url: URL): ContainerQueryParams {
	const raw = Object.fromEntries(
		Object.keys(querySchema.shape).map((key) => {
			if (key === 'relatedTo') {
				return [
					key,
					url.searchParams.has('relatedTo')
						? url.searchParams.getAll('relatedTo')
						: url.searchParams.getAll('related-to')
				];
			} else if (key === 'type') {
				return [
					key,
					url.searchParams.has('type')
						? url.searchParams.getAll('type')
						: url.searchParams.getAll('payloadType')
				];
			} else if (key === 'included' && !url.searchParams.has('includedChanged')) {
				return [key, ['subordinate_organizational_units']];
			}
			return [key, url.searchParams.has(key) ? url.searchParams.getAll(key) : undefined];
		})
	);
	const parseResult = querySchema.safeParse(raw);

	if (!parseResult.success) {
		error(400, { message: parseResult.error.message });
	}
	if (parseResult.data.availableIn.length > 0 && parseResult.data.template[0] !== true) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}
	if (parseResult.data.templateRoot.length > 0 && parseResult.data.template[0] !== true) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}
	if (
		(parseResult.data.includedIn.length > 0 || parseResult.data.includableIn.length > 0) &&
		parseResult.data.template[0] !== true
	) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}
	if (
		parseResult.data.includableIn.length > 0 &&
		(parseResult.data.availableIn.length > 0 || parseResult.data.includedIn.length > 0)
	) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}

	return {
		...parseResult.data,
		availableIn: parseResult.data.availableIn[0],
		categoryMatch: parseResult.data.categoryMatch[0] ?? 'all',
		contextGuid: parseResult.data.contextGuid[0],
		facets: parseResult.data.facets[0] ?? true,
		includableIn: parseResult.data.includableIn[0],
		includedIn: parseResult.data.includedIn[0],
		sort: parseResult.data.sort[0] ?? 'alpha',
		template: parseResult.data.template[0] ?? false,
		templateRoot: parseResult.data.templateRoot[0],
		terms: parseResult.data.terms[0] ?? ''
	};
}

function mapToRecord(
	map: Map<string, Map<string, number>>
): Record<string, Record<string, number>> {
	return Object.fromEntries(
		Array.from(map.entries()).map(([key, values]) => [key, Object.fromEntries(values)])
	);
}

function baseFacetMap(
	counts: Record<string, Record<string, number>> = {},
	categoryContext: CategoryContext
) {
	const facets = new Map<string, Map<string, number>>([
		[
			'administrativeType',
			fromCounts(administrativeTypes.options as string[], counts.administrativeType)
		],
		['assignee', fromCounts(Object.keys(counts.assignee ?? {}), counts.assignee)],
		['federalState', fromCounts(Object.keys(counts.federalState ?? {}), counts.federalState)],
		['organization', fromCounts(Object.keys(counts.organization ?? {}), counts.organization)],
		[
			'organizationalUnit',
			fromCounts(Object.keys(counts.organizationalUnit ?? {}), counts.organizationalUnit)
		],
		['programType', fromCounts(programTypes.options as string[], counts.programType)],
		[
			'indicatorCategory',
			fromCounts(indicatorCategories.options as string[], counts.indicatorCategory)
		],
		['indicatorType', fromCounts(indicatorTypes.options as string[], counts.indicatorType)],
		[
			'resourceCategory',
			fromCounts(resourceCategories.options as string[], counts.resourceCategory)
		],
		['resourceUnit', fromCounts(resourceUnits.options as string[], counts.resourceUnit)],
		['status', fromCounts(status.options as string[], counts.status)],
		['taskCategory', fromCounts(taskCategories.options as string[], counts.taskCategory)],
		['type', fromCounts(payloadTypes.options as string[], counts.type)]
	]);

	for (const [key, values] of buildCategoryFacetsWithCounts(
		categoryContext.options,
		counts
	).entries()) {
		facets.set(key, values);
	}

	return facets;
}

function buildFilters(
	params: ContainerQueryParams,
	customCategories: Record<string, string[]>,
	overrides: {
		includeGuids?: string[];
		includedTemplates?: string[];
		organizationalUnits?: string[] | null;
	} = {}
) {
	return {
		administrativeTypes: params.administrativeType,
		assignees: params.assignee,
		availableIn: params.availableIn,
		customCategories,
		customCategoryMatch: params.categoryMatch,
		excludeRelation: params.excludeRelation,
		federalStates: params.federalState,
		guid: params.guid,
		hierarchyLevels: params.hierarchyLevel,
		includeGuids: overrides.includeGuids,
		includedTemplates: overrides.includedTemplates,
		indicators: params.indicator,
		indicatorCategories: params.indicatorCategory,
		indicatorTypes: params.indicatorType,
		levels: params.level,
		members: params.member,
		organizationalUnits:
			'organizationalUnits' in overrides
				? overrides.organizationalUnits
				: params.organizationalUnit,
		programTypes: params.programType,
		resource: params.resource,
		resourceCategories: params.resourceCategory,
		statuses: params.status,
		taskCategories: params.taskCategory,
		template: params.template,
		templateRoot: params.templateRoot,
		terms: params.terms,
		type: params.type
	};
}

function canUseElasticsearch(params: ContainerQueryParams) {
	return (
		params.relatedTo.length === 0 &&
		params.excludeRelation.length === 0 &&
		params.indicator.length === 0 &&
		params.member.length === 0 &&
		params.resource.length === 0 &&
		!params.type.includes(payloadTypes.enum.actual_data)
	);
}

function paginate(
	containers: Container<AnyPayload>[],
	limit: number,
	offset: number,
	total: number
) {
	const hasMore = offset + limit < total;
	return {
		containers: containers.slice(offset, offset + limit),
		page: {
			limit,
			offset,
			total,
			hasMore,
			nextOffset: hasMore ? offset + limit : null
		}
	};
}

async function loadCategoryContextForQuery(organization: string[], connect: Connect, user: User) {
	const organizations = await connect(getManyOrganizationContainers({ default: true }, ''));
	return await loadCategoryContext({
		connect,
		scope: organizations.length > 0 ? [organizations[0].guid, ...organization] : organization,
		user
	});
}

export async function loadContainerV2(params: {
	locals: App.Locals;
	url: URL;
}): Promise<ContainerV2Response> {
	const query = parseContainerQuery(params.url);
	const { containers, facets } = await searchContainers(params, query);
	const page = paginate(containers, query.limit, query.offset, containers.length);

	return {
		containers: page.containers,
		page: page.page,
		facets: mapToRecord(facets)
	};
}

// Loads the first pages of several groups of the containers matching a query,
// such as the columns of a board, with a single search. The facets are those
// of all containers matching the query.
export async function loadContainerGroupsV2(params: {
	locals: App.Locals;
	url: URL;
}): Promise<ContainerGroupsV2Response> {
	const query = parseContainerQuery(params.url);
	const groupsResult = z
		.array(containerGroup)
		.min(1)
		.safeParse(params.url.searchParams.getAll('group'));

	if (!groupsResult.success) {
		error(400, { message: groupsResult.error.message });
	}

	const { containers, facets } = await searchContainers(params, query);

	return {
		facets: mapToRecord(facets),
		groups: groupsResult.data.map((group) => {
			const groupContainers = containers.filter((container) =>
				matchesContainerGroup(container, group)
			);
			return paginate(groupContainers, query.limit, query.offset, groupContainers.length);
		})
	};
}

/**
 * The filters for the templates that the scope could include: template roots no program or measure
 * provides, of the scope's organization or public, which the scope neither owns nor includes
 * already. See $lib/server/templateInclusion for the rules that the inclusion itself follows.
 */
async function includableTemplateFilters(locals: App.Locals, scopeGuid: string) {
	if (!createFeatureDecisions(locals.features).useTemplateWorkspaces()) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	const scope = await locals.pool.connect(getContainerByGuid(scopeGuid)).catch((reason) => {
		if (reason instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		throw reason;
	});

	if (!isTemplateInclusionScope(scope) || defineAbilityFor(locals.user).cannot('read', scope)) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	return {
		// A template program or measure cannot include itself.
		excludeGuids: [
			scope.guid,
			...(await locals.pool.connect(getIncludedTemplateGuids(scope.guid)))
		],
		notOwnedBy:
			isOrganizationContainer(scope) || isOrganizationalUnitContainer(scope)
				? {
						organization: scope.organization,
						organizationalUnit: isOrganizationalUnitContainer(scope) ? scope.guid : null
					}
				: undefined,
		organizationOrPublic: scope.organization
	};
}

async function searchContainers(
	params: { locals: App.Locals; url: URL },
	query: ContainerQueryParams
) {
	const applicationContext = query.contextGuid
		? await loadApplicationContext({
				locals: params.locals,
				params: { guid: query.contextGuid },
				url: params.url
			})
		: undefined;
	// Templates that could be included come from any organization, see includableTemplateFilters,
	// unless the organizations are chosen.
	const includable = query.includableIn
		? await includableTemplateFilters(params.locals, query.includableIn)
		: undefined;
	const organization =
		query.organization === undefined
			? []
			: query.organization.length > 0 || includable
				? query.organization
				: applicationContext && !applicationContext.currentOrganization.payload.default
					? [applicationContext.currentOrganization.guid]
					: [];
	const scopedQuery = { ...query, organization, ...(includable ? { templateRoot: true } : {}) };
	// Templates to include are filtered by the categories of the organization including them.
	const categoryContext =
		applicationContext?.categoryContext ??
		(await loadCategoryContextForQuery(
			includable ? [includable.organizationOrPublic] : scopedQuery.organization,
			params.locals.pool.connect,
			params.locals.user
		));

	const queriedCategoryContext =
		scopedQuery.type.length > 0
			? filterCategoryContext(categoryContext, scopedQuery.type)
			: categoryContext;

	const ouOverrides: { organizationalUnits?: string[] | null } = {};

	// Templates to include come from anywhere, not from the organizational units in context.
	if (applicationContext && !includable) {
		if (applicationContext.currentOrganizationalUnit) {
			if (scopedQuery.included.includes('subordinate_organizational_units')) {
				ouOverrides.organizationalUnits = [
					applicationContext.currentOrganizationalUnit.guid,
					...findDescendants(
						applicationContext.currentOrganizationalUnit,
						applicationContext.organizationalUnits,
						[predicates.enum['is-part-of']]
					).map(({ guid }) => guid)
				];
			} else {
				ouOverrides.organizationalUnits = [applicationContext.currentOrganizationalUnit.guid];
			}
		} else {
			if (scopedQuery.included.includes('subordinate_organizational_units')) {
				ouOverrides.organizationalUnits = [];
			} else {
				ouOverrides.organizationalUnits = null;
			}
		}
	}

	// Containers adopted into the current organization context are computed on
	// demand and widen the organization/organizational unit scope of the query.
	const includeGuids =
		applicationContext && createFeatureDecisions(params.locals.features).useAdoptions()
			? await params.locals.pool.connect(getAdoptedContainerGuids(adopterScope(applicationContext)))
			: [];

	if (includeGuids.length > 10000) {
		log.warn(`the adoption scope of ${query.contextGuid} spans ${includeGuids.length} containers`);
	}

	// Templates included in a scope pass its organization, organizational unit and provider. Without
	// template workspaces, no templates are included anywhere.
	const includedIn =
		query.includedIn && createFeatureDecisions(params.locals.features).useTemplateWorkspaces()
			? query.includedIn
			: undefined;
	const includedTemplates = includedIn
		? await params.locals.pool.connect(getIncludedTemplateGuids(includedIn))
		: [];
	// They pass the organization and organizational unit like adopted containers do.
	const widenedGuids = [...includeGuids, ...includedTemplates];

	const useElasticsearch = canUseElasticsearch(scopedQuery);
	const customCategories = extractCustomCategoryFilters(params.url, queriedCategoryContext.keys);

	if (includable && !useElasticsearch) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}

	let rawContainers: Container<AnyPayload>[];
	let esFacets: Record<string, Record<string, number>> | undefined;

	if (useElasticsearch) {
		const filters = {
			...buildFilters(scopedQuery, customCategories, {
				...ouOverrides,
				includeGuids: widenedGuids,
				includedTemplates
			}),
			...includable
		};
		const result = await getManyContainersWithES(scopedQuery.organization, filters, query.sort, {
			customCategoryKeys: queriedCategoryContext.keys,
			includeFacets: query.facets
		});
		rawContainers = result.containers;
		esFacets = result.facets;
	} else {
		const filters = buildFilters(scopedQuery, customCategories, {
			...ouOverrides,
			includeGuids: widenedGuids,
			includedTemplates
		});
		rawContainers =
			query.relatedTo.length > 0
				? await params.locals.pool.connect(
						getAllRelatedContainers(
							scopedQuery.organization,
							query.relatedTo,
							query.relationType,
							{
								...filters,
								organizationalUnits: undefined
							},
							query.sort
						)
					)
				: await params.locals.pool.connect(
						getManyContainers(scopedQuery.organization, filters, query.sort)
					);
	}

	// Whether a template is included is up to the database, which the search index follows later.
	const containers = filterVisible(
		includedIn ? withInclusionsIn(includedIn, includedTemplates, rawContainers) : rawContainers,
		params.locals.user
	);
	const facets = !query.facets
		? new Map<string, Map<string, number>>()
		: esFacets
			? baseFacetMap(esFacets, queriedCategoryContext)
			: computeFacetCount(baseFacetMap({}, queriedCategoryContext), containers);

	return { containers, facets };
}
