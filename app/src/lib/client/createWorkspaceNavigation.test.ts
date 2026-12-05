import { createMongoAbility } from '@casl/ability';
import type { Page } from '@sveltejs/kit';
import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

vi.mock('$env/dynamic/public', () => ({ env: { PUBLIC_BASE_URL: 'https://knotdots.example' } }));

import createWorkspaceNavigation from '$lib/client/createWorkspaceNavigation';
import {
	anyContainer,
	type AnyPayload,
	type Container,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	payloadTypes
} from '$lib/models';
import { overlayURLFor } from '$lib/overlays';

const organizationGuid = '00000000-0000-4000-8000-000000000001';
const programGuid = '00000000-0000-4000-8000-000000000002';

const testContainer = anyContainer.extend({
	organizational_unit: z.uuid().nullable().default(null),
	realm: z.string().max(1024).default('test'),
	revision: z.number().int().positive().default(1),
	valid_currently: z.boolean().default(true),
	valid_from: z.coerce.date().default(() => new Date())
});

const organization = testContainer.parse({
	guid: organizationGuid,
	managed_by: [organizationGuid],
	organization: organizationGuid,
	payload: { name: 'Springfield', slug: 'springfield', type: payloadTypes.enum.organization }
}) as Container<OrganizationPayload>;

const program = testContainer.parse({
	guid: programGuid,
	managed_by: [organizationGuid],
	organization: organizationGuid,
	payload: { title: 'Climate plan', type: payloadTypes.enum.program }
}) as Container<AnyPayload>;

const data = {
	currentOrganization: organization,
	features: [] as string[],
	organizations: [organization],
	organizationalUnits: [] as Container<OrganizationalUnitPayload>[]
} as Page['data'];

// The view params of a page, which link pages as they are.
const pageViewParams = (pathname: string) => ({
	pathname,
	link: (pathname: string, params?: URLSearchParams) =>
		params?.toString() ? `${pathname}?${params}` : pathname
});

// The view params of the overlay, which link pages in the fragment.
const overlayViewParams = (pathname: string) => ({ pathname, link: overlayURLFor });

const filtersAndSort = new URLSearchParams([
	['status', 'status.idea'],
	['sort', 'modified']
]);

function navigationOf(
	container: Container<AnyPayload>,
	pathname: string,
	viewParams = pageViewParams(pathname)
) {
	return createWorkspaceNavigation({
		ability: createMongoAbility(),
		container,
		data,
		url: new URL(`http://localhost${pathname}`),
		viewParams
	});
}

describe('for an organization', () => {
	test('finds the workspace shown, whether the path names the organization by guid or slug', () => {
		for (const prefix of [organizationGuid, 'springfield']) {
			const navigation = navigationOf(organization, `/${prefix}/measures/table`);
			expect(navigation.belongToContext).toBe(true);
			expect(navigation.path).toBe('/measures/table');
			expect(navigation.current?.key).toBe('measures');
		}
	});

	test('finds no workspace on the landing page', () => {
		expect(navigationOf(organization, `/${organizationGuid}`).current).toBeNull();
	});

	test('links workspaces by the slug of the organization', () => {
		const navigation = navigationOf(organization, `/${organizationGuid}`);
		expect(navigation.href('/goals/level')).toBe('/springfield/goals/level');
	});

	test('offers a single workspace on the landing page, which is none of them', () => {
		const choosing = {
			...organization,
			payload: { ...organization.payload, visibleWorkspaces: ['goals'] }
		};
		const navigationTo = (pathname: string) =>
			createWorkspaceNavigation({
				ability: createMongoAbility(),
				container: choosing,
				data: { ...data, currentOrganization: choosing },
				url: new URL(`http://localhost${pathname}`),
				viewParams: pageViewParams(pathname)
			});

		expect(navigationTo(`/${organizationGuid}`).workspaces.map(({ key }) => key)).toEqual([
			'goals'
		]);
		expect(navigationTo(`/${organizationGuid}`).hasOtherWorkspaces).toBe(true);
		expect(navigationTo(`/${organizationGuid}/goals/level`).hasOtherWorkspaces).toBe(false);
	});

	test('links to the workspaces of the organization from within the overlay as well', () => {
		const navigation = navigationOf(
			organization,
			`/${organizationGuid}/strategies/catalog`,
			overlayViewParams(`/${organizationGuid}/${organizationGuid}`)
		);
		expect(navigation.href('/goals/level')).toBe('/springfield/goals/level');
	});

	test('links a view with the given filters and sort order', () => {
		const navigation = navigationOf(organization, `/${organizationGuid}/goals/level`);
		expect(navigation.href('/goals/table', filtersAndSort)).toBe(
			'/springfield/goals/table?status=status.idea&sort=modified'
		);
		expect(navigation.href('/goals/table', new URLSearchParams())).toBe('/springfield/goals/table');
	});
});

describe('for a program', () => {
	test('finds no workspace on its page', () => {
		const navigation = navigationOf(program, `/${organizationGuid}/${programGuid}`);
		expect(navigation.belongToContext).toBe(false);
		expect(navigation.path).toBe('');
		expect(navigation.current).toBeNull();
	});

	test('reads the view shown in the overlay from the view params, not the page', () => {
		const navigation = navigationOf(
			program,
			`/${organizationGuid}/all/level`,
			overlayViewParams(`/${organizationGuid}/${programGuid}/measures/status`)
		);
		expect(navigation.path).toBe('/measures/status');
		expect(navigation.current?.key).toBe('measures');
		expect(navigation.href('/all/table')).toBe(`#/${organizationGuid}/${programGuid}/all/table`);
	});

	test('offers no workspace on its page if it chose none', () => {
		const pathname = `/${organizationGuid}/${programGuid}`;
		expect(navigationOf(program, pathname).hasOtherWorkspaces).toBe(true);
		expect(
			navigationOf(
				{
					...program,
					payload: { ...program.payload, visibleWorkspaces: [] }
				} as Container<AnyPayload>,
				pathname
			).hasOtherWorkspaces
		).toBe(false);
	});

	test('links its workspaces below its page', () => {
		expect(
			navigationOf(program, `/${organizationGuid}/${programGuid}`).href('/measures/status')
		).toBe(`/${organizationGuid}/${programGuid}/measures/status`);
	});

	test('links a view with the given filters and sort order, on its page and in the overlay', () => {
		const pathname = `/${organizationGuid}/${programGuid}`;
		expect(navigationOf(program, `${pathname}/all/level`).href('/all/table', filtersAndSort)).toBe(
			`${pathname}/all/table?status=status.idea&sort=modified`
		);
		expect(
			navigationOf(
				program,
				`/${organizationGuid}/all/level`,
				overlayViewParams(`${pathname}/all/level`)
			).href('/all/table', filtersAndSort)
		).toBe(`#${pathname}/all/table?status=status.idea&sort=modified`);
	});
});
