import { error } from '@sveltejs/kit';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import { findDescendants, predicates, type User } from '$lib/models';
import { getAllGrantsByContainers, getAllRelatedUsersByContainers } from '$lib/server/db';
import type { loadApplicationContext } from '$lib/server/applicationContext';
import { getMembers } from '$lib/server/keycloak';
import { loadMatrixSections, loadTeams } from '$lib/server/matrixSections';
import type { PageServerLoad } from './$types';

const userPredicates = [
	predicates.enum['is-member-of'],
	predicates.enum['is-admin-of'],
	predicates.enum['is-collaborator-of'],
	predicates.enum['is-head-of']
];

type ApplicationContext = Awaited<ReturnType<typeof loadApplicationContext>>;

// The organization context and the units below it, whose people the user
// management lists; it is available to those who may manage its users.
function userManagementScope(
	user: App.Locals['user'],
	{ currentOrganization, currentOrganizationalUnit, organizationalUnits }: ApplicationContext
) {
	const organizationContext = currentOrganizationalUnit ?? currentOrganization;

	if (defineAbilityFor(user).cannot('manage-users', organizationContext)) {
		error(404, unwrapFunctionStore(_)('error.not_found'));
	}

	const managedOrganizationalUnits = currentOrganizationalUnit
		? findDescendants(currentOrganizationalUnit, organizationalUnits, [
				predicates.enum['is-part-of']
			])
		: organizationalUnits.filter(({ organization }) => organization === currentOrganization.guid);

	return { managedOrganizationalUnits, organizationContext };
}

export const load = (async ({ locals, parent }) => {
	const applicationContext = await parent();
	const { currentOrganization, currentOrganizationalUnit } = applicationContext;
	const { managedOrganizationalUnits, organizationContext } = userManagementScope(
		locals.user,
		applicationContext
	);

	const displayedContainerGuids = [
		...new Set([organizationContext.guid, ...managedOrganizationalUnits.map(({ guid }) => guid)])
	];

	// an organizational unit inherits its matrices from the computed sources
	// (a decoupled parent unit or the organization), shown with the same
	// sections and toggle as measures and programs
	const [members, { grants, relatedUsers, sections, teams }] = await Promise.all([
		getMembers(organizationContext.organization),
		locals.pool.connect(async (connection) => {
			const matrixEnabled = createFeatureDecisions(locals.features).usePermissionMatrix();
			const sections =
				currentOrganizationalUnit && matrixEnabled
					? await loadMatrixSections(connection, currentOrganizationalUnit)
					: undefined;
			return {
				grants: await getAllGrantsByContainers([organizationContext.guid])(connection),
				relatedUsers: await getAllRelatedUsersByContainers(
					displayedContainerGuids,
					userPredicates
				)(connection),
				sections,
				teams:
					sections?.teams ??
					(matrixEnabled ? await loadTeams(connection, organizationContext.organization) : [])
			};
		})
	]);

	const usersByGuid = new Map(relatedUsers.map((user) => [user.guid, user]));

	const withEmail = (user: User) => ({
		...user,
		email: members.find(({ id }) => id === user.guid)?.username ?? user.guid
	});

	return {
		container: organizationContext,
		grants,
		teams,
		...(sections
			? {
					...sections,
					mayManageOrganizationUsers: defineAbilityFor(locals.user).can(
						'manage-users',
						currentOrganization
					)
				}
			: {}),
		managedOrganizationalUnits,
		title: unwrapFunctionStore(_)('workspace.users.title'),
		users: [...usersByGuid.values()].map(withEmail)
	};
}) satisfies PageServerLoad;
