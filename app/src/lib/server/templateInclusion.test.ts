import { expect, test } from 'vitest';
import {
	anyContainer,
	composeUserGrants,
	emptyGrantRecords,
	grantRecordsForRoleOn,
	grantSetForRole,
	memberRoles,
	payloadTypes,
	predicates
} from '$lib/models';
import {
	isOwnTemplateOf,
	mayChangeTemplateInclusion,
	withInclusionsIn
} from '$lib/server/templateInclusion';
import type { User } from '$lib/stores';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const otherOrganizationGuid = '00000000-0000-4000-8000-000000000002';
const unitGuid = '00000000-0000-4000-8000-000000000003';
const otherUnitGuid = '00000000-0000-4000-8000-000000000004';
const programGuid = '00000000-0000-4000-8000-000000000005';
const templateGuid = '00000000-0000-4000-8000-000000000006';
const collaboratorSet = grantSetForRole(memberRoles.enum.collaborator);

const collaborator: User = {
	familyName: 'Collaborator',
	givenName: 'Test',
	grants: grantRecordsForRoleOn(memberRoles.enum.collaborator, unitGuid),
	guid: '00000000-0000-4000-8000-000000000007',
	isAuthenticated: true,
	roles: [],
	settings: {}
};
const sysadmin: User = { ...collaborator, grants: emptyGrantRecords(), roles: ['sysadmin'] };

// Containers arrive enriched with the request user's grants: the collaborator works in the
// organizational unit, or in the program, and reads public containers anywhere.
function container({
	guid,
	grantedBy,
	organization = organizationGuid,
	organizationalUnit = null,
	payload,
	relation = []
}: {
	guid: string;
	grantedBy?: string;
	organization?: string;
	organizationalUnit?: string | null;
	payload: Record<string, unknown>;
	relation?: { object: string; position: number; predicate: string; subject: string }[];
}) {
	return anyContainer.parse({
		guid,
		managed_by: [organizationalUnit ?? organization],
		organization,
		organizational_unit: organizationalUnit,
		payload: { visibility: 'public', ...payload },
		realm: 'test',
		relation,
		revision: 1,
		user: [],
		user_grant: composeUserGrants({
			scopeSourced: true,
			governsItself: false,
			organizationSelf: [],
			organizationalUnitSelf: [],
			sources: [
				grantedBy
					? {
							guid: grantedBy,
							self: collaboratorSet.self,
							subordinates: collaboratorSet.subordinates
						}
					: { guid: organizationalUnit ?? organization, self: [], subordinates: [] }
			]
		}),
		valid_currently: true,
		valid_from: new Date('2026-12-14T00:00:00.000Z')
	});
}

const organization = container({
	guid: organizationGuid,
	payload: { name: 'Organization', type: payloadTypes.enum.organization }
});

const unit = container({
	guid: unitGuid,
	grantedBy: unitGuid,
	payload: { name: 'Unit', type: payloadTypes.enum.organizational_unit }
});

const program = container({
	guid: programGuid,
	grantedBy: programGuid,
	payload: { title: 'Program', type: payloadTypes.enum.program }
});

function template({
	organization = organizationGuid,
	organizationalUnit = null as string | null,
	provider = undefined as string | undefined,
	template = true,
	visibility = 'public'
} = {}) {
	return container({
		guid: templateGuid,
		organization,
		organizationalUnit,
		payload: { template, title: 'Goal template', type: payloadTypes.enum.goal, visibility },
		relation: provider
			? [
					{
						object: provider,
						position: 0,
						predicate: predicates.enum['is-provided-by'],
						subject: templateGuid
					}
				]
			: []
	});
}

function mayInclude(
	scope: ReturnType<typeof container>,
	candidate: ReturnType<typeof container>,
	user: User = collaborator
) {
	return mayChangeTemplateInclusion({ deleted: false, scope, template: candidate, user });
}

test('includes a template of the organization in one of its organizational units', () => {
	expect(mayInclude(unit, template())).toBe(true);
});

test('includes templates of other organizational units and of other organizations', () => {
	expect(mayInclude(unit, template({ organizationalUnit: otherUnitGuid }))).toBe(true);
	expect(mayInclude(unit, template({ organization: otherOrganizationGuid }))).toBe(true);
});

test('includes templates in a program the user may update', () => {
	expect(mayInclude(program, template())).toBe(true);
});

test('includes templates of another organization only if they are public', () => {
	expect(
		mayInclude(
			unit,
			template({ organization: otherOrganizationGuid, visibility: 'organization' }),
			sysadmin
		)
	).toBe(false);
	expect(mayInclude(unit, template({ visibility: 'organization' }), sysadmin)).toBe(true);
});

test('refuses templates the scope owns, provided ones and non-templates', () => {
	for (const [scope, candidate] of [
		[unit, template({ organizationalUnit: unitGuid })],
		[organization, template()],
		[program, template({ provider: programGuid })],
		[unit, template({ provider: programGuid })],
		[unit, template({ template: false })]
	] as const) {
		expect(mayInclude(scope, candidate, sysadmin)).toBe(false);
	}
});

test('refuses to include a template program in itself', () => {
	const templateProgram = container({
		guid: programGuid,
		grantedBy: programGuid,
		payload: { template: true, title: 'Program template', type: payloadTypes.enum.program }
	});

	expect(mayInclude(templateProgram, templateProgram)).toBe(false);
	expect(mayInclude(templateProgram, template())).toBe(true);
});

test('refuses users who may not add templates to the scope', () => {
	const otherUnit = container({
		guid: otherUnitGuid,
		payload: { name: 'Other unit', type: payloadTypes.enum.organizational_unit }
	});
	const otherProgram = container({
		guid: programGuid,
		payload: { title: 'Program', type: payloadTypes.enum.program }
	});

	expect(mayInclude(otherUnit, template())).toBe(false);
	expect(mayInclude(otherProgram, template())).toBe(false);
	expect(
		mayChangeTemplateInclusion({
			deleted: true,
			scope: otherUnit,
			template: template(),
			user: collaborator
		})
	).toBe(false);
});

test('includes templates only in organizations, organizational units, programs and measures', () => {
	const goal = container({
		guid: otherUnitGuid,
		payload: { title: 'Goal', type: payloadTypes.enum.goal }
	});

	expect(mayInclude(goal, template(), sysadmin)).toBe(false);
});

test('removes an inclusion even if the template could not be included anymore', () => {
	expect(
		mayChangeTemplateInclusion({
			deleted: true,
			scope: unit,
			template: template({ provider: programGuid }),
			user: collaborator
		})
	).toBe(true);
});

test('tells templates of the scope from others', () => {
	expect(isOwnTemplateOf(template({ organizationalUnit: unitGuid }), unit)).toBe(true);
	expect(isOwnTemplateOf(template(), unit)).toBe(false);
	expect(isOwnTemplateOf(template(), organization)).toBe(true);
	expect(isOwnTemplateOf(template({ organizationalUnit: unitGuid }), organization)).toBe(false);
	expect(isOwnTemplateOf(template({ provider: programGuid }), program)).toBe(true);
});

test('marks the templates included in the scope as the database lists them', () => {
	const inclusion = (scope: string) => ({
		object: scope,
		position: 0,
		predicate: predicates.enum['is-included-in'],
		subject: templateGuid
	});
	const notYetIndexed = template();
	const removedMeanwhile = {
		...template(),
		relation: [inclusion(unitGuid), inclusion(otherUnitGuid)]
	};

	expect(withInclusionsIn(unitGuid, [templateGuid], [notYetIndexed])[0].relation).toEqual([
		inclusion(unitGuid)
	]);
	expect(withInclusionsIn(unitGuid, [], [removedMeanwhile])[0].relation).toEqual([
		inclusion(otherUnitGuid)
	]);
});
