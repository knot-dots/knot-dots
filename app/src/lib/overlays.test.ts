import type { Page } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import {
	overlayTargetOf,
	overlayURL,
	teamOverlayURL,
	translateLegacyFragment
} from '$lib/overlays';

const organization = '11111111-1111-4111-8111-111111111111';
const organizationalUnit = '22222222-2222-4222-8222-222222222222';
const guid = '33333333-3333-4333-8333-333333333333';

const data = { currentOrganization: { guid: organization } } as Page['data'];

// The URL of a page of the app with the given fragment.
function pageURL(fragment: string) {
	return new URL(`http://localhost/${organization}/all/level#${fragment}`);
}

describe('overlayTargetOf', () => {
	it('reads the route and the URL of the page of an overlay', () => {
		const target = overlayTargetOf(pageURL(`/${organization}/${guid}/tasks/status?sort=modified`));
		expect(target?.route.id).toBe('/[guid=uuid]/[contentGuid=uuid]/tasks/status');
		expect(target?.guid).toBe(guid);
		expect(target?.url.pathname).toBe(`/${organization}/${guid}/tasks/status`);
		expect(target?.url.searchParams.toString()).toBe('sort=modified');
	});

	it('reads the path of a container', () => {
		const target = overlayTargetOf(pageURL(`/${organization}/${guid}`));
		expect(target?.route.id).toBe('/[guid=uuid]/[contentGuid=uuid]');
		expect(target?.guid).toBe(guid);
		expect(target?.url.searchParams.size).toBe(0);
	});

	it('reads the path of the team page', () => {
		const target = overlayTargetOf(pageURL(`/${organizationalUnit}/team`));
		expect(target?.route.id).toBe('/[guid=uuid]/team');
		expect(target?.guid).toBe(organizationalUnit);
	});

	it('reads the path of the relations, which have no page', () => {
		expect(overlayTargetOf(pageURL(`/${organization}/${guid}/relations`))?.route.id).toBe(
			'/[guid=uuid]/[contentGuid=uuid]/relations'
		);
	});

	it('gives the page shown the origin of the page below the overlay', () => {
		expect(overlayTargetOf(pageURL(`/${organization}/${guid}`))?.url.origin).toBe(
			'http://localhost'
		);
		expect(overlayTargetOf(pageURL(`//example.org/${organization}/${guid}`))).toBeUndefined();
	});

	it('ignores fragments that point to no overlay', () => {
		expect(overlayTargetOf(pageURL(''))).toBeUndefined();
		expect(overlayTargetOf(pageURL(`view=${guid}`))).toBeUndefined();
		expect(overlayTargetOf(pageURL(`/${organization}/${guid}/unknown`))).toBeUndefined();
		expect(overlayTargetOf(pageURL(`/${organization}/${guid}/embed`))).toBeUndefined();
		expect(
			overlayTargetOf(pageURL(`/${organization}/${guid}/measures/monitoring`))
		).toBeUndefined();
		expect(overlayTargetOf(pageURL(`/${organization}/tasks`))).toBeUndefined();
		expect(overlayTargetOf(pageURL('/me'))).toBeUndefined();
	});
});

describe('overlayURL', () => {
	it('names the page of the container in the fragment', () => {
		expect(overlayURL(data, guid)).toBe(`#/${organization}/${guid}`);
		expect(overlayURL(data, guid, '/[guid=uuid]/[contentGuid=uuid]/tasks/status')).toBe(
			`#/${organization}/${guid}/tasks/status`
		);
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
		expect(
			overlayURL(data, guid, '/[guid=uuid]/[contentGuid=uuid]', [['program', organization]])
		).toBe(`#/${organization}/${guid}?program=${organization}`);
	});

	it('writes fragments that overlayTargetOf reads', () => {
		expect(
			overlayTargetOf(
				pageURL(overlayURL(data, guid, '/[guid=uuid]/[contentGuid=uuid]/relations').substring(1))
			)?.guid
		).toBe(guid);
		expect(overlayTargetOf(pageURL(teamOverlayURL(organizationalUnit).substring(1)))?.guid).toBe(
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
