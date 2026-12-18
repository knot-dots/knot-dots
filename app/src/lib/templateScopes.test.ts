import { expect, test } from 'vitest';
import { anyContainer, type PayloadType, payloadTypes, predicates, visibility } from '$lib/models';
import {
	defaultContext,
	getDirectMeasureGuids,
	getTemplateScopeGuids,
	isEditableIn,
	isIncludedTemplate,
	isScopedTemplateRoot,
	isTemplateInclusionScope,
	isTemplateScope,
	offeredTemplateFilters,
	outgoingContext,
	requiresScopedTemplate,
	templateHomeOf
} from '$lib/templateScopes';

test('requires a template for direct scope placement but not section-only placement', () => {
	const child = anyContainer.parse({
		...template(),
		payload: { type: 'goal', title: 'Child' },
		relation: [
			{ subject: templateGuid, object: parentGuid, predicate: 'is-part-of-measure', position: 0 }
		]
	});
	expect(requiresScopedTemplate(child)).toBe(true);
	expect(
		requiresScopedTemplate({
			...child,
			relation: [{ object: parentGuid, predicate: 'is-section-of', position: 0 }]
		})
	).toBe(false);
});

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const otherOrganizationGuid = '00000000-0000-4000-8000-000000000002';
const scopeGuid = '00000000-0000-4000-8000-000000000003';
const otherProgramGuid = '00000000-0000-4000-8000-000000000004';
const templateGuid = '00000000-0000-4000-8000-000000000005';
const parentGuid = '00000000-0000-4000-8000-000000000006';
const unitGuid = '00000000-0000-4000-8000-000000000007';
const programGuid = scopeGuid;

function template({
	organization = organizationGuid,
	programs = [scopeGuid],
	template = true
}: {
	organization?: string;
	programs?: string[];
	template?: boolean;
} = {}) {
	return anyContainer.parse({
		guid: templateGuid,
		managed_by: organization,
		organization,
		organizational_unit: null,
		payload: {
			template,
			title: 'Measure template',
			type: payloadTypes.enum.measure,
			visibility: visibility.enum.public
		},
		realm: 'realm',
		relation: programs.map((object) => ({
			object,
			position: 0,
			predicate: predicates.enum['is-provided-by'],
			subject: templateGuid
		})),
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-01-01T00:00:00.000Z')
	});
}

test('accepts only a template root scoped exactly to the current program and organization', () => {
	expect(
		isScopedTemplateRoot(template(), {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(true);

	expect(
		isScopedTemplateRoot(template({ programs: [] }), {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(false);
	expect(
		isScopedTemplateRoot(template({ programs: [scopeGuid, otherProgramGuid] }), {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(false);
	expect(
		isScopedTemplateRoot(template({ organization: otherOrganizationGuid }), {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(false);
	expect(
		isScopedTemplateRoot(template({ template: false }), {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(false);
});

test('rejects a scoped template that is structurally subordinate to another template', () => {
	const subordinate = template();
	subordinate.relation.push({
		object: otherProgramGuid,
		position: 0,
		predicate: predicates.enum['is-section-of'],
		subject: templateGuid
	});

	expect(
		isScopedTemplateRoot(subordinate, {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(false);
});

test('requires templates for direct program objects but not section-only containers', () => {
	const programPlacement = {
		object: scopeGuid,
		position: 0,
		predicate: predicates.enum['is-part-of-program']
	};
	const sectionPlacement = {
		object: parentGuid,
		position: 0,
		predicate: predicates.enum['is-section-of']
	};
	const measure = {
		...programObject(payloadTypes.enum.measure),
		relation: [programPlacement]
	};

	expect(requiresScopedTemplate(measure)).toBe(true);
	expect(requiresScopedTemplate({ ...measure, relation: [sectionPlacement] })).toBe(false);
	expect(
		requiresScopedTemplate({ ...measure, relation: [sectionPlacement, programPlacement] })
	).toBe(true);
	expect(
		requiresScopedTemplate({
			...programObject(payloadTypes.enum.text),
			relation: [programPlacement]
		})
	).toBe(false);
	expect(
		requiresScopedTemplate({
			...programObject(payloadTypes.enum.task),
			relation: [programPlacement]
		})
	).toBe(false);
});

function programObject(
	type:
		typeof payloadTypes.enum.text | typeof payloadTypes.enum.measure | typeof payloadTypes.enum.task
) {
	return anyContainer.parse({
		guid: templateGuid,
		managed_by: organizationGuid,
		organization: organizationGuid,
		organizational_unit: null,
		payload: {
			title: 'Object',
			type,
			visibility: visibility.enum.public
		},
		realm: 'realm',
		relation: [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-01-01T00:00:00.000Z')
	});
}

function scopeOwner(type: PayloadType, guid = parentGuid) {
	return anyContainer.parse({
		...programObject(payloadTypes.enum.text),
		guid,
		payload: { title: 'Owner', type, visibility: visibility.enum.public }
	});
}

test('treats programs and both measure types as template scopes', () => {
	expect(isTemplateScope(scopeOwner(payloadTypes.enum.program))).toBe(true);
	expect(isTemplateScope(scopeOwner(payloadTypes.enum.measure))).toBe(true);
	expect(isTemplateScope(scopeOwner(payloadTypes.enum.simple_measure))).toBe(true);
	expect(isTemplateScope(scopeOwner(payloadTypes.enum.goal))).toBe(false);
});

test('collects deduplicated measure placements owned by the container itself', () => {
	const container = {
		...programObject(payloadTypes.enum.task),
		relation: [
			{
				object: parentGuid,
				position: 0,
				predicate: predicates.enum['is-part-of-measure'],
				subject: templateGuid
			},
			{
				object: parentGuid,
				position: 1,
				predicate: predicates.enum['is-part-of-measure'],
				subject: templateGuid
			},
			// An unsaved container has no guid on its own relations yet.
			{ object: scopeGuid, position: 0, predicate: predicates.enum['is-part-of-measure'] },
			{
				object: otherProgramGuid,
				position: 0,
				predicate: predicates.enum['is-part-of-program'],
				subject: templateGuid
			},
			{
				object: otherProgramGuid,
				position: 0,
				predicate: predicates.enum['is-part-of-measure'],
				subject: otherProgramGuid
			}
		]
	};

	expect(getDirectMeasureGuids(container)).toEqual([parentGuid, scopeGuid]);
	expect(getDirectMeasureGuids({ ...container, relation: [] })).toEqual([]);
});

test('resolves program and measure scopes directly', () => {
	const container = {
		...programObject(payloadTypes.enum.task),
		relation: [
			{ object: scopeGuid, position: 0, predicate: predicates.enum['is-part-of-program'] },
			{ object: parentGuid, position: 0, predicate: predicates.enum['is-part-of-measure'] }
		]
	};

	expect(getTemplateScopeGuids(container)).toEqual([scopeGuid, parentGuid]);
});

function included(container: ReturnType<typeof template>, scope = scopeGuid) {
	container.relation.push({
		object: scope,
		position: 0,
		predicate: predicates.enum['is-included-in'],
		subject: container.guid
	});
	return container;
}

test('accepts a template included in the scope from another organization', () => {
	const includedTemplate = included(
		template({ organization: otherOrganizationGuid, programs: [] })
	);

	expect(isIncludedTemplate(includedTemplate, scopeGuid)).toBe(true);
	expect(
		isScopedTemplateRoot(includedTemplate, {
			organizationGuid,
			payloadType: payloadTypes.enum.measure,
			scopeGuid
		})
	).toBe(true);
	expect(
		isScopedTemplateRoot(includedTemplate, {
			organizationGuid,
			payloadType: payloadTypes.enum.goal,
			scopeGuid
		})
	).toBe(false);
});

test('rejects included templates of other scopes, those the scope provides and non-templates', () => {
	const options = { organizationGuid, scopeGuid };

	expect(
		isScopedTemplateRoot(included(template({ programs: [] }), otherProgramGuid), options)
	).toBe(false);
	expect(isIncludedTemplate(included(template({ programs: [scopeGuid] })), scopeGuid)).toBe(false);
	expect(isIncludedTemplate(included(template({ programs: [], template: false })), scopeGuid)).toBe(
		false
	);
});

test('accepts a template that the original of an instance provides and the instance includes', () => {
	const provided = included(template({ programs: [otherProgramGuid] }));

	expect(isIncludedTemplate(provided, scopeGuid)).toBe(true);
	expect(isScopedTemplateRoot(provided, { organizationGuid, scopeGuid })).toBe(true);
});

test('includes templates in organizations, organizational units, programs and measures', () => {
	for (const type of [
		payloadTypes.enum.organization,
		payloadTypes.enum.organizational_unit,
		payloadTypes.enum.program,
		payloadTypes.enum.measure,
		payloadTypes.enum.simple_measure
	]) {
		expect(isTemplateInclusionScope({ payload: { type } } as never)).toBe(true);
	}
	expect(isTemplateInclusionScope({ payload: { type: payloadTypes.enum.goal } } as never)).toBe(
		false
	);
});

test.each([
	{
		scope: 'an organization',
		availableIn: undefined,
		organizationalUnit: null,
		filters: { includedIn: organizationGuid, organizationalUnit: [''] }
	},
	{
		scope: 'an organizational unit',
		availableIn: undefined,
		organizationalUnit: unitGuid,
		filters: { includedIn: unitGuid, organizationalUnit: [unitGuid] }
	},
	{
		scope: 'a program in an organizational unit',
		availableIn: programGuid,
		organizationalUnit: unitGuid,
		filters: { availableIn: programGuid, includedIn: programGuid }
	}
])(
	'offers the own and the included templates of $scope with template workspaces',
	({ availableIn, filters, organizationalUnit }) => {
		expect(
			offeredTemplateFilters({
				availableIn,
				organization: organizationGuid,
				organizationalUnit,
				templateWorkspaces: true
			})
		).toEqual({ availableIn: undefined, ...filters });
	}
);

test('offers the templates of the whole organization without template workspaces', () => {
	expect(
		offeredTemplateFilters({
			availableIn: undefined,
			organization: organizationGuid,
			organizationalUnit: unitGuid,
			templateWorkspaces: false
		})
	).toEqual({ availableIn: undefined });
	expect(
		offeredTemplateFilters({
			availableIn: programGuid,
			organization: organizationGuid,
			organizationalUnit: unitGuid,
			templateWorkspaces: false
		})
	).toEqual({ availableIn: programGuid });
});

function templateOfType(
	guid: string,
	type: typeof payloadTypes.enum.goal | typeof payloadTypes.enum.program,
	{
		isTemplate = true,
		organizationalUnit = unitGuid
	}: { isTemplate?: boolean; organizationalUnit?: string | null } = {}
) {
	return anyContainer.parse({
		guid,
		managed_by: organizationalUnit ?? organizationGuid,
		organization: organizationGuid,
		organizational_unit: organizationalUnit,
		payload: {
			template: isTemplate,
			title: 'Template',
			type,
			visibility: visibility.enum.public
		},
		realm: 'realm',
		relation: [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-01-01T00:00:00.000Z')
	});
}

// The homes the server attaches when it reads a template.
function withHomes<C extends { template_homes?: string[] }>(container: C, homes: string[]): C {
	return { ...container, template_homes: homes };
}

test('a template is editable only in the context of one of its homes or of itself', () => {
	const measureTemplate = withHomes(template(), [scopeGuid]);

	expect(isEditableIn(measureTemplate, scopeGuid)).toBe(true);
	expect(isEditableIn(measureTemplate, templateGuid)).toBe(true);
	expect(isEditableIn(measureTemplate, organizationGuid)).toBe(false);
	expect(isEditableIn(template(), scopeGuid)).toBe(false);
	expect(isEditableIn(template({ template: false }), organizationGuid)).toBe(true);
});

test('a program or measure hands itself on as the context only where it is editable', () => {
	const program = scopeOwner(payloadTypes.enum.program);
	const goalTemplate = withHomes(templateOfType(templateGuid, payloadTypes.enum.goal), [scopeGuid]);

	expect(outgoingContext(withHomes(template(), [scopeGuid]), scopeGuid)).toBe(templateGuid);
	expect(outgoingContext(withHomes(template(), [scopeGuid]), otherProgramGuid)).toBe(
		otherProgramGuid
	);
	expect(outgoingContext(program, organizationGuid)).toBe(parentGuid);
	expect(outgoingContext(goalTemplate, scopeGuid)).toBe(scopeGuid);
});

test('what lies below a program template is edited where the program template is', () => {
	const programTemplateGuid = '00000000-0000-4000-8000-000000000008';
	const programTemplate = withHomes(
		templateOfType(programTemplateGuid, payloadTypes.enum.program),
		[unitGuid]
	);
	const subGoal = withHomes(templateOfType(templateGuid, payloadTypes.enum.goal), [
		parentGuid,
		programTemplateGuid,
		unitGuid
	]);
	const provided = withHomes(
		templateOfType('00000000-0000-4000-8000-000000000009', payloadTypes.enum.goal),
		[programTemplateGuid]
	);

	// opened from the templates of its organizational unit
	const inUnit = outgoingContext(programTemplate, unitGuid);
	expect(isEditableIn(programTemplate, unitGuid)).toBe(true);
	expect(isEditableIn(subGoal, inUnit)).toBe(true);
	expect(isEditableIn(provided, inUnit)).toBe(true);

	// opened from a program that includes it
	const inProgram = outgoingContext(programTemplate, scopeGuid);
	expect(inProgram).toBe(scopeGuid);
	expect(isEditableIn(programTemplate, scopeGuid)).toBe(false);
	expect(isEditableIn(subGoal, inProgram)).toBe(false);
	expect(isEditableIn(provided, inProgram)).toBe(false);
});

test('a view names no context but the organizational unit or organization it shows', () => {
	const currentOrganization = { guid: organizationGuid };

	expect(
		defaultContext({ currentOrganization, currentOrganizationalUnit: { guid: unitGuid } })
	).toBe(unitGuid);
	expect(defaultContext({ currentOrganization, currentOrganizationalUnit: null })).toBe(
		organizationGuid
	);
});

test('a new template root opens in the context of its provider or of where it was created', () => {
	expect(templateHomeOf(template())).toBe(scopeGuid);
	expect(templateHomeOf(templateOfType(templateGuid, payloadTypes.enum.goal))).toBe(unitGuid);
	expect(
		templateHomeOf(
			templateOfType(templateGuid, payloadTypes.enum.goal, { organizationalUnit: null })
		)
	).toBe(organizationGuid);
});
