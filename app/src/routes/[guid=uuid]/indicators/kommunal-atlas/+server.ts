import { error, json } from '@sveltejs/kit';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import {
	administrativeAreaLevel,
	administrativeAreaValues,
	communeKeyCandidates,
	indicatorPayloadFromCatalog,
	kommunalAtlasSource,
	type Series
} from '$lib/kommunalAtlas';
import {
	type ActualDataPayload,
	type Container,
	containerOfType,
	type IndicatorPayload,
	isActualDataContainer,
	isIndicatorContainer,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	type NewContainer,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	payloadTypes,
	predicates
} from '$lib/models';
import { enrichContainers } from '$lib/server/computeUserGrants';
import type { NewContainerWithGuid } from '$lib/server/containerCopyPlan';
import {
	createManyContainers,
	getContainerByGuid,
	getManyContainers,
	updateContainer
} from '$lib/server/db';
import { enqueueIndexingEvents } from '$lib/server/indexingQueue';
import { fetchCatalog, type FetchOptions, fetchStatistics } from '$lib/server/kommunalAtlas';
import type { RequestHandler } from './$types';

type Scope = Container<OrganizationPayload> | Container<OrganizationalUnitPayload>;

// The organization or organizational unit to import into, for users who may
// create indicators and actual data there.
async function authorize(locals: App.Locals, guid: string) {
	if (!createFeatureDecisions(locals.features).useKommunalAtlas()) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	const ability = defineAbilityFor(locals.user);
	let scope: Scope;

	try {
		const container = await locals.pool.connect(getContainerByGuid(guid));
		if (
			!(isOrganizationContainer(container) || isOrganizationalUnitContainer(container)) ||
			!ability.can('read', container)
		) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		scope = container;
	} catch (e: unknown) {
		if (e instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		throw e;
	}

	if (
		!ability.can('create', containerOfType(payloadTypes.enum.indicator, scope)) ||
		!ability.can('create', containerOfType(payloadTypes.enum.actual_data, scope))
	) {
		error(403, { message: unwrapFunctionStore(_)('error.forbidden') });
	}

	return { ability, scope };
}

// The indicators of the organization or organizational unit. An imported one
// is known by its external reference alone: its category is the user's to
// change, as its title is.
function indicatorsOf(scope: Scope) {
	return getManyContainers(
		[scope.organization],
		{
			organizationalUnits: isOrganizationalUnitContainer(scope) ? [scope.guid] : null,
			template: false,
			type: [payloadTypes.enum.indicator]
		},
		'alpha'
	);
}

// The catalog of the administrative area of the organization or organizational
// unit
async function fetchCatalogOrFail(scope: Scope, options?: FetchOptions) {
	const found = await fetchCatalog(communeKeyCandidates(scope.payload), options).catch(
		(e: unknown) => {
			log.error(
				isErrorLike(e) ? { error: serializeError(e) } : {},
				'Failed to fetch the catalog of an administrative area from the Kommunal-Atlas'
			);
			error(502, { message: unwrapFunctionStore(_)('error.bad_gateway') });
		}
	);
	if (!found) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}
	return found;
}

// The indicators the atlas offers for the administrative area. A set has no
// values of its own.
export const GET: RequestHandler = async ({ locals, params }) => {
	const { scope } = await authorize(locals, params.guid);

	const [{ catalog, communeKey }, existing] = await Promise.all([
		fetchCatalogOrFail(scope),
		locals.pool.connect(indicatorsOf(scope))
	]);
	const references = new Set(
		existing.filter(isIndicatorContainer).map(({ payload }) => payload.externalReference)
	);

	return json(
		catalog
			.filter(({ isSet }) => !isSet)
			.map((entry) => {
				const { externalReference, title } = indicatorPayloadFromCatalog(
					entry,
					catalog,
					communeKey
				);
				return {
					category: entry.category,
					imported: references.has(externalReference),
					key: entry.key,
					title,
					years: entry.years
				};
			})
	);
};

// Creates the selected indicators and stores the values of the administrative
// area as their actual data. An indicator that exists is left as it is, since
// it may have been edited; only its imported values are replaced. The answer
// holds the containers that were created.
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const { ability, scope } = await authorize(locals, params.guid);

	if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) {
		error(415, { message: unwrapFunctionStore(_)('error.unsupported_media_type') });
	}

	const keys = z
		.array(z.string().min(1))
		.min(1)
		.safeParse((await request.formData()).getAll('indicator'));
	if (keys.error) {
		error(422, { message: keys.error.message });
	}

	// Whoever imports wants the values of today, so the API is asked whether
	// the answers kept from earlier requests still hold.
	const { catalog, communeKey } = await fetchCatalogOrFail(scope, { revalidate: true });
	const selected = catalog.filter(({ isSet, key }) => !isSet && keys.data.includes(key));

	// Only the values of the administrative area as a whole are stored, so the
	// series of its spatial level are asked for, for all indicators at once.
	let series: Map<string, Series[]>;
	try {
		series = await fetchStatistics(
			communeKey,
			selected.map(({ key }) => key),
			administrativeAreaLevel(communeKey),
			{ revalidate: true }
		);
	} catch (e: unknown) {
		log.error(
			isErrorLike(e) ? { error: serializeError(e) } : {},
			'Failed to fetch the values of indicators from the Kommunal-Atlas'
		);
		error(502, { message: unwrapFunctionStore(_)('error.bad_gateway') });
	}

	const user = [{ predicate: predicates.enum['is-creator-of'], subject: locals.user.guid }];

	const { created, stored } = await locals.pool.transaction(async (tx) => {
		const existing = new Map(
			(await indicatorsOf(scope)(tx))
				.filter(isIndicatorContainer)
				.map((container) => [container.payload.externalReference, container])
		);
		// New containers get their guid in advance, so that actual data can refer
		// to an indicator that is stored along with them.
		const inserts: NewContainerWithGuid[] = [];
		const updated: string[] = [];

		for (const entry of selected) {
			const values = administrativeAreaValues(
				series.get(entry.key) ?? [],
				communeKey,
				scope.payload.officialMunicipalityKey
			);
			const payload = indicatorPayloadFromCatalog(entry, catalog, communeKey);

			let indicator: Pick<Container<IndicatorPayload>, 'guid' | 'payload'> | undefined =
				existing.get(payload.externalReference);
			let actualData: Container<ActualDataPayload>[] = [];
			if (indicator) {
				actualData = (
					await getManyContainers(
						[scope.organization],
						{
							indicators: [indicator.guid],
							organizationalUnits: isOrganizationalUnitContainer(scope) ? [scope.guid] : null,
							type: [payloadTypes.enum.actual_data]
						},
						''
					)(tx)
				).filter(isActualDataContainer);
			} else {
				const newIndicator = {
					...(containerOfType(
						payloadTypes.enum.indicator,
						scope
					) as NewContainer<IndicatorPayload>),
					guid: crypto.randomUUID(),
					relation: [],
					user
				};
				newIndicator.payload = { ...newIndicator.payload, ...payload };
				inserts.push(newIndicator);
				indicator = newIndicator;
			}
			const imported = actualData.find(({ payload }) => payload.source === kommunalAtlasSource);

			if (values.length > 0 && imported) {
				if (ability.can('update', imported)) {
					await updateContainer({
						...imported,
						payload: { ...imported.payload, values },
						user
					})(tx);
					updated.push(imported.guid);
				}
			} else if (values.length > 0 || actualData.length === 0) {
				// A workspace shows the indicators that have actual data in it, so an
				// indicator without values of the administrative area gets an empty set of
				// its own, as an activated indicator does.
				const newActualData = {
					...(containerOfType(
						payloadTypes.enum.actual_data,
						scope
					) as NewContainer<ActualDataPayload>),
					guid: crypto.randomUUID(),
					relation: [],
					user
				};
				newActualData.payload = {
					...newActualData.payload,
					indicator: indicator.guid,
					title: indicator.payload.title,
					visibility: indicator.payload.visibility,
					...(values.length > 0 ? { source: kommunalAtlasSource, values } : undefined)
				};
				inserts.push(newActualData);
			}
		}

		const { affectedIndexingGuids, containers } = await createManyContainers(inserts)(tx);

		return {
			// The workspace shows the answer before the search index has the new
			// containers, so they carry the grants of the user, like any read result.
			created: await enrichContainers(tx, containers),
			stored: [...affectedIndexingGuids, ...updated]
		};
	});

	// The search index takes up what was stored once the transaction is through.
	// Asked earlier, it does not find a new container and looks again half a
	// minute later, and it keeps a changed one as it was, which is what updating
	// a container inside the transaction leads to.
	const timestamp = new Date().toISOString();
	await enqueueIndexingEvents(stored.map((guid) => ({ action: 'upsert', guid, timestamp })));

	return json(created, { status: created.length > 0 ? 201 : 200 });
};
