import type { Page } from '@sveltejs/kit';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string>);

vi.mock('$env/dynamic/public', () => ({ env }));

import { createFavoriteURL, resolveFavoriteURL } from '$lib/favorites';
import type { Container, OrganizationalUnitPayload, OrganizationPayload } from '$lib/models';

const organization = {
	guid: '00000000-0000-4000-8000-000000000002',
	organization: '00000000-0000-4000-8000-000000000002',
	payload: { default: false, slug: 'springfield', type: 'organization' }
} as Container<OrganizationPayload>;

const organizationalUnit = {
	guid: '00000000-0000-4000-8000-000000000011',
	organization: organization.guid,
	payload: { slug: 'parks', type: 'organizational_unit' }
} as Container<OrganizationalUnitPayload>;

const data = {
	currentOrganization: organization,
	organizations: [organization],
	organizationalUnits: [organizationalUnit]
} as Page['data'];

beforeEach(() => {
	env.PUBLIC_BASE_URL = 'https://knotdots.example';
});

describe('createFavoriteURL', () => {
	function pageAt(url: string, routeId: Page['route']['id'], params: Page['params'] = {}): Page {
		return {
			data: { currentOrganization: organization } as Page['data'],
			error: null,
			form: null,
			params,
			route: { id: routeId },
			state: {},
			status: 200,
			url: new URL(url) as Page['url']
		};
	}

	test('refers to the organization and the organization context by their guids', () => {
		expect(
			createFavoriteURL(
				pageAt(
					'https://springfield.knotdots.example/parks/measures/catalog',
					'/[guid=uuid]/measures/catalog',
					{ guid: organizationalUnit.guid }
				)
			)
		).toBe(`knotdots://${organization.guid}/${organizationalUnit.guid}/measures/catalog`);
	});

	test('normalizes the query and drops the hash', () => {
		expect(
			createFavoriteURL(
				pageAt(
					'https://springfield.knotdots.example/springfield/measures/catalog?terms=a%20b&sort=alpha#view=x',
					'/[guid=uuid]/measures/catalog',
					{ guid: organization.guid }
				)
			)
		).toBe(
			`knotdots://${organization.guid}/${organization.guid}/measures/catalog?terms=a+b&sort=alpha`
		);
	});
});

describe('resolveFavoriteURL', () => {
	test('resolves a favorite to the href of its page', () => {
		expect(
			resolveFavoriteURL(
				`knotdots://${organization.guid}/${organizationalUnit.guid}/measures?sort=alpha`,
				data
			)
		).toBe('/parks/measures?sort=alpha');
	});

	test('returns hrefs in another form unchanged', () => {
		expect(resolveFavoriteURL('/springfield/measures', data)).toBe('/springfield/measures');
		expect(resolveFavoriteURL('https://example.com/', data)).toBe('https://example.com/');
	});
});
