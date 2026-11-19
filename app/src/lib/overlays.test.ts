import type { Page } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import {
	overlayAddressOf,
	overlayURL,
	teamOverlayURL,
	translateLegacyFragment
} from '$lib/overlays';

const organization = '11111111-1111-4111-8111-111111111111';
const organizationalUnit = '22222222-2222-4222-8222-222222222222';
const guid = '33333333-3333-4333-8333-333333333333';

const data = { currentOrganization: { guid: organization } } as Page['data'];

describe('overlayAddressOf', () => {
	it('reads the path of the page of an overlay', () => {
		const address = overlayAddressOf(`/${organization}/${guid}/tasks/status?sort=modified`);
		expect(address?.route).toBe('/[guid=uuid]/[contentGuid=uuid]/tasks/status');
		expect(address?.guid).toBe(guid);
		expect(address?.path).toBe(`/${organization}/${guid}/tasks/status`);
		expect(address?.params.toString()).toBe('sort=modified');
	});

	it('reads the path of a container', () => {
		const address = overlayAddressOf(`/${organization}/${guid}`);
		expect(address?.route).toBe('/[guid=uuid]/[contentGuid=uuid]');
		expect(address?.guid).toBe(guid);
		expect(address?.params.size).toBe(0);
	});

	it('reads the path of the team page', () => {
		const address = overlayAddressOf(`/${organizationalUnit}/team`);
		expect(address?.route).toBe('/[guid=uuid]/team');
		expect(address?.guid).toBe(organizationalUnit);
	});

	it('reads the path of the relations, which have no page', () => {
		expect(overlayAddressOf(`/${organization}/${guid}/relations`)?.route).toBe(
			'/[guid=uuid]/[contentGuid=uuid]/relations'
		);
	});

	it('ignores fragments that point to no overlay', () => {
		expect(overlayAddressOf('')).toBeUndefined();
		expect(overlayAddressOf(`view=${guid}`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/${guid}/unknown`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/${guid}/embed`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/${guid}/measures/monitoring`)).toBeUndefined();
		expect(overlayAddressOf(`/${organization}/tasks`)).toBeUndefined();
		expect(overlayAddressOf('/me')).toBeUndefined();
	});
});

describe('overlayURL', () => {
	it('names the page of the container in the fragment', () => {
		expect(overlayURL(data, guid)).toBe(`#/${organization}/${guid}`);
		expect(overlayURL(data, guid, '/tasks/status')).toBe(`#/${organization}/${guid}/tasks/status`);
	});

	it('uses the guid of the current organizational unit', () => {
		expect(
			overlayURL(
				{ ...data, currentOrganizationalUnit: { guid: organizationalUnit } } as Page['data'],
				guid
			)
		).toBe(`#/${organizationalUnit}/${guid}`);
	});

	it('adds parameters as query of the page', () => {
		expect(overlayURL(data, guid, '', [['program', organization]])).toBe(
			`#/${organization}/${guid}?program=${organization}`
		);
	});

	it('writes fragments that overlayAddressOf reads', () => {
		expect(overlayAddressOf(overlayURL(data, guid, '/relations').substring(1))?.guid).toBe(guid);
		expect(overlayAddressOf(teamOverlayURL(organizationalUnit).substring(1))?.guid).toBe(
			organizationalUnit
		);
	});
});

describe('teamOverlayURL', () => {
	it('addresses the team page by the organizational unit itself', () => {
		expect(teamOverlayURL(organizationalUnit)).toBe(`#/${organizationalUnit}/team`);
	});
});

describe('translateLegacyFragment', () => {
	it('translates a key into the path of the page', () => {
		expect(translateLegacyFragment(`view=${guid}`, data)).toBe(`/${organization}/${guid}`);
		expect(translateLegacyFragment(`chapters=${guid}`, data)).toBe(
			`/${organization}/${guid}/all/level`
		);
		expect(translateLegacyFragment(`measures=${guid}`, data)).toBe(
			`/${organization}/${guid}/measures/status`
		);
		expect(translateLegacyFragment(`team=${guid}`, data)).toBe(`/${guid}/team`);
		expect(translateLegacyFragment(`relations=${guid}`, data)).toBe(
			`/${organization}/${guid}/relations`
		);
	});

	it('translates both keys of the IOOI board to its page', () => {
		expect(translateLegacyFragment(`goal-iooi=${guid}`, data)).toBe(
			`/${organization}/${guid}/iooi/board`
		);
		expect(translateLegacyFragment(`measure-iooi=${guid}`, data)).toBe(
			`/${organization}/${guid}/iooi/board`
		);
	});

	it('keeps the other parameters as query', () => {
		expect(translateLegacyFragment(`terms=lorem&tasks=${guid}&sort=modified`, data)).toBe(
			`/${organization}/${guid}/tasks/status?terms=lorem&sort=modified`
		);
	});

	it('lets the first key win if there are several', () => {
		expect(translateLegacyFragment(`tasks=${organization}&view=${guid}`, data)).toBe(
			`/${organization}/${guid}`
		);
	});

	it('translates the key of the monitoring to the page that programs and measures share', () => {
		expect(translateLegacyFragment(`measure-monitoring=${guid}`, data)).toBe(
			`/${organization}/${guid}/all/monitoring`
		);
	});

	it('leaves other fragments alone', () => {
		expect(translateLegacyFragment('', data)).toBeUndefined();
		expect(translateLegacyFragment('create=goal', data)).toBeUndefined();
		expect(translateLegacyFragment(`program=${guid}`, data)).toBeUndefined();
		expect(translateLegacyFragment(`/${organization}/${guid}`, data)).toBeUndefined();
	});

	it('ignores keys whose value is no guid', () => {
		expect(translateLegacyFragment('view=', data)).toBeUndefined();
		expect(translateLegacyFragment('view=/x', data)).toBeUndefined();
		expect(translateLegacyFragment('view=foo', data)).toBeUndefined();
		expect(translateLegacyFragment('team=', data)).toBeUndefined();
	});
});
