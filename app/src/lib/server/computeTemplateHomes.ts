import { type DatabaseConnection, sql } from 'slonik';
import { z } from 'zod';
import { createFeatureDecisions } from '$lib/features';
import { predicates } from '$lib/models';
import { hierarchyPredicates } from '$lib/relations';
import { getFeatures } from '$lib/server/features';

/**
 * Computes the homes of the given templates, in whose context alone they are edited, see
 * isEditableIn in $lib/templateScopes: the containers a template lies below along the hierarchy
 * relations, and the programs or measures that provide the topmost template of that chain, or else
 * the organizational unit or organization the template belongs to. Inclusion makes no home.
 * Containers that are no templates are left out. Visibility is not checked, since only guids are
 * returned.
 */
export async function computeTemplateHomes(
	connection: DatabaseConnection,
	guids: string[]
): Promise<Map<string, string[]>> {
	if (guids.length === 0) {
		return new Map();
	}

	const rows = await connection.any(sql.type(z.object({ root: z.uuid(), guid: z.uuid() }))`
		WITH RECURSIVE ancestor(root, path, is_cycle, guid) AS (
			SELECT c.guid, ARRAY[c.guid], false, c.guid
			FROM container c
			WHERE c.guid = ANY(${sql.array(guids, 'uuid')})
				AND c.valid_currently
				AND NOT c.deleted
				AND c.payload->>'template' = 'true'
			UNION ALL
			SELECT a.root, array_append(a.path, c.guid), c.guid = ANY(a.path), c.guid
			FROM container c
			JOIN container_relation cr ON c.guid = cr.object
				AND cr.predicate = ANY(${sql.array(hierarchyPredicates, 'text')})
				AND cr.valid_currently
				AND NOT cr.deleted
			JOIN ancestor a ON cr.subject = a.guid AND NOT a.is_cycle
			WHERE c.valid_currently
				AND NOT c.deleted
		), chain AS (
			SELECT DISTINCT a.root, unnest(a.path) AS guid FROM ancestor a
		), provider AS (
			SELECT DISTINCT chain.root, cr.object AS guid
			FROM chain
			JOIN container_relation cr ON cr.subject = chain.guid
			WHERE cr.predicate = ${predicates.enum['is-provided-by']}
				AND cr.valid_currently
				AND NOT cr.deleted
		)
		SELECT root, guid FROM chain WHERE guid <> root
		UNION
		SELECT root, guid FROM provider
		UNION
		SELECT c.guid AS root, coalesce(c.organizational_unit, c.organization) AS guid
		FROM container c
		WHERE c.guid = ANY(${sql.array(guids, 'uuid')})
			AND c.valid_currently
			AND NOT c.deleted
			AND c.payload->>'template' = 'true'
			AND NOT EXISTS (SELECT 1 FROM provider WHERE provider.root = c.guid)
	`);

	const homes = new Map<string, string[]>();
	for (const { root, guid } of rows) {
		homes.set(root, [...(homes.get(root) ?? []), guid]);
	}
	return homes;
}

type TemplateHomesComparable = {
	guid: string;
	payload: object;
	template_homes?: string[];
};

/**
 * With template workspaces, attaches the homes of the templates among the given containers as
 * `template_homes`, computed at read time and never stored. All revisions of a template receive
 * those of its current state. Without template workspaces, or without templates, it is a no-op.
 */
export async function applyTemplateHomes<T extends TemplateHomesComparable>(
	connection: DatabaseConnection,
	containers: T[]
): Promise<T[]> {
	if (!createFeatureDecisions(getFeatures()).useTemplateWorkspaces()) {
		return containers;
	}

	const templates = containers.filter(
		({ payload }) => 'template' in payload && payload.template === true
	);
	if (templates.length === 0) {
		return containers;
	}

	const homes = await computeTemplateHomes(connection, [
		...new Set(templates.map(({ guid }) => guid))
	]);
	for (const container of templates) {
		container.template_homes = homes.get(container.guid) ?? [];
	}

	return containers;
}
