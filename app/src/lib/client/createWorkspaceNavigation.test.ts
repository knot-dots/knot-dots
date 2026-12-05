import { createMongoAbility } from '@casl/ability';
import type { Page } from '@sveltejs/kit';
import type { RouteId } from '$app/types';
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
const pageViewParams = (routeId: RouteId) => ({
	routeId,
	link: (pathname: string, params?: URLSearchParams) =>
		params?.toString() ? `${pathname}?${params}` : pathname
});

// The view params of the overlay, which link pages in the fragment.
const overlayViewParams = (routeId: RouteId) => ({ routeId, link: overlayURLFor });

const filtersAndSort = new URLSearchParams([
	['status', 'status.idea'],
	['sort', 'modified']
]);

function navigationOf(
	container: Container<AnyPayload>,
	routeId: RouteId,
	viewParams = pageViewParams(routeId),
	pageData = data
) {
	return createWorkspaceNavigation({
		ability: createMongoAbility(),
		container,
		data: pageData,
		routeId,
		viewParams
	});
}

describe('for an organization', () => {
	test('finds the workspace shown by the route ID of the page', () => {
		const navigation = navigationOf(organization, '/[guid=uuid]/measures/table');
		expect(navigation.belongToOrganizationContext).toBe(true);
		expect(navigation.routeId).toBe('/[guid=uuid]/measures/table');
		expect(navigation.current?.key).toBe('measures');
	});

	test('finds no workspace on the landing page', () => {
		expect(navigationOf(organization, '/[guid=uuid]').current).toBeNull();
	});

	test('links workspaces by the slug of the organization', () => {
		const navigation = navigationOf(organization, '/[guid=uuid]');
		expect(navigation.href('/[guid=uuid]/goals/level')).toBe('/springfield/goals/level');
	});

	test('offers a single workspace on the landing page, which is none of them', () => {
		const choosing = {
			...organization,
			payload: { ...organization.payload, visibleWorkspaces: ['goals'] }
		};
		const navigationTo = (routeId: RouteId) =>
			navigationOf(choosing, routeId, pageViewParams(routeId), {
				...data,
				currentOrganization: choosing
			});

		expect(navigationTo('/[guid=uuid]').workspaces.map(({ key }) => key)).toEqual(['goals']);
		expect(navigationTo('/[guid=uuid]').hasOtherWorkspaces).toBe(true);
		expect(navigationTo('/[guid=uuid]/goals/level').hasOtherWorkspaces).toBe(false);
	});

	test('links to the workspaces of the organization from within the overlay as well', () => {
		const navigation = navigationOf(
			organization,
			'/[guid=uuid]/strategies/catalog',
			overlayViewParams('/[guid=uuid]/[contentGuid=uuid]')
		);
		expect(navigation.href('/[guid=uuid]/goals/level')).toBe('/springfield/goals/level');
	});

	test('links a view with the given filters and sort order', () => {
		const navigation = navigationOf(organization, '/[guid=uuid]/goals/level');
		expect(navigation.href('/[guid=uuid]/goals/table', filtersAndSort)).toBe(
			'/springfield/goals/table?status=status.idea&sort=modified'
		);
		expect(navigation.href('/[guid=uuid]/goals/table', new URLSearchParams())).toBe(
			'/springfield/goals/table'
		);
	});
});

describe('for a program', () => {
	test('finds no workspace on its page', () => {
		const navigation = navigationOf(program, '/[guid=uuid]/[contentGuid=uuid]');
		expect(navigation.belongToOrganizationContext).toBe(false);
		expect(navigation.routeId).toBe('/[guid=uuid]/[contentGuid=uuid]');
		expect(navigation.current).toBeNull();
	});

	test('reads the view shown in the overlay from the view params, not the page', () => {
		const navigation = navigationOf(
			program,
			'/[guid=uuid]/dots',
			overlayViewParams('/[guid=uuid]/[contentGuid=uuid]/measures/status')
		);
		expect(navigation.routeId).toBe('/[guid=uuid]/[contentGuid=uuid]/measures/status');
		expect(navigation.current?.key).toBe('measures');
		expect(navigation.href('/[guid=uuid]/[contentGuid=uuid]/all/table')).toBe(
			`#/${organizationGuid}/${programGuid}/all/table`
		);
	});

	test('offers no workspace on its page if it chose none', () => {
		const routeId = '/[guid=uuid]/[contentGuid=uuid]';
		expect(navigationOf(program, routeId).hasOtherWorkspaces).toBe(true);
		expect(
			navigationOf(
				{
					...program,
					payload: { ...program.payload, visibleWorkspaces: [] }
				} as Container<AnyPayload>,
				routeId
			).hasOtherWorkspaces
		).toBe(false);
	});

	test('links its workspaces below its page', () => {
		expect(
			navigationOf(program, '/[guid=uuid]/[contentGuid=uuid]').href(
				'/[guid=uuid]/[contentGuid=uuid]/measures/status'
			)
		).toBe(`/${organizationGuid}/${programGuid}/measures/status`);
	});

	test('links a view with the given filters and sort order, on its page and in the overlay', () => {
		const pathname = `/${organizationGuid}/${programGuid}`;
		const level = '/[guid=uuid]/[contentGuid=uuid]/all/level';
		const table = '/[guid=uuid]/[contentGuid=uuid]/all/table';
		expect(navigationOf(program, level).href(table, filtersAndSort)).toBe(
			`${pathname}/all/table?status=status.idea&sort=modified`
		);
		expect(
			navigationOf(program, '/[guid=uuid]/dots', overlayViewParams(level)).href(
				table,
				filtersAndSort
			)
		).toBe(`#${pathname}/all/table?status=status.idea&sort=modified`);
	});
});
