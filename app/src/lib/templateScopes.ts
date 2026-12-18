import {
	type AnyPayload,
	type Container,
	getTemplateProviderGuids,
	getDirectProgramGuids,
	getIncludingScopeGuids,
	type MeasurePayload,
	type OrganizationalUnitPayload,
	type OrganizationPayload,
	type ProgramPayload,
	type SimpleMeasurePayload,
	isTemplateContainer,
	type NewContainer,
	type PayloadType,
	predicates,
	templatablePayloadTypes
} from '$lib/models';
import { isTemplateRoot, objectTypesOf } from '$lib/relations';

const templatableTypes = new Set<string>(templatablePayloadTypes);

/** Whether the container can provide templates, see is-provided-by in $lib/relations. */
export function isTemplateScope(
	container: Container<AnyPayload>
): container is Container<ProgramPayload | MeasurePayload | SimpleMeasurePayload> {
	return objectTypesOf(predicates.enum['is-provided-by']).includes(container.payload.type);
}

/** Whether templates can be included in the container, see is-included-in in $lib/relations. */
export function isTemplateInclusionScope(
	container: Container<AnyPayload>
): container is Container<
	| MeasurePayload
	| OrganizationalUnitPayload
	| OrganizationPayload
	| ProgramPayload
	| SimpleMeasurePayload
> {
	return objectTypesOf(predicates.enum['is-included-in']).includes(container.payload.type);
}

/**
 * Whether the container is a template root that the scope includes from elsewhere: it is offered
 * there, but maintained by its own organization or organizational unit, or by the program or
 * measure that provides it, whose instance the scope is.
 */
export function isIncludedTemplate(container: Container<AnyPayload>, scopeGuid: string) {
	return (
		isTemplateContainer(container) &&
		isTemplateRoot(container) &&
		!getTemplateProviderGuids(container).includes(scopeGuid) &&
		getIncludingScopeGuids(container).includes(scopeGuid)
	);
}

/**
 * Whether the container can be edited in the given context. With template workspaces, a template
 * is used by others too, so it is edited only in the context of one of its homes, which the server
 * attaches as template_homes, see computeTemplateHomes in $lib/server/computeTemplateHomes: a
 * container it lies below, the program or measure that provides its topmost template, or else the
 * organizational unit or organization of that template. A context that is the template itself was
 * handed on by an editable view of it, see outgoingContext. Without its homes, a template is
 * read-only.
 */
export function isEditableIn(container: Container<AnyPayload>, context: string) {
	return (
		!isTemplateContainer(container) ||
		container.guid === context ||
		(container.template_homes ?? []).includes(context)
	);
}

/**
 * The context that links from a view of the container hand on, see isEditableIn: the container
 * itself if it is a program or measure that is editable in the context of the view, so that its
 * parts and the templates it provides are edited from there, or else the context of the view.
 */
export function outgoingContext(container: Container<AnyPayload>, context: string) {
	return isTemplateScope(container) && isEditableIn(container, context) ? container.guid : context;
}

/** The context of a view whose URL names none: the organizational unit or organization shown. */
export function defaultContext(data: {
	currentOrganization: { guid: string };
	currentOrganizationalUnit?: { guid: string } | null;
}) {
	return (data.currentOrganizationalUnit ?? data.currentOrganization).guid;
}

/**
 * The home of a new template root, in whose context it opens: the program or measure that provides
 * it, or else its organizational unit or organization.
 */
export function templateHomeOf(container: Container<AnyPayload>) {
	return (
		getTemplateProviderGuids(container)[0] ??
		container.organizational_unit ??
		container.organization
	);
}

/**
 * The filters of fetchContainers for the templates offered in a scope. With template workspaces,
 * these are the templates the program or measure of availableIn provides, or else those created in
 * the organizational unit, or in the organization outside of its organizational units, and those
 * included in the scope, as its template workspace lists them. Without, those the program or
 * measure provides, or else those that no program or measure provides.
 */
export function offeredTemplateFilters({
	availableIn,
	organization,
	organizationalUnit,
	templateWorkspaces
}: {
	availableIn: string | undefined;
	organization: string;
	organizationalUnit: string | null;
	templateWorkspaces: boolean;
}): { availableIn?: string; includedIn?: string; organizationalUnit?: string[] } {
	if (!templateWorkspaces) {
		return { availableIn };
	}
	return {
		availableIn,
		includedIn: availableIn ?? organizationalUnit ?? organization,
		...(availableIn ? {} : { organizationalUnit: [organizationalUnit ?? ''] })
	};
}

/** Whether the container is a measure, which objects can be part of and templates available in. */
export function isMeasureTemplateScope(
	container: Container<AnyPayload>
): container is Container<MeasurePayload | SimpleMeasurePayload> {
	return objectTypesOf(predicates.enum['is-part-of-measure']).includes(container.payload.type);
}

export function getDirectMeasureGuids(container: NewContainer) {
	return [
		...new Set(
			container.relation.flatMap(({ object, predicate, subject }) =>
				predicate === predicates.enum['is-part-of-measure'] &&
				object !== undefined &&
				(subject === undefined || subject === container.guid)
					? [object]
					: []
			)
		)
	];
}

export function getTemplateScopeGuids(container: NewContainer) {
	return [...new Set([...getDirectProgramGuids(container), ...getDirectMeasureGuids(container)])];
}

export function requiresScopedTemplate(container: NewContainer) {
	// Section-only placement does not require a template, even inside a scoped hierarchy.
	return (
		templatableTypes.has(container.payload.type) && getTemplateScopeGuids(container).length > 0
	);
}

export function isScopedTemplateRoot(
	container: Container<AnyPayload>,
	{
		organizationGuid,
		payloadType,
		scopeGuid
	}: {
		organizationGuid: string;
		payloadType?: PayloadType;
		scopeGuid: string;
	}
) {
	if (payloadType !== undefined && container.payload.type !== payloadType) {
		return false;
	}
	// An included template may come from another organization.
	if (isIncludedTemplate(container, scopeGuid)) {
		return true;
	}
	const providers = getTemplateProviderGuids(container);
	return (
		container.organization === organizationGuid &&
		isTemplateContainer(container) &&
		isTemplateRoot(container) &&
		providers.length === 1 &&
		providers[0] === scopeGuid
	);
}
