import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import fetchScopedTemplates from '$lib/client/fetchScopedTemplates';
import { anyContainer } from '$lib/models';

const organization = '00000000-0000-4000-8000-000000000001';
const programA = '00000000-0000-4000-8000-00000000000a';
const programB = '00000000-0000-4000-8000-00000000000b';

const fetchMock = vi.fn();

function template(guid: string, type: string) {
	return anyContainer.parse({
		guid,
		managed_by: organization,
		organization,
		organizational_unit: null,
		realm: 'realm',
		relation: [],
		revision: 1,
		valid_currently: true,
		valid_from: new Date(),
		payload: { template: true, title: guid, type }
	});
}

function respondWith(containers: ReturnType<typeof template>[]) {
	return new Response(
		JSON.stringify({
			containers,
			facets: {},
			page: {
				hasMore: false,
				limit: 10000,
				nextOffset: null,
				offset: 0,
				total: containers.length
			}
		}),
		{ headers: { 'Content-Type': 'application/json' } }
	);
}

const templateGuids = [
	'00000000-0000-4000-8000-000000000101',
	'00000000-0000-4000-8000-000000000102',
	'00000000-0000-4000-8000-000000000103'
];

beforeEach(() => {
	fetchMock.mockReset();
	fetchMock.mockImplementation(async () =>
		respondWith([
			template(templateGuids[0], 'goal'),
			template(templateGuids[1], 'measure'),
			template(templateGuids[2], 'goal')
		])
	);
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	vi.unstubAllGlobals();
});

test('asks for all template roots of a scope regardless of their type', async () => {
	const templates = await fetchScopedTemplates({ availableIn: programA, organization });

	expect(templates.map(({ guid }) => guid)).toEqual(templateGuids);
	expect(fetchMock).toHaveBeenCalledTimes(1);
	const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost');
	expect(url.pathname).toBe('/container/v2');
	expect(url.searchParams.get('availableIn')).toBe(programA);
	expect(url.searchParams.get('includedIn')).toBe(programA);
	expect(url.searchParams.get('organization')).toBe(organization);
	expect(url.searchParams.get('template')).toBe('true');
	expect(url.searchParams.get('templateRoot')).toBe('true');
	expect(url.searchParams.get('facets')).toBe('false');
	expect(url.searchParams.get('limit')).toBe('10000');
	expect(url.searchParams.has('payloadType')).toBe(false);
	expect(url.searchParams.has('type')).toBe(false);
});

test('shares one request among the callers in a scope', async () => {
	const results = await Promise.all([
		fetchScopedTemplates({ availableIn: programA, organization }),
		fetchScopedTemplates({ availableIn: programA, organization }),
		fetchScopedTemplates({ availableIn: programA, organization })
	]);

	expect(fetchMock).toHaveBeenCalledTimes(1);
	for (const templates of results) {
		expect(templates.map(({ guid }) => guid)).toEqual(templateGuids);
	}
});

test('sends one request per scope', async () => {
	await Promise.all([
		fetchScopedTemplates({ availableIn: programA, organization }),
		fetchScopedTemplates({ availableIn: programB, organization }),
		fetchScopedTemplates({ availableIn: programB, organization })
	]);

	expect(fetchMock).toHaveBeenCalledTimes(2);
	const scopes = fetchMock.mock.calls.map(([url]) =>
		new URL(String(url), 'http://localhost').searchParams.get('availableIn')
	);
	expect(scopes.toSorted()).toEqual([programA, programB]);
});

test('aborting one caller leaves the shared request to the others', async () => {
	const controller = new AbortController();

	const aborted = fetchScopedTemplates(
		{ availableIn: programA, organization },
		{ signal: controller.signal }
	);
	const other = fetchScopedTemplates({ availableIn: programA, organization });
	controller.abort();

	await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
	expect((await other).map(({ guid }) => guid)).toEqual(templateGuids);
	expect(fetchMock).toHaveBeenCalledTimes(1);
	expect(fetchMock.mock.calls[0][1]?.signal).toBeUndefined();
});
