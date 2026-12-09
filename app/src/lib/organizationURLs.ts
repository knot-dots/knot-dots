import type { Page } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { RouteId } from '$app/types';
import { env } from '$env/dynamic/public';
import type { Container, OrganizationPayload } from '$lib/models';

/**
 * Returns the URL of the page at the given pathname, which belongs to the
 * organization with the given guid. The pathname names organizations and
 * organizational units by guid, as resolve() returns it.
 *
 * - The default organization is served on the hostname of the base URL.
 * - An organization with custom domain is served on the custom domain.
 * - Other organizations are served on a subdomain of the base URL named after
 *   their slug, or their guid if they have no slug or are unknown.
 * - The guid of the organization or organizational unit in the pathname is
 *   replaced with its slug, if it has one and belongs to the organization.
 *   The given data holds those whose slugs the host of the organization
 *   resolves, see /rewrite-map.
 *
 * Without subdomains, all organizations share the hostname of the base URL,
 * which only resolves the slugs of the default organization, so the guids
 * stay.
 */
export function organizationURLFor(
	pathname: string,
	organizationGuid: string,
	{ organizations, organizationalUnits }: Page['data'],
	searchParams?: URLSearchParams
) {
	const baseURL = new URL(env.PUBLIC_BASE_URL);
	const url = new URL(pathname || '/', baseURL);
	url.search = searchParams?.toString() ?? '';

	if (env.PUBLIC_DONT_USE_SUBDOMAINS) {
		return url;
	}

	const organization = organizations.find(({ guid }) => guid === organizationGuid);
	url.hostname = organization
		? hostnamesOf(organization, baseURL)[0]
		: `${organizationGuid}.${baseURL.hostname}`;

	const [, contextGuid] = url.pathname.split('/');
	const organizationContext = [...organizations, ...organizationalUnits].find(
		({ guid, organization }) => guid === contextGuid && organization === organizationGuid
	);

	if (organizationContext?.payload.slug) {
		url.pathname = url.pathname.replace(`/${contextGuid}`, `/${organizationContext.payload.slug}`);
	}

	return url;
}

/**
 * Returns the href that links the page at the given pathname, see
 * organizationURLFor. A page of the current organization is linked by its
 * pathname, which keeps the hostname the user came by; goto() only follows
 * links on that hostname.
 */
export function organizationHrefFor(
	pathname: string,
	organizationGuid: string,
	data: Page['data'],
	searchParams?: URLSearchParams
) {
	const url = organizationURLFor(pathname, organizationGuid, data, searchParams);

	return organizationGuid === data.currentOrganization.guid
		? `${url.pathname}${url.search}`
		: url.toString();
}

/**
 * The route IDs of the pages of an organization context: the organization or
 * organizational unit that the parameter guid of the route names.
 */
export type OrganizationContextRouteId = Exclude<
	Extract<RouteId, '/[guid=uuid]' | `/[guid=uuid]/${string}`>,
	`/[guid=uuid]/[contentGuid=uuid]${string}`
>;

export function isOrganizationContextRouteId(
	routeId: RouteId | null
): routeId is OrganizationContextRouteId {
	return (
		(routeId === '/[guid=uuid]' || !!routeId?.startsWith('/[guid=uuid]/')) &&
		!routeId.startsWith('/[guid=uuid]/[contentGuid=uuid]')
	);
}

/**
 * Returns the pathname of the page with the given route ID of an organization
 * context. It calls resolve(), whose types do not accept a value that may be
 * any of these route IDs: TypeScript matches a union of at most 25 route IDs
 * against the parameters of resolve(). All of them take the parameter guid
 * alone, so the route ID is passed off as one of them.
 */
export function resolveOrganizationContextRoute(
	routeId: OrganizationContextRouteId,
	params: { guid: string }
) {
	return resolve(routeId as '/[guid=uuid]', params);
}

/**
 * Returns the pathname of the given page with the guid of its organization or
 * organizational unit in place of a slug, as resolve() returns it.
 */
export function resolvedPathnameOf({ params, route, url }: Pick<Page, 'params' | 'route' | 'url'>) {
	return route.id?.startsWith('/[guid=uuid]') && params.guid
		? url.pathname.replace(/^\/[^/]+/, `/${params.guid}`)
		: url.pathname;
}

/**
 * Returns the hostnames the given organization is served on, the canonical
 * one first: the hostname of the base URL for the default organization, its
 * custom domain, and the subdomains of the base URL named after its slug and
 * its guid.
 */
export function hostnamesOf(organization: Container<OrganizationPayload>, baseURL: URL) {
	const { customDomain, default: isDefault, slug } = organization.payload;

	return [
		...(isDefault ? [baseURL.hostname] : []),
		...(customDomain ? [customDomain] : []),
		...(slug ? [`${slug}.${baseURL.hostname}`] : []),
		`${organization.guid}.${baseURL.hostname}`
	];
}
