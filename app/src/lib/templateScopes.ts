import {
	type AnyPayload,
	type Container,
	getAvailableInScopeGuids,
	getDirectProgramGuids,
	type MeasurePayload,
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

/** Whether templates can be available in the container, see is-available-in in $lib/relations. */
export function isTemplateScope(
	container: Container<AnyPayload>
): container is Container<ProgramPayload | MeasurePayload | SimpleMeasurePayload> {
	return objectTypesOf(predicates.enum['is-available-in']).includes(container.payload.type);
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
	const availableIn = getAvailableInScopeGuids(container);
	return (
		container.organization === organizationGuid &&
		(payloadType === undefined || container.payload.type === payloadType) &&
		isTemplateContainer(container) &&
		isTemplateRoot(container) &&
		availableIn.length === 1 &&
		availableIn[0] === scopeGuid
	);
}
