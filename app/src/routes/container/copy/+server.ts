import { error, json } from '@sveltejs/kit';
import { UniqueIntegrityConstraintViolationError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { containerCopyPreviewRequest, containerCopyRequest } from '$lib/containerCopy';
import { CopyPlanError } from '$lib/server/containerCopyPlan';
import {
	ContainerCopyServiceError,
	executeContainerCopy,
	loadContainerCopyPreview
} from '$lib/server/containerCopyService';
import type { RequestHandler } from './$types';

const maxPlanSize = 10000;
const maxGraphSize = 10000;

function message(key: string) {
	return unwrapFunctionStore(_)(key);
}

const serviceErrorResponses = {
	source_unavailable: [404, 'error.not_found'],
	unsupported_copy_source: [422, 'error.copy_unsupported_source'],
	invalid_target: [422, 'error.copy_unsupported_source'],
	create_forbidden: [403, 'error.forbidden'],
	copy_too_large: [413, 'error.copy_too_large'],
	individual_profile_exists: [409, 'error.individual_profile_exists']
} as const;

function serviceErrorResponse(caught: unknown) {
	if (!(caught instanceof ContainerCopyServiceError)) {
		return undefined;
	}
	return Object.hasOwn(serviceErrorResponses, caught.code)
		? serviceErrorResponses[caught.code as keyof typeof serviceErrorResponses]
		: undefined;
}

export const GET = (async ({ locals, url }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: message('error.unauthorized') });
	}

	const sourceGuids = url.searchParams.getAll('sourceGuid');
	const availableInValues = url.searchParams.getAll('availableIn');
	const hasUnexpectedParameter = [...url.searchParams.keys()].some(
		(key) => key !== 'sourceGuid' && key !== 'availableIn'
	);
	if (sourceGuids.length !== 1 || availableInValues.length > 1 || hasUnexpectedParameter) {
		error(400, { message: message('error.bad_request') });
	}

	const parseResult = containerCopyPreviewRequest.safeParse({
		availableIn: availableInValues[0] ?? null,
		sourceGuid: sourceGuids[0]
	});
	if (!parseResult.success) {
		error(400, { message: message('error.bad_request') });
	}

	try {
		return json(
			await locals.pool.connect((connection) =>
				loadContainerCopyPreview({
					features: locals.features ?? [],
					request: parseResult.data,
					connection,
					user: locals.user,
					maxGraphSize
				})
			)
		);
	} catch (caught) {
		const serviceResponse = serviceErrorResponse(caught);
		if (serviceResponse) {
			error(serviceResponse[0], { message: message(serviceResponse[1]) });
		}
		if (caught instanceof CopyPlanError) {
			error(404, { message: message('error.copy_invalid') });
		}
		throw caught;
	}
}) satisfies RequestHandler;

export const POST = (async ({ locals, request }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: message('error.unauthorized') });
	}

	if (request.headers.get('content-type')?.split(';', 1)[0].trim() !== 'application/json') {
		error(415, { message: message('error.unsupported_media_type') });
	}

	const data = await request.json().catch(() => {
		error(400, { message: message('error.bad_request') });
	});

	const parseResult = containerCopyRequest.safeParse(data);
	if (!parseResult.success) {
		error(422, { message: message('error.copy_invalid') });
	}

	try {
		const root = await locals.pool.connect((connection) =>
			executeContainerCopy({
				features: locals.features ?? [],
				request: parseResult.data,
				connection,
				user: locals.user,
				maxGraphSize,
				maxPlanSize
			})
		);
		return json(root, { status: 201, headers: { location: `/container/${root.guid}` } });
	} catch (caught) {
		const serviceResponse = serviceErrorResponse(caught);

		if (serviceResponse) {
			error(serviceResponse[0], { message: message(serviceResponse[1]) });
		}

		if (caught instanceof CopyPlanError) {
			error(422, { message: message('error.copy_invalid') });
		}

		if (caught instanceof UniqueIntegrityConstraintViolationError) {
			if (
				caught.constraint === 'container_payload_organization_slug_key' ||
				caught.constraint === 'container_payload_organizational_unit_slug_key'
			) {
				error(409, { message: message('error.slug_not_available') });
			}
		}
		throw caught;
	}
}) satisfies RequestHandler;
