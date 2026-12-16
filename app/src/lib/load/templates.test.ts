import { beforeEach, expect, test, vi } from 'vitest';

const {
	getAllRelatedOrganizationalUnitContainers,
	getIncludedTemplateGuids,
	getManyContainersWithES
} = vi.hoisted(() => ({
	getAllRelatedOrganizationalUnitContainers: vi.fn(),
	getIncludedTemplateGuids: vi.fn(),
	getManyContainersWithES: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	getAllRelatedOrganizationalUnitContainers,
	getIncludedTemplateGuids
}));

vi.mock('$lib/server/elasticsearch', () => ({ getManyContainersWithES }));

vi.mock(import('$lib/authorization'), async (importOriginal) => ({
	...(await importOriginal()),
	filterVisible: (containers) => containers
}));

import { fetchTemplates } from '$lib/load/templates';
import {
	anyContainer,
	type Container,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	payloadTypes
} from '$lib/models';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const unitGuid = '00000000-0000-4000-8000-000000000002';
const otherUnitGuid = '00000000-0000-4000-8000-000000000003';

function container(guid: string, organizationalUnit: string | null, payload: object) {
	return anyContainer.parse({
		guid,
		managed_by: [organizationalUnit ?? organizationGuid],
		organization: organizationGuid,
		organizational_unit: organizationalUnit,
		payload: { visibility: 'public', ...payload },
		realm: 'test',
		relation: [],
		revision: 1,
		user: [],
		valid_currently: true,
		valid_from: new Date('2026-12-14T00:00:00.000Z')
	});
}

const organization = container(organizationGuid, null, {
	name: 'Organization',
	type: payloadTypes.enum.organization
}) as Container<OrganizationPayload>;
const unit = container(unitGuid, unitGuid, {
	level: 2,
	name: 'Unit',
	type: payloadTypes.enum.organizational_unit
}) as Container<OrganizationalUnitPayload>;

function template(guid: string, organizationalUnit: string | null) {
	return container(guid, organizationalUnit, {
		template: true,
		title: guid,
		type: payloadTypes.enum.goal
	});
}

const own = template('00000000-0000-4000-8000-000000000011', unitGuid);
const included = template('00000000-0000-4000-8000-000000000012', null);
const otherUnits = template('00000000-0000-4000-8000-000000000013', otherUnitGuid);

const pool = { connect: (operation: (connection: object) => unknown) => operation({}) };
const categoryContext = { keys: [], labels: new Map(), objectTypesPerKey: {}, options: {} };

beforeEach(() => {
	vi.clearAllMocks();
	getAllRelatedOrganizationalUnitContainers.mockReturnValue(async () => []);
	getIncludedTemplateGuids.mockReturnValue(async () => [included.guid]);
	getManyContainersWithES.mockResolvedValue({
		containers: [own, included, otherUnits],
		facets: {},
		total: 3
	});
});

test('lists the templates of the organizational unit and those included in it', async () => {
	getManyContainersWithES.mockResolvedValue({
		containers: [own, included],
		facets: {},
		total: 2
	});

	const { containers, facets } = await fetchTemplates({
		currentOrganization: organization,
		currentOrganizationalUnit: unit,
		pool: pool as never,
		rawCategoryContext: categoryContext,
		templateWorkspaces: true,
		url: new URL('http://localhost/templates'),
		user: { isAuthenticated: false } as never
	});

	expect(getIncludedTemplateGuids).toHaveBeenCalledWith(unitGuid);
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.objectContaining({
			includeGuids: [included.guid],
			includedTemplates: [included.guid],
			organizationalUnits: [unitGuid]
		}),
		'',
		expect.anything()
	);
	expect(containers.map(({ guid }) => guid)).toEqual([own.guid, included.guid]);
	// The search index has not caught up with the inclusion yet.
	expect(containers[1].relation).toEqual([
		{ object: unitGuid, position: 0, predicate: 'is-included-in', subject: included.guid }
	]);
	expect(facets.has('included')).toBe(false);
});

test.each([false, true])(
	'an organization lists no templates of its organizational units, nor the default organization those of others: %s',
	async (isDefault) => {
		getManyContainersWithES.mockResolvedValue({ containers: [included], facets: {}, total: 1 });

		const { containers, facets } = await fetchTemplates({
			currentOrganization: {
				...organization,
				payload: { ...organization.payload, default: isDefault }
			},
			currentOrganizationalUnit: null,
			pool: pool as never,
			rawCategoryContext: categoryContext,
			templateWorkspaces: true,
			url: new URL('http://localhost/templates'),
			user: { isAuthenticated: false } as never
		});

		expect(getIncludedTemplateGuids).toHaveBeenCalledWith(organizationGuid);
		expect(getManyContainersWithES).toHaveBeenCalledWith(
			[organizationGuid],
			expect.objectContaining({
				includeGuids: [included.guid],
				includedTemplates: [included.guid],
				organizationalUnits: null
			}),
			'',
			expect.anything()
		);
		expect(containers.map(({ guid }) => guid)).toEqual([included.guid]);
		expect(facets.has('included')).toBe(false);
	}
);

test('lists the templates a program provides and those included in it, whatever the unit', async () => {
	const programGuid = '00000000-0000-4000-8000-000000000004';
	getIncludedTemplateGuids.mockReturnValue(async () => []);
	getManyContainersWithES.mockResolvedValue({ containers: [otherUnits], facets: {}, total: 1 });

	const { containers } = await fetchTemplates({
		availableIn: programGuid,
		currentOrganization: organization,
		currentOrganizationalUnit: unit,
		pool: pool as never,
		rawCategoryContext: categoryContext,
		templateWorkspaces: true,
		url: new URL('http://localhost/templates?includedChanged&included=none'),
		user: { isAuthenticated: false } as never
	});

	expect(getIncludedTemplateGuids).toHaveBeenCalledWith(programGuid);
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.not.objectContaining({ organizationalUnits: expect.anything() }),
		'',
		expect.anything()
	);
	expect(containers.map(({ guid }) => guid)).toEqual([otherUnits.guid]);
});

test('lists the templates of subordinate organizational units without template workspaces', async () => {
	getAllRelatedOrganizationalUnitContainers.mockReturnValue(async () => [
		unit,
		container(otherUnitGuid, otherUnitGuid, {
			level: 3,
			name: 'Subordinate unit',
			type: payloadTypes.enum.organizational_unit
		})
	]);

	const { containers, facets } = await fetchTemplates({
		currentOrganization: organization,
		currentOrganizationalUnit: unit,
		pool: pool as never,
		rawCategoryContext: categoryContext,
		url: new URL('http://localhost/templates'),
		user: { isAuthenticated: false } as never
	});

	expect(getIncludedTemplateGuids).not.toHaveBeenCalled();
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.not.objectContaining({ organizationalUnits: expect.anything() }),
		'',
		expect.anything()
	);
	expect(containers.map(({ guid }) => guid)).toEqual([own.guid, otherUnits.guid]);
	expect(facets.has('included')).toBe(true);
});
