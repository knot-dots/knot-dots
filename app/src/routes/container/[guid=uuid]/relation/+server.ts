import { error, json } from '@sveltejs/kit';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import defineAbilityFor, { filterVisible } from '$lib/authorization';
import {
	type BinaryIndicatorPayload,
	type Container,
	type IndicatorPayload,
	isBinaryIndicatorContainer,
	isContainerWithEffect,
	type IndicatorCardPayload,
	type IndicatorListPayload,
	indicatorsOf,
	isIndicatorCardContainer,
	isIndicatorContainer,
	isIndicatorDashboardContainer,
	isIndicatorListContainer,
	isProgramContainer,
	type OrganizationalUnitPayload,
	payloadTypes,
	predicates,
	programTypes,
	relation,
	status,
	taskCategories
} from '$lib/models';
import {
	isInclusionRelationPredicate,
	isProtectedContainerRelationPredicate
} from '$lib/relations';
import { loadCategoryContext } from '$lib/server/categoryOptions';
import { authorizeContainerRelationChanges } from '$lib/server/containerRelations';
import {
	deleteManyContainerRelations,
	getAllContainersRelatedToIndicators,
	getAllContainersRelatedToMeasure,
	getAllContainersRelatedToProgram,
	getAllRelatedContainers,
	getAllRelatedOrganizationalUnitContainers,
	getContainerByGuid,
	getManyContainers,
	getManyOrganizationContainers,
	updateManyContainerRelations
} from '$lib/server/db';
import { extractCustomCategoryFilters } from '$lib/utils/customCategoryFilters';
import type { RequestHandler } from './$types';

export const GET = (async ({ locals, params, url }) => {
	const expectedParams = z.object({
		assignee: z.array(z.string().uuid()).default([]),
		organization: z.array(z.string().uuid()).default([]),
		organizationalUnit: z.array(z.string().uuid()).default([]),
		payloadType: z.array(payloadTypes).default([]),
		program: z.array(z.string()).default([]),
		programType: z.array(programTypes).default([]),
		relationType: z.array(predicates).default([predicates.enum['is-part-of']]),
		sort: z.array(z.enum(['alpha', 'modified', 'priority'])).default(['alpha']),
		status: z.array(status).default([]),
		taskCategory: z.array(taskCategories).default([]),
		terms: z.array(z.string()).default([])
	});
	const parseResult = expectedParams.safeParse(
		Object.fromEntries(
			Object.keys(expectedParams.shape).map((key) => [
				key,
				url.searchParams.has(key) ? url.searchParams.getAll(key) : undefined
			])
		)
	);

	if (!parseResult.success) {
		error(400, { message: parseResult.error.message });
	}
	const organizations = await locals.pool.connect(
		getManyOrganizationContainers({ default: true }, '')
	);

	const categoryContext = await loadCategoryContext({
		connect: locals.pool.connect,
		scope:
			organizations.length > 0
				? [organizations[0].guid, ...parseResult.data.organization]
				: parseResult.data.organization,
		user: locals.user
	});

	const customCategories = extractCustomCategoryFilters(url, categoryContext.keys);

	try {
		const container = await locals.pool.connect(getContainerByGuid(params.guid));

		const ability = defineAbilityFor(locals.user);

		// A card or a list yields its indicators only to those who may read it.
		if (
			(isIndicatorCardContainer(container) || isIndicatorListContainer(container)) &&
			ability.cannot('read', container)
		) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}

		let containers;

		// Cards belong to the dashboard of their organization that shows them, and show to all who
		// may read it, whatever their own visibility.
		let cardsOfDashboard: Container<IndicatorCardPayload>[] = [];

		if (
			isBinaryIndicatorContainer(container) ||
			isIndicatorCardContainer(container) ||
			isIndicatorContainer(container) ||
			isIndicatorDashboardContainer(container) ||
			isIndicatorListContainer(container)
		) {
			// A card, a list or a dashboard of indicators yields its indicators along with the
			// containers related to them, so that all of them are loaded with one request. A dashboard
			// yields the cards and lists it shows as well.
			let indicators: Array<Container<BinaryIndicatorPayload> | Container<IndicatorPayload>> = [];

			let lists: Container<IndicatorListPayload>[] = [];

			if (isIndicatorDashboardContainer(container) && container.payload.item.length > 0) {
				const objects = await locals.pool.connect(
					getManyContainers(
						[],
						{
							guid: container.payload.item.map(({ object }) => object),
							type: [payloadTypes.enum.indicator_card, payloadTypes.enum.indicator_list]
						},
						''
					)
				);
				const mayReadDashboard = ability.can('read', container);
				cardsOfDashboard = objects
					.filter(isIndicatorCardContainer)
					.filter(
						(c) =>
							(mayReadDashboard && c.organization === container.organization) ||
							ability.can('read', c)
					);
				// Lists are objects of their own, shown to those who may read them, like the objects of
				// a collection.
				lists = objects.filter(isIndicatorListContainer).filter((c) => ability.can('read', c));
			}

			const indicatorGuids =
				isIndicatorCardContainer(container) || isIndicatorListContainer(container)
					? indicatorsOf(container)
					: [...cardsOfDashboard, ...lists].flatMap(indicatorsOf);

			if (isBinaryIndicatorContainer(container) || isIndicatorContainer(container)) {
				indicators = [container];
			} else if (indicatorGuids.length > 0) {
				indicators = (
					await locals.pool.connect(
						getManyContainers(
							[],
							{
								guid: indicatorGuids,
								type: [payloadTypes.enum.binary_indicator, payloadTypes.enum.indicator]
							},
							''
						)
					)
				).filter((c) => isBinaryIndicatorContainer(c) || isIndicatorContainer(c));
			}

			if (
				(isBinaryIndicatorContainer(container) || isIndicatorContainer(container)) &&
				parseResult.data.program.length > 0
			) {
				const [containersRelatedToProgram, containersRelatedToIndicator] = await Promise.all([
					locals.pool.connect(
						getAllContainersRelatedToProgram(parseResult.data.program[0], {}, '')
					),
					locals.pool.connect(
						getAllContainersRelatedToIndicators(
							indicators,
							{
								organizations: parseResult.data.organization,
								organizationalUnits: parseResult.data.organizationalUnit
							},
							{
								organizations: parseResult.data.organization,
								organizationalUnits:
									parseResult.data.organizationalUnit.length > 0
										? parseResult.data?.organizationalUnit
										: null
							}
						)
					)
				]);

				containers = containersRelatedToProgram.filter(({ guid }) =>
					containersRelatedToIndicator.some(
						({ guid: relatedContainerGuid }) => relatedContainerGuid === guid
					)
				);
			} else {
				let subordinateOrganizationalUnits: string[] = [];

				if (parseResult.data.organizationalUnit.length == 1) {
					const [currentOrganizationalUnit, relatedOrganizationalUnits] = (await Promise.all([
						locals.pool.connect(getContainerByGuid(parseResult.data.organizationalUnit[0])),
						locals.pool.connect(
							getAllRelatedOrganizationalUnitContainers(parseResult.data.organizationalUnit[0])
						)
					])) as [Container<OrganizationalUnitPayload>, Container<OrganizationalUnitPayload>[]];
					subordinateOrganizationalUnits = relatedOrganizationalUnits
						.filter(({ payload }) => payload.level > currentOrganizationalUnit.payload.level)
						.map(({ guid }) => guid)
						.concat(currentOrganizationalUnit.guid);
				}

				const related = await locals.pool.connect(
					getAllContainersRelatedToIndicators(
						indicators,
						{
							organizations: parseResult.data.organization,
							organizationalUnits: subordinateOrganizationalUnits
						},
						{
							organizations: parseResult.data.organization,
							organizationalUnits:
								parseResult.data.organizationalUnit.length > 0
									? parseResult.data.organizationalUnit
									: null
						}
					)
				);

				containers = isIndicatorContainer(container)
					? related
					: [...lists, ...indicators, ...related];

				// A list has sections of its own.
				if (isIndicatorListContainer(container)) {
					containers.push(
						...(await locals.pool.connect(
							getAllRelatedContainers(
								parseResult.data.organization,
								container.guid,
								[predicates.enum['is-section-of']],
								{},
								'alpha'
							)
						))
					);
				}
			}
		} else if (
			isProgramContainer(container) &&
			[
				predicates.enum['is-part-of'],
				predicates.enum['is-part-of-measure'],
				predicates.enum['is-part-of-program'],
				predicates.enum['is-section-of']
			].some((p) => parseResult.data.relationType.includes(p))
		) {
			containers = await locals.pool.connect(
				getAllContainersRelatedToProgram(
					container.guid,
					{
						customCategories,
						statuses: parseResult.data.status,
						terms: parseResult.data.terms[0],
						type: parseResult.data.payloadType
					},
					''
				)
			);
		} else if (isContainerWithEffect(container)) {
			containers = await locals.pool.connect(
				getAllContainersRelatedToMeasure(
					container.guid,
					{
						assignees: parseResult.data.assignee,
						customCategories,
						taskCategories: parseResult.data.taskCategory,
						terms: parseResult.data.terms[0],
						type: parseResult.data.payloadType
					},
					parseResult.data.sort[0]
				)
			);
		} else {
			containers = await locals.pool.connect(
				getAllRelatedContainers(
					parseResult.data.organization,
					params.guid,
					parseResult.data.relationType,
					{
						assignees: parseResult.data.assignee,
						customCategories,
						organizationalUnits: parseResult.data.organizationalUnit,
						programTypes: parseResult.data.programType,
						statuses: parseResult.data.status,
						taskCategories: parseResult.data.taskCategory,
						terms: parseResult.data.terms[0],
						type: parseResult.data.payloadType
					},
					parseResult.data.sort[0]
				)
			);
		}
		return json([...cardsOfDashboard, ...filterVisible(containers, locals.user)]);
	} catch (e) {
		if (e instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		} else {
			throw e;
		}
	}
}) satisfies RequestHandler;

export const POST = (async ({ locals, params, request }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	if (request.headers.get('Content-Type') != 'application/json') {
		error(415, { message: unwrapFunctionStore(_)('error.unsupported_media_type') });
	}

	const data = await request.json().catch((reason: SyntaxError) => {
		error(400, { message: reason.message });
	});
	// DELETE must not carry a request body, so relations are removed through
	// this handler as well: entries flagged with deleted are taken away,
	// everything else is upserted, all within a single transaction.
	const parseResult = z
		.array(relation.extend({ deleted: z.boolean().default(false) }))
		.safeParse(data);

	if (!parseResult.success) {
		error(422, parseResult.error);
	}
	// Inclusions of templates are protected from new revisions only: they are changed here, under
	// their own rules, see authorizeContainerRelationChanges.
	if (
		parseResult.data.some(
			({ predicate }) =>
				isProtectedContainerRelationPredicate(predicate) && !isInclusionRelationPredicate(predicate)
		)
	) {
		error(422, { message: unwrapFunctionStore(_)('error.unprocessable_entity') });
	}

	await locals.pool.transaction(async (tx) => {
		// This route only allows updating relations if the container
		// represented by the guid parameter of the route is either the subject or
		// the object. To ensure consistency with the front-end, the permission to
		// update the container represented by the guid parameter of the route and
		// the permission to read the other are required. Unauthorized changes
		// are ignored.
		const guid = parseResult.data
			.filter(({ object, subject }) => object == params.guid || subject == params.guid)
			.flatMap(({ object, subject }) => [object, subject]);

		const containers =
			guid.length > 0
				? await getManyContainers(
						[],
						{
							guid
						},
						'alpha'
					)(tx)
				: [];
		const { authorized } = authorizeContainerRelationChanges({
			changes: parseResult.data,
			containers,
			features: locals.features,
			guid: params.guid,
			user: locals.user
		});

		const removed = authorized.filter(({ deleted }) => deleted);
		if (removed.length > 0) {
			await deleteManyContainerRelations(removed)(tx);
		}

		const upserted = authorized.filter(({ deleted }) => !deleted);
		if (upserted.length > 0) {
			await updateManyContainerRelations(upserted)(tx);
		}
	});

	return new Response(null, { status: 204 });
}) satisfies RequestHandler;
