import { expect, vi } from 'vitest';
import { locale } from 'svelte-i18n';
import { v4 as uuid } from 'uuid';
import { type ContainerFixtures, containerFixtureSchema, type Fixtures, test } from '$lib/fixtures';
import {
	grantRecordsFromGrants,
	type MemberRole,
	memberRoles,
	payloadTypes,
	predicates,
	userRelationsForMemberRole
} from '$lib/models';
import { loadApplicationContext } from '$lib/server/applicationContext';
import {
	createContainer,
	createOrUpdateUser,
	getAllGrantsOfUserFromMemberRoles,
	getContainerByGuid
} from '$lib/server/db';
import { runAsRequestUser } from '$lib/server/requestUser';

const addUserToGroup = vi.hoisted(() => vi.fn());
const createGroup = vi.hoisted(() => vi.fn());
const findOrInviteUser = vi.hoisted(() => vi.fn());
const getMembers = vi.hoisted(() => vi.fn());

locale.set('en');

// Keycloak is the only service these tests replace
vi.mock('$lib/server/keycloak', async (importOriginal) => ({
	...(await importOriginal()),
	addUserToGroup,
	createGroup,
	getMembers,
	updateAccessSettings: vi.fn()
}));

vi.mock('$lib/server/invitation', () => ({ findOrInviteUser }));

import { actions, load } from './+page.server';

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
async function requestAs(
	connection: Fixtures['connection'],
	subject: string,
	guid: string,
	{ body, features = [] }: { body?: FormData; features?: string[] } = {}
) {
	const grants = grantRecordsFromGrants(
		await getAllGrantsOfUserFromMemberRoles(subject)(connection)
	);
	const url = new URL(`http://localhost/${guid}/user-management`);
	const locals = {
		features,
		pool: {
			connect: <T>(query: (c: typeof connection) => Promise<T>) => query(connection),
			transaction: <T>(query: (c: typeof connection) => Promise<T>) => connection.transaction(query)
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
		request: new Request(url, { body, method: 'POST' }),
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

const csv = [
	'E-Mail-Adresse;Organisations-Ebene;Rolle',
	'ida@example.org;Testhausen;Administration',
	'anna@example.org;Bauamt;Mitarbeit',
	'erik@example.org;Testhausen;'
].join('\n');

function upload(content: string) {
	const body = new FormData();
	body.set('csv', new File([content], 'users.csv', { type: 'text/csv' }));
	return body;
}

// Ida administrates the organization, Bob observes it, Anna is registered
// in it without a role, and nobody knows Erik yet
async function importSetup(
	connection: Fixtures['connection'],
	containers: ContainerFixtures,
	organization: string
) {
	const ida = await createUser(connection, 'Ida', 'Admin');
	const anna = await createUser(connection, 'Anna', 'Arendt');
	const bob = await createUser(connection, 'Bob', 'Bow');
	const unit = await organizationWithUnit(connection, containers, organization, {
		organizationRoles: [
			[ida, memberRoles.enum.administrator],
			[bob, memberRoles.enum.observer]
		]
	});
	getMembers.mockResolvedValue(
		[
			['ida@example.org', ida],
			['anna@example.org', anna],
			['bob@example.org', bob]
		].map(([email, id]) => ({ email, id, username: email }))
	);
	addUserToGroup.mockReset();
	findOrInviteUser.mockReset();
	return { anna, bob, ida, unit };
}

test('previews an import without inviting or changing anyone', async ({
	connection,
	containers,
	organization
}) => {
	const { anna, bob, ida, unit } = await importSetup(connection, containers, organization);

	const result = await (
		await requestAs(connection, ida, organization, { body: upload(csv), features: ['user_import'] })
	)(actions.previewImport);

	expect(result).toEqual({
		plan: {
			additions: [
				{
					email: 'anna@example.org',
					role: memberRoles.enum.collaborator,
					subject: anna,
					unit: { guid: unit, name: 'Bauamt' }
				},
				{
					email: 'erik@example.org',
					role: memberRoles.enum.observer,
					subject: undefined,
					unit: { guid: organization, name: 'Testhausen' }
				}
			],
			issues: [],
			kept: [],
			removals: [{ email: 'bob@example.org', name: 'Bob Bow', subject: bob }],
			unchanged: 1
		}
	});
	expect(findOrInviteUser).not.toHaveBeenCalled();
	expect((await getContainerByGuid(organization)(connection)).user).toEqual(
		expect.arrayContaining(roles([bob, memberRoles.enum.observer]))
	);
});

test('invites unknown people, then adds and removes roles', async ({
	connection,
	containers,
	organization
}) => {
	const { anna, bob, ida, unit } = await importSetup(connection, containers, organization);
	const erik = await createUser(connection);
	findOrInviteUser.mockResolvedValue({ guid: erik });

	const result = await (
		await requestAs(connection, ida, organization, { body: upload(csv), features: ['user_import'] })
	)(actions.applyImport);

	expect(result).toEqual({ applied: { additions: 2, removals: 1 } });
	expect(findOrInviteUser).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'erik@example.org');
	expect(addUserToGroup).toHaveBeenCalledWith({ guid: erik }, organization);

	const storedOrganization = await getContainerByGuid(organization)(connection);
	expect(storedOrganization.user.filter(({ subject }) => subject !== ida)).toEqual(
		roles([erik, memberRoles.enum.observer])
	);
	expect(storedOrganization.user).not.toContainEqual(expect.objectContaining({ subject: bob }));

	const storedUnit = await getContainerByGuid(unit)(connection);
	expect(storedUnit.own_matrix).toBe(true);
	expect(storedUnit.user).toEqual(
		expect.arrayContaining([
			{ predicate: predicates.enum['is-member-of'], subject: anna },
			{ predicate: predicates.enum['is-collaborator-of'], subject: anna }
		])
	);
});

test('refuses to apply a file with issues', async ({ connection, containers, organization }) => {
	const { bob, ida } = await importSetup(connection, containers, organization);

	const result = await (
		await requestAs(connection, ida, organization, {
			body: upload(`${csv}\nanna@example.org;Ordnungsamt;\nerik;Testhausen;`),
			features: ['user_import']
		})
	)(actions.applyImport);

	expect(result).toMatchObject({
		status: 422,
		data: {
			plan: {
				issues: [
					{ code: 'unknown_unit', line: 5, value: 'Ordnungsamt' },
					{ code: 'invalid_email', line: 6, value: 'erik' }
				]
			}
		}
	});
	expect(findOrInviteUser).not.toHaveBeenCalled();
	expect((await getContainerByGuid(organization)(connection)).user).toEqual(
		expect.arrayContaining(roles([bob, memberRoles.enum.observer]))
	);
});

test('responds with 404 to an import while its feature flag is off', async ({
	connection,
	containers,
	organization
}) => {
	const { ida } = await importSetup(connection, containers, organization);

	// the flag of the CSV import of contents does not unlock it
	await expect(
		(
			await requestAs(connection, ida, organization, {
				body: upload(csv),
				features: ['ImportFromCsv']
			})
		)(actions.previewImport)
	).rejects.toMatchObject({ status: 404 });
});

test('responds with 404 to an import by users without admin rights', async ({
	connection,
	containers,
	organization
}) => {
	const { bob } = await importSetup(connection, containers, organization);

	await expect(
		(
			await requestAs(connection, bob, organization, {
				body: upload(csv),
				features: ['user_import']
			})
		)(actions.applyImport)
	).rejects.toMatchObject({ status: 404 });
	expect(findOrInviteUser).not.toHaveBeenCalled();
});
