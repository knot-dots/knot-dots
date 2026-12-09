import { expect, test, vi } from 'vitest';
import type { Container, OrganizationalUnitPayload, OrganizationPayload } from '$lib/models';

const env = vi.hoisted(() => ({ PUBLIC_BASE_URL: 'https://knotdots.example' }));
const data = vi.hoisted(() => ({
	organizations: [] as unknown[],
	organizationalUnits: [] as unknown[]
}));

vi.mock('$env/dynamic/public', () => ({ env }));
vi.mock('$lib/server/db', () => ({
	getManyOrganizationContainers: () => async () => data.organizations,
	getManyOrganizationalUnitContainers: () => async () => data.organizationalUnits
}));

import { GET } from './+server';

function organization(guid: string, payload: Partial<OrganizationPayload> = {}) {
	return {
		guid,
		organization: guid,
		payload: { default: false, type: 'organization', ...payload }
	} as Container<OrganizationPayload>;
}

function organizationalUnit(
	guid: string,
	organization: string,
	payload: Partial<OrganizationalUnitPayload> = {}
) {
	return {
		guid,
		organization,
		payload: { type: 'organizational_unit', ...payload }
	} as Container<OrganizationalUnitPayload>;
}

test('maps the slugs of an organization and its units on each of its hostnames', async () => {
	const platform = organization('00000000-0000-4000-8000-000000000001', {
		default: true,
		slug: 'platform'
	});
	const springfield = organization('00000000-0000-4000-8000-000000000002', {
		slug: 'springfield'
	});
	const anytown = organization('00000000-0000-4000-8000-000000000003');
	const shelbyville = organization('00000000-0000-4000-8000-000000000004', {
		customDomain: 'shelbyville.example',
		slug: 'shelbyville'
	});
	const parks = organizationalUnit('00000000-0000-4000-8000-000000000011', springfield.guid, {
		slug: 'parks'
	});
	data.organizations = [platform, springfield, anytown, shelbyville];
	data.organizationalUnits = [
		parks,
		organizationalUnit('00000000-0000-4000-8000-000000000012', springfield.guid)
	];

	const response = await GET({
		locals: { pool: { connect: (query: (connection: unknown) => unknown) => query({}) } }
	} as never);

	const ofPlatform = { platform: platform.guid };
	const ofSpringfield = { parks: parks.guid, springfield: springfield.guid };
	const ofShelbyville = { shelbyville: shelbyville.guid };
	expect(await response.json()).toEqual({
		'knotdots.example': ofPlatform,
		'platform.knotdots.example': ofPlatform,
		[`${platform.guid}.knotdots.example`]: ofPlatform,
		'springfield.knotdots.example': ofSpringfield,
		[`${springfield.guid}.knotdots.example`]: ofSpringfield,
		[`${anytown.guid}.knotdots.example`]: {},
		'shelbyville.example': ofShelbyville,
		'shelbyville.knotdots.example': ofShelbyville,
		[`${shelbyville.guid}.knotdots.example`]: ofShelbyville
	});
});
