import { error, fail } from '@sveltejs/kit';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import {
	type AnyPayload,
	type Container,
	findAncestors,
	findDescendants,
	predicates,
	type User,
	withMemberRoles,
	withOwnMatrix
} from '$lib/models';
import { loadApplicationContext } from '$lib/server/applicationContext';
import {
	getAllGrantsByContainers,
	getAllRelatedUsersByContainers,
	getContainerByGuid,
	updateContainer
} from '$lib/server/db';
import { findOrInviteUser } from '$lib/server/invitation';
import { addUserToGroup, getMembers } from '$lib/server/keycloak';
import { loadMatrixSections, loadTeams } from '$lib/server/matrixSections';
import { parseUserImportCsv } from '$lib/server/userImportCsv';
import {
	memberRoleAssignmentsOf,
	normalizeEmail,
	planUserImport,
	type UserImportPlan
} from '$lib/userImportPlan';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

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

// Compares the uploaded file with the people of the user management. Both
// actions compute the plan from the current state, so applying it never
// relies on a preview the client sends back.
async function prepareUserImport({ locals, params, request, url }: RequestEvent) {
	if (!createFeatureDecisions(locals.features).useUserImport()) {
		error(404, { message: unwrapFunctionStore(_)('error.not_found') });
	}

	if (!locals.user.isAuthenticated) {
		error(401, { message: unwrapFunctionStore(_)('error.unauthorized') });
	}

	const applicationContext = await loadApplicationContext({ locals, params, url });
	const { managedOrganizationalUnits, organizationContext } = userManagementScope(
		locals.user,
		applicationContext
	);
	const containers: Container<AnyPayload>[] = [
		organizationContext,
		...managedOrganizationalUnits.filter(({ guid }) => guid !== organizationContext.guid)
	];

	const file = (await request.formData()).get('csv');
	if (!(file instanceof File) || file.size === 0) {
		error(400, { message: unwrapFunctionStore(_)('import.error.missing') });
	}

	const [members, relatedUsers] = await Promise.all([
		getMembers(organizationContext.organization),
		locals.pool.connect(
			getAllRelatedUsersByContainers(
				containers.map(({ guid }) => guid),
				userPredicates
			)
		)
	]);

	const emailOf = (subject: string) =>
		members.find(({ id }) => id === subject)?.username ?? subject;

	const users = relatedUsers.map(({ family_name, given_name, guid }) => ({
		email: emailOf(guid),
		name: [given_name, family_name].filter(Boolean).join(' ') || emailOf(guid),
		subject: guid
	}));

	const subjectsByEmail = new Map(
		members.flatMap(({ email, id, username }) =>
			[email, username].map((address) => [normalizeEmail(address), id] as const)
		)
	);

	// the rules of the endpoint that saves the users of a single container
	const ability = defineAbilityFor(locals.user);
	const isSysadmin = locals.user.roles.includes('sysadmin');
	const manageUsersGrants = locals.user.grants.self['manage-users'];

	const mayManageUsers = (container: Container<AnyPayload>) =>
		isSysadmin ||
		ability.can('manage-users', container) ||
		findAncestors<Container<AnyPayload>>(container, applicationContext.organizationalUnits, [
			predicates.enum['is-part-of']
		]).some(({ guid }) => manageUsersGrants.includes(guid));

	const mayAppointAdministrators = (container: Container<AnyPayload>) =>
		isSysadmin ||
		manageUsersGrants.includes(container.guid) ||
		manageUsersGrants.includes(container.organization);

	const { issues, rows } = parseUserImportCsv(await file.text());
	const planParams = {
		containers,
		importer: locals.user.guid,
		mayAppointAdministrators,
		mayManageUsers,
		rows,
		subjectsByEmail,
		users
	};
	// a file that yields no row shows its issues alone, not everybody as removed
	let plan: UserImportPlan = { additions: [], issues, kept: [], removals: [], unchanged: 0 };
	if (rows.length > 0 || issues.length === 0) {
		const planned = planUserImport(planParams);
		plan = { ...planned, issues: [...issues, ...planned.issues].sort((a, b) => a.line - b.line) };
	}

	return { organization: organizationContext.organization, plan, planParams };
}

export const actions = {
	previewImport: async (event) => {
		const { plan } = await prepareUserImport(event);
		return { plan };
	},
	applyImport: async (event) => {
		const { locals } = event;
		const { organization, plan, planParams } = await prepareUserImport(event);

		if (plan.issues.length > 0) {
			return fail(422, { plan });
		}

		// invitees join the organization first, so the plan can name them
		const subjectsByEmail = new Map(planParams.subjectsByEmail);
		const invitees = new Set(
			plan.additions.filter(({ subject }) => subject === undefined).map(({ email }) => email)
		);
		for (const email of invitees) {
			const user = await findOrInviteUser(locals.pool, email);
			await addUserToGroup(user, organization);
			subjectsByEmail.set(email, user.guid);
		}

		const appliedPlan =
			invitees.size > 0 ? planUserImport({ ...planParams, subjectsByEmail }) : plan;
		const assignments = memberRoleAssignmentsOf(appliedPlan, planParams.containers);

		await locals.pool.transaction(async (connection) => {
			for (const [guid, containerAssignments] of assignments) {
				// read again, so that the update keeps what changed meanwhile
				const container = await getContainerByGuid(guid)(connection);
				// assigning roles to an inheriting unit decouples it, so they act
				const target = containerAssignments.some(({ role }) => role !== null)
					? withOwnMatrix(container)
					: container;
				await updateContainer(withMemberRoles(target, containerAssignments))(connection);
			}
		});

		return {
			applied: { additions: appliedPlan.additions.length, removals: appliedPlan.removals.length }
		};
	}
} satisfies Actions;
