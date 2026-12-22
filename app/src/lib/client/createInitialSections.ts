import saveContainer from '$lib/client/saveContainer';
import {
	type AnyPayload,
	type Container,
	containerOfType,
	type NewContainer,
	predicates
} from '$lib/models';
import { initialSectionTypes } from '$lib/sectionCatalog';

/**
 * Creates the sections that a new container of its type starts with, visible like the container.
 * A section that cannot be created is left out, since it can be added like any other.
 */
export default async function createInitialSections(container: Container<AnyPayload>) {
	for (const [position, type] of (initialSectionTypes[container.payload.type] ?? []).entries()) {
		const section = containerOfType(type, container) as NewContainer;
		section.payload = { ...section.payload, visibility: container.payload.visibility };
		section.relation = [
			{ object: container.guid, position, predicate: predicates.enum['is-section-of'] }
		];
		const response = await saveContainer(section, false);
		if (!response.ok) {
			console.error(await response.text());
		}
	}
}
