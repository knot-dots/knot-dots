import { error, json } from '@sveltejs/kit';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import type { Predicate } from '$lib/models';
import {
	memberRolePredicates,
	memberRoles,
	newUser,
	payloadTypes,
	predicates,
	userRelationsForMemberRole,
	withOwnMatrix
} from '$lib/models';
import { getContainerByGuid, updateContainer } from '$lib/server/db';
import { findOrInviteUser } from '$lib/server/invitation';
import { addUserToGroup } from '$lib/server/keycloak';
import type { RequestHandler } from './$types';

export const POST = (async ({ locals, request }) => {
	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	if (request.headers.get('Content-Type') != 'application/json') {
		error(415, { message: unwrapFunctionStore(_)('error.unsupported_media_type') });
	}

	const ability = defineAbilityFor(locals.user);

	const data = await request.json().catch((reason: SyntaxError) => {
		error(400, { message: reason.message });
	});

	const parseResult = newUser.safeParse(data);
	if (!parseResult.success) {
		error(422, parseResult.error);
	}

	const container = await locals.pool.transaction(
		getContainerByGuid(parseResult.data.container.guid)
	);

	if (!ability.can('manage-users', container)) {
		error(403, { message: unwrapFunctionStore(_)('error.forbidden') });
	}

	const role = parseResult.data.role ?? memberRoles.enum.observer;

	// with the permission matrix, objects have administrators of their own
	if (
		role === memberRoles.enum.administrator &&
		container.payload.type !== payloadTypes.enum.organization &&
		container.payload.type !== payloadTypes.enum.organizational_unit &&
		!createFeatureDecisions(locals.features).usePermissionMatrix()
	) {
		error(422, { message: unwrapFunctionStore(_)('error.unprocessable_entity') });
	}

	const user = await findOrInviteUser(locals.pool, parseResult.data.email);

	const roleRelationPredicates = new Set<Predicate>([
		...Object.values(memberRolePredicates),
		predicates.enum['is-member-of']
	]);

	await locals.pool.transaction(
		updateContainer(
			// inviting someone gives the container a matrix of its own
			withOwnMatrix({
				...container,
				managed_by: [container.guid],
				user: [
					...parseResult.data.container.user.filter(
						({ predicate, subject }) =>
							subject !== user.guid || !roleRelationPredicates.has(predicate)
					),
					...userRelationsForMemberRole(role, user.guid)
				]
			})
		)
	);

	await addUserToGroup(user, parseResult.data.container.organization);

	return json(user, {
		status: 201,
		headers: { location: `/user/${user.guid}` }
	});
}) satisfies RequestHandler;
