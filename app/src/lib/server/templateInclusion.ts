import defineAbilityFor from '$lib/authorization';
import {
	type AnyPayload,
	type Container,
	containerOfType,
	getTemplateProviderGuids,
	isOrganizationalUnitContainer,
	isOrganizationContainer,
	isTemplateContainer,
	type PayloadType,
	predicates,
	type Relation,
	visibility
} from '$lib/models';
import { isTemplateRoot } from '$lib/relations';
import { isTemplateInclusionScope, isTemplateScope } from '$lib/templateScopes';
import type { User } from '$lib/stores';

/**
 * Whether the user may add templates of the type to the scope, by creating or including them. A
 * program or measure takes the same permission as creating a template it provides, see
 * $lib/server/containerCreation; an organization or organizational unit the permission to create
 * objects of the type in it.
 */
export function mayAddTemplatesTo(
	user: User,
	scope: Container<AnyPayload>,
	payloadType: PayloadType
) {
	const ability = defineAbilityFor(user);
	if (isTemplateScope(scope)) {
		return ability.can('read', scope) && ability.can('update', scope);
	}
	return ability.can('create', containerOfType(payloadType, scope));
}

/**
 * Whether the template belongs to the scope already: it is provided by the program or measure, a
 * template of the organizational unit, or a template of the organization outside of its units.
 */
export function isOwnTemplateOf(template: Container<AnyPayload>, scope: Container<AnyPayload>) {
	if (getTemplateProviderGuids(template).includes(scope.guid)) {
		return true;
	}
	if (isOrganizationalUnitContainer(scope)) {
		return template.organizational_unit === scope.guid;
	}
	if (isOrganizationContainer(scope)) {
		return template.organization === scope.guid && template.organizational_unit === null;
	}
	return false;
}

/**
 * Whether the user may include the template in the scope, or, with deleted, take it out again.
 * Only templates that no program or measure provides can be included this way, and of another
 * organization only public ones; those a program or measure provides are included in its
 * instances, see $lib/server/containerCopyPlan. A template program or measure cannot include
 * itself. Removal does not depend on the template, so that an inclusion that should not exist
 * can always be taken away. The caller has made sure that both containers are readable.
 */
export function mayChangeTemplateInclusion({
	deleted,
	scope,
	template,
	user
}: {
	deleted: boolean;
	scope: Container<AnyPayload>;
	template: Container<AnyPayload>;
	user: User;
}) {
	if (!isTemplateInclusionScope(scope) || !mayAddTemplatesTo(user, scope, template.payload.type)) {
		return false;
	}
	return (
		deleted ||
		(template.guid !== scope.guid &&
			getTemplateProviderGuids(template).length === 0 &&
			isIncludableTemplate(template, scope.organization) &&
			!isOwnTemplateOf(template, scope))
	);
}

/**
 * Whether the template can be included in scopes of the organization: a template root, public if
 * it belongs to another organization.
 */
export function isIncludableTemplate(template: Container<AnyPayload>, organization: string) {
	return (
		isTemplateContainer(template) &&
		isTemplateRoot(template) &&
		(template.organization === organization ||
			template.payload.visibility === visibility.enum.public)
	);
}

/**
 * Gives the containers included in the scope, according to the database, the relation that
 * includes them there, and takes it from all others. The search index follows changes of
 * relations with a delay, so the containers it returns may not show an inclusion just added or
 * removed yet.
 */
export function withInclusionsIn<T extends Container<AnyPayload>>(
	scopeGuid: string,
	includedGuids: string[],
	containers: T[]
): T[] {
	const included = new Set(includedGuids);
	return containers.map((container) => {
		const relation: Relation[] = container.relation.filter(
			({ object, predicate, subject }) =>
				predicate !== predicates.enum['is-included-in'] ||
				subject !== container.guid ||
				object !== scopeGuid
		);
		if (included.has(container.guid)) {
			relation.push({
				object: scopeGuid,
				position: 0,
				predicate: predicates.enum['is-included-in'],
				subject: container.guid
			});
		}
		return { ...container, relation };
	});
}
