import { error, json } from '@sveltejs/kit';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import defineAbilityFor from '$lib/authorization';
import { areaSeriesFrom, communeKeyCandidates, parseExternalReference } from '$lib/kommunalAtlas';
import {
	isIndicatorContainer,
	isOrganizationalUnitContainer,
	isOrganizationContainer
} from '$lib/models';
import { getContainerByGuid } from '$lib/server/db';
import { fetchSeries } from '$lib/server/kommunalAtlas';
import type { RequestHandler } from './$types';

// The values of an imported indicator for the sub-areas of its administrative
// area. They are not stored but read from the API, for everybody who may read
// the indicator in the organization or organizational unit it was imported for.
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const indicatorGuid = z.uuid().safeParse(url.searchParams.get('indicator'));
	if (indicatorGuid.error) {
		error(400, { message: unwrapFunctionStore(_)('error.bad_request') });
	}

	const ability = defineAbilityFor(locals.user);
	let scope, indicator;

	try {
		[scope, indicator] = await Promise.all([
			locals.pool.connect(getContainerByGuid(params.guid)),
			locals.pool.connect(getContainerByGuid(indicatorGuid.data))
		]);
	} catch (e: unknown) {
		if (e instanceof NotFoundError) {
			error(404, { message: unwrapFunctionStore(_)('error.not_found') });
		}
		throw e;
	}

	if (
		!(isOrganizationContainer(scope) || isOrganizationalUnitContainer(scope)) ||
		!isIndicatorContainer(indicator) ||
		!ability.can('read', scope) ||
		!ability.can('read', indicator)
	) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	// Only the administrative area of the organization or organizational unit is
	// asked for
	const reference = parseExternalReference(indicator.payload.externalReference);
	if (!reference || !communeKeyCandidates(scope.payload).includes(reference.communeKey)) {
		return json([]);
	}

	try {
		return json(
			areaSeriesFrom(
				await fetchSeries(reference.communeKey, reference.indicatorKey),
				reference.communeKey
			)
		);
	} catch (e: unknown) {
		log.error(
			isErrorLike(e) ? { error: serializeError(e) } : {},
			'Failed to fetch the series of an indicator from the Kommunal-Atlas'
		);
		error(502, { message: unwrapFunctionStore(_)('error.bad_gateway') });
	}
};
