import { beforeEach, expect, test, vi } from 'vitest';

const { getIncludedTemplateGuids, getManyContainersWithES } = vi.hoisted(() => ({
	getIncludedTemplateGuids: vi.fn(),
	getManyContainersWithES: vi.fn()
}));

vi.mock('$lib/server/db', () => ({
	getAllRelatedOrganizationalUnitContainers: vi.fn(() => async () => []),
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
	getIncludedTemplateGuids.mockReturnValue(async () => [included.guid]);
	getManyContainersWithES.mockResolvedValue({
		containers: [own, included, otherUnits],
		facets: {},
		total: 3
	});
});

test('lists the templates included in the organizational unit along with its own', async () => {
	const { containers } = await fetchTemplates({
		currentOrganization: organization,
		currentOrganizationalUnit: unit,
		includedIn: unitGuid,
		pool: pool as never,
		rawCategoryContext: categoryContext,
		url: new URL('http://localhost/templates'),
		user: { isAuthenticated: false } as never
	});

	expect(getIncludedTemplateGuids).toHaveBeenCalledWith(unitGuid);
	expect(getManyContainersWithES).toHaveBeenCalledWith(
		[organizationGuid],
		expect.objectContaining({ includedTemplates: [included.guid] }),
		'',
		expect.anything()
	);
	expect(containers.map(({ guid }) => guid)).toEqual([own.guid, included.guid]);
	// The search index has not caught up with the inclusion yet.
	expect(containers[1].relation).toEqual([
		{ object: unitGuid, position: 0, predicate: 'is-included-in', subject: included.guid }
	]);
});

test('lists no included templates without a scope to include them', async () => {
	const { containers } = await fetchTemplates({
		currentOrganization: organization,
		currentOrganizationalUnit: unit,
		pool: pool as never,
		rawCategoryContext: categoryContext,
		url: new URL('http://localhost/templates'),
		user: { isAuthenticated: false } as never
	});

	expect(getIncludedTemplateGuids).not.toHaveBeenCalled();
	expect(containers.map(({ guid }) => guid)).toEqual([own.guid]);
});
