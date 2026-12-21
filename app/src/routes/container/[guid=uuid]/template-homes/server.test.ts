import { NotFoundError } from 'slonik';
import { locale } from 'svelte-i18n';
import { beforeEach, expect, test, vi } from 'vitest';

const getContainerByGuid = vi.hoisted(() => vi.fn());
const getTemplateHomeGuids = vi.hoisted(() => vi.fn());

vi.mock('$lib/server/db', () => ({ getContainerByGuid, getTemplateHomeGuids }));

import { GET } from './+server';
import { emptyGrantRecords } from '$lib/models';

locale.set('en');

const guid = '00000000-0000-4000-8000-000000000001';
const organization = '00000000-0000-4000-8000-000000000002';
const program = '00000000-0000-4000-8000-000000000003';

const anonymous = {
	familyName: '',
	givenName: '',
	grants: emptyGrantRecords(),
	guid: '',
	isAuthenticated: false,
	roles: [],
	settings: {}
};

function template(visibility: string) {
	return {
		guid,
		managed_by: [organization],
		organization,
		organizational_unit: null,
		payload: { template: true, title: 'Template', type: 'goal', visibility },
		relation: [],
		user: []
	};
}

function get(features: string[] = ['Templating']) {
	return GET({
		locals: { features, pool: { connect: (query: () => unknown) => query() }, user: anonymous },
		params: { guid }
	} as never);
}

beforeEach(() => {
	getContainerByGuid.mockReset();
	getTemplateHomeGuids.mockReset();
	getTemplateHomeGuids.mockReturnValue(() => Promise.resolve([program]));
});

test('the homes of a readable template are returned', async () => {
	getContainerByGuid.mockReturnValue(() => Promise.resolve(template('public')));

	const response = await get();

	expect(await response.json()).toEqual([program]);
	expect(getTemplateHomeGuids).toHaveBeenCalledWith(guid);
});

test('without template workspaces a template has no homes', async () => {
	getContainerByGuid.mockReturnValue(() => Promise.resolve(template('public')));

	const response = await get([]);

	expect(await response.json()).toEqual([]);
	expect(getTemplateHomeGuids).not.toHaveBeenCalled();
});

test('a template that may not be read is not found', async () => {
	getContainerByGuid.mockReturnValue(() => Promise.resolve(template('members')));

	await expect(get()).rejects.toMatchObject({ status: 404 });
	expect(getTemplateHomeGuids).not.toHaveBeenCalled();
});

test('a missing template is not found', async () => {
	getContainerByGuid.mockReturnValue(() =>
		Promise.reject(new NotFoundError('Container not found', { sql: '', values: [] }))
	);

	await expect(get()).rejects.toMatchObject({ status: 404 });
});
