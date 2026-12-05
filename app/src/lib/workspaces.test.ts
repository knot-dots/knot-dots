import { expect, test } from 'vitest';
import { z } from 'zod';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import {
	anyContainer,
	type AnyPayload,
	composeUserGrants,
	type Container,
	emptyGrantRecords,
	grantKinds,
	grantRecordsForRoleOn,
	grantTargets,
	memberRoles,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	payloadTypes
} from '$lib/models';
import type { User } from '$lib/stores';
import {
	chooseWorkspace,
	getConfigurableWorkspaces,
	getVisibleWorkspaces,
	routeIdToSwitchTo,
	workspaceFromRouteId,
	workspacesOf
} from '$lib/workspaces';

const testContainer = anyContainer.extend({
	organizational_unit: z.uuid().nullable().default(null),
	realm: z.string().max(1024).default('test'),
	revision: z.number().int().positive().default(1),
	valid_currently: z.boolean().default(true),
	valid_from: z.coerce.date().default(() => new Date())
});

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const organizationalUnitGuid = '00000000-0000-4000-8000-000000000002';

const organization = testContainer.parse({
	guid: organizationGuid,
	managed_by: [organizationGuid],
	organization: organizationGuid,
	payload: { name: 'Anytown', type: payloadTypes.enum.organization }
}) as Container<OrganizationPayload>;

const organizationalUnit = testContainer.parse({
	guid: organizationalUnitGuid,
	managed_by: organization.managed_by,
	organization: organization.guid,
	payload: { name: 'Anytown school administration', type: payloadTypes.enum.organizational_unit }
}) as Container<OrganizationalUnitPayload>;

function user(overrides: Partial<User>): User {
	return {
		familyName: 'Admin',
		givenName: 'Test',
		grants: emptyGrantRecords(),
		guid: '00000000-0000-4000-8000-000000000003',
		isAuthenticated: true,
		roles: [],
		settings: {},
		...overrides
	};
}

// the layout hands the workspaces enriched containers; this mirrors
// computeUserGrants for the plain fixtures
function enriched<T extends Container<AnyPayload>>(container: T, u: User): T {
	const kindsAt = (object: string, target: 'self' | 'subordinates') =>
		grantKinds.options.filter((kind) => u.grants[target][kind].includes(object));
	const holdsRowsOn = (object: string) =>
		grantTargets.options.some((target) => kindsAt(object, target).length > 0);
	const source =
		container.payload.type === payloadTypes.enum.organization || holdsRowsOn(container.guid)
			? container.guid
			: container.organization;
	return {
		...container,
		user_grant: composeUserGrants({
			scopeSourced: true,
			governsItself: source === container.guid,
			organizationSelf: kindsAt(container.organization, 'self'),
			organizationalUnitSelf: [],
			sources: [
				{
					guid: source,
					self: kindsAt(source, 'self'),
					subordinates: kindsAt(source, 'subordinates')
				}
			]
		})
	};
}

function visibleWorkspaceKeys(u: User) {
	return getVisibleWorkspaces({
		organization: enriched(organization, u),
		organizationalUnit: enriched(organizationalUnit, u),
		features: createFeatureDecisions([]),
		ability: defineAbilityFor(u)
	}).map(({ key }) => key);
}

test('shows the users workspace of an organizational unit to organization admins', () => {
	expect(
		visibleWorkspaceKeys(
			user({ grants: grantRecordsForRoleOn(memberRoles.enum.administrator, organizationGuid) })
		)
	).toContain('users');
});

test('shows the users workspace of an organizational unit to its admins', () => {
	expect(
		visibleWorkspaceKeys(
			user({
				grants: grantRecordsForRoleOn(memberRoles.enum.administrator, organizationalUnitGuid)
			})
		)
	).toContain('users');
});

test('shows the users workspace of an organizational unit to heads of the organization', () => {
	expect(
		visibleWorkspaceKeys(
			user({ grants: grantRecordsForRoleOn(memberRoles.enum.head, organizationGuid) })
		)
	).toContain('users');
});

test('hides the users workspace from users without admin rights', () => {
	expect(visibleWorkspaceKeys(user({}))).not.toContain('users');
});

function keysWith(organizationChoice: string[], unitChoice?: string[]) {
	return getVisibleWorkspaces({
		organization: {
			...organization,
			payload: { ...organization.payload, visibleWorkspaces: organizationChoice }
		},
		organizationalUnit: {
			...organizationalUnit,
			payload: { ...organizationalUnit.payload, visibleWorkspaces: unitChoice }
		},
		features: createFeatureDecisions([]),
		ability: defineAbilityFor(user({}))
	}).map(({ key }) => key);
}

test('lets an organizational unit follow its organization until it chooses for itself', () => {
	expect(keysWith(['goals', 'measures'])).toEqual(['goals', 'measures']);
	expect(keysWith(['goals', 'measures'], ['indicators'])).toEqual(['indicators']);
	// choosing none is a choice, too
	expect(keysWith(['goals', 'measures'], [])).toEqual([]);
	expect(keysWith([])).toEqual([]);
});

function containerOf(
	type: 'goal' | 'measure' | 'page' | 'program' | 'task',
	visibleWorkspaces?: string[]
) {
	return testContainer.parse({
		guid: '00000000-0000-4000-8000-000000000004',
		managed_by: [organizationGuid],
		organization: organizationGuid,
		payload: {
			title: 'Cycle paths to schools',
			type,
			...(visibleWorkspaces && { visibleWorkspaces })
		}
	}) as Container<AnyPayload>;
}

function visibleWorkspaceKeysOf(container: Container<AnyPayload>, features: string[] = []) {
	return getVisibleWorkspaces({
		// what the organization shows of its own workspaces does not matter,
		// apart from its indicators
		organization: {
			...organization,
			payload: { ...organization.payload, visibleWorkspaces: ['strategies', 'indicators'] }
		},
		features: createFeatureDecisions(features),
		ability: defineAbilityFor(user({})),
		container
	}).map(({ key }) => key);
}

test('shows the workspaces of a program, measure or goal unless it chose otherwise', () => {
	expect(visibleWorkspaceKeysOf(containerOf('program'))).toEqual([
		'level',
		'measures',
		'monitoring',
		'indicators'
	]);
	expect(visibleWorkspaceKeysOf(containerOf('program', ['measures']))).toEqual(['measures']);
	// hiding all of them does not bring them back
	expect(visibleWorkspaceKeysOf(containerOf('program', []))).toEqual([]);
});

test('shows the indicators of a program where the organizational unit or organization shows its own', () => {
	function keysIn(organizationChoice: string[], unitChoice?: string[]) {
		return getVisibleWorkspaces({
			organization: {
				...organization,
				payload: { ...organization.payload, visibleWorkspaces: organizationChoice }
			},
			organizationalUnit: {
				...organizationalUnit,
				payload: { ...organizationalUnit.payload, visibleWorkspaces: unitChoice }
			},
			features: createFeatureDecisions([]),
			ability: defineAbilityFor(user({})),
			container: containerOf('program')
		}).map(({ key }) => key);
	}

	expect(keysIn(['strategies'])).not.toContain('indicators');
	expect(keysIn(['indicators'])).toContain('indicators');
	expect(keysIn(['indicators'], ['strategies'])).not.toContain('indicators');
	expect(keysIn(['strategies'], ['indicators'])).toContain('indicators');
	expect(keysIn(['indicators'], [])).not.toContain('indicators');
});

test('hides the workspaces of a program or measure behind their feature flags', () => {
	expect(visibleWorkspaceKeysOf(containerOf('program'), ['ResourceV2', 'Templating'])).toEqual([
		'templates',
		'level',
		'measures',
		'monitoring',
		'indicators',
		'resources'
	]);
	expect(visibleWorkspaceKeysOf(containerOf('measure'))).toEqual(['tasks', 'monitoring']);
	expect(visibleWorkspaceKeysOf(containerOf('measure'), ['Templating'])).toEqual([
		'templates',
		'tasks',
		'monitoring'
	]);
	expect(visibleWorkspaceKeysOf(containerOf('measure', ['templates']), ['Templating'])).toEqual([
		'templates'
	]);
	expect(visibleWorkspaceKeysOf(containerOf('measure', ['templates']))).toEqual([]);
});

test('keeps the IOOI workspace of a measure or goal off until it is chosen', () => {
	expect(visibleWorkspaceKeysOf(containerOf('goal'))).toEqual([]);
	expect(visibleWorkspaceKeysOf(containerOf('goal', ['iooi']))).toEqual(['iooi']);
	expect(visibleWorkspaceKeysOf(containerOf('measure'))).not.toContain('iooi');
	expect(visibleWorkspaceKeysOf(containerOf('measure', ['tasks', 'iooi']))).toEqual([
		'tasks',
		'iooi'
	]);
});

test('shows the permissions of a program or measure to those who may manage its users', () => {
	const admin = user({
		grants: grantRecordsForRoleOn(memberRoles.enum.administrator, organizationGuid)
	});
	const keysFor = (u: User, container: Container<AnyPayload>) =>
		getVisibleWorkspaces({
			organization,
			features: createFeatureDecisions([]),
			ability: defineAbilityFor(u),
			container: enriched(container, u)
		}).map(({ key }) => key);

	expect(keysFor(admin, containerOf('program'))).toContain('permissions');
	expect(keysFor(user({}), containerOf('program'))).not.toContain('permissions');
	// whatever the container chose
	expect(keysFor(admin, containerOf('measure', []))).toEqual(['permissions']);
	expect(keysFor(user({}), containerOf('measure', []))).toEqual([]);
	// a goal has no users to manage
	expect(keysFor(admin, containerOf('goal'))).toEqual([]);
	// nor are they among the workspaces to show or hide
	expect(
		getConfigurableWorkspaces({
			organization,
			owner: enriched(containerOf('measure'), admin),
			ability: defineAbilityFor(admin),
			features: createFeatureDecisions([])
		}).map(({ workspace }) => workspace.key)
	).toEqual(['tasks', 'monitoring', 'iooi']);
});

test('offers the workspaces of a container to choose from', () => {
	const context = {
		organization,
		ability: defineAbilityFor(user({})),
		features: createFeatureDecisions([])
	};

	expect(
		getConfigurableWorkspaces({ ...context, owner: containerOf('measure') }).map(
			({ workspace, visible }) => [workspace.key, visible]
		)
	).toEqual([
		['tasks', true],
		['monitoring', true],
		['iooi', false]
	]);
	// a page has no workspaces of its own
	expect(getConfigurableWorkspaces({ ...context, owner: containerOf('page') })).toEqual([]);
});

test('lists the workspaces shown when one of them is shown or hidden', () => {
	expect(chooseWorkspace(containerOf('goal'), 'iooi', true)).toEqual(['iooi']);
	expect(chooseWorkspace(containerOf('goal', ['iooi']), 'iooi', false)).toEqual([]);
	expect(chooseWorkspace(containerOf('measure', ['tasks']), 'tasks', false)).toEqual([]);
	// a workspace behind a feature flag keeps what was chosen for it
	expect(chooseWorkspace(containerOf('program'), 'indicators', false)).toEqual([
		'templates',
		'level',
		'measures',
		'monitoring',
		'resources'
	]);
});

// The route IDs of the pages of the application.
const pageRouteIds = Object.keys(import.meta.glob('/src/routes/**/+page.svelte')).map(
	(path) => path.replace(/^\/src\/routes/, '').replace(/\/\+page\.svelte$/, '') || '/'
);

test('names a page by each view of a workspace', () => {
	const routeIds = [
		organization,
		...(['program', 'measure', 'goal'] as const).map((type) => containerOf(type))
	].flatMap((owner) => workspacesOf(owner).flatMap(({ views }) => Object.values(views)));

	expect(routeIds.filter((routeId) => !pageRouteIds.includes(routeId))).toEqual([]);
});

test('counts the page of a program, measure or goal among none of its workspaces', () => {
	const program = workspacesOf(containerOf('program'));
	const goal = workspacesOf(containerOf('goal'));
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]', program)).toBeNull();
	expect(
		workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/measures/status', program)?.key
	).toBe('measures');
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/iooi/board', goal)?.key).toBe(
		'iooi'
	);
});

test('finds the level board, monitoring and permissions of a container below its page', () => {
	const program = workspacesOf(containerOf('program'));
	const measure = workspacesOf(containerOf('measure'));
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/level', program)?.key).toBe(
		'level'
	);
	// the table is a view of the level board
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/table', program)?.key).toBe(
		'level'
	);
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/monitoring', program)?.key).toBe(
		'monitoring'
	);
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/monitoring', measure)?.key).toBe(
		'monitoring'
	);
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/members', program)?.key).toBe(
		'permissions'
	);
	expect(workspaceFromRouteId('/[guid=uuid]/[contentGuid=uuid]/all/members', measure)?.key).toBe(
		'permissions'
	);
});

test('counts the landing page of an organization among none of its workspaces', () => {
	expect(workspaceFromRouteId('/[guid=uuid]')).toBeNull();
	expect(workspaceFromRouteId('/[guid=uuid]/measures/status')?.key).toBe('measures');
});

test('keeps the view shown when switching to an organization that offers it', () => {
	const offered = workspacesOf(organization);
	expect(routeIdToSwitchTo('/[guid=uuid]/goals/table', offered)).toBe('/[guid=uuid]/goals/table');
	expect(routeIdToSwitchTo('/[guid=uuid]/goals/table', [])).toBe('/[guid=uuid]');
	expect(routeIdToSwitchTo('/[guid=uuid]/dots', [])).toBe('/[guid=uuid]/dots');
	expect(routeIdToSwitchTo('/[guid=uuid]/[contentGuid=uuid]', offered)).toBe('/[guid=uuid]');
	expect(routeIdToSwitchTo('/me/tasks', offered)).toBe('/[guid=uuid]');
});

test('offers the workspaces of the organizational unit or organization on a page', () => {
	expect(visibleWorkspaceKeysOf(containerOf('page'))).toEqual(['strategies', 'indicators']);
	expect(
		getVisibleWorkspaces({
			organization,
			organizationalUnit: {
				...organizationalUnit,
				payload: { ...organizationalUnit.payload, visibleWorkspaces: ['goals'] }
			},
			features: createFeatureDecisions([]),
			ability: defineAbilityFor(user({})),
			container: containerOf('page')
		}).map(({ key }) => key)
	).toEqual(['goals']);
});

test('offers no workspaces for containers of other types', () => {
	expect(workspacesOf(containerOf('task'))).toEqual([]);
	expect(visibleWorkspaceKeysOf(containerOf('task'))).toEqual([]);
});

test('applies the rules of the workspaces of an organization to those only', () => {
	const defaultOrganization = {
		...organization,
		payload: { ...organization.payload, default: true }
	} as Container<OrganizationPayload>;
	const admin = user({
		grants: grantRecordsForRoleOn(memberRoles.enum.administrator, organizationGuid)
	});
	const keysOf = (container?: Container<AnyPayload>) =>
		getVisibleWorkspaces({
			organization: enriched(defaultOrganization, admin),
			features: createFeatureDecisions([]),
			ability: defineAbilityFor(admin),
			container
		}).map(({ key }) => key);

	// help belongs to the default organization
	expect(keysOf()).toContain('help');
	expect(visibleWorkspaceKeys(admin)).not.toContain('help');

	// a measure of the default organization shows the workspaces of any measure
	expect(keysOf(containerOf('measure'))).toEqual(['tasks', 'monitoring']);
});
