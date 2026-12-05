import { locale } from 'svelte-i18n';
import { beforeEach, expect, test, vi } from 'vitest';
import type { Container, OrganizationPayload } from '$lib/models';

const env = vi.hoisted(() => ({}) as Record<string, string>);
const data = vi.hoisted(() => ({ organizations: [] as unknown[] }));

locale.set('en');

vi.mock('$env/dynamic/public', () => ({ env }));
vi.mock('$lib/authorization', () => ({
	default: () => ({ can: () => true }),
	filterVisible: <T>(containers: T[]) => containers
}));
vi.mock('$lib/server/categoryOptions', () => ({ loadCategoryContext: async () => ({}) }));
vi.mock('$lib/server/db', () => ({
	getContainerByGuid: () => async () => undefined,
	getManyContainers: () => async () => data.organizations,
	getManyOrganizationalUnitContainers: () => async () => [],
	setUp: () => async () => {
		throw new Error('The test sets up no default organization.');
	}
}));

import { loadApplicationContext } from '$lib/server/applicationContext';

function organization(guid: string, payload: Partial<OrganizationPayload> = {}) {
	return {
		guid,
		organization: guid,
		payload: { default: false, type: 'organization', ...payload }
	} as Container<OrganizationPayload>;
}

const platform = organization('00000000-0000-4000-8000-000000000001', {
	default: true,
	slug: 'platform'
});
const springfield = organization('00000000-0000-4000-8000-000000000002', {
	slug: 'springfield'
});
const shelbyville = organization('00000000-0000-4000-8000-000000000004', {
	customDomain: 'shelbyville.example'
});

async function organizationAt(hostname: string) {
	const { currentOrganization } = await loadApplicationContext({
		locals: {
			features: [],
			pool: { connect: (query: (connection: unknown) => unknown) => query({}) },
			user: { grants: { self: { read: [] }, subordinates: { create: [] } } }
		} as never,
		url: new URL(`https://${hostname}/`)
	});
	return currentOrganization.guid;
}

beforeEach(() => {
	env.PUBLIC_BASE_URL = 'https://knotdots.example';
	data.organizations = [platform, springfield, shelbyville];
});

test('finds the organization served on the hostname', async () => {
	expect(await organizationAt('knotdots.example')).toBe(platform.guid);
	expect(await organizationAt('platform.knotdots.example')).toBe(platform.guid);
	expect(await organizationAt(`${platform.guid}.knotdots.example`)).toBe(platform.guid);
	expect(await organizationAt('springfield.knotdots.example')).toBe(springfield.guid);
	expect(await organizationAt(`${springfield.guid}.knotdots.example`)).toBe(springfield.guid);
	expect(await organizationAt('shelbyville.example')).toBe(shelbyville.guid);
	expect(await organizationAt(`${shelbyville.guid}.knotdots.example`)).toBe(shelbyville.guid);
});

test('finds no organization on a hostname below another domain', async () => {
	await expect(organizationAt('springfield.elsewhere.example')).rejects.toMatchObject({
		status: 404
	});
});
