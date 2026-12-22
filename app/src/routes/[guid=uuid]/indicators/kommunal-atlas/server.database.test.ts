import { expect, vi } from 'vitest';
import { locale } from 'svelte-i18n';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { containerFixtureSchema, type Fixtures, test } from '$lib/fixtures';
import defineAbilityFor from '$lib/authorization';
import { externalReference } from '$lib/kommunalAtlas';
import {
	anyContainer,
	grantRecordsFromGrants,
	indicatorCategories,
	isIndicatorContainer,
	memberRoles,
	payloadTypes,
	userRelationsForMemberRole
} from '$lib/models';
import {
	createContainer,
	createOrUpdateUser,
	getAllGrantsOfUserFromMemberRoles,
	getManyContainers,
	updateContainer
} from '$lib/server/db';
import { runAsRequestUser } from '$lib/server/requestUser';

const createGroup = vi.hoisted(() => vi.fn());
const fetchCatalog = vi.hoisted(() => vi.fn());
const fetchStatistics = vi.hoisted(() => vi.fn());

locale.set('en');

// Keycloak and the Kommunal-Atlas are the only services these tests replace
vi.mock('$lib/server/keycloak', async (importOriginal) => ({
	...(await importOriginal()),
	createGroup,
	updateAccessSettings: vi.fn()
}));

vi.mock('$lib/server/kommunalAtlas', () => ({ fetchCatalog, fetchStatistics }));

import { POST } from './+server';

// An organization with an administrator. Container fixtures cannot create
// organizations, whose creation provisions a Keycloak group, so the
// organization takes the path of the app.
async function organizationWithAdministrator(
	connection: Fixtures['connection'],
	organization: string
) {
	const administrator = uuid();
	await createOrUpdateUser({
		family_name: '',
		given_name: '',
		guid: administrator,
		realm: 'test',
		settings: {}
	})(connection);
	createGroup.mockResolvedValue(organization);
	await createContainer(
		containerFixtureSchema({ organization }).parse({
			payload: {
				name: 'Stadt der Schulungen',
				officialRegionalCode: '123450000000',
				type: payloadTypes.enum.organization
			},
			user: userRelationsForMemberRole(memberRoles.enum.administrator, administrator)
		})
	)(connection);
	return administrator;
}

// A person as the session would sign them in
async function signedIn(connection: Fixtures['connection'], subject: string) {
	return {
		familyName: '',
		givenName: '',
		grants: grantRecordsFromGrants(await getAllGrantsOfUserFromMemberRoles(subject)(connection)),
		guid: subject,
		isAuthenticated: true,
		roles: [],
		settings: {}
	};
}

// An import into the given organization. Its database reads compute the
// grants of the person who asks for it.
async function importAs(
	connection: Fixtures['connection'],
	subject: string,
	organization: string,
	keys: string[]
) {
	const event = {
		locals: {
			features: ['kommunal_atlas'],
			pool: {
				connect: <T>(query: (c: typeof connection) => Promise<T>) => query(connection),
				transaction: <T>(query: (c: typeof connection) => Promise<T>) =>
					connection.transaction(query)
			},
			user: await signedIn(connection, subject)
		},
		params: { guid: organization },
		request: new Request(`http://localhost/${organization}/indicators/kommunal-atlas`, {
			body: new URLSearchParams(keys.map((key) => ['indicator', key])),
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			method: 'POST'
		})
	} as never;
	return runAsRequestUser(subject, () => POST(event));
}

const catalog = {
	catalog: [
		{
			category: ['Bevölkerung'],
			isSet: false,
			key: 'am_bev_g',
			name: 'Bevölkerung',
			parent: null,
			unit: { name: 'absolut', symbol: null },
			years: [2024]
		}
	],
	communeKey: '12345'
};

test('an import answers with the containers it stored, which carry the grants of the user', async ({
	connection,
	organization
}) => {
	const administrator = await organizationWithAdministrator(connection, organization);
	fetchCatalog.mockResolvedValue(catalog);
	fetchStatistics.mockResolvedValue(new Map());

	const response = await importAs(connection, administrator, organization, ['am_bev_g']);

	expect(response.status).toBe(201);
	const [indicator, actualData] = z.array(anyContainer).parse(await response.json());
	expect(indicator.payload).toMatchObject({
		externalReference: externalReference('12345', 'am_bev_g'),
		type: payloadTypes.enum.indicator
	});
	expect(actualData.payload).toMatchObject({
		indicator: indicator.guid,
		type: payloadTypes.enum.actual_data
	});
	expect(
		(
			await getManyContainers(
				[organization],
				{ type: [payloadTypes.enum.actual_data, payloadTypes.enum.indicator] },
				''
			)(connection)
		)
			.map(({ guid }) => guid)
			.toSorted()
	).toEqual([indicator.guid, actualData.guid].toSorted());

	const ability = defineAbilityFor(await signedIn(connection, administrator));
	expect(ability.can('update', indicator)).toBe(true);
	expect(ability.can('update', actualData)).toBe(true);
});

test('a second import finds an indicator that was moved to another category', async ({
	connection,
	organization
}) => {
	const administrator = await organizationWithAdministrator(connection, organization);
	fetchCatalog.mockResolvedValue(catalog);
	fetchStatistics.mockResolvedValue(new Map());
	const imported = async () =>
		(
			await getManyContainers(
				[organization],
				{ type: [payloadTypes.enum.indicator] },
				''
			)(connection)
		)
			.filter(isIndicatorContainer)
			.filter(
				({ payload }) => payload.externalReference === externalReference('12345', 'am_bev_g')
			);

	await importAs(connection, administrator, organization, ['am_bev_g']);

	const [indicator] = await imported();
	expect(indicator.payload.indicatorCategory).toEqual([
		indicatorCategories.enum['indicator_category.kommunal_atlas']
	]);

	await updateContainer({
		...indicator,
		payload: {
			...indicator.payload,
			indicatorCategory: [indicatorCategories.enum['indicator_category.custom']]
		}
	})(connection);
	await importAs(connection, administrator, organization, ['am_bev_g']);

	expect((await imported()).map(({ guid }) => guid)).toEqual([indicator.guid]);
});
