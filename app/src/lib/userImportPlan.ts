import { z } from 'zod';
import de from '$lib/locales/de.json';
import en from '$lib/locales/en.json';
import {
	type AnyPayload,
	type Container,
	isAdminOf,
	type MemberRole,
	type MemberRoleAssignment,
	memberRoleOf,
	memberRoles
} from '$lib/models';

export function normalizeEmail(value: string) {
	return value.trim().toLocaleLowerCase();
}

function normalizeName(value: string) {
	return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

// role keys and their labels in both languages
const rolesByAlias = new Map<string, MemberRole>(
	memberRoles.options.flatMap((role) =>
		[role, de.role[role], en.role[role]].map((alias) => [normalizeName(alias), role] as const)
	)
);

// One line of the CSV file: a person, the organization or unit to add them to
// and their role there, observer unless the line names one.
export const userImportRow = z.object({
	email: z.string().transform(normalizeEmail).pipe(z.email()),
	line: z.number().int().positive(),
	role: z
		.string()
		.transform(normalizeName)
		.transform((value) => (value === '' ? memberRoles.enum.observer : rolesByAlias.get(value)))
		.pipe(memberRoles),
	unit: z.string().trim()
});

export type UserImportRow = z.infer<typeof userImportRow>;

export const userImportIssueCodes = z.enum([
	'administrator_not_allowed',
	'ambiguous_unit',
	'conflicting_role',
	'empty',
	'forbidden_unit',
	'invalid_email',
	'malformed',
	'missing_column',
	'missing_unit',
	'unknown_role',
	'unknown_unit'
]);

export interface UserImportIssue {
	code: z.infer<typeof userImportIssueCodes>;
	line: number;
	value: string;
}

export interface UserImportPerson {
	email: string;
	name: string;
	subject: string;
}

export interface UserImportAddition {
	email: string;
	role: MemberRole;
	// unknown to the organization, so applying the import invites them first
	subject?: string;
	unit: { guid: string; name: string };
}

export interface UserImportPlan {
	additions: UserImportAddition[];
	issues: UserImportIssue[];
	// people missing from the file whose rows stay
	kept: Array<UserImportPerson & { reason: 'administrator' | 'forbidden' | 'importer' }>;
	removals: UserImportPerson[];
	// listed people who hold a role on the named unit already and keep it
	unchanged: number;
}

interface PlanUserImportParams {
	// the organization or unit of the user management and the units below it
	containers: Container<AnyPayload>[];
	importer: string;
	mayAppointAdministrators: (container: Container<AnyPayload>) => boolean;
	mayManageUsers: (container: Container<AnyPayload>) => boolean;
	rows: UserImportRow[];
	subjectsByEmail: Map<string, string>;
	users: UserImportPerson[];
}

function nameOf(container: Container<AnyPayload>) {
	return 'name' in container.payload ? container.payload.name : container.guid;
}

/**
 * Compares the rows of the file with the members of the containers. Listed
 * people join the named containers, with the observer role if the row names
 * none, and keep a role they hold there already. People with a role on any of
 * the containers who are missing from the file lose their roles on all of
 * them, unless they administrate one of them, run the import themselves, or
 * hold a role where the importer may not manage users.
 */
export function planUserImport({
	containers,
	importer,
	mayAppointAdministrators,
	mayManageUsers,
	rows,
	subjectsByEmail,
	users
}: PlanUserImportParams): UserImportPlan {
	const issues: UserImportIssue[] = [];
	const containersByName = new Map<string, Container<AnyPayload>[]>();
	for (const container of containers) {
		const name = normalizeName(nameOf(container));
		containersByName.set(name, [...(containersByName.get(name) ?? []), container]);
	}
	const rolesByEmail = new Map<string, Map<string, MemberRole>>();

	for (const row of rows) {
		// a listed person is never removed, even if their rows have issues
		const roles = rolesByEmail.get(row.email) ?? new Map<string, MemberRole>();
		rolesByEmail.set(row.email, roles);

		if (row.unit === '') {
			issues.push({ code: 'missing_unit', line: row.line, value: row.email });
			continue;
		}

		const candidates = containersByName.get(normalizeName(row.unit)) ?? [];
		if (candidates.length === 0) {
			issues.push({ code: 'unknown_unit', line: row.line, value: row.unit });
			continue;
		}
		if (candidates.length > 1) {
			issues.push({ code: 'ambiguous_unit', line: row.line, value: row.unit });
			continue;
		}

		const { role } = row;
		const [container] = candidates;
		if (!mayManageUsers(container)) {
			issues.push({ code: 'forbidden_unit', line: row.line, value: row.unit });
			continue;
		}
		if (role === memberRoles.enum.administrator && !mayAppointAdministrators(container)) {
			issues.push({ code: 'administrator_not_allowed', line: row.line, value: row.unit });
			continue;
		}

		const previous = roles.get(container.guid);
		if (previous && previous !== role) {
			issues.push({ code: 'conflicting_role', line: row.line, value: row.unit });
			continue;
		}
		roles.set(container.guid, role);
	}

	const additions: UserImportAddition[] = [];
	let unchanged = 0;

	for (const [email, roles] of rolesByEmail) {
		const subject = subjectsByEmail.get(email);
		for (const [guid, role] of roles) {
			const container = containers.find((c) => c.guid === guid)!;
			if (subject && memberRoleOf({ guid: subject }, container) !== null) {
				unchanged += 1;
			} else {
				additions.push({ email, role, subject, unit: { guid, name: nameOf(container) } });
			}
		}
	}

	const listedSubjects = new Set(
		[...rolesByEmail.keys()].flatMap((email) => subjectsByEmail.get(email) ?? [])
	);
	const holders = new Set(
		containers.flatMap((container) =>
			container.user
				.map(({ subject }) => subject)
				.filter((subject) => memberRoleOf({ guid: subject }, container) !== null)
		)
	);

	const kept: UserImportPlan['kept'] = [];
	const removals: UserImportPerson[] = [];

	for (const subject of holders) {
		if (listedSubjects.has(subject)) continue;

		const person = users.find((user) => user.subject === subject) ?? {
			email: subject,
			name: subject,
			subject
		};
		const roleContainers = containers.filter(
			(container) => memberRoleOf({ guid: subject }, container) !== null
		);

		if (roleContainers.some((container) => isAdminOf({ guid: subject }, container))) {
			kept.push({ ...person, reason: 'administrator' });
		} else if (subject === importer) {
			kept.push({ ...person, reason: 'importer' });
		} else if (!roleContainers.every(mayManageUsers)) {
			kept.push({ ...person, reason: 'forbidden' });
		} else {
			removals.push(person);
		}
	}

	if (rows.length === 0) {
		issues.push({ code: 'empty', line: 1, value: '' });
	}

	return { additions, issues, kept, removals, unchanged };
}

/**
 * The role changes the plan makes on each container; invitees need a subject
 * before the plan can be applied.
 */
export function memberRoleAssignmentsOf(
	plan: UserImportPlan,
	containers: Container<AnyPayload>[]
): Map<string, MemberRoleAssignment[]> {
	const assignments = new Map<string, MemberRoleAssignment[]>();
	const assign = (guid: string, assignment: MemberRoleAssignment) =>
		assignments.set(guid, [...(assignments.get(guid) ?? []), assignment]);

	for (const { role, subject, unit } of plan.additions) {
		if (subject === undefined) {
			throw new Error('Invitees need a subject before the import can be applied.');
		}
		assign(unit.guid, { role, subject });
	}

	for (const { subject } of plan.removals) {
		for (const container of containers) {
			if (memberRoleOf({ guid: subject }, container) !== null) {
				assign(container.guid, { role: null, subject });
			}
		}
	}

	return assignments;
}
