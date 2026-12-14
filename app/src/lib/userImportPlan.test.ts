import { expect, test } from 'vitest';
import {
	type AnyPayload,
	type Container,
	type MemberRole,
	memberRoles,
	payloadTypes,
	userRelationsForMemberRole
} from '$lib/models';
import {
	memberRoleAssignmentsOf,
	planUserImport,
	type UserImportPerson,
	type UserImportRow
} from '$lib/userImportPlan';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const bauamtGuid = '00000000-0000-4000-8000-000000000002';
const umweltamtGuid = '00000000-0000-4000-8000-000000000003';

const anna = person('anna', '00000000-0000-4000-8000-000000000011');
const bob = person('bob', '00000000-0000-4000-8000-000000000012');
const carla = person('carla', '00000000-0000-4000-8000-000000000013');
const dora = person('dora', '00000000-0000-4000-8000-000000000014');
const importer = person('ida', '00000000-0000-4000-8000-000000000015');

function person(name: string, subject: string): UserImportPerson {
	return { email: `${name}@example.org`, name, subject };
}

function container(
	guid: string,
	name: string,
	roles: Array<[UserImportPerson, MemberRole]> = []
): Container<AnyPayload> {
	return {
		guid,
		managed_by: [guid],
		organization: organizationGuid,
		organizational_unit: guid === organizationGuid ? null : guid,
		payload: {
			name,
			type:
				guid === organizationGuid
					? payloadTypes.enum.organization
					: payloadTypes.enum.organizational_unit
		},
		user: roles.flatMap(([{ subject }, role]) => userRelationsForMemberRole(role, subject))
	} as Container<AnyPayload>;
}

function rows(...lines: Array<[string, string, MemberRole?]>): UserImportRow[] {
	return lines.map(([email, unit, role = memberRoles.enum.observer], index) => ({
		email,
		line: index + 2,
		role,
		unit
	}));
}

function plan(
	containers: Container<AnyPayload>[],
	importRows: UserImportRow[],
	{
		mayAppointAdministrators = () => true,
		mayManageUsers = () => true
	}: {
		mayAppointAdministrators?: (container: Container<AnyPayload>) => boolean;
		mayManageUsers?: (container: Container<AnyPayload>) => boolean;
	} = {}
) {
	const people = [anna, bob, carla, dora, importer];
	return planUserImport({
		containers,
		importer: importer.subject,
		mayAppointAdministrators,
		mayManageUsers,
		rows: importRows,
		subjectsByEmail: new Map(people.map(({ email, subject }) => [email, subject])),
		users: people
	});
}

test('adds listed people to the named units, as observers unless the row names a role', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[importer, memberRoles.enum.administrator]]),
		container(bauamtGuid, 'Bauamt'),
		container(umweltamtGuid, 'Umweltamt')
	];

	const result = plan(
		containers,
		rows(
			['ida@example.org', 'Musterhausen', memberRoles.enum.administrator],
			['anna@example.org', 'bauamt'],
			['dora@example.org', 'Umweltamt', memberRoles.enum.head],
			['erik@example.org', 'Musterhausen', memberRoles.enum.collaborator]
		)
	);

	expect(result).toEqual({
		additions: [
			{
				email: anna.email,
				role: memberRoles.enum.observer,
				subject: anna.subject,
				unit: { guid: bauamtGuid, name: 'Bauamt' }
			},
			{
				email: dora.email,
				role: memberRoles.enum.head,
				subject: dora.subject,
				unit: { guid: umweltamtGuid, name: 'Umweltamt' }
			},
			{
				email: 'erik@example.org',
				role: memberRoles.enum.collaborator,
				subject: undefined,
				unit: { guid: organizationGuid, name: 'Musterhausen' }
			}
		],
		issues: [],
		kept: [],
		removals: [],
		unchanged: 1
	});
});

test('keeps the roles of listed people, including roles on units the file does not name', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[importer, memberRoles.enum.administrator]]),
		container(bauamtGuid, 'Bauamt', [[anna, memberRoles.enum.observer]]),
		container(umweltamtGuid, 'Umweltamt', [[anna, memberRoles.enum.head]])
	];

	const result = plan(
		containers,
		rows(
			['ida@example.org', 'Musterhausen'],
			['anna@example.org', 'Bauamt', memberRoles.enum.collaborator]
		)
	);

	expect(result.additions).toEqual([]);
	expect(result.removals).toEqual([]);
	expect(result.unchanged).toBe(2);
	expect(memberRoleAssignmentsOf(result, containers)).toEqual(new Map());
});

test('removes people missing from the file from every unit they hold a role on', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [
			[importer, memberRoles.enum.administrator],
			[bob, memberRoles.enum.observer]
		]),
		container(bauamtGuid, 'Bauamt'),
		container(umweltamtGuid, 'Umweltamt', [[bob, memberRoles.enum.head]])
	];

	const result = plan(containers, rows(['anna@example.org', 'Bauamt']));

	expect(result.removals).toEqual([bob]);
	expect(memberRoleAssignmentsOf(result, containers)).toEqual(
		new Map([
			[bauamtGuid, [{ role: memberRoles.enum.observer, subject: anna.subject }]],
			[organizationGuid, [{ role: null, subject: bob.subject }]],
			[umweltamtGuid, [{ role: null, subject: bob.subject }]]
		])
	);
});

test('keeps administrators, the importer and people on units the importer may not manage', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[importer, memberRoles.enum.head]]),
		container(bauamtGuid, 'Bauamt', [
			[carla, memberRoles.enum.administrator],
			[bob, memberRoles.enum.observer]
		]),
		container(umweltamtGuid, 'Umweltamt', [
			[carla, memberRoles.enum.observer],
			[dora, memberRoles.enum.collaborator]
		])
	];

	const result = plan(containers, rows(['anna@example.org', 'Bauamt']), {
		mayManageUsers: ({ guid }) => guid !== umweltamtGuid
	});

	expect(result.kept).toEqual([
		{ ...importer, reason: 'importer' },
		{ ...carla, reason: 'administrator' },
		{ ...dora, reason: 'forbidden' }
	]);
	expect(result.removals).toEqual([bob]);
});

test('reports the rows it cannot apply with their line', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[importer, memberRoles.enum.administrator]]),
		container(bauamtGuid, 'Bauamt'),
		container(umweltamtGuid, 'Umweltamt'),
		container('00000000-0000-4000-8000-000000000004', 'Umweltamt')
	];

	const result = plan(
		containers,
		rows(
			['ida@example.org', 'Musterhausen'],
			['anna@example.org', ''],
			['anna@example.org', 'Ordnungsamt'],
			['anna@example.org', 'umweltamt'],
			['anna@example.org', 'Musterhausen', memberRoles.enum.administrator],
			['bob@example.org', 'Bauamt', memberRoles.enum.head],
			['bob@example.org', 'Bauamt', memberRoles.enum.head],
			['bob@example.org', 'Bauamt', memberRoles.enum.observer]
		),
		{ mayAppointAdministrators: () => false }
	);

	expect(result.issues).toEqual([
		{ code: 'missing_unit', line: 3, value: 'anna@example.org' },
		{ code: 'unknown_unit', line: 4, value: 'Ordnungsamt' },
		{ code: 'ambiguous_unit', line: 5, value: 'umweltamt' },
		{ code: 'administrator_not_allowed', line: 6, value: 'Musterhausen' },
		{ code: 'conflicting_role', line: 9, value: 'Bauamt' }
	]);
});

test('reports units the importer may not manage', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[importer, memberRoles.enum.administrator]]),
		container(bauamtGuid, 'Bauamt')
	];

	const result = plan(containers, rows(['anna@example.org', 'Bauamt']), {
		mayManageUsers: ({ guid }) => guid !== bauamtGuid
	});

	expect(result.issues).toEqual([{ code: 'forbidden_unit', line: 2, value: 'Bauamt' }]);
});

test('rejects a file without rows instead of removing everybody', () => {
	const containers = [
		container(organizationGuid, 'Musterhausen', [[bob, memberRoles.enum.observer]])
	];

	expect(plan(containers, []).issues).toEqual([{ code: 'empty', line: 1, value: '' }]);
});

test('needs a subject for every invitee before the plan can be applied', () => {
	const containers = [container(organizationGuid, 'Musterhausen')];

	const result = plan(containers, rows(['erik@example.org', 'Musterhausen']));

	expect(() => memberRoleAssignmentsOf(result, containers)).toThrow();
});
