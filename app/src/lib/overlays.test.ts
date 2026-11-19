import type { Page } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { anyContainer, overlayKey, type PayloadType, payloadTypes } from '$lib/models';
import {
	overlayAddressOf,
	overlayKeyForContainer,
	overlayKeyOf,
	overlayPagePath,
	overlayPathFragment,
	overlays,
	overlayURL
} from '$lib/overlays';

const organization = '11111111-1111-4111-8111-111111111111';
const organizationalUnit = '22222222-2222-4222-8222-222222222222';
const guid = '33333333-3333-4333-8333-333333333333';

const data = { currentOrganization: { guid: organization } } as Page['data'];

const testContainer = anyContainer.extend({
	organizational_unit: z.uuid().nullable().default(null),
	realm: z.string().max(1024).default('test'),
	revision: z.number().int().positive().default(1),
	valid_currently: z.boolean().default(true),
	valid_from: z.coerce.date().default(() => new Date())
});

function containerOfType(type: PayloadType) {
	return testContainer.parse({
		guid,
		managed_by: [organization],
		organization,
		payload: { title: 'Lorem ipsum', type }
	});
}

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

describe('overlayAddressOf', () => {
	it('reads the key and the guid of an overlay', () => {
		const address = overlayAddressOf(`tasks=${guid}&sort=modified`);
		expect(address?.key).toBe('tasks');
		expect(address?.guid).toBe(guid);
		expect(address?.path).toBeUndefined();
		expect(address?.params.toString()).toBe(`tasks=${guid}&sort=modified`);
	});

	it('reads the path of the page of an overlay', () => {
		const address = overlayAddressOf(`/${organization}/${guid}/tasks/status?sort=modified`);
		expect(address?.key).toBe('tasks');
		expect(address?.guid).toBe(guid);
		expect(address?.path).toBe(`/${organization}/${guid}/tasks/status`);
		expect(address?.params.toString()).toBe('sort=modified');
	});

	it('reads the path of a container', () => {
		const address = overlayAddressOf(`/${organization}/${guid}`);
		expect(address?.key).toBe('view');
		expect(address?.guid).toBe(guid);
		expect(address?.params.size).toBe(0);
	});

	it('reads the path of the team page', () => {
		const address = overlayAddressOf(`/${organizationalUnit}/team`);
		expect(address?.key).toBe('team');
		expect(address?.guid).toBe(organizationalUnit);
	});

	it('reads the path of the monitoring, which programs and measures share', () => {
		expect(overlayAddressOf(`/${organization}/${guid}/all/monitoring`)?.key).toBe(
			'measure-monitoring'
		);
	});

	it('reads the path of the relations, which have no page', () => {
		expect(overlayAddressOf(`/${organization}/${guid}/relations`)?.key).toBe('relations');
	});

	it('ignores fragments that point to no overlay', () => {
		expect(overlayAddressOf('')).toBeUndefined();
		expect(overlayAddressOf(`program=${guid}`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/${guid}/unknown`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/${guid}/embed`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/tasks`)).toBeUndefined();
		expect(overlayAddressOf('/me')).toBeUndefined();
	});
});

describe('overlayKeyForContainer', () => {
	it('tells the overlays of the IOOI board apart by the container', () => {
		expect(overlayKeyForContainer('goal-iooi', containerOfType(payloadTypes.enum.measure))).toBe(
			'measure-iooi'
		);
		expect(overlayKeyForContainer('goal-iooi', containerOfType(payloadTypes.enum.goal))).toBe(
			'goal-iooi'
		);
	});

	it('keeps the key of overlays with a page of their own', () => {
		expect(overlayKeyForContainer('tasks', containerOfType(payloadTypes.enum.measure))).toBe(
			'tasks'
		);
		expect(overlayKeyForContainer('relations', containerOfType(payloadTypes.enum.goal))).toBe(
			'relations'
		);
	});
});

describe('overlayURL', () => {
	it('names the page of the overlay in the fragment', () => {
		expect(overlayURL(data, 'view', guid)).toBe(`#/${organization}/${guid}`);
		expect(overlayURL(data, 'tasks', guid)).toBe(`#/${organization}/${guid}/tasks/status`);
		expect(overlayURL(data, 'team', guid)).toBe(`#/${guid}/team`);
	});

	it('uses the guid of the current organizational unit', () => {
		expect(
			overlayURL(
				{ ...data, currentOrganizationalUnit: { guid: organizationalUnit } } as Page['data'],
				'view',
				guid
			)
		).toBe(`#/${organizationalUnit}/${guid}`);
	});

	it('adds parameters as query of the page', () => {
		expect(overlayURL(data, 'view', guid, [['program', organization]])).toBe(
			`#/${organization}/${guid}?program=${organization}`
		);
	});

	it('gives the relations a path although they have no page', () => {
		expect(overlayURL(data, 'relations', guid)).toBe(`#/${organization}/${guid}/relations`);
	});

	it('names the monitoring by the page that programs and measures share', () => {
		expect(overlayURL(data, 'measure-monitoring', guid)).toBe(
			`#/${organization}/${guid}/all/monitoring`
		);
	});

	it('writes fragments that overlayAddressOf reads', () => {
		for (const key of overlayKey.options) {
			const address = overlayAddressOf(overlayURL(data, key, guid).substring(1));
			// goals and measures share the page of the IOOI board
			expect(address?.key, key).toBe(key === 'measure-iooi' ? 'goal-iooi' : key);
			expect(address?.guid, key).toBe(guid);
		}
	});
});

describe('overlayPathFragment', () => {
	function translate(fragment: string) {
		const address = overlayAddressOf(fragment);
		return address && overlayPathFragment(address, data);
	}

	it('translates a key into the path of the page', () => {
		expect(translate(`view=${guid}`)).toBe(`/${organization}/${guid}`);
		expect(translate(`measures=${guid}`)).toBe(`/${organization}/${guid}/measures/status`);
		expect(translate(`team=${guid}`)).toBe(`/${guid}/team`);
		expect(translate(`relations=${guid}`)).toBe(`/${organization}/${guid}/relations`);
	});

	it('keeps the other parameters as query', () => {
		expect(translate(`terms=lorem&tasks=${guid}&sort=modified`)).toBe(
			`/${organization}/${guid}/tasks/status?terms=lorem&sort=modified`
		);
	});

	it('translates the key of the monitoring into the page that programs and measures share', () => {
		expect(translate(`measure-monitoring=${guid}`)).toBe(`/${organization}/${guid}/all/monitoring`);
	});
});
