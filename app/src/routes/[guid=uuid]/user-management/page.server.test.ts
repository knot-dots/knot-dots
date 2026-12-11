import { expect, vi } from 'vitest';
import { locale } from 'svelte-i18n';
import { v4 as uuid } from 'uuid';
import { type ContainerFixtures, containerFixtureSchema, type Fixtures, test } from '$lib/fixtures';
import {
	grantRecordsFromGrants,
	type MemberRole,
	memberRoles,
	payloadTypes,
	userRelationsForMemberRole
} from '$lib/models';
import { loadApplicationContext } from '$lib/server/applicationContext';
import {
	createContainer,
	createOrUpdateUser,
	getAllGrantsOfUserFromMemberRoles
} from '$lib/server/db';
import { runAsRequestUser } from '$lib/server/requestUser';

const createGroup = vi.hoisted(() => vi.fn());
const getMembers = vi.hoisted(() => vi.fn());

locale.set('en');

// Keycloak is the only service these tests replace
vi.mock('$lib/server/keycloak', async (importOriginal) => ({
	...(await importOriginal()),
	createGroup,
	getMembers,
	updateAccessSettings: vi.fn()
}));

import { load } from './+page.server';

async function createUser(connection: Fixtures['connection'], givenName = '', familyName = '') {
	const guid = uuid();
	await createOrUpdateUser({
		family_name: familyName,
		given_name: givenName,
		guid,
		realm: 'test',
		settings: {}
	})(connection);
	return guid;
}

const roles = (...assignments: Array<[string, MemberRole]>) =>
	assignments.flatMap(([subject, role]) => userRelationsForMemberRole(role, subject));

// An organization and a unit of it, each with its own members. Containers
// fixtures cannot create organizations, whose creation provisions a Keycloak
// group, so the organization takes the path of the app.
async function organizationWithUnit(
	connection: Fixtures['connection'],
	containers: ContainerFixtures,
	organization: string,
	{
		organizationRoles = [],
		unitRoles = []
	}: {
		organizationRoles?: Array<[string, MemberRole]>;
		unitRoles?: Array<[string, MemberRole]>;
	}
) {
	createGroup.mockResolvedValue(organization);
	await createContainer(
		containerFixtureSchema({ organization }).parse({
			payload: { name: 'Testhausen', type: payloadTypes.enum.organization },
			user: roles(...organizationRoles)
		})
	)(connection);
	const unitGuid = uuid();
	containers.add(
		{ name: 'Bauamt', type: payloadTypes.enum.organizational_unit },
		{
			guid: unitGuid,
			managed_by: unitRoles.length > 0 ? [unitGuid] : undefined,
			user: roles(...unitRoles)
		}
	);
	await containers.persist();
	return unitGuid;
}

// A request to the user management of the given organization or unit, by a
// person signed in as the session would sign them in. Its database reads
// compute the grants of that person.
async function requestAs(connection: Fixtures['connection'], subject: string, guid: string) {
	const grants = grantRecordsFromGrants(
		await getAllGrantsOfUserFromMemberRoles(subject)(connection)
	);
	const url = new URL(`http://localhost/${guid}/user-management`);
	const locals = {
		features: [],
		pool: {
			connect: <T>(query: (c: typeof connection) => Promise<T>) => query(connection)
		},
		user: {
			familyName: '',
			givenName: '',
			grants,
			guid: subject,
			isAuthenticated: true,
			roles: [],
			settings: {}
		}
	};
	const params = { guid };
	const event = {
		locals,
		params,
		parent: () => loadApplicationContext({ locals: locals as never, params, url }),
		url
	} as never;
	return <T>(handler: (event: never) => T) => runAsRequestUser(subject, () => handler(event));
}

test('grants organization admins access to the user management of an organizational unit', async ({
	connection,
	containers,
	organization
}) => {
	const admin = await createUser(connection);
	const unit = await organizationWithUnit(connection, containers, organization, {
		organizationRoles: [[admin, memberRoles.enum.administrator]]
	});
	getMembers.mockResolvedValue([]);

	const { container } = await (await requestAs(connection, admin, unit))(load);

	expect(container.guid).toBe(unit);
});

test('grants organizational unit admins access to the user management of their unit', async ({
	connection,
	containers,
	organization
}) => {
	const admin = await createUser(connection);
	// the pages of an organization load for those who may read it
	const unit = await organizationWithUnit(connection, containers, organization, {
		organizationRoles: [[admin, memberRoles.enum.observer]],
		unitRoles: [[admin, memberRoles.enum.administrator]]
	});
	getMembers.mockResolvedValue([]);

	const { container } = await (await requestAs(connection, admin, unit))(load);

	expect(container.guid).toBe(unit);
});

test('grants heads of the organization access to the user management of an organizational unit', async ({
	connection,
	containers,
	organization
}) => {
	const head = await createUser(connection);
	const unit = await organizationWithUnit(connection, containers, organization, {
		organizationRoles: [[head, memberRoles.enum.head]]
	});
	getMembers.mockResolvedValue([]);

	const { container } = await (await requestAs(connection, head, unit))(load);

	expect(container.guid).toBe(unit);
});

test('responds with 404 for users without admin rights', async ({
	connection,
	containers,
	organization
}) => {
	const observer = await createUser(connection);
	const unit = await organizationWithUnit(connection, containers, organization, {
		organizationRoles: [[observer, memberRoles.enum.observer]]
	});
	getMembers.mockResolvedValue([]);

	await expect((await requestAs(connection, observer, unit))(load)).rejects.toMatchObject({
		status: 404
	});
});
