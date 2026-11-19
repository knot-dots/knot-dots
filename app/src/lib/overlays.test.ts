import type { Page } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { overlayKey } from '$lib/models';
import { overlayKeyOf, overlayPagePath, overlays } from '$lib/overlays';

const organization = '11111111-1111-4111-8111-111111111111';
const organizationalUnit = '22222222-2222-4222-8222-222222222222';
const guid = '33333333-3333-4333-8333-333333333333';

const data = { currentOrganization: { guid: organization } } as Page['data'];

describe('overlays', () => {
	it('defines every overlay key', () => {
		expect(Object.keys(overlays).toSorted()).toEqual(overlayKey.options.toSorted());
	});

	it('loads data either from a page or by itself', () => {
		for (const key of overlayKey.options) {
			const { load, route } = overlays[key];
			expect(route !== undefined || load !== undefined, key).toBe(true);
		}
	});
});

describe('overlayKeyOf', () => {
	it('finds the overlay addressed by the parameters', () => {
		expect(overlayKeyOf(new URLSearchParams([['tasks', guid]]))).toBe('tasks');
	});

	it('ignores parameters that address no overlay', () => {
		expect(overlayKeyOf(new URLSearchParams([['program', guid]]))).toBeUndefined();
		expect(overlayKeyOf(new URLSearchParams([['create', 'task']]))).toBeUndefined();
	});

	it('prefers the content of a container over its workspaces', () => {
		expect(
			overlayKeyOf(
				new URLSearchParams([
					['tasks', guid],
					['view', guid]
				])
			)
		).toBe('view');
	});
});

describe('overlayPagePath', () => {
	it('addresses the content within the current organization', () => {
		expect(overlayPagePath('tasks', guid, data)).toBe(`/${organization}/${guid}/tasks/status`);
	});

	it('addresses the content within the current organizational unit', () => {
		expect(
			overlayPagePath('view', guid, {
				...data,
				currentOrganizationalUnit: { guid: organizationalUnit }
			} as Page['data'])
		).toBe(`/${organizationalUnit}/${guid}`);
	});

	it('addresses the team page by the organizational unit itself', () => {
		expect(overlayPagePath('team', guid, data)).toBe(`/${guid}/team`);
	});

	it('is undefined for overlays without a page', () => {
		expect(overlayPagePath('relations', guid, data)).toBeUndefined();
	});
});
