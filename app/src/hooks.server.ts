import Keycloak from '@auth/core/providers/keycloak';
import { SvelteKitAuth } from '@auth/sveltekit';
import type { RouteId } from '$app/types';
import { type Handle, redirect, type RequestEvent } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { Roarr as log } from 'roarr';
import { isErrorLike, serializeError } from 'serialize-error';
import { _, locale, unwrapFunctionStore } from 'svelte-i18n';
import { env as privateEnv } from '$env/dynamic/private';
import { env } from '$env/dynamic/public';
import { createFeatureDecisions } from '$lib/features';
import { emptyGrantRecords, grantRecordsFromGrants } from '$lib/models';
import {
	createOrUpdateUser,
	getAllGrantsOfUser,
	getAllGrantsOfUserFromMemberRoles,
	getPool,
	getUser
} from '$lib/server/db';
import { ensureDefaultCategoryTerms } from '$lib/server/defaultCategories';
import { addUserFeatures, getFeatures, withFeatures } from '$lib/server/features';
import { withLogger } from '$lib/server/logger';
import { withRequestUser } from '$lib/server/requestUser';

const baseURL = new URL(env.PUBLIC_BASE_URL ?? 'http://localhost:5173');
const useSecureCookies = baseURL.protocol === 'https:';

export const withAuthentication: Handle = ({ event, resolve }) => {
	const { handle } = SvelteKitAuth({
		callbacks: {
			async jwt({ token, account }) {
				if (account?.access_token) {
					// decode without validating
					const {
						family_name,
						given_name,
						realm_access,
						sub
					}: {
						family_name: string;
						given_name: string;
						realm_access: { roles: string[] };
						sub: string;
					} = JSON.parse(Buffer.from(account.access_token.split('.')[1], 'base64').toString());
					token.roles = realm_access.roles;
					token.sub = sub;
					const pool = await getPool();
					await pool.connect(
						createOrUpdateUser(
							{
								family_name: family_name,
								given_name: given_name,
								guid: sub,
								realm: env.PUBLIC_KC_REALM ?? '',
								settings: {}
							},
							true
						)
					);
				}
				return token;
			},
			async session({ session, token }) {
				session.user.familyName = '';
				session.user.givenName = '';
				session.user.grants = emptyGrantRecords();
				session.user.guid = token.sub as string;
				session.user.roles = token.roles as string[];
				session.user.settings = {};
				// If this callback throws, Auth.js treats the session as broken and
				// deletes the session cookie, logging the user out for good.
				try {
					const pool = await getPool();
					// The permission matrix flag is governed at the deployment level;
					// withFeatures has run at this point and carries only those flags.
					// While the matrix is off, the session falls back to the grants the
					// member roles stand for and stored grants lie dormant.
					const matrixEnabled = createFeatureDecisions(getFeatures()).usePermissionMatrix();
					const [user, grants] = await Promise.all([
						pool.connect(getUser(token.sub as string)),
						pool.connect(
							matrixEnabled
								? getAllGrantsOfUser(token.sub as string)
								: getAllGrantsOfUserFromMemberRoles(token.sub as string)
						)
					]);
					session.user.familyName = user.family_name;
					session.user.givenName = user.given_name;
					session.user.grants = grantRecordsFromGrants(grants);
					session.user.settings = user.settings;
				} catch (error) {
					log.error(isErrorLike(error) ? serializeError(error) : {}, String(error));
				}
				return session;
			}
		},
		cookies: {
			sessionToken: {
				name: `${useSecureCookies ? '__Secure-' : ''}next-auth.session-token`,
				options: {
					domain: event.url.hostname.endsWith(baseURL.hostname)
						? `.${baseURL.hostname}`
						: event.url.hostname,
					httpOnly: true,
					path: '/',
					sameSite: 'lax',
					secure: useSecureCookies
				}
			}
		},
		providers: [
			Keycloak({
				clientId: env.PUBLIC_KC_CLIENT_ID,
				clientSecret: privateEnv.KC_CLIENT_SECRET,
				issuer: `${env.PUBLIC_KC_URL}/realms/${env.PUBLIC_KC_REALM}`,
				profile(profile) {
					return {
						email: profile.email,
						familyName: profile.family_name,
						givenName: profile.given_name,
						id: profile.sub
					};
				}
			})
		],
		secret: privateEnv.AUTH_SECRET,
		trustHost: true
	});
	return handle({ event, resolve });
};

const handleRequest = sequence(
	withLogger,
	// ahead of authentication so that the session callback sees the
	// deployment-governed flags via getFeatures()
	withFeatures,
	withAuthentication,
	async ({ event, resolve }) => {
		const lang = event.request.headers.get('accept-language')?.split(',')[0];
		locale.set(lang ?? 'de');

		const pool = await getPool();
		event.locals.pool = pool;
		await ensureDefaultCategoryTerms(pool);

		event.locals.session = await event.locals.auth();
		if (event.locals.session) {
			event.locals.user = {
				...event.locals.session.user,
				isAuthenticated: true
			};
		} else {
			event.locals.user = {
				familyName: '',
				givenName: '',
				grants: emptyGrantRecords(),
				guid: '',
				isAuthenticated: false,
				roles: [],
				settings: {}
			};
		}

		await addUserFeatures(event);

		if (
			event.locals.user.isAuthenticated &&
			event.url.searchParams.has('redirectToProfileIfLoggedIn')
		) {
			redirect(302, '/me');
		}

		return resolve(event);
	},
	withRequestUser
);

// The pictures of the image library and the directory of a package are the same for everyone, and
// their routes read neither the session nor the database: their requests skip both, as reading the session alone would cost
// queries for every picture of a page. Only the routes named here skip them; every other route stays
// behind authentication.
const publicImageLibraryRoutes = new Set<RouteId | null>([
	'/image-library/[version]',
	'/image-library/[version]/[imageSet]/[motif]/[format].svg'
]);

export const isPublicImageLibraryRequest = ({ request, route }: RequestEvent) =>
	(request.method === 'GET' || request.method === 'HEAD') && publicImageLibraryRoutes.has(route.id);

export const handle: Handle = (input) =>
	isPublicImageLibraryRequest(input.event) ? withLogger(input) : handleRequest(input);

export const handleError = async ({ error }) => {
	log.error(isErrorLike(error) ? serializeError(error) : {}, String(error));
	return {
		message: unwrapFunctionStore(_)('error.unexpected')
	};
};
