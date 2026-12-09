import type { Page } from '@sveltejs/kit';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string>);

vi.mock('$env/dynamic/public', () => ({ env }));

import type { Container, OrganizationalUnitPayload, OrganizationPayload } from '$lib/models';
import {
	hostnamesOf,
	organizationHrefFor,
	organizationURLFor,
	resolvedPathnameOf,
	resolveOrganizationContextRoute
} from '$lib/organizationURLs';

function organization(
	guid: string,
	payload: Partial<OrganizationPayload> = {}
): Container<OrganizationPayload> {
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
): Container<OrganizationalUnitPayload> {
	return {
		guid,
		organization,
		payload: { type: 'organizational_unit', ...payload }
	} as Container<OrganizationalUnitPayload>;
}

const defaultOrganization = organization('00000000-0000-4000-8000-000000000001', {
	default: true,
	slug: 'platform'
});
const organizationWithSlug = organization('00000000-0000-4000-8000-000000000002', {
	slug: 'springfield'
});
const organizationWithoutSlug = organization('00000000-0000-4000-8000-000000000003');
const organizationWithCustomDomain = organization('00000000-0000-4000-8000-000000000004', {
	customDomain: 'shelbyville.example',
	slug: 'shelbyville'
});
const organizationalUnitWithSlug = organizationalUnit(
	'00000000-0000-4000-8000-000000000011',
	organizationWithSlug.guid,
	{ slug: 'parks' }
);
const organizationalUnitWithoutSlug = organizationalUnit(
	'00000000-0000-4000-8000-000000000012',
	organizationWithSlug.guid
);
const unknownOrganizationGuid = '00000000-0000-4000-8000-000000000099';
const contentGuid = '00000000-0000-4000-8000-000000000021';

const data = {
	currentOrganization: organizationWithSlug,
	organizations: [
		defaultOrganization,
		organizationWithSlug,
		organizationWithoutSlug,
		organizationWithCustomDomain
	],
	organizationalUnits: [organizationalUnitWithSlug, organizationalUnitWithoutSlug]
} as Page['data'];

beforeEach(() => {
	for (const key of Object.keys(env)) {
		delete env[key];
	}
	env.PUBLIC_BASE_URL = 'https://knotdots.example';
});

describe('organizationURLFor', () => {
	function urlFor(pathname: string, organizationGuid: string, searchParams?: URLSearchParams) {
		return organizationURLFor(pathname, organizationGuid, data, searchParams).toString();
	}

	test('uses the hostname of the base URL and the slug of the default organization', () => {
		expect(urlFor(`/${defaultOrganization.guid}/goals`, defaultOrganization.guid)).toBe(
			'https://knotdots.example/platform/goals'
		);
	});

	test('uses the slugs of an organization with slug', () => {
		expect(urlFor(`/${organizationWithSlug.guid}`, organizationWithSlug.guid)).toBe(
			'https://springfield.knotdots.example/springfield'
		);
	});

	test('uses the guids of an organization without slug', () => {
		expect(urlFor(`/${organizationWithoutSlug.guid}`, organizationWithoutSlug.guid)).toBe(
			`https://${organizationWithoutSlug.guid}.knotdots.example/${organizationWithoutSlug.guid}`
		);
	});

	test('uses the custom domain of an organization', () => {
		expect(
			urlFor(`/${organizationWithCustomDomain.guid}/measures`, organizationWithCustomDomain.guid)
		).toBe('https://shelbyville.example/shelbyville/measures');
	});

	test('uses the slug of an organizational unit on the host of its organization', () => {
		expect(
			urlFor(
				`/${organizationalUnitWithSlug.guid}/measures`,
				organizationWithSlug.guid,
				new URLSearchParams('sort=alpha')
			)
		).toBe('https://springfield.knotdots.example/parks/measures?sort=alpha');
	});

	test('keeps the guid of an organizational unit without slug', () => {
		expect(urlFor(`/${organizationalUnitWithoutSlug.guid}`, organizationWithSlug.guid)).toBe(
			`https://springfield.knotdots.example/${organizationalUnitWithoutSlug.guid}`
		);
	});

	test('keeps the guid of the content', () => {
		expect(urlFor(`/${organizationWithSlug.guid}/${contentGuid}`, organizationWithSlug.guid)).toBe(
			`https://springfield.knotdots.example/springfield/${contentGuid}`
		);
	});

	test('keeps the guid of an organizational unit of another organization', () => {
		expect(urlFor(`/${organizationalUnitWithSlug.guid}`, organizationWithoutSlug.guid)).toBe(
			`https://${organizationWithoutSlug.guid}.knotdots.example/${organizationalUnitWithSlug.guid}`
		);
	});

	test('keeps the guid of an organizational unit it does not know', () => {
		expect(urlFor(`/${contentGuid}`, organizationWithSlug.guid)).toBe(
			`https://springfield.knotdots.example/${contentGuid}`
		);
	});

	test('uses the guid subdomain of an unknown organization', () => {
		expect(urlFor(`/${unknownOrganizationGuid}/goals`, unknownOrganizationGuid)).toBe(
			`https://${unknownOrganizationGuid}.knotdots.example/${unknownOrganizationGuid}/goals`
		);
	});

	test('links pages without organization context on the host of the organization', () => {
		expect(urlFor('/me/tasks', organizationWithSlug.guid)).toBe(
			'https://springfield.knotdots.example/me/tasks'
		);
		expect(urlFor('', organizationWithSlug.guid)).toBe('https://springfield.knotdots.example/');
	});

	test('uses the protocol and port of the base URL', () => {
		env.PUBLIC_BASE_URL = 'http://knotdots.localhost:5173';

		expect(urlFor(`/${organizationWithSlug.guid}`, organizationWithSlug.guid)).toBe(
			'http://springfield.knotdots.localhost:5173/springfield'
		);
	});

	test('keeps guids and the base URL without subdomains', () => {
		env.PUBLIC_BASE_URL = 'http://localhost:5173';
		env.PUBLIC_DONT_USE_SUBDOMAINS = 't';

		expect(urlFor(`/${organizationalUnitWithSlug.guid}/measures`, organizationWithSlug.guid)).toBe(
			`http://localhost:5173/${organizationalUnitWithSlug.guid}/measures`
		);
	});
});

describe('hostnamesOf', () => {
	const baseURL = new URL('https://knotdots.example');

	test('lists the hostnames of an organization, the canonical one first', () => {
		expect(hostnamesOf(defaultOrganization, baseURL)).toEqual([
			'knotdots.example',
			'platform.knotdots.example',
			`${defaultOrganization.guid}.knotdots.example`
		]);
		expect(hostnamesOf(organizationWithSlug, baseURL)).toEqual([
			'springfield.knotdots.example',
			`${organizationWithSlug.guid}.knotdots.example`
		]);
		expect(hostnamesOf(organizationWithoutSlug, baseURL)).toEqual([
			`${organizationWithoutSlug.guid}.knotdots.example`
		]);
		expect(hostnamesOf(organizationWithCustomDomain, baseURL)).toEqual([
			'shelbyville.example',
			'shelbyville.knotdots.example',
			`${organizationWithCustomDomain.guid}.knotdots.example`
		]);
	});
});

describe('organizationHrefFor', () => {
	test('links a page of the current organization by its pathname', () => {
		expect(
			organizationHrefFor(
				`/${organizationalUnitWithSlug.guid}/measures`,
				organizationWithSlug.guid,
				data,
				new URLSearchParams('sort=alpha')
			)
		).toBe('/parks/measures?sort=alpha');
	});

	test('links a page of another organization by its URL', () => {
		expect(
			organizationHrefFor(
				`/${organizationWithCustomDomain.guid}`,
				organizationWithCustomDomain.guid,
				data
			)
		).toBe('https://shelbyville.example/shelbyville');
	});
});

describe('resolveOrganizationContextRoute', () => {
	test('resolves a route of an organization or organizational unit', () => {
		expect(
			resolveOrganizationContextRoute('/[guid=uuid]/templates', {
				guid: organizationalUnitWithSlug.guid
			})
		).toBe(`/${organizationalUnitWithSlug.guid}/templates`);
		expect(
			resolveOrganizationContextRoute('/[guid=uuid]', { guid: organizationWithSlug.guid })
		).toBe(`/${organizationWithSlug.guid}`);
	});
});

describe('resolvedPathnameOf', () => {
	function pageAt(url: string, id: Page['route']['id'], params: Page['params'] = {}) {
		return { params, route: { id }, url: new URL(url) as Page['url'] };
	}

	test('names the organization or organizational unit by its guid', () => {
		expect(
			resolvedPathnameOf(
				pageAt(
					'https://springfield.knotdots.example/parks/measures/catalog',
					'/[guid=uuid]/measures/catalog',
					{ guid: organizationalUnitWithSlug.guid }
				)
			)
		).toBe(`/${organizationalUnitWithSlug.guid}/measures/catalog`);
	});

	test('keeps the guid of the content', () => {
		expect(
			resolvedPathnameOf(
				pageAt(
					`https://springfield.knotdots.example/springfield/${contentGuid}`,
					'/[guid=uuid]/[contentGuid=uuid]',
					{ contentGuid, guid: organizationWithSlug.guid }
				)
			)
		).toBe(`/${organizationWithSlug.guid}/${contentGuid}`);
	});

	test('keeps the pathname of routes without organization context', () => {
		expect(
			resolvedPathnameOf(pageAt('https://springfield.knotdots.example/me/tasks', '/me/tasks'))
		).toBe('/me/tasks');
	});
});
