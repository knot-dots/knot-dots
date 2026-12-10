import { error, json } from '@sveltejs/kit';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import defineAbilityFor from '$lib/authorization';
import {
	type AreaSeries,
	areaSeriesFrom,
	communeKeyCandidates,
	parseExternalReference
} from '$lib/kommunalAtlas';
import {
	isIndicatorContainer,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	payloadTypes
} from '$lib/models';
import { getContainerByGuid, getManyContainers } from '$lib/server/db';
import { fetchSeries } from '$lib/server/kommunalAtlas';
import type { RequestHandler } from './$types';

// The values of imported indicators for the sub-areas of their administrative
// area, by indicator. They are not stored but read from the API, for everybody
// who may read the indicators in the organization or organizational unit they
// were imported for. An indicator that has none is answered with an empty list;
// one the API could not be asked about is left out.
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const guids = z.array(z.uuid()).min(1).max(50).safeParse(url.searchParams.getAll('indicator'));
	if (guids.error) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}

	const ability = defineAbilityFor(locals.user);

	const scope = await locals.pool.connect(getContainerByGuid(params.guid)).catch((e: unknown) => {
		if (e instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		throw e;
	});

	if (
		!(isOrganizationContainer(scope) || isOrganizationalUnitContainer(scope)) ||
		!ability.can('read', scope)
	) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	const indicators = await locals.pool.connect(
		getManyContainers(
			[scope.organization],
			{ guid: guids.data, type: [payloadTypes.enum.indicator] },
			''
		)
	);

	// The indicators of the administrative area of this organization or
	// organizational unit
	const communeKeys = communeKeyCandidates(scope.payload);
	const references = new Map(
		indicators
			.filter(isIndicatorContainer)
			.filter((indicator) => ability.can('read', indicator))
			.flatMap(({ guid, payload }) => {
				const reference = parseExternalReference(payload.externalReference);
				return reference && communeKeys.includes(reference.communeKey)
					? [[guid, reference] as const]
					: [];
			})
	);

	const answer: Record<string, AreaSeries[]> = {};

	await Promise.all(
		guids.data.map(async (guid) => {
			const reference = references.get(guid);
			if (!reference) {
				answer[guid] = [];
				return;
			}
			try {
				answer[guid] = areaSeriesFrom(
					await fetchSeries(reference.communeKey, reference.indicatorKey),
					reference.communeKey
				);
			} catch (e: unknown) {
				log.error(
					isErrorLike(e) ? { error: serializeError(e) } : {},
					'Failed to fetch the series of an indicator from the Kommunal-Atlas'
				);
			}
		})
	);

	return json(answer);
};
