import {
	type AnyPayload,
	type Container,
	containerOfType,
	type NewContainer,
	type PayloadType,
	predicates
} from '$lib/models';

/**
 * A blank container of the type, created in the organization or organizational unit, for the
 * create dialog. As a template, it is provided by the program or measure given, if any.
 */
export default function newCatalogContainer(
	payloadType: PayloadType,
	scope: Container<AnyPayload>,
	{ asTemplate = false, availableIn }: { asTemplate?: boolean; availableIn?: string } = {}
) {
	const container = containerOfType(payloadType, scope) as NewContainer;

	if (asTemplate && 'template' in container.payload) {
		container.payload.template = true;
		if (availableIn) {
			container.relation.push({
				object: availableIn,
				predicate: predicates.enum['is-provided-by'],
				position: 0
			});
		}
	}

	return container;
}
