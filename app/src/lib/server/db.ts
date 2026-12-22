import {
	createPool,
	createSqlTag,
	type DatabaseConnection,
	type DatabasePool,
	type DatabaseTransactionConnection,
	type Interceptor,
	type QueryResultRow,
	SchemaValidationError
} from 'slonik';
import { z } from 'zod';
import {
	anyContainer,
	type AnyPayload,
	authenticatedMcpToken,
	type BinaryIndicatorPayload,
	type Container,
	container,
	createContainerSchema,
	findDescendants,
	grant,
	type Grant,
	type GrantSet,
	grantSetForRole,
	grantTargets,
	type HelpSlug,
	type IndicatorPayload,
	isOrganizationContainer,
	isProgramContainer,
	mcpToken,
	type MemberRole,
	memberRoleFromPredicates,
	memberRolePredicates,
	memberRoles,
	type ModifiedContainer,
	type NewContainer,
	organizationalUnitPayload,
	type OrganizationalUnitPayload,
	organizationalUnitType,
	organizationPayload,
	type OrganizationPayload,
	type PayloadType,
	payloadTypes,
	type Predicate,
	predicates,
	type Relation,
	relation,
	type TaskPriority,
	type User,
	user,
	userRelation,
	type UserRelation,
	visibility,
	withMemberRoles
} from '$lib/models';
import { hierarchyPredicates, structuralPredicates } from '$lib/relations';
import { isMeasureTemplateScope } from '$lib/templateScopes';
import { organizationMembership, type OrganizationMembership } from '$lib/organizationMembership';
import { enrichContainers } from '$lib/server/computeUserGrants';
import {
	type CopyGraphSnapshot,
	type NewContainerWithGuid,
	referenceCopyPredicates
} from '$lib/server/containerCopyPlan';
import { enqueueIndexingEvent, enqueueIndexingEvents } from '$lib/server/indexingQueue';
import { createGroup, deleteGroup, updateAccessSettings } from '$lib/server/keycloak';

const createResultParserInterceptor = (): Interceptor => {
	return {
		// If you are not going to transform results using Zod, then you should use `afterQueryExecution` instead.
		// Future versions of Zod will provide a more efficient parser when parsing without transformations.
		// You can even combine the two – use `afterQueryExecution` to validate results, and (conditionally)
		// transform results as needed in `transformRow`.
		transformRow: (executionContext, actualQuery, row) => {
			const { resultParser } = executionContext;

			if (!resultParser) {
				return row;
			}

			const validationResult = (resultParser as z.ZodAny).safeParse(row);

			if (!validationResult.success) {
				throw new SchemaValidationError(actualQuery, row, validationResult.error.issues);
			}

			return validationResult.data as QueryResultRow;
		},
		name: 'result-parser-interceptor'
	};
};

export type DatabaseNonTransactionConnection = DatabaseConnection & {
	readonly transactionDepth?: never;
	readonly transactionId?: never;
};

let pool: DatabasePool;

export async function getPool() {
	if (!pool) {
		// JIT compilation costs several hundred milliseconds whenever the planner
		// overestimates a query's cost (e.g. for the recursive computeManagedBy query)
		// while none of our OLTP-style queries run long enough to gain from it. Slonik
		// resets a connection with DISCARD ALL whenever it is released, so a SET would
		// have to be repeated on every checkout. The startup option disables JIT once
		// per connection and survives the reset, which restores the values the
		// session was started with.
		pool = await createPool('postgres://?options=-c%20jit%3Doff', {
			// Keep connections open across short pauses between requests, so that
			// a request doesn't have to wait for new ones to be established.
			idleTimeout: 60_000,
			interceptors: [createResultParserInterceptor()],
			maxPoolSize: 50,
			minPoolSize: 5,
			tracing: true
		});
	}
	return pool;
}

const typeAliases = {
	anyContainer: anyContainer.omit({ relation: true, user: true }),
	container: container.omit({ relation: true, user: true }),
	grant,
	guid: z.object({ guid: z.string().uuid() }),
	indicatorData: z.object({
		actual_values: z.array(z.tuple([z.number().int().positive(), z.number().nullable()])),
		indicator_id: z.number().positive(),
		spatial_reference: z.string().uuid().optional().nullable(),
		source: z.string()
	}),
	indicatorDataWithGuidAndTitle: z.object({
		actual_values: z.array(z.tuple([z.number().int().positive(), z.number().nullable()])),
		indicator_guid: z.string().uuid(),
		indicator_title: z.string(),
		spatial_reference: z.string().uuid().optional().nullable(),
		source: z.string()
	}),
	organizationContainer: createContainerSchema(organizationPayload).omit({
		relation: true,
		user: true
	}),
	organizationalUnitContainer: createContainerSchema(organizationalUnitPayload),
	relation,
	relationPath: z.object({}).catchall(z.string().uuid()),
	revision: z.object({ revision: z.number().int().positive() }),
	spatialFeature: z.object({
		geom: z.object({ type: z.string() }).passthrough(),
		guid: z.string().uuid()
	}),
	user,
	userRelation,
	userRelationWithObject: userRelation.extend({
		object: z.number().int().positive()
	}),
	void: z.object({}).strict()
};

export const sql = createSqlTag({ typeAliases });

export function authenticateMcpToken(secretHash: Buffer) {
	return async (connection: DatabaseConnection) => {
		return connection.maybeOne(sql.type(authenticatedMcpToken)`
			UPDATE mcp_token
			SET last_used_at = now()
			WHERE secret_hash = ${sql.binary(secretHash)}
				AND revoked_at IS NULL
				AND expires_at > now()
			RETURNING id, user_id, scopes, expires_at
		`);
	};
}

const organizationMembershipRow = organizationMembership.omit({ role: true }).extend({
	predicates: z.array(predicates)
});

export function getOrganizationMemberships(userId: string) {
	return async (connection: DatabaseConnection): Promise<OrganizationMembership[]> => {
		const memberships = await connection.any(sql.type(organizationMembershipRow)`
			SELECT
				c.guid,
				c.payload->>'name' AS name,
				c.payload->>'slug' AS slug,
				array_agg(role.predicate ORDER BY role.predicate) AS predicates
			FROM container c
			JOIN container_user membership
				ON membership.object = c.revision
				AND membership.subject = ${userId}
				AND membership.predicate = ${predicates.enum['is-member-of']}
			JOIN container_user role
				ON role.object = c.revision
				AND role.subject = ${userId}
			WHERE c.valid_currently
				AND NOT c.deleted
				AND c.payload->>'type' = ${payloadTypes.enum.organization}
			GROUP BY c.guid, c.payload->>'name', c.payload->>'slug'
			ORDER BY c.payload->>'name', c.guid
		`);

		return memberships.map(({ predicates: relationPredicates, ...organization }) => ({
			...organization,
			role: memberRoleFromPredicates(relationPredicates) ?? memberRoles.enum.observer
		}));
	};
}

export function getMcpTokensForUser(userId: string) {
	return async (connection: DatabaseConnection) => {
		return connection.any(sql.type(mcpToken)`
			SELECT id, name, prefix, scopes, created_at, expires_at, last_used_at, revoked_at
			FROM mcp_token
			WHERE user_id = ${userId}
			ORDER BY created_at DESC
		`);
	};
}

export function createMcpToken({
	name,
	prefix,
	scopes,
	secretHash,
	userId
}: {
	name: string;
	prefix: string;
	scopes: string[];
	secretHash: Buffer;
	userId: string;
}) {
	return async (connection: DatabaseConnection) => {
		return connection.one(sql.type(mcpToken)`
			INSERT INTO mcp_token (user_id, name, secret_hash, prefix, scopes)
			VALUES (
				${userId},
				${name},
				${sql.binary(secretHash)},
				${prefix},
				${sql.array(scopes, 'text')}
			)
			RETURNING id, name, prefix, scopes, created_at, expires_at, last_used_at, revoked_at
		`);
	};
}

// A relation change records the relation: containerGuid is its subject and
// relation.relatedContainerGuid its object. A write records either the
// personal access token (tokenId) or the OAuth client (clientId) it was made
// with.
export function recordMcpWriteEvent({
	clientId,
	containerGuid,
	relation,
	revision,
	tokenId,
	tool,
	userId
}: {
	clientId?: string;
	containerGuid: string;
	relation?: { predicate: string; relatedContainerGuid: string };
	revision: number | null;
	tokenId?: string;
	tool: string;
	userId: string;
}) {
	return async (connection: DatabaseConnection) => {
		await connection.query(sql.typeAlias('void')`
			INSERT INTO mcp_write_event (
				token_id, client_id, user_id, tool, container_guid, revision, predicate,
				related_container_guid
			)
			VALUES (
				${tokenId ?? null},
				${clientId ?? null},
				${userId},
				${tool},
				${containerGuid},
				${revision},
				${relation?.predicate ?? null},
				${relation?.relatedContainerGuid ?? null}
			)
		`);
	};
}

export function revokeMcpToken(id: string, userId: string) {
	return async (connection: DatabaseConnection) => {
		const token = await connection.maybeOne(sql.typeAlias('guid')`
			UPDATE mcp_token
			SET revoked_at = now()
			WHERE id = ${id}
				AND user_id = ${userId}
				AND revoked_at IS NULL
			RETURNING id AS guid
		`);

		return token !== null;
	};
}

// container_grant mirrors the member roles as granted kinds per target, so
// role-based write paths replace the grants of a container as a whole instead
// of updating them individually.
function syncContainerGrants(guid: string, userRelations: readonly UserRelation[]) {
	return async (connection: DatabaseConnection) => {
		await connection.query(sql.typeAlias('void')`
			DELETE FROM container_grant WHERE object = ${guid}
		`);

		const predicatesBySubject = new Map<string, Predicate[]>();
		for (const { predicate, subject } of userRelations) {
			predicatesBySubject.set(subject, [...(predicatesBySubject.get(subject) ?? []), predicate]);
		}

		const grantValues: string[][] = [];
		for (const [subject, relationPredicates] of predicatesBySubject) {
			const role = memberRoleFromPredicates(relationPredicates);
			if (role === null) {
				continue;
			}
			const set = grantSetForRole(role);
			for (const kind of set.self) {
				grantValues.push([guid, subject, kind, grantTargets.enum.self]);
			}
			for (const kind of set.subordinates) {
				grantValues.push([guid, subject, kind, grantTargets.enum.subordinates]);
			}
		}

		if (grantValues.length > 0) {
			await connection.query(sql.typeAlias('void')`
				INSERT INTO container_grant (object, subject, kind, target)
				SELECT *
				FROM ${sql.unnest(grantValues, ['uuid', 'uuid', 'text', 'text'])}
			`);
		}
	};
}

// Aligns the grants with the member roles for exactly those subjects whose
// role predicates changed between two revisions. Subjects with an unchanged
// role keep their stored grants, so individually edited grant sets survive
// unrelated container updates.
function syncContainerGrantsForRoleChanges(
	object: string,
	previousUser: readonly UserRelation[],
	nextUser: readonly UserRelation[]
) {
	return async (connection: DatabaseConnection) => {
		const roleFor = (userRelations: readonly UserRelation[], subject: string) =>
			memberRoleFromPredicates(
				userRelations.filter((u) => u.subject === subject).map(({ predicate }) => predicate)
			);
		const subjects = new Set([...previousUser, ...nextUser].map(({ subject }) => subject));
		for (const subject of subjects) {
			const nextRole = roleFor(nextUser, subject);
			if (roleFor(previousUser, subject) === nextRole) {
				continue;
			}
			await setContainerGrants(
				object,
				subject,
				nextRole === null ? { self: [], subordinates: [] } : grantSetForRole(nextRole)
			)(connection);
		}
	};
}

// Replaces the individually granted kinds of one subject on one container.
export function setContainerGrants(object: string, subject: string, set: GrantSet) {
	return async (connection: DatabaseConnection) => {
		await connection.query(sql.typeAlias('void')`
			DELETE FROM container_grant WHERE object = ${object} AND subject = ${subject}
		`);

		const grantValues: string[][] = [
			...set.self.map((kind) => [object, subject, kind, grantTargets.enum.self]),
			...set.subordinates.map((kind) => [object, subject, kind, grantTargets.enum.subordinates])
		];

		if (grantValues.length > 0) {
			await connection.query(sql.typeAlias('void')`
				INSERT INTO container_grant (object, subject, kind, target)
				SELECT *
				FROM ${sql.unnest(grantValues, ['uuid', 'uuid', 'text', 'text'])}
			`);
		}
	};
}

// The rows of a user and of the teams the user is listed on: a team's rows
// reach its members, so the session carries them as if they were the user's
// own (distinct because a kind may come through both).
export function getAllGrantsOfUser(subject: string) {
	return async (connection: DatabaseConnection): Promise<readonly Grant[]> => {
		return connection.any(sql.typeAlias('grant')`
			SELECT DISTINCT kind, object, subject, target
			FROM container_grant
			WHERE subject = ${subject}
				OR subject IN (
					SELECT t.guid
					FROM container_user cu
					JOIN container t ON t.revision = cu.object
						AND t.valid_currently AND NOT t.deleted
						AND t.payload->>'type' = ${payloadTypes.enum.organizational_unit}
						AND t.payload->>'organizationalUnitType' = ${organizationalUnitType.enum['organizational_unit_type.team']}
					WHERE cu.subject = ${subject} AND cu.predicate = ${predicates.enum['is-member-of']}
				)
		`);
	};
}

export function getAllGrantsOfUserFromMemberRoles(subject: string) {
	// While the permission matrix is off, the stored grants lie dormant and a
	// session carries the grants its member roles stand for instead — the
	// pre-matrix, role-based behavior.
	return async (connection: DatabaseConnection): Promise<readonly Grant[]> => {
		const memberships = await connection.any(sql.type(
			z.object({ object: z.uuid(), predicate: predicates })
		)`
			SELECT c.guid AS object, cu.predicate
			FROM container_user cu
			JOIN container c ON c.revision = cu.object AND c.valid_currently AND NOT c.deleted
			WHERE cu.subject = ${subject}
				AND cu.predicate = ANY(${sql.array(
					[...Object.values(memberRolePredicates), predicates.enum['is-member-of']],
					'text'
				)})
		`);

		const predicatesByObject = new Map<string, Predicate[]>();
		for (const { object, predicate } of memberships) {
			predicatesByObject.set(object, [...(predicatesByObject.get(object) ?? []), predicate]);
		}

		return [...predicatesByObject.entries()].flatMap(([object, relationPredicates]) => {
			const role = memberRoleFromPredicates(relationPredicates);
			if (role === null) {
				return [];
			}
			const set = grantSetForRole(role);
			return [
				...set.self.map((kind) => ({ kind, object, subject, target: grantTargets.enum.self })),
				...set.subordinates.map((kind) => ({
					kind,
					object,
					subject,
					target: grantTargets.enum.subordinates
				}))
			];
		});
	};
}

export function getAllGrantsByContainers(guids: string[]) {
	return async (connection: DatabaseConnection): Promise<readonly Grant[]> => {
		if (guids.length === 0) {
			return [];
		}
		return connection.any(sql.typeAlias('grant')`
			SELECT kind, object, subject, target
			FROM container_grant
			WHERE object = ANY(${sql.array(guids, 'uuid')})
		`);
	};
}

/**
 * Persists ordinary containers with the given GUIDs on an existing transaction, once they have
 * been validated by createContainerCopyPlan() or authorizeNewContainer(). Organization creation
 * stays on createContainer() because it provisions external Keycloak state.
 */
export function createManyContainers(inserts: readonly NewContainerWithGuid[]) {
	if (inserts.some((c) => c.payload.type === payloadTypes.enum.organization)) {
		throw new Error('organization_not_supported');
	}

	const relations = inserts.flatMap((c) => c.relation);

	return async (connection: DatabaseTransactionConnection) => {
		if (inserts.length === 0) {
			return { affectedIndexingGuids: [], containers: [] };
		}

		const containerValues = inserts.map((container) => [
			container.guid,
			container.managed_by[0],
			container.organization,
			container.organizational_unit,
			JSON.stringify(container.payload),
			container.realm
		]);
		const containerResult = await connection.any(sql.typeAlias('anyContainer')`
			INSERT INTO container (guid, managed_by, organization, organizational_unit, payload, realm)
			SELECT
				input.guid,
				input.managed_by,
				input.organization,
				input.organizational_unit,
				input.payload::jsonb,
				input.realm
			FROM ${sql.unnest(containerValues, ['uuid', 'uuid', 'uuid', 'uuid', 'text', 'text'])}
				AS input(guid, managed_by, organization, organizational_unit, payload, realm)
			RETURNING *
		`);

		const containerByGuid = new Map(
			containerResult.map((container) => [container.guid, container])
		);
		const userValues = inserts.flatMap((container) => {
			const persisted = containerByGuid.get(container.guid);
			if (!persisted) {
				throw new Error('invalid_input');
			}
			return container.user.map(({ predicate, subject }) => [
				persisted.revision,
				predicate,
				subject
			]);
		});
		const userResult =
			userValues.length === 0
				? []
				: await connection.any(sql.typeAlias('userRelationWithObject')`
					INSERT INTO container_user (object, predicate, subject)
					SELECT *
					FROM ${sql.unnest(userValues, ['int4', 'text', 'uuid'])}
					RETURNING object, predicate, subject
				`);

		const relationResult = await insertManyContainerRelations(relations, connection);

		const usersByRevision = new Map<number, Array<z.infer<typeof userRelation>>>();
		for (const { object, predicate, subject } of userResult) {
			const users = usersByRevision.get(object) ?? [];
			users.push({ predicate, subject });
			usersByRevision.set(object, users);
		}

		const persistedContainers = inserts.map(({ guid }) => {
			const persisted = containerByGuid.get(guid);
			if (!persisted) {
				throw new Error('invalid_input');
			}
			return anyContainer.parse({
				...persisted,
				relation: relations.filter(({ object, subject }) => object === guid || subject === guid),
				user: usersByRevision.get(persisted.revision) ?? []
			});
		});

		for (const persisted of persistedContainers) {
			await syncContainerGrants(persisted.guid, persisted.user)(connection);
		}

		const affectedIndexingGuids = new Set<string>();
		for (const persisted of persistedContainers) {
			affectedIndexingGuids.add(persisted.guid);
		}
		for (const { object, subject } of relationResult) {
			affectedIndexingGuids.add(object);
			affectedIndexingGuids.add(subject);
		}

		return {
			affectedIndexingGuids: [...affectedIndexingGuids],
			containers: persistedContainers
		};
	};
}

export type AfterContainerCreated = (
	container: Container<AnyPayload>,
	connection: DatabaseTransactionConnection
) => Promise<void>;

// afterCreate runs inside the creating transaction, before indexing events
// are enqueued, so additional writes commit or roll back with the container.
export function createContainer(
	container: NewContainer & Partial<Pick<Container<AnyPayload>, 'own_matrix'>>,
	{ afterCreate }: { afterCreate?: AfterContainerCreated } = {}
) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload>> => {
		const result = await connection.transaction(async (txConnection) => {
			let organizationGuid;

			if (container.payload.type === payloadTypes.enum.organization) {
				organizationGuid = await createGroup(container.payload.name);
				await updateAccessSettings(container.payload.slug ?? organizationGuid);
			}

			const containerResult = organizationGuid
				? await txConnection.one(sql.typeAlias('anyContainer')`
					INSERT INTO container (guid, managed_by, organization, payload, realm)
					VALUES (
						${organizationGuid},
            ${container.managed_by[0]},
						${organizationGuid},
						${sql.jsonb(container.payload)},
						${container.realm}
					)
					RETURNING *
				`)
				: await txConnection.one(sql.typeAlias('anyContainer')`
					INSERT INTO container (managed_by, organization, organizational_unit, own_matrix, payload, realm)
					VALUES (
						${container.managed_by[0]},
						${container.organization},
						${container.organizational_unit},
						${container.own_matrix ?? false},
						${sql.jsonb(container.payload)},
						${container.realm}
					)
					RETURNING *
				`);

			const userValues = container.user.map((u) => [
				containerResult.revision,
				u.predicate,
				u.subject
			]);
			const userResult = await txConnection.any(sql.typeAlias('userRelation')`
				INSERT INTO container_user (object, predicate, subject)
				SELECT *
				FROM ${sql.unnest(userValues, ['int8', 'text', 'uuid'])}
				RETURNING predicate, subject`);

			await syncContainerGrants(containerResult.guid, container.user)(txConnection);

			const relations = container.relation.map((r) => ({
				...r,
				object: r.object ?? containerResult.guid,
				subject: r.subject ?? containerResult.guid
			}));
			const relationResult = await insertManyContainerRelations(relations, txConnection);

			// the caller hands the created container straight back to the client,
			// so it carries the request user's grants like any read result
			const [created] = await enrichContainers(txConnection, [
				{ ...containerResult, relation: [...relationResult], user: [...userResult] }
			]);
			await afterCreate?.(created, txConnection);
			return created;
		});

		await enqueueContainerUpserts([result.guid, ...affectedContainerGuids(result.relation)]);

		return result;
	};
}

export type AfterContainerUpdated = (
	container: Container<AnyPayload>,
	connection: DatabaseTransactionConnection
) => Promise<void>;

export class ContainerRevisionConflictError extends Error {
	constructor() {
		super('The container revision is no longer current.');
		this.name = 'ContainerRevisionConflictError';
	}
}

// afterUpdate runs inside the updating transaction, before indexing events
// are enqueued, so additional writes commit or roll back with the revision.
// With expectedRevision, the update fails with a ContainerRevisionConflictError
// unless that revision is still current. The current revision is locked for
// the check, so a concurrent update waits and then finds it replaced.
export function updateContainer(
	container: ModifiedContainer & Partial<Pick<Container<AnyPayload>, 'own_matrix'>>,
	{
		afterUpdate,
		expectedRevision
	}: { afterUpdate?: AfterContainerUpdated; expectedRevision?: number } = {}
) {
	return async (connection: DatabaseConnection) => {
		const { affectedGuids, result } = await connection.transaction(async (txConnection) => {
			if (expectedRevision !== undefined) {
				const current = await txConnection.maybeOne(sql.typeAlias('revision')`
					SELECT revision
					FROM container
					WHERE guid = ${container.guid}
						AND valid_currently
						AND NOT deleted
					FOR UPDATE
				`);
				if (current?.revision !== expectedRevision) {
					throw new ContainerRevisionConflictError();
				}
			}
			const previousRevision = await getContainerByGuid(container.guid)(txConnection);

			await txConnection.query(sql.typeAlias('void')`
				UPDATE container
				SET valid_currently = false
				WHERE guid = ${container.guid}
			`);

			// The type of the previous revision and the parameter need to be
			// narrowed, since there is currently no other way for TypeScript to
			// infer that both have the same payload type.
			if (isOrganizationContainer(previousRevision) && isOrganizationContainer(container)) {
				if (container.payload.slug && container.payload.slug != previousRevision.payload.slug) {
					await updateAccessSettings(container.payload.slug);
				} else if (!container.payload.slug && previousRevision.payload.slug) {
					await updateAccessSettings(container.guid);
				}
			}

			const containerResult = await txConnection.one(sql.typeAlias('anyContainer')`
				INSERT INTO container (guid, managed_by, organization, organizational_unit, own_matrix, payload, realm)
				VALUES (
					${container.guid},
					${container.managed_by[0]},
					${container.organization},
					${container.organizational_unit},
					${container.own_matrix ?? false},
					${sql.jsonb(container.payload)},
					${container.realm}
				)
				RETURNING *
      `);

			const userValues = container.user.map((u) => [
				containerResult.revision,
				u.predicate,
				u.subject
			]);
			const userResult = await txConnection.any(sql.typeAlias('userRelation')`
				INSERT INTO container_user (object, predicate, subject)
				SELECT *
				FROM ${sql.unnest(userValues, ['int8', 'text', 'uuid'])}
				ON CONFLICT (object, predicate, subject) DO NOTHING
				RETURNING predicate, subject
      `);

			await syncContainerGrantsForRoleChanges(
				containerResult.guid,
				previousRevision.user,
				container.user
			)(txConnection);

			const relationResult = await getAllDirectContainerRelations(container.guid)(txConnection);
			const deletedRelations = relationResult.filter(
				(r) =>
					container.relation.findIndex(
						({ object, predicate, subject }) =>
							object === r.object && predicate === r.predicate && subject === r.subject
					) == -1
			);
			await deleteManyContainerRelationsInTransaction(deletedRelations, txConnection);
			await updateManyContainerRelationsInTransaction(container.relation, txConnection);

			if (previousRevision.organizational_unit != container.organizational_unit) {
				await bulkUpdateOrganizationalUnit(
					previousRevision,
					container.organizational_unit
				)(txConnection);
			}
			if (previousRevision.organization != container.organization) {
				await bulkUpdateOrganization(previousRevision, container.organization)(txConnection);
			}
			if (previousRevision.managed_by[0] != container.managed_by[0]) {
				await bulkUpdateManagedBy(previousRevision, container.managed_by[0])(txConnection);
			}

			const [updated] = await enrichContainers(txConnection, [
				{ ...containerResult, relation: container.relation, user: [...userResult] }
			]);
			await afterUpdate?.(updated, txConnection);
			return {
				affectedGuids: affectedContainerGuids([...deletedRelations, ...container.relation]),
				result: updated
			};
		});

		await enqueueContainerUpserts([result.guid, ...affectedGuids]);

		return result;
	};
}

export function updateMemberRole(
	container: Container<AnyPayload>,
	subject: string,
	role: MemberRole | null
) {
	return updateContainer(withMemberRoles(container, [{ role, subject }]));
}

export function deleteContainer(container: Container<AnyPayload>, visited = new Set<string>()) {
	return async (connection: DatabaseConnection) => {
		if (visited.has(container.guid)) return;
		visited.add(container.guid);
		const affectedGuids = await connection.transaction(async (txConnection) => {
			if (container.payload.type === payloadTypes.enum.organization) {
				await deleteGroup(container.guid);
			}

			if (isProgramContainer(container) || isMeasureTemplateScope(container)) {
				const scopedTemplateRows = await txConnection.any(sql.typeAlias('anyContainer')`
					SELECT template.*
					FROM container_relation availability
					JOIN container template ON template.guid = availability.subject
					WHERE availability.object = ${container.guid}
						AND availability.predicate = ${predicates.enum['is-provided-by']}
						AND availability.valid_currently
						AND NOT availability.deleted
						AND template.valid_currently
						AND NOT template.deleted
						AND template.payload @> '{"template": true}'
						AND NOT EXISTS (
							SELECT 1
							FROM container_relation other_availability
							WHERE other_availability.subject = template.guid
								AND other_availability.object != ${container.guid}
								AND other_availability.predicate = ${predicates.enum['is-provided-by']}
								AND other_availability.valid_currently
								AND NOT other_availability.deleted
						)
				`);
				const scopedTemplates = await withUserAndRelation<Container<AnyPayload>>(
					txConnection,
					scopedTemplateRows
				);
				for (const scopedTemplate of scopedTemplates) {
					await deleteContainer(scopedTemplate, visited)(txConnection);
				}
			}

			const sections = await getAllRelatedContainers(
				[container.organization],
				container.guid,
				[predicates.enum['is-section-of']],
				{},
				''
			)(txConnection);

			for (const section of findDescendants(container, sections, [
				predicates.enum['is-section-of']
			])) {
				await deleteContainer({ ...section, user: container.user }, visited)(txConnection);
			}

			await txConnection.query(sql.typeAlias('void')`
				UPDATE container
				SET valid_currently = false
				WHERE guid = ${container.guid}
			`);

			const deletedRevision = await txConnection.oneFirst(sql.typeAlias('revision')`
				INSERT INTO container (deleted, guid, managed_by, organization, organizational_unit, payload, realm)
				SELECT true, guid, managed_by, organization, organizational_unit, payload, realm FROM container
				WHERE revision = ${container.revision}
				RETURNING revision
			`);

			const relationResult = await getAllDirectContainerRelations(container.guid)(txConnection);
			await deleteManyContainerRelationsInTransaction(relationResult, txConnection);

			const userValues = container.user.map((u) => [deletedRevision, u.predicate, u.subject]);
			await txConnection.query(sql.typeAlias('void')`
				INSERT INTO container_user (object, predicate, subject)
				SELECT *
				FROM ${sql.unnest(userValues, ['int8', 'text', 'uuid'])}
      `);

			await syncContainerGrants(container.guid, [])(txConnection);
			// a team holds rows as a subject on other matrices
			await txConnection.query(sql.typeAlias('void')`
				DELETE FROM container_grant WHERE subject = ${container.guid}
			`);

			return affectedContainerGuids(relationResult);
		});

		await enqueueContainerUpserts(affectedGuids.filter((guid) => guid !== container.guid));
		await enqueueIndexingEvent({
			action: 'delete',
			guid: container.guid,
			timestamp: new Date().toISOString()
		});
	};
}

export function deleteContainerRecursively(container: Container<AnyPayload>) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			const parts = await getAllRelatedContainers(
				[container.organization],
				container.guid,
				[
					predicates.enum['is-part-of'],
					predicates.enum['is-part-of-program'],
					predicates.enum['is-part-of-category']
				],
				{},
				''
			)(txConnection);

			await deleteContainer(container)(txConnection);

			for (const part of findDescendants(
				container,
				parts,
				[
					predicates.enum['is-part-of'],
					predicates.enum['is-part-of-program'],
					predicates.enum['is-part-of-category']
				],
				predicates.enum['is-part-of-program']
			)) {
				await deleteContainer({ ...part, user: container.user })(txConnection);
			}
		});
	};
}

export function deleteOrganizationContainer(container: Container<OrganizationPayload>) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			await deleteContainer(container)(txConnection);

			const ownedContainers = await getManyContainers(
				[container.organization],
				{},
				''
			)(txConnection);

			for (const ownedContainer of ownedContainers) {
				await deleteContainer(ownedContainer)(txConnection);
			}

			const organizationalUnitContainers = await getManyOrganizationalUnitContainers({
				include: {
					organization: [container.guid]
				}
			})(txConnection);

			for (const organizationalUnitContainer of organizationalUnitContainers) {
				await deleteContainer(organizationalUnitContainer)(txConnection);
			}
		});
	};
}

export function deleteOrganizationalUnitContainer(container: Container<OrganizationalUnitPayload>) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			await deleteContainer(container)(txConnection);

			const ownedContainers = await getManyContainers(
				[container.organization],
				{
					organizationalUnits: [container.guid]
				},
				''
			)(txConnection);

			for (const ownedContainer of ownedContainers) {
				await deleteContainer(ownedContainer)(txConnection);
			}
		});
	};
}

// The relations through which deleting a container takes other containers
// along: parts, sections and the templates available only in that scope.
const deletionCascadePredicates = [
	predicates.enum['is-part-of'],
	predicates.enum['is-part-of-measure'],
	predicates.enum['is-part-of-program'],
	predicates.enum['is-part-of-category'],
	predicates.enum['is-section-of'],
	predicates.enum['is-provided-by']
];

// Adds a revision that equals the last revision before the deletion, with
// its members and the grants derived from their roles. Deleting copies the
// container from the revision at hand and sets the deleting user as creator,
// so the deleted revision itself is not a faithful copy. A deleted revision
// without a previous one is left alone.
async function restoreContainerRevision(
	guid: string,
	deletedRevision: number,
	connection: DatabaseTransactionConnection
) {
	const previousRevision = await connection.maybeOneFirst(sql.typeAlias('revision')`
		SELECT revision
		FROM container
		WHERE guid = ${guid}
			AND NOT deleted
			AND revision < ${deletedRevision}
		ORDER BY revision DESC
		LIMIT 1
	`);
	if (previousRevision === null) {
		return;
	}

	await connection.query(sql.typeAlias('void')`
		UPDATE container
		SET valid_currently = false
		WHERE guid = ${guid}
	`);

	const restoredRevision = await connection.oneFirst(sql.typeAlias('revision')`
		INSERT INTO container (guid, managed_by, organization, organizational_unit, own_matrix, payload, realm)
		SELECT guid, managed_by, organization, organizational_unit, own_matrix, payload, realm
		FROM container
		WHERE revision = ${previousRevision}
		RETURNING revision
	`);

	const userResult = await connection.any(sql.typeAlias('userRelation')`
		INSERT INTO container_user (object, predicate, subject)
		SELECT ${restoredRevision}, predicate, subject
		FROM container_user
		WHERE object = ${previousRevision}
		RETURNING predicate, subject
	`);

	await syncContainerGrants(guid, userResult)(connection);
}

export class ContainerRestoreError extends Error {
	constructor(public readonly kind: 'not_found' | 'unsupported') {
		super(`The container cannot be restored: ${kind}`);
		this.name = 'ContainerRestoreError';
	}
}

// Reverts the deletion of a container together with the containers and
// relations deleted along with it, by adding revisions that equal the ones
// before the deletion. Deleting writes all its rows in one transaction, so
// those rows share the valid_from of the deleted revision. Organizations
// cannot be restored: deleting one removes its Keycloak group, whose id is
// the guid of the organization.
export function restoreContainerRecursively(guid: string) {
	return async (connection: DatabaseConnection) => {
		const { affectedGuids, container } = await connection.transaction(async (txConnection) => {
			const deletedContainer = await txConnection.maybeOne(
				sql.type(z.object({ revision: z.number().int().positive(), type: z.string() }))`
					SELECT revision, payload->>'type' AS type
					FROM container
					WHERE guid = ${guid}
						AND deleted
						AND valid_currently
					FOR UPDATE
				`
			);
			if (deletedContainer === null) {
				throw new ContainerRestoreError('not_found');
			}
			if (deletedContainer.type === payloadTypes.enum.organization) {
				throw new ContainerRestoreError('unsupported');
			}

			// The containers deleted along with the container: deleted in the same
			// transaction and reached from it through the relations deleted then,
			// or owned by it in the case of an organizational unit.
			const deletedContainers = await txConnection.any(
				sql.type(
					z.object({
						guid: z.string().uuid(),
						revision: z.number().int().positive()
					})
				)`
					WITH RECURSIVE deleted_along AS (
						SELECT c.guid, c.revision, c.valid_from
						FROM container c
						WHERE c.revision = ${deletedContainer.revision}
						UNION
						SELECT c.guid, c.revision, c.valid_from
						FROM deleted_along parent
						JOIN LATERAL (
							SELECT cr.subject AS guid
							FROM container_relation cr
							WHERE cr.object = parent.guid
								AND cr.predicate = ANY(${sql.array(deletionCascadePredicates, 'text')})
								AND cr.deleted
								AND cr.valid_currently
								AND cr.valid_from = parent.valid_from
							UNION
							SELECT c.guid
							FROM container c
							WHERE c.organizational_unit = parent.guid
								AND c.deleted
								AND c.valid_currently
								AND c.valid_from = parent.valid_from
						) candidate ON true
						JOIN container c ON c.guid = candidate.guid
							AND c.deleted
							AND c.valid_currently
							AND c.valid_from = parent.valid_from
					)
					SELECT guid, revision
					FROM deleted_along
				`
			);

			for (const { guid, revision } of deletedContainers) {
				await restoreContainerRevision(guid, revision, txConnection);
			}

			// Relations to a container that is still deleted stay deleted.
			const guids = deletedContainers.map(({ guid }) => guid);
			const relations = await txConnection.any(sql.typeAlias('relation')`
				SELECT cr.object, cr.position, cr.predicate, cr.subject
				FROM container_relation cr
				WHERE (cr.subject = ANY(${sql.array(guids, 'uuid')}) OR cr.object = ANY(${sql.array(guids, 'uuid')}))
					AND cr.deleted
					AND cr.valid_currently
					AND cr.valid_from = (SELECT valid_from FROM container WHERE revision = ${deletedContainer.revision})
					AND EXISTS (
						SELECT 1
						FROM container c
						WHERE c.guid = cr.subject AND c.valid_currently AND NOT c.deleted
					)
					AND EXISTS (
						SELECT 1
						FROM container c
						WHERE c.guid = cr.object AND c.valid_currently AND NOT c.deleted
					)
			`);
			await updateManyContainerRelationsInTransaction(relations, txConnection);

			return {
				affectedGuids: [...guids, ...affectedContainerGuids(relations)],
				container: await getContainerByGuid(guid)(txConnection)
			};
		});

		await enqueueContainerUpserts(affectedGuids);

		return container;
	};
}

export function getContainerByGuid(guid: string) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload>> => {
		const containerResult = await connection.one(sql.typeAlias('anyContainer')`
			SELECT *
			FROM container
			WHERE guid = ${guid}
				AND valid_currently
				AND NOT deleted
		`);
		const userResult = await connection.any(sql.typeAlias('userRelationWithObject')`
			SELECT *
			FROM container_user
			WHERE object = ${containerResult.revision}
		`);
		const relationResult = await connection.any(sql.typeAlias('relation')`
			SELECT cr.*
			FROM container_relation cr
			WHERE (cr.subject = ${containerResult.guid} OR cr.object = ${containerResult.guid})
				AND cr.valid_currently
				AND NOT cr.deleted
			ORDER BY cr.predicate, cr.position, cr.subject, cr.object
		`);
		const container = {
			...containerResult,
			relation: relationResult.map((r) => r),
			user: userResult.map(({ predicate, subject }) => ({ predicate, subject }))
		};
		const [withComputed] = await enrichContainers(connection, [container]);
		return withComputed;
	};
}

/**
 * Discovers the internal source snapshot needed to plan a container copy. Starting at a current,
 * non-deleted root, the recursive walk follows structural relations downward from parent object to
 * child subject. Recursive UNION deduplicates containers reached through multiple parents and
 * terminates cycles.
 *
 * Every encountered program or measure also expands its scoped template roots, including nested
 * scopes inside template branches. Indicator/resource targets,
 * custom-collection item/template references, and availability targets are fetched as
 * supporting containers without traversing their descendants. The result is enriched with current
 * relations, user relations, and computed management data. It intentionally remains an
 * overinclusive server-side snapshot: visibility and invalid-reference pruning belong to
 * createContainerCopyPlan(), and this result must not be exposed directly to clients.
 */
export function getContainerCopyGraph(rootGuid: string) {
	return async (connection: DatabaseConnection): Promise<CopyGraphSnapshot> => {
		const containerResult = await connection.any(sql.typeAlias('anyContainer')`
			WITH RECURSIVE current_container AS NOT MATERIALIZED (
				SELECT c.*
				FROM container c
				WHERE c.valid_currently
					AND NOT c.deleted
			), current_relation AS NOT MATERIALIZED (
				SELECT cr.object, cr.position, cr.predicate, cr.subject
				FROM container_relation cr
				WHERE cr.valid_currently
					AND NOT cr.deleted
			), copy_seed(guid) AS (
				SELECT root.guid
				FROM current_container root
				WHERE root.guid = ${rootGuid}
			), walk(guid) AS (
				SELECT guid
				FROM copy_seed
				UNION
				SELECT edge.target
				FROM walk
				CROSS JOIN LATERAL (
					SELECT cr.subject AS target
					FROM current_relation cr
					JOIN current_container child ON child.guid = cr.subject
					WHERE cr.object = walk.guid
						AND cr.predicate = ANY (${sql.array(structuralPredicates, 'text')})
					UNION
					SELECT template.guid AS target
					FROM current_container owner
					JOIN current_relation availability ON availability.object = owner.guid
						AND availability.predicate = ${predicates.enum['is-provided-by']}
					JOIN current_container template ON template.guid = availability.subject
					WHERE owner.guid = walk.guid
						AND owner.payload->>'type' = ANY (${sql.array([payloadTypes.enum.program, payloadTypes.enum.measure, payloadTypes.enum.simple_measure], 'text')})
						AND template.payload @> '{"template": true}'
						AND NOT EXISTS (
							SELECT 1 FROM current_relation structural_parent
							WHERE structural_parent.subject = template.guid
								AND structural_parent.predicate = ANY (${sql.array(structuralPredicates, 'text')})
						)
				) edge
			), copy_candidate AS (
				SELECT guid
				FROM walk
			), supporting_guid AS (
				SELECT cr.object AS guid
				FROM current_relation cr
				JOIN copy_candidate candidate ON candidate.guid = cr.subject
				WHERE cr.predicate = ANY (${sql.array(referenceCopyPredicates, 'text')})
				UNION
				SELECT cr.object AS guid
				FROM current_relation cr
				JOIN copy_candidate candidate ON candidate.guid = cr.subject
				WHERE cr.predicate = ${predicates.enum['is-provided-by']}
				UNION
				-- Templates included in a copied scope, which its copy may keep including.
				SELECT cr.subject AS guid
				FROM current_relation cr
				JOIN copy_candidate candidate ON candidate.guid = cr.object
				WHERE cr.predicate = ${predicates.enum['is-included-in']}
				UNION
				SELECT (source.payload->>'resource')::uuid AS guid
				FROM current_container source
				JOIN copy_candidate candidate ON candidate.guid = source.guid
				WHERE source.payload->>'type' = ${payloadTypes.enum.resource_data}
				UNION
				-- Collections store GUIDs, indicator dashboards objects with the GUID in indicator.
				SELECT COALESCE(item.value->>'indicator', item.value #>> '{}')::uuid
				FROM current_container source
				JOIN copy_candidate candidate ON candidate.guid = source.guid
				CROSS JOIN LATERAL jsonb_array_elements(source.payload->'item') item(value)
				WHERE source.payload->>'type' = ANY (${sql.array([payloadTypes.enum.custom_collection, payloadTypes.enum.indicator_dashboard, payloadTypes.enum.relation_collection], 'text')})
				UNION
				SELECT template.value::uuid
				FROM current_container source
				JOIN copy_candidate candidate ON candidate.guid = source.guid
				CROSS JOIN LATERAL jsonb_array_elements_text(source.payload->'newItemTemplate') template(value)
				WHERE source.payload->>'type' = ${payloadTypes.enum.custom_collection}
			), all_guid AS (
				SELECT guid FROM copy_candidate
				UNION
				SELECT guid FROM supporting_guid WHERE guid IS NOT NULL
			)
			SELECT c.*
			FROM current_container c
			JOIN all_guid included ON included.guid = c.guid
			ORDER BY c.guid
		`);

		return {
			rootGuid,
			containers: await enrichContainers(
				connection,
				await withUserAndRelation<Container<AnyPayload>>(connection, containerResult)
			)
		};
	};
}

export function getAllContainerRevisionsByGuid(guid: string) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload>[]> => {
		const containerResult = await connection.many(sql.typeAlias('anyContainer')`
			SELECT *
			FROM container
			WHERE guid = ${guid}
				AND NOT deleted
			ORDER BY valid_from;
		`);

		const revisions = sql.join(
			containerResult.map((c) => c.revision),
			sql.fragment`, `
		);

		const userResult = await connection.any(sql.typeAlias('userRelationWithObject')`
			SELECT *
			FROM container_user
			WHERE object IN (${revisions})
		`);

		const relationResult = await connection.any(sql.typeAlias('relation')`
			SELECT cr.*
			FROM container_relation cr
			WHERE (cr.subject IN (${guid}) OR cr.object IN (${guid}))
				AND cr.valid_currently
				AND NOT cr.deleted
			ORDER BY cr.predicate, cr.position, cr.subject, cr.object
		`);

		// All revisions share the guid, so they uniformly receive the value computed
		// from the current state.
		return enrichContainers(
			connection,
			containerResult.map((c) => ({
				...c,
				relation: relationResult.filter(
					({ object, subject }) => object === c.guid || subject === c.guid
				),
				user: userResult
					.filter((u) => u.object === c.revision)
					.map(({ predicate, subject }) => ({ predicate, subject }))
			}))
		);
	};
}

function prepareWhereCondition(filters: {
	administrativeTypes?: string[];
	assignees?: string[];
	availableIn?: string;
	customCategories?: Record<string, string[]>;
	customCategoryMatch?: 'any' | 'all';
	excludeRelation?: string[];
	federalStates?: string[];
	guid?: string[];
	helpSlugs?: HelpSlug[];
	hierarchyLevels?: number[];
	includeGuids?: string[];
	/**
	 * Templates included in the scope searched, see is-included-in: they pass the condition for the
	 * program or measure that provides templates. They pass the organization and organizational
	 * unit conditions only through includeGuids, so pass them there too.
	 */
	includedTemplates?: string[];
	indicatorCategories?: string[];
	indicators?: string[];
	indicatorTypes?: string[];
	levels?: string[];
	members?: string[];
	organizations?: string[];
	organizationalUnits?: string[] | null;
	programTypes?: string[];
	resource?: string[];
	resourceCategories?: string[];
	statuses?: string[];
	taskCategories?: string[];
	template?: boolean;
	terms?: string;
	type?: PayloadType[];
}) {
	const conditions = [sql.fragment`c.valid_currently`, sql.fragment`NOT c.deleted`];
	if (!filters.type?.includes(payloadTypes.enum.organization) && !filters.guid?.length) {
		conditions.push(sql.fragment`c.payload->>'type' != ${payloadTypes.enum.organization}`);
	}
	if (!filters.type?.includes(payloadTypes.enum.organizational_unit) && !filters.guid?.length) {
		conditions.push(sql.fragment`c.payload->>'type' != ${payloadTypes.enum.organizational_unit}`);
	}
	if (filters.administrativeTypes?.length) {
		conditions.push(
			sql.fragment`c.payload->'administrativeType' ?| ${sql.array(filters.administrativeTypes, 'text')}`
		);
	}
	if (filters.assignees?.length) {
		conditions.push(sql.fragment`c.payload->'assignee' ?| ${sql.array(filters.assignees, 'text')}`);
	}
	if (filters.customCategories) {
		const categoryFragments = Object.entries(filters.customCategories)
			.filter(([, values]) => values?.length)
			.map(
				([key, values]) =>
					sql.fragment`c.payload->'category'->${key} ?| ${sql.array(values, 'text')}`
			);
		if (categoryFragments.length > 0) {
			if (filters.customCategoryMatch === 'any') {
				conditions.push(sql.fragment`(${sql.join(categoryFragments, sql.fragment` OR `)})`);
			} else {
				for (const fragment of categoryFragments) {
					conditions.push(fragment);
				}
			}
		}
	}
	if (filters.federalStates?.length) {
		conditions.push(
			sql.fragment`c.payload->>'federalState' = ANY (${sql.array(filters.federalStates, 'text')})`
		);
	}
	if (filters.statuses?.length) {
		conditions.push(
			sql.fragment`c.payload->>'status' = ANY (${sql.array(filters.statuses, 'text')})`
		);
	}
	if (filters.guid?.length) {
		conditions.push(sql.fragment`c.guid = ANY (${sql.array(filters.guid, 'uuid')})`);
	}
	if (filters.helpSlugs?.length) {
		conditions.push(sql.fragment`c.payload->>'type' = 'help'`);
		conditions.push(sql.fragment`c.payload->'slug' ?| ${sql.array(filters.helpSlugs, 'text')}`);
	}
	if (filters.hierarchyLevels?.length) {
		conditions.push(
			sql.fragment`COALESCE((c.payload->>'hierarchyLevel')::int, 1) = ANY (${sql.array(filters.hierarchyLevels, 'int4')})`
		);
	}
	if (filters.indicatorCategories?.length) {
		conditions.push(
			sql.fragment`c.payload->'indicatorCategory' ?| ${sql.array(
				filters.indicatorCategories,
				'text'
			)}`
		);
	}
	if (filters.indicators?.length) {
		conditions.push(
			sql.fragment`c.payload->>'indicator' IN (${sql.join(filters.indicators, sql.fragment`, `)})`
		);
	}
	if (filters.indicatorTypes?.length) {
		conditions.push(
			sql.fragment`c.payload->'indicatorType' ?| ${sql.array(filters.indicatorTypes, 'text')}`
		);
	}
	if (filters.levels?.length) {
		conditions.push(sql.fragment`c.payload->>'level' = ANY (${sql.array(filters.levels, 'text')})`);
	}
	// The organization and organizational unit conditions confine the query to
	// the current organization context; containers brought in by adoption live
	// outside of it, so they widen the combined scope condition instead of adding
	// to it.
	const scopeConditions = [];
	if (filters.organizations?.length) {
		scopeConditions.push(
			sql.fragment`c.organization IN (${sql.join(filters.organizations, sql.fragment`, `)})`
		);
	}
	if (filters.organizationalUnits === null) {
		scopeConditions.push(sql.fragment`c.organizational_unit IS NULL`);
	} else if (filters.organizationalUnits?.length) {
		scopeConditions.push(
			sql.fragment`c.organizational_unit IN (${sql.join(
				filters.organizationalUnits,
				sql.fragment`, `
			)})`
		);
	}
	if (scopeConditions.length > 0) {
		const scopeCondition = sql.join(scopeConditions, sql.fragment` AND `);
		conditions.push(
			filters.includeGuids?.length
				? sql.fragment`((${scopeCondition}) OR c.guid = ANY (${sql.array(filters.includeGuids, 'uuid')}))`
				: sql.fragment`(${scopeCondition})`
		);
	}
	if (filters.programTypes?.length) {
		conditions.push(
			sql.fragment`c.payload->>'programType' IN (${sql.join(
				filters.programTypes,
				sql.fragment`, `
			)})`
		);
	}
	if (filters.resource?.length) {
		conditions.push(
			sql.fragment`c.payload->>'resource' IN (${sql.join(filters.resource, sql.fragment`, `)})`
		);
	}
	if (filters.resourceCategories?.length) {
		conditions.push(
			sql.fragment`c.payload->>'resourceCategory' IN (${sql.join(filters.resourceCategories, sql.fragment`, `)})`
		);
	}
	if (filters.taskCategories?.length) {
		conditions.push(
			sql.fragment`c.payload->>'taskCategory' IN (${sql.join(
				filters.taskCategories,
				sql.fragment`, `
			)})`
		);
	}
	if (filters.template === true) {
		conditions.push(sql.fragment`c.payload @> '{"template": true}'`);
		const providerCondition = filters.availableIn
			? sql.fragment`EXISTS (
					SELECT 1 FROM container_relation availability
					WHERE availability.subject = c.guid
						AND availability.object = ${filters.availableIn}
						AND availability.predicate = ${predicates.enum['is-provided-by']}
						AND availability.valid_currently
						AND NOT availability.deleted
				)`
			: sql.fragment`NOT EXISTS (
					SELECT 1 FROM container_relation availability
					WHERE availability.subject = c.guid
						AND availability.predicate = ${predicates.enum['is-provided-by']}
						AND availability.valid_currently
						AND NOT availability.deleted
				)`;
		conditions.push(
			filters.includedTemplates?.length
				? sql.fragment`(${providerCondition} OR c.guid = ANY (${sql.array(filters.includedTemplates, 'uuid')}))`
				: providerCondition
		);
	} else if (filters.template === false) {
		conditions.push(sql.fragment`(c.payload @> '{"template": false}' OR NOT payload ? 'template')`);
	}
	if (filters.terms) {
		conditions.push(
			sql.fragment`to_tsquery('german', ${filters.terms
				.trim()
				.split(' ')
				.map((t) => `${t}:*`)
				.join(' & ')}) @@ jsonb_to_tsvector('german', c.payload, '["string", "numeric"]')`
		);
	}
	if (filters.type?.length) {
		conditions.push(
			sql.fragment`c.payload->>'type' IN (${sql.join(filters.type, sql.fragment`, `)})`
		);
	}
	if (filters.excludeRelation?.length) {
		conditions.push(
			sql.fragment`NOT EXISTS (
				SELECT 1 FROM container_relation cr2
				WHERE cr2.subject = c.guid
					AND cr2.predicate = ANY (${sql.array(filters.excludeRelation, 'text')})
					AND cr2.valid_currently
					AND NOT cr2.deleted
			)`
		);
	}
	if (filters.members?.length) {
		conditions.push(
			sql.fragment`EXISTS (
				SELECT 1 FROM container_user cu
				WHERE cu.object = c.revision
					AND cu.predicate = ${predicates.enum['is-member-of']}
					AND cu.subject = ANY (${sql.array(filters.members, 'uuid')})
			)`
		);
	}
	return sql.join(conditions, sql.fragment` AND `);
}

function prepareOrderByExpression(sort: string) {
	let order_by = sql.fragment`(c.payload->>'title') COLLATE human_sort, (c.payload->>'name') COLLATE human_sort, c.guid`;
	if (sort == 'modified') {
		order_by = sql.fragment`c.valid_from DESC, c.guid`;
	} else if (sort == 'priority') {
		order_by = sql.fragment`priority, c.guid`;
	} else if (sort == 'date') {
		order_by = sql.fragment`coalesce(c.payload->'fulfillmentDate', c.payload->'publicationDate',  c.payload->'startDate') ASC NULLS LAST, c.guid`;
	}
	return order_by;
}

export async function withUserAndRelation<T extends Container<AnyPayload>>(
	connection: DatabaseConnection,
	containerResult: Readonly<Array<Omit<T, 'user' | 'relation'>>>
) {
	const revisions = sql.join(
		containerResult.map(({ revision }) => revision),
		sql.fragment`, `
	);

	const userResult =
		containerResult.length > 0
			? await connection.any(sql.typeAlias('userRelationWithObject')`
				SELECT *
				FROM container_user
				WHERE object IN (${revisions})
			`)
			: [];

	const guids = sql.join(
		containerResult.map(({ guid }) => guid),
		sql.fragment`, `
	);

	const relationResult =
		containerResult.length > 0
			? await connection.any(sql.typeAlias('relation')`
				SELECT cr.*
				FROM container_relation cr
				WHERE (cr.object IN (${guids}) OR cr.subject IN (${guids}))
					AND cr.valid_currently
					AND NOT cr.deleted
				ORDER BY cr.predicate, cr.position, cr.subject, cr.object
			`)
			: [];

	return containerResult.map((c) => ({
		...c,
		relation: relationResult.filter(
			({ object, subject }) => object === c.guid || subject === c.guid
		),
		user: userResult
			.filter((u) => u.object === c.revision)
			.map(({ predicate, subject }) => ({ predicate, subject }))
	}));
}

// Get containers using pure SQL (no Elasticsearch)
export type ContainerQueryOptions = {
	limit?: number;
	offset?: number;
};

export function getManyContainers(
	organizations: string[],
	filters: {
		administrativeTypes?: string[];
		assignees?: string[];
		availableIn?: string;
		customCategories?: Record<string, string[]>;
		customCategoryMatch?: 'any' | 'all';
		federalStates?: string[];
		guid?: string[];
		helpSlugs?: HelpSlug[];
		hierarchyLevels?: number[];
		includeGuids?: string[];
		includedTemplates?: string[];
		indicatorCategories?: string[];
		indicators?: string[];
		indicatorTypes?: string[];
		levels?: string[];
		organizationalUnits?: string[] | null;
		programTypes?: string[];
		resource?: string[];
		resourceCategories?: string[];
		statuses?: string[];
		taskCategories?: string[];
		template?: boolean;
		terms?: string;
		type?: PayloadType[];
	},
	sort: string,
	options?: ContainerQueryOptions
) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload>[]> => {
		const containers = (await connection.any(sql.type(anyContainer)`
			WITH container_result AS (
				SELECT c.*
				FROM container c
				WHERE ${prepareWhereCondition({
					...filters,
					organizations
				})}
			), container_user_result AS (
				SELECT c.guid, coalesce(json_agg(json_build_object('predicate', cu.predicate, 'subject', cu.subject)) FILTER (WHERE cu.object IS NOT NULL), '[]') AS "user"
				FROM container_result c
				LEFT JOIN container_user cu ON c.revision = cu.object
				GROUP BY c.guid
			), container_relation_result AS (
				SELECT c.guid, coalesce(json_agg(json_build_object('object', cr.object, 'position', cr.position, 'predicate', cr.predicate, 'subject', cr.subject) ORDER BY cr.predicate, cr.position, cr.subject, cr.object) FILTER (WHERE cr.object IS NOT NULL), '[]') AS relation
				FROM container_result c
				LEFT JOIN container_relation cr ON c.guid IN (cr.subject, cr.object) AND cr.valid_currently AND NOT cr.deleted
				GROUP BY c.guid
			)
			SELECT c.*, r.relation, u.user
			FROM container_result c
			JOIN container_relation_result r ON c.guid = r.guid
			JOIN container_user_result u ON c.guid = u.guid
			${sort == 'priority' ? sql.fragment`LEFT JOIN task_priority ON c.guid = task` : sql.fragment``}
			ORDER BY ${prepareOrderByExpression(sort)}
			${options?.limit && Number.isInteger(options.limit) && options.limit >= 0 ? sql.fragment`LIMIT ${options.limit}` : sql.fragment``}
			${options?.offset && Number.isInteger(options.offset) && options.offset > 0 ? sql.fragment`OFFSET ${options.offset}` : sql.fragment``}
		`)) as Container<AnyPayload>[];
		return enrichContainers(connection, containers);
	};
}

export function getManyOrganizationContainers(
	filters: { default?: boolean; organizationCategories?: string[] },
	sort: string
) {
	return async (connection: DatabaseConnection): Promise<Container<OrganizationPayload>[]> => {
		const conditions = [
			sql.fragment`valid_currently`,
			sql.fragment`NOT deleted`,
			sql.fragment`payload->>'type' = ${payloadTypes.enum.organization}`
		];

		if (filters.default !== undefined) {
			conditions.push(sql.fragment`payload->>'default' = ${filters.default}`);
		}

		if (filters.organizationCategories?.length) {
			conditions.push(
				sql.fragment`payload->>'organizationCategory' IN (${sql.join(
					filters.organizationCategories,
					sql.fragment`, `
				)})`
			);
		}

		let orderBy = sql.fragment`valid_from DESC`;
		if (sort == 'alpha') {
			orderBy = sql.fragment`payload->>'default' DESC, payload->>'name'`;
		}

		const containerResult = await connection.any(sql.typeAlias('organizationContainer')`
			SELECT *
			FROM container
			WHERE ${sql.join(conditions, sql.fragment` AND `)}
			ORDER BY ${orderBy};
    `);

		return enrichContainers(
			connection,
			await withUserAndRelation<Container<OrganizationPayload>>(connection, containerResult)
		);
	};
}

// The teams of an organization: the units marked as such.
export function getManyTeamContainers(filters: { organization: string }) {
	return getManyOrganizationalUnitContainers({
		include: {
			organization: [filters.organization],
			organizationalUnitType: [organizationalUnitType.enum['organizational_unit_type.team']]
		}
	});
}

// The members of the given teams, keyed by team guid (teams without members
// are absent): everyone with a role on the team's matrix.
export function getTeamMembersByTeams(guids: string[]) {
	return async (connection: DatabaseConnection): Promise<Map<string, User[]>> => {
		if (guids.length === 0) {
			return new Map();
		}
		const rows = await connection.any(sql.type(user.extend({ team: z.uuid() }))`
			SELECT c.guid AS team, u.*
			FROM container c
			JOIN container_user cu ON cu.object = c.revision
				AND cu.predicate = ${predicates.enum['is-member-of']}
			JOIN "user" u ON u.guid = cu.subject
			WHERE c.guid = ANY (${sql.array(guids, 'uuid')})
				AND c.valid_currently
				AND NOT c.deleted
			ORDER BY u.family_name, u.given_name
		`);
		const members = new Map<string, User[]>();
		for (const { team, ...member } of rows) {
			members.set(team, [...(members.get(team) ?? []), member]);
		}
		return members;
	};
}

export function getManyOrganizationalUnitContainers(filters: {
	include?: {
		administrativeType?: string[];
		cityAndMunicipalityTypeBBSR?: string[];
		customCategories?: Record<string, string[]>;
		federalState?: string[];
		guid?: string[];
		level?: number;
		organization: string[];
		organizationalUnitType?: string[];
		terms?: string;
	};
	exclude?: {
		organizationalUnitType?: string[];
		relationPredicate?: string[];
	};
	limit?: number;
	offset?: number;
}) {
	return async (
		connection: DatabaseConnection
	): Promise<Container<OrganizationalUnitPayload>[]> => {
		const conditions = [
			sql.fragment`c.valid_currently`,
			sql.fragment`NOT c.deleted`,
			sql.fragment`c.payload->>'type' = ${payloadTypes.enum.organizational_unit}`
		];
		if (filters.include?.administrativeType?.length) {
			conditions.push(
				sql.fragment`c.payload->'administrativeType' ?| ${sql.array(filters.include.administrativeType, 'text')}`
			);
		}
		if (filters.include?.cityAndMunicipalityTypeBBSR?.length) {
			conditions.push(
				sql.fragment`c.payload->>'cityAndMunicipalityTypeBBSR' = ANY (${sql.array(filters.include.cityAndMunicipalityTypeBBSR, 'text')})`
			);
		}
		if (filters.include?.customCategories) {
			for (const [key, values] of Object.entries(filters.include.customCategories)) {
				if (values.length > 0) {
					conditions.push(
						sql.fragment`c.payload->'category'->${key} ?| ${sql.array(values, 'text')}`
					);
				}
			}
		}
		if (filters.include?.federalState?.length) {
			conditions.push(
				sql.fragment`c.payload->>'federalState' = ANY (${sql.array(filters.include.federalState, 'text')})`
			);
		}
		if (filters.include?.level) {
			conditions.push(sql.fragment`(c.payload->'level')::int = ${filters.include.level}`);
		}
		if (filters.include?.organization?.length) {
			const scopeCondition = sql.fragment`c.organization = ANY (${sql.array(filters.include.organization, 'uuid')})`;
			conditions.push(
				filters.include.guid?.length
					? sql.fragment`(${scopeCondition} OR c.guid = ANY (${sql.array(filters.include.guid, 'uuid')}))`
					: scopeCondition
			);
		}
		if (filters.include?.organizationalUnitType?.length) {
			conditions.push(
				sql.fragment`c.payload->>'organizationalUnitType' = ANY (${sql.array(filters.include.organizationalUnitType, 'text')})`
			);
		}
		if (filters.include?.terms) {
			conditions.push(
				sql.fragment`to_tsquery('german', ${filters.include.terms
					.trim()
					.split(' ')
					.map((t) => `${t}:*`)
					.join(' & ')}) @@ jsonb_to_tsvector('german', c.payload, '["string", "numeric"]')`
			);
		}

		if (filters.exclude?.organizationalUnitType?.length) {
			conditions.push(
				sql.fragment`NOT (payload ? 'organizationalUnitType' AND payload->>'organizationalUnitType' = ANY (${sql.array(filters.exclude.organizationalUnitType, 'text')}))`
			);
		}

		if (filters.exclude?.relationPredicate?.length) {
			conditions.push(
				sql.fragment`NOT EXISTS (SELECT 1 FROM container_relation cr WHERE cr.subject = c.guid AND cr.predicate = ANY (${sql.array(filters.exclude.relationPredicate, 'text')}) AND cr.valid_currently AND NOT cr.deleted)`
			);
		}

		const containerResult = (await connection.any(sql.typeAlias('organizationalUnitContainer')`
			WITH container_result AS (
				SELECT c.*
				FROM container c
				WHERE ${sql.join(conditions, sql.fragment` AND `)}
				ORDER BY c.payload->>'name'
				${filters.limit ? sql.fragment`LIMIT ${filters.limit}` : sql.fragment``}
				${filters.offset ? sql.fragment`OFFSET ${filters.offset}` : sql.fragment``}
			), container_user_result AS (
				SELECT
					c.guid,
					coalesce(json_agg(json_build_object('predicate', cu.predicate, 'subject', cu.subject)) FILTER ( WHERE cu.object IS NOT NULL ), '[]') AS "user"
				FROM container_result c
				LEFT JOIN container_user cu ON c.revision = cu.object
				GROUP BY c.guid
			), container_relation_result AS (
				SELECT
					c.guid,
					coalesce(json_agg(json_build_object('object', cr.object, 'position', cr.position, 'predicate', cr.predicate, 'subject', cr.subject) ORDER BY cr.predicate, cr.position, cr.subject, cr.object) FILTER ( WHERE cr.object IS NOT NULL ), '[]') AS relation
				FROM container_result c
				LEFT JOIN container_relation cr ON c.guid IN (cr.subject, cr.object) AND cr.valid_currently AND NOT cr.deleted
				GROUP BY c.guid
			)
			SELECT c.*, r.relation, u.user
			FROM container_result c
			JOIN container_relation_result r ON c.guid = r.guid
			JOIN container_user_result u ON c.guid = u.guid
			ORDER BY payload->>'level', payload->>'name';
		`)) as Container<OrganizationalUnitPayload>[];
		return enrichContainers(connection, containerResult);
	};
}

export function getAllRelatedOrganizationalUnitContainers(guid: string) {
	return async (
		connection: DatabaseConnection
	): Promise<Container<OrganizationalUnitPayload>[]> => {
		const containerResult = (await connection.any(sql.typeAlias('organizationalUnitContainer')`
			WITH RECURSIVE is_part_of_relation_down(path, is_cycle) AS (
				SELECT ${sql.array([guid], 'uuid')} AS path, false, ${sql.uuid(guid)} AS object
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.subject
					AND cr.predicate IN (${predicates.enum['is-part-of']})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN is_part_of_relation_down r ON cr.object = r.object AND NOT r.is_cycle
				WHERE c.valid_currently
					AND c.payload->>'type' = ${payloadTypes.enum.organizational_unit}
			), is_part_of_relation_up(path, is_cycle) AS (
				SELECT ${sql.array([guid], 'uuid')} AS path, false, ${sql.uuid(guid)} AS subject
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate IN (${predicates.enum['is-part-of']})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN is_part_of_relation_up r ON cr.subject = r.subject AND NOT r.is_cycle
				WHERE c.valid_currently
				  AND c.payload->>'type' = ${payloadTypes.enum.organizational_unit}
			), container_result AS (
				SELECT c.*
				FROM (
					 SELECT path FROM is_part_of_relation_down
					 UNION
					 SELECT path FROM is_part_of_relation_up
				) AS p
				JOIN container c ON c.guid = p.path[array_upper(p.path, 1)]
				WHERE c.valid_currently AND NOT c.deleted
			), container_user_result AS (
				SELECT c.guid, coalesce(json_agg(json_build_object('predicate', cu.predicate, 'subject', cu.subject)) FILTER ( WHERE cu.object IS NOT NULL ), '[]') AS "user"
				FROM container_result c
				LEFT JOIN container_user cu ON c.revision = cu.object
				GROUP BY c.guid
			), container_relation_result AS (
				SELECT c.guid, coalesce(json_agg(json_build_object('object', cr.object, 'position', cr.position, 'predicate', cr.predicate, 'subject', cr.subject) ORDER BY cr.predicate, cr.position, cr.subject, cr.object) FILTER ( WHERE cr.object IS NOT NULL ), '[]') AS relation
				FROM container_result c
				LEFT JOIN container_relation cr ON c.guid IN (cr.subject, cr.object) AND cr.valid_currently AND NOT cr.deleted
				GROUP BY c.guid
			)
			SELECT c.*, r.relation, u.user
			FROM container_result c
			JOIN container_relation_result r ON c.guid = r.guid
			JOIN container_user_result u ON c.guid = u.guid
			ORDER BY payload->>'level', payload->>'name'
		`)) as Container<OrganizationalUnitPayload>[];
		return enrichContainers(connection, containerResult);
	};
}

export function getAllRelatedContainers(
	organizations: string[],
	guid: string | string[],
	relations: string[],
	filters: {
		assignees?: string[];
		availableIn?: string;
		customCategories?: Record<string, string[]>;
		includeGuids?: string[];
		indicatorCategories?: string[];
		organizationalUnits?: string[];
		programTypes?: string[];
		statuses?: string[];
		taskCategories?: string[];
		template?: boolean;
		terms?: string;
		type?: PayloadType[];
	},
	sort: string,
	limit?: number,
	offset?: number
) {
	const guids = Array.isArray(guid) ? guid : [guid];

	return async (connection: DatabaseConnection): Promise<Container[]> => {
		const isPartOfResult = relations.includes(predicates.enum['is-part-of'])
			? await connection.any(sql.typeAlias('relationPath')`
				WITH RECURSIVE is_part_of_relation_down(path, is_cycle) AS (
					SELECT array[c.guid] AS path, false, c.guid AS object
					FROM unnest(${sql.array(guids, 'uuid')}) AS c(guid)
					UNION ALL
					SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
					FROM container c
					JOIN container_relation cr ON c.guid = cr.subject
						AND cr.predicate IN (${predicates.enum['is-part-of']}, ${predicates.enum['is-part-of-measure']}, ${predicates.enum['is-part-of-program']})
					  AND cr.valid_currently
						AND NOT cr.deleted
					JOIN is_part_of_relation_down r ON cr.object = r.object AND NOT r.is_cycle
					WHERE c.valid_currently
				), is_part_of_relation_up(path, is_cycle) AS (
					SELECT array[c.guid] AS path, false, c.guid AS subject
					FROM unnest(${sql.array(guids, 'uuid')}) AS c(guid)
					UNION ALL
					SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
					FROM container c
					JOIN container_relation cr ON c.guid = cr.object
						AND cr.predicate IN (${predicates.enum['is-part-of']}, ${predicates.enum['is-part-of-measure']}, ${predicates.enum['is-part-of-program']})
						AND cr.valid_currently
						AND NOT cr.deleted
					JOIN is_part_of_relation_up r ON cr.subject = r.subject AND NOT r.is_cycle
					WHERE c.valid_currently
				)
				SELECT DISTINCT unnest(path) AS guid FROM (
					SELECT path FROM is_part_of_relation_down
					UNION
					SELECT path FROM is_part_of_relation_up
				) AS is_part_of_relation
			`)
			: [];

		const otherPredicates = relations.filter(
			(predicate) => predicate != predicates.enum['is-part-of']
		);
		const otherRelationResult =
			otherPredicates.length > 0
				? await connection.any(sql.typeAlias('relationPath')`
				SELECT cr.subject, cr.object
				FROM container_relation cr
				WHERE (cr.subject = ANY (${sql.array(guids, 'uuid')}) OR cr.object = ANY (${sql.array(guids, 'uuid')}))
          AND cr.predicate IN (${sql.join(otherPredicates, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
			`)
				: [];

		const containerResult = await connection.any(sql.typeAlias('container')`
			SELECT c.*
			FROM container c ${sort == 'priority' ? sql.fragment`LEFT JOIN task_priority ON guid = task` : sql.fragment``}
			WHERE c.guid IN (${sql.join(
				[...isPartOfResult, ...otherRelationResult, guids].flatMap((r) => Object.values(r)),
				sql.fragment`, `
			)})
				AND ${prepareWhereCondition({ ...filters, organizations })}
			ORDER BY ${prepareOrderByExpression(sort)}
			${limit && Number.isInteger(limit) && limit >= 0 ? sql.fragment`LIMIT ${limit}` : sql.fragment``}
			${offset && Number.isInteger(offset) && offset > 0 ? sql.fragment`OFFSET ${offset}` : sql.fragment``}
		`);

		const objectivesAndEffects = containerResult
			.filter(
				({ payload }) =>
					payload.type == payloadTypes.enum.effect || payload.type == payloadTypes.enum.objective
			)
			.map(({ guid }) => guid);

		const includeIndicators =
			filters.type == undefined ||
			filters.type.length == 0 ||
			filters.type.includes(payloadTypes.enum.indicator);

		const indicatorResult =
			objectivesAndEffects.length > 0 && includeIndicators
				? await connection.any(sql.typeAlias('container')`
				SELECT DISTINCT(c.*)
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate IN (${predicates.enum['is-measured-by']}, ${predicates.enum['is-objective-for']})
					AND cr.subject IN (${sql.join(objectivesAndEffects, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				WHERE c.valid_currently
					AND NOT c.deleted
			`)
				: [];

		const actualDataResult =
			indicatorResult.length > 0
				? await connection.any(sql.typeAlias('container')`
			SELECT *
			FROM container c
			WHERE payload->>'type' = ${payloadTypes.enum.actual_data}
			  AND ${prepareWhereCondition({ organizations, organizationalUnits: filters.organizationalUnits ?? null })}
			  AND payload->>'indicator' IN (${sql.join(
					indicatorResult.map(({ guid }) => guid),
					sql.fragment`, `
				)})
			  AND valid_currently
				AND NOT deleted
		`)
				: [];

		return enrichContainers(
			connection,
			await withUserAndRelation<Container>(connection, [
				...containerResult,
				...indicatorResult,
				...actualDataResult
			])
		);
	};
}

export function getAllRelatedContainersByProgramType(
	organizations: string[],
	programTypes: string[],
	filters: {
		customCategories?: Record<string, string[]>;
		organizationalUnits?: string[];
		template?: boolean;
		terms?: string;
		type?: PayloadType[];
	},
	sort: string,
	limit?: number,
	offset?: number
) {
	return async (connection: DatabaseConnection): Promise<Container[]> => {
		const relationPathResult = await connection.any(sql.typeAlias('relationPath')`
			SELECT co.guid, cr.subject
			FROM container co
			JOIN container_relation cr ON co.guid = cr.object
				AND cr.predicate = ${predicates.enum['is-part-of-program']}
				AND cr.valid_currently
				AND NOT cr.deleted
			WHERE co.organization IN (${sql.join(organizations, sql.fragment`, `)})
				AND co.payload->>'programType' IN (${sql.join(programTypes, sql.fragment`, `)})
				AND co.valid_currently
				AND NOT co.deleted
		`);

		const containerResult =
			relationPathResult.length > 0
				? await connection.any(sql.typeAlias('container')`
					SELECT c.*
					FROM container c
					WHERE c.guid IN (${sql.join(
						relationPathResult.map((r) => Object.values(r)).flat(),
						sql.fragment`, `
					)})
						AND ${prepareWhereCondition({ ...filters, organizations })}
					ORDER BY ${prepareOrderByExpression(sort)}
					${limit && Number.isInteger(limit) && limit >= 0 ? sql.fragment`LIMIT ${limit}` : sql.fragment``}
					${offset && Number.isInteger(offset) && offset > 0 ? sql.fragment`OFFSET ${offset}` : sql.fragment``}
				`)
				: [];

		return enrichContainers(
			connection,
			await withUserAndRelation<Container>(connection, containerResult)
		);
	};
}

// Guids of the indicators in use within the given scopes: those a container
// is measured by or has an objective for, and those actual data reports on.
export function getIndicatorGuidsInUse(
	filters: { organizations?: string[]; organizationalUnits?: string[] },
	actualDataFilters: { organizations?: string[]; organizationalUnits?: string[] | null }
) {
	return async (connection: DatabaseConnection): Promise<string[]> => {
		const result = await connection.any(sql.typeAlias('guid')`
			SELECT cr.object AS guid
			FROM container c
			JOIN container_relation cr ON c.guid = cr.subject
				AND cr.predicate IN (${predicates.enum['is-measured-by']}, ${predicates.enum['is-objective-for']})
				AND cr.valid_currently
				AND NOT cr.deleted
			WHERE ${prepareWhereCondition(filters)}
			UNION
			SELECT (c.payload->>'indicator')::uuid AS guid
			FROM container c
			WHERE ${prepareWhereCondition(actualDataFilters)}
				AND c.payload->>'type' = ${payloadTypes.enum.actual_data}
				AND c.payload->>'indicator' IS NOT NULL
		`);
		return result.map(({ guid }) => guid);
	};
}

export function getAllContainersRelatedToIndicators(
	containers: Array<Container<BinaryIndicatorPayload | IndicatorPayload>>,
	filters: { organizations?: string[]; organizationalUnits?: string[] },
	actualDataFilters: { organizations?: string[]; organizationalUnits?: string[] | null }
) {
	return async (connection: DatabaseConnection): Promise<Container[]> => {
		if (containers.length == 0) {
			return [];
		}

		const sectionResult = await connection.any(sql.typeAlias('guid')`
			SELECT c.guid
			FROM container c
			JOIN container_relation cr ON c.guid = cr.subject AND cr.object = ANY (${sql.array(
				containers.map(({ guid }) => guid),
				'uuid'
			)})
				AND cr.predicate = ${predicates.enum['is-section-of']}
				AND cr.valid_currently
				AND NOT cr.deleted
			WHERE c.valid_currently AND NOT c.deleted
		`);

		const actualDataResult = await connection.any(sql.typeAlias('container')`
			SELECT c.*
			FROM container c
			WHERE ${prepareWhereCondition(actualDataFilters)}
				AND c.payload->>'type' = ${payloadTypes.enum.actual_data}
				AND c.payload->>'indicator' = ANY (${sql.array(
					containers.map(({ guid }) => guid),
					'text'
				)})
		`);

		const objectiveAndEffectResult = await connection.any(sql.typeAlias('guid')`
			SELECT c.guid
			FROM container c
			JOIN container_relation cr ON c.guid = cr.subject
				AND cr.predicate IN (${predicates.enum['is-measured-by']}, ${predicates.enum['is-objective-for']})
				AND cr.valid_currently
				AND NOT cr.deleted
			WHERE ${prepareWhereCondition(filters)}
				AND cr.object = ANY (${sql.array(
					containers.map(({ guid }) => guid),
					'uuid'
				)})
		`);

		const isPartOfResult =
			objectiveAndEffectResult.length > 0
				? await connection.any(sql.typeAlias('guid')`
					WITH RECURSIVE is_part_of_relation(path, is_cycle) AS (
						--Top level items (roots)
						SELECT array[c.guid] AS path, false, c.guid AS subject
						FROM unnest(${sql.array(
							objectiveAndEffectResult.map(({ guid }) => guid),
							'uuid'
						)}) AS c(guid)
						UNION ALL
						SELECT array_append(r.path, c.guid), c.guid = ANY (r.path), c.guid
						FROM container c
						JOIN container_relation cr ON c.guid = cr.object
							AND cr.predicate IN (${sql.join([predicates.enum['is-part-of'], predicates.enum['is-part-of-measure'], predicates.enum['is-part-of-program']], sql.fragment`, `)})
							AND cr.valid_currently
							AND NOT cr.deleted
						JOIN is_part_of_relation r ON cr.subject = r.subject AND NOT r.is_cycle
						WHERE c.valid_currently
							AND NOT c.deleted
					)
					SELECT DISTINCT unnest(path) AS guid FROM is_part_of_relation
				`)
				: [];

		const containerResult = await connection.any(sql.typeAlias('container')`
			SELECT DISTINCT(c.*)
			FROM container c
			WHERE ${prepareWhereCondition({})}
				AND c.guid = ANY (${sql.array(
					[...sectionResult, ...actualDataResult, ...isPartOfResult].map(({ guid }) => guid),
					'uuid'
				)})
		`);

		return enrichContainers(
			connection,
			await withUserAndRelation<Container>(connection, containerResult)
		);
	};
}

// The templates included in the scope, see is-included-in. Visibility is not checked here but by
// filterVisible on the read path.
export function getIncludedTemplateGuids(scopeGuid: string) {
	return async (connection: DatabaseConnection): Promise<string[]> => {
		const result = await connection.any(sql.typeAlias('guid')`
			SELECT DISTINCT inclusion.subject AS guid
			FROM container_relation inclusion
			JOIN container template ON template.guid = inclusion.subject
				AND template.valid_currently
				AND NOT template.deleted
			WHERE inclusion.object = ${scopeGuid}
				AND inclusion.predicate = ${predicates.enum['is-included-in']}
				AND inclusion.valid_currently
				AND NOT inclusion.deleted
		`);

		return result.map(({ guid }) => guid);
	};
}

// The homes of a template, in whose context alone it is edited, see isEditableIn
// in $lib/templateScopes: the containers it lies below along the hierarchy
// relations, and the programs or measures that provide its topmost template, or
// else the organizational unit or organization the template belongs to. Inclusion
// makes no home. Nothing for a container that is no template. Visibility is not
// checked, since only guids are returned.
export function getTemplateHomeGuids(guid: string) {
	return async (connection: DatabaseConnection): Promise<string[]> => {
		const result = await connection.any(sql.typeAlias('guid')`
			WITH RECURSIVE ancestor(path, is_cycle, guid) AS (
				SELECT ARRAY[c.guid], false, c.guid
				FROM container c
				WHERE c.guid = ${guid}
					AND c.valid_currently
					AND NOT c.deleted
					AND c.payload->>'template' = 'true'
				UNION ALL
				SELECT array_append(a.path, c.guid), c.guid = ANY (a.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate IN (${sql.join(hierarchyPredicates, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN ancestor a ON cr.subject = a.guid AND NOT a.is_cycle
				WHERE c.valid_currently
					AND NOT c.deleted
			), chain AS (
				SELECT DISTINCT unnest(path) AS guid FROM ancestor
			), provider AS (
				SELECT DISTINCT cr.object AS guid
				FROM container_relation cr
				JOIN chain ON cr.subject = chain.guid
				WHERE cr.predicate = ${predicates.enum['is-provided-by']}
					AND cr.valid_currently
					AND NOT cr.deleted
			)
			SELECT guid FROM chain WHERE guid <> ${guid}
			UNION
			SELECT guid FROM provider
			UNION
			SELECT coalesce(c.organizational_unit, c.organization) AS guid
			FROM container c
			JOIN chain ON chain.guid = c.guid
			WHERE c.guid = ${guid}
				AND c.valid_currently
				AND NOT c.deleted
				AND NOT EXISTS (SELECT 1 FROM provider)
		`);

		return result.map(({ guid }) => guid);
	};
}

// Containers brought into the given adopters' scope by adoption: the adopted
// programs themselves plus everything recursively contained in them. Neither
// adoptability nor visibility are checked here; the former is enforced when
// the relation is created, the latter by filterVisible on the read path.
export function getAdoptedContainerGuids(adopterGuids: string[]) {
	return async (connection: DatabaseConnection): Promise<string[]> => {
		if (adopterGuids.length === 0) {
			return [];
		}

		const predicate = [
			predicates.enum['is-part-of'],
			predicates.enum['is-part-of-measure'],
			predicates.enum['is-part-of-program'],
			predicates.enum['is-section-of']
		];

		const result = await connection.any(sql.typeAlias('guid')`
			WITH RECURSIVE adopted(guid) AS (
				SELECT DISTINCT cr.subject AS guid
				FROM container_relation cr
				JOIN container c ON c.guid = cr.subject AND c.valid_currently AND NOT c.deleted
				WHERE cr.predicate = ${predicates.enum['is-adopted-by']}
					AND cr.object = ANY (${sql.array(adopterGuids, 'uuid')})
					AND cr.valid_currently
					AND NOT cr.deleted
			), relation(path, is_cycle, object) AS (
				SELECT ARRAY[a.guid], false, a.guid FROM adopted a
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY (r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.subject
					AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN relation r ON cr.object = r.object AND NOT r.is_cycle
				WHERE c.valid_currently
			)
			SELECT DISTINCT unnest(path) AS guid FROM relation
		`);

		return result.map(({ guid }) => guid);
	};
}

export function getAllContainersRelatedToProgram(
	guid: string,
	filters: {
		customCategories?: Record<string, string[]>;
		statuses?: string[];
		template?: boolean;
		terms?: string;
		type?: PayloadType[];
	},
	sort: string
) {
	return async (connection: DatabaseConnection): Promise<Container[]> => {
		const predicate = [
			predicates.enum['is-part-of'],
			predicates.enum['is-part-of-measure'],
			predicates.enum['is-part-of-program'],
			predicates.enum['is-section-of']
		];

		const relationPathResult = await connection.any(sql.typeAlias('relationPath')`
			WITH RECURSIVE relation(path, is_cycle) AS (
				SELECT ${sql.array([guid], 'uuid')} AS path, false, ${sql.uuid(guid)} AS object
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.subject
					AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN relation r ON cr.object = r.object AND NOT r.is_cycle
				WHERE c.valid_currently
			)
			SELECT DISTINCT unnest(path) FROM relation
		`);

		const containerResult =
			relationPathResult.length > 0
				? await connection.any(sql.typeAlias('container')`
					SELECT c.*
					FROM container c
					${sort == 'priority' ? sql.fragment`LEFT JOIN task_priority ON guid = task` : sql.fragment``}
					WHERE c.guid IN (${sql.join(
						relationPathResult.flatMap((r) => Object.values(r)),
						sql.fragment`, `
					)})
						AND ${prepareWhereCondition(filters)}
					ORDER BY ${prepareOrderByExpression(sort)};
				`)
				: [];

		const objectivesAndEffects = containerResult
			.filter(
				({ payload }) =>
					payload.type == payloadTypes.enum.effect || payload.type == payloadTypes.enum.objective
			)
			.map(({ guid }) => guid);

		const includeIndicators =
			filters.type == undefined ||
			filters.type.length == 0 ||
			filters.type.includes(payloadTypes.enum.indicator);

		const indicatorResult =
			objectivesAndEffects.length > 0 && includeIndicators
				? await connection.any(sql.typeAlias('container')`
				SELECT DISTINCT(c.*)
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate IN (${predicates.enum['is-measured-by']}, ${predicates.enum['is-objective-for']})
					AND cr.subject IN (${sql.join(objectivesAndEffects, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				WHERE c.valid_currently
					AND NOT c.deleted
			`)
				: [];

		return enrichContainers(
			connection,
			await withUserAndRelation<Container>(connection, [...containerResult, ...indicatorResult])
		);
	};
}

export function getAllContainersRelatedToMeasure(
	guid: string,
	filters: {
		assignees?: string[];
		customCategories?: Record<string, string[]>;
		taskCategories?: string[];
		template?: boolean;
		terms?: string;
		type?: PayloadType[];
	},
	sort: string
) {
	return async (connection: DatabaseConnection): Promise<Container[]> => {
		const predicate = [
			predicates.enum['is-part-of'],
			predicates.enum['is-part-of-measure'],
			predicates.enum['is-part-of-program'],
			predicates.enum['is-section-of']
		];

		const relationPathResult = await connection.any(sql.typeAlias('relationPath')`
			WITH RECURSIVE is_part_of_relation_down(path, is_cycle) AS (
				SELECT ${sql.array([guid], 'uuid')} AS path, false, ${sql.uuid(guid)} AS object
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.subject
					AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN is_part_of_relation_down r ON cr.object = r.object AND NOT r.is_cycle
				WHERE c.valid_currently
			), is_part_of_relation_up(path, is_cycle) AS (
				SELECT ${sql.array([guid], 'uuid')} AS path, false, ${sql.uuid(guid)} AS subject
				UNION ALL
				SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				JOIN is_part_of_relation_up r ON cr.subject = r.subject AND NOT r.is_cycle
				WHERE c.valid_currently
			)
			SELECT DISTINCT unnest(path) FROM (
				SELECT path FROM is_part_of_relation_down
				UNION
				SELECT path FROM is_part_of_relation_up
			) AS is_part_of_relation
		`);

		const otherPredicate = [
			predicates.enum['contributes-to'],
			predicates.enum['is-consistent-with'],
			predicates.enum['is-duplicate-of'],
			predicates.enum['is-equivalent-to'],
			predicates.enum['is-inconsistent-with'],
			predicates.enum['is-prerequisite-for']
		];
		const otherRelationResult = await connection.any(sql.typeAlias('relationPath')`
			SELECT cr.subject, cr.object
			FROM container_relation cr
			WHERE (cr.subject = ${guid} OR cr.object = ${guid})
        AND cr.predicate IN (${sql.join(otherPredicate, sql.fragment`, `)})
				AND cr.valid_currently
				AND NOT cr.deleted
		`);

		const containerResult =
			[...relationPathResult, ...otherRelationResult].length > 0
				? await connection.any(sql.typeAlias('container')`
					SELECT c.*
					FROM container c
					${sort == 'priority' ? sql.fragment`LEFT JOIN task_priority ON guid = task` : sql.fragment``}
					WHERE c.guid IN (${sql.join(
						[...relationPathResult, ...otherRelationResult].flatMap((r) => Object.values(r)),
						sql.fragment`, `
					)})
						AND ${prepareWhereCondition(filters)}
					ORDER BY ${prepareOrderByExpression(sort)};
				`)
				: [];

		const effects = containerResult
			.filter(({ payload }) => payload.type == payloadTypes.enum.effect)
			.map(({ guid }) => guid);

		const includeIndicators =
			filters.type == undefined ||
			filters.type.length == 0 ||
			filters.type.includes(payloadTypes.enum.indicator);

		const indicatorResult =
			effects.length > 0 && includeIndicators
				? await connection.any(sql.typeAlias('container')`
				SELECT DISTINCT(c.*)
				FROM container c
				JOIN container_relation cr ON c.guid = cr.object
					AND cr.predicate = ${predicates.enum['is-measured-by']}
					AND cr.subject IN (${sql.join(effects, sql.fragment`, `)})
					AND cr.valid_currently
					AND NOT cr.deleted
				WHERE c.valid_currently
					AND NOT c.deleted
			`)
				: [];

		return enrichContainers(
			connection,
			await withUserAndRelation<Container>(connection, [...containerResult, ...indicatorResult])
		);
	};
}

// Everything the user takes part in: the contents of the areas and the areas
// the user has a role on, the containers granting rows to one of the user's
// teams, and the tasks assigned to the user.
export function getAllContainersRelatedToUser(guid: string) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload>[]> => {
		const containerResult = await connection.any(sql.typeAlias('anyContainer')`
			WITH subjects AS (
				SELECT ${guid}::uuid AS guid
				UNION
				SELECT t.guid
				FROM container_user cu
				JOIN container t ON t.revision = cu.object
					AND t.valid_currently AND NOT t.deleted
					AND t.payload->>'type' = ${payloadTypes.enum.organizational_unit}
					AND t.payload->>'organizationalUnitType' = ${organizationalUnitType.enum['organizational_unit_type.team']}
				WHERE cu.subject = ${guid} AND cu.predicate = ${predicates.enum['is-member-of']}
			)
			SELECT c.* FROM container c
			JOIN container m ON c.managed_by = m.guid
			JOIN container_user cu ON cu.subject = ${guid}
				AND cu.predicate = ${predicates.enum['is-member-of']}
				AND cu.object = m.revision
				AND m.valid_currently
				AND NOT m.deleted
			WHERE c.payload->>'type' IN ('measure', 'program', 'simple_measure')
			  AND c.valid_currently
				AND NOT c.deleted
			UNION
			SELECT c.* FROM container c
			JOIN container_grant g ON g.object = c.guid
				AND g.subject IN (SELECT guid FROM subjects WHERE guid <> ${guid})
			WHERE c.payload->>'type' IN ('measure', 'program', 'simple_measure')
				AND c.valid_currently
				AND NOT c.deleted
			UNION
			SELECT c.* FROM container c
			JOIN container_user cu ON cu.subject = ${guid}
				AND cu.predicate = 'is-member-of'
				AND cu.object = c.revision
				AND c.payload->>'type' IN ('organization', 'organizational_unit')
				AND c.valid_currently
				AND NOT c.deleted
			UNION
			SELECT c.* FROM container c
			WHERE c.valid_currently
				AND NOT c.deleted
				AND c.payload->'assignee' ? ${guid}
			ORDER BY valid_from DESC
		`);
		return enrichContainers(connection, await withUserAndRelation(connection, containerResult));
	};
}

async function insertManyContainerRelations(
	relations: ReadonlyArray<Relation>,
	connection: DatabaseConnection | DatabaseTransactionConnection
) {
	if (relations.length === 0) {
		return [];
	}

	const values = relations.map((r) => [r.object, r.position, r.predicate, r.subject]);
	return connection.any(sql.typeAlias('relation')`
		INSERT INTO container_relation (object, position, predicate, subject)
		SELECT *
		FROM ${sql.unnest(values, ['uuid', 'int4', 'text', 'uuid'])}
		ON CONFLICT (object, predicate, subject) WHERE valid_currently DO NOTHING
		RETURNING *
	`);
}

function affectedContainerGuids(relations: ReadonlyArray<Relation>) {
	const affectedGuids = new Set<string>();
	for (const { object, subject } of relations) {
		affectedGuids.add(object);
		affectedGuids.add(subject);
	}
	return [...affectedGuids];
}

async function enqueueContainerUpserts(guids: ReadonlyArray<string>) {
	const timestamp = new Date().toISOString();
	await enqueueIndexingEvents(guids.map((guid) => ({ action: 'upsert', guid, timestamp })));
}

export function createManyContainerRelations(relations: ReadonlyArray<Relation>) {
	return async (connection: DatabaseConnection) => {
		const result = await connection.transaction((txConnection) =>
			insertManyContainerRelations(relations, txConnection)
		);

		await enqueueContainerUpserts(affectedContainerGuids(result));

		return result;
	};
}

async function updateManyContainerRelationsInTransaction(
	relations: ReadonlyArray<Relation>,
	connection: DatabaseTransactionConnection
) {
	const values = relations.map((r) => [r.object, r.position, r.predicate, r.subject]);
	await connection.query(sql.typeAlias('void')`
				UPDATE container_relation cr
				SET valid_currently = false
				FROM ${sql.unnest(values, ['uuid', 'int4', 'text', 'uuid'])} AS u(object, position, predicate, subject)
				WHERE cr.object = u.object
				  AND cr.predicate = u.predicate
				  AND cr.subject = u.subject
					AND cr.valid_currently
			`);
	return insertManyContainerRelations(relations, connection);
}

export function updateManyContainerRelations(relations: ReadonlyArray<Relation>) {
	return async (connection: DatabaseConnection) => {
		const result = await connection.transaction((txConnection) =>
			updateManyContainerRelationsInTransaction(relations, txConnection)
		);

		await enqueueContainerUpserts(affectedContainerGuids(result));

		return result;
	};
}

async function deleteManyContainerRelationsInTransaction(
	relations: ReadonlyArray<Relation>,
	connection: DatabaseTransactionConnection
) {
	const values = relations.map((r) => [r.object, r.position, r.predicate, r.subject]);
	await connection.query(sql.typeAlias('void')`
				UPDATE container_relation cr
				SET valid_currently = false
				FROM ${sql.unnest(values, ['uuid', 'int4', 'text', 'uuid'])} AS u(object, position, predicate, subject)
				WHERE cr.object = u.object AND cr.predicate = u.predicate AND cr.subject = u.subject
			`);
	await connection.query(sql.typeAlias('void')`
				INSERT INTO container_relation (object, position, predicate, subject, deleted)
				SELECT *, true
				FROM ${sql.unnest(values, ['uuid', 'int4', 'text', 'uuid'])}
			`);
}

export function deleteManyContainerRelations(relations: ReadonlyArray<Relation>) {
	return async (connection: DatabaseConnection) => {
		await connection.transaction((txConnection) =>
			deleteManyContainerRelationsInTransaction(relations, txConnection)
		);

		await enqueueContainerUpserts(affectedContainerGuids(relations));
	};
}

export type AfterContainerRelationsChanged = (
	connection: DatabaseTransactionConnection
) => Promise<void>;

// Removes and upserts relations in one transaction. afterChange runs inside
// the transaction, and indexing events are enqueued only after it committed,
// so the worker never indexes a state that could still be rolled back.
export function changeManyContainerRelations(
	{ removed, upserted }: { removed: ReadonlyArray<Relation>; upserted: ReadonlyArray<Relation> },
	{ afterChange }: { afterChange?: AfterContainerRelationsChanged } = {}
) {
	return async (connection: DatabaseConnection) => {
		await connection.transaction(async (txConnection) => {
			if (removed.length > 0) {
				await deleteManyContainerRelationsInTransaction(removed, txConnection);
			}
			if (upserted.length > 0) {
				await updateManyContainerRelationsInTransaction(upserted, txConnection);
			}
			await afterChange?.(txConnection);
		});

		await enqueueContainerUpserts(affectedContainerGuids([...removed, ...upserted]));
	};
}

export function getAllDirectContainerRelations(guid: string) {
	return async (connection: DatabaseConnection) => {
		return await connection.any(sql.typeAlias('relation')`
			SELECT object, position, predicate, subject
			FROM container_relation
			WHERE (subject = ${guid} OR object = ${guid})
				AND valid_currently
			  AND NOT deleted
		`);
	};
}

export function createUser(user: User) {
	return async (connection: DatabaseConnection) => {
		return await connection.one(sql.typeAlias('user')`
			INSERT INTO "user" (family_name, given_name, realm, guid, settings)
			VALUES (${user.family_name}, ${user.given_name}, ${user.realm}, ${user.guid}, ${sql.jsonb(user.settings)})
			RETURNING *
		`);
	};
}

export function createOrUpdateUser(user: User, ignoreSettingsOnUpdate: boolean = false) {
	return async (connection: DatabaseConnection) => {
		return await connection.one(sql.typeAlias('user')`
			INSERT INTO "user" (family_name, given_name, realm, guid, settings)
			VALUES (${user.family_name}, ${user.given_name}, ${user.realm}, ${user.guid}, ${sql.jsonb(user.settings)})
			ON CONFLICT (guid) DO UPDATE SET family_name = ${user.family_name}, given_name = ${user.given_name} ${ignoreSettingsOnUpdate ? sql.fragment`` : sql.fragment`, settings = ${sql.jsonb(user.settings)}`}
			RETURNING *
		`);
	};
}

export function getUser(subject: string) {
	return async (connection: DatabaseConnection) => {
		return await connection.one(sql.typeAlias('user')`
			SELECT * FROM "user" WHERE guid = ${subject}
		`);
	};
}

// Like getUser, but for subjects that may have no row yet, such as a Keycloak
// user who has never signed in to the web application.
export function findUser(subject: string) {
	return async (connection: DatabaseConnection) => {
		return await connection.maybeOne(sql.typeAlias('user')`
			SELECT * FROM "user" WHERE guid = ${subject}
		`);
	};
}

export function getAllRelatedUsers(guid: string, predicates: Predicate[]) {
	return async (connection: DatabaseConnection) => {
		return await connection.any(sql.typeAlias('user')`
			SELECT DISTINCT u.*
			FROM "user" u
			JOIN container_user cu ON u.guid = cu.subject AND cu.predicate IN (${sql.join(
				predicates,
				sql.fragment`, `
			)})
			JOIN container c ON cu.object = c.revision AND c.valid_currently
			WHERE c.guid = ${guid}
			ORDER BY family_name, given_name
		`);
	};
}

export function getAllRelatedUsersByContainers(guids: string[], predicates: readonly Predicate[]) {
	return async (connection: DatabaseConnection): Promise<ReadonlyArray<User>> => {
		if (guids.length === 0 || predicates.length === 0) {
			return [];
		}

		return await connection.any(sql.typeAlias('user')`
			SELECT DISTINCT u.*
			FROM "user" u
			JOIN container_user cu ON u.guid = cu.subject AND cu.predicate IN (${sql.join(
				predicates,
				sql.fragment`, `
			)})
			JOIN container c ON cu.object = c.revision AND c.valid_currently
			WHERE c.guid = ANY(${sql.array(guids, 'uuid')})
			ORDER BY family_name, given_name
		`);
	};
}
export function bulkUpdateOrganization(container: Container<AnyPayload>, organization: string) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			const predicate = [
				predicates.enum['is-part-of'],
				predicates.enum['is-part-of-measure'],
				predicates.enum['is-part-of-program'],
				predicates.enum['is-section-of']
			];
			await txConnection.query(sql.typeAlias('void')`
				WITH RECURSIVE descendant(path, is_cycle) AS (
					SELECT ${sql.array([container.guid], 'uuid')} AS path, false, ${sql.uuid(container.guid)} AS object
					UNION ALL
					SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
					FROM container c
					JOIN container_relation cr ON c.guid = cr.subject
						AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
						AND cr.valid_currently
						AND NOT cr.deleted
					JOIN descendant r ON cr.object = r.object AND NOT r.is_cycle
					WHERE c.valid_currently
				)
				UPDATE container
				SET organization = ${organization}
				WHERE guid IN (SELECT DISTINCT unnest(path) AS guid FROM descendant)
					AND organization = ${container.organization}
					AND valid_currently
					AND NOT deleted
			`);
		});
	};
}

export function bulkUpdateOrganizationalUnit(
	container: Container<AnyPayload>,
	organizationalUnit: string | null
) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			const predicate = [
				predicates.enum['is-part-of'],
				predicates.enum['is-part-of-measure'],
				predicates.enum['is-part-of-program'],
				predicates.enum['is-section-of']
			];
			await txConnection.query(sql.typeAlias('void')`
				WITH RECURSIVE descendant(path, is_cycle) AS (
					SELECT ${sql.array([container.guid], 'uuid')} AS path, false, ${sql.uuid(container.guid)} AS object
					UNION ALL
					SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
					FROM container c
					JOIN container_relation cr ON c.guid = cr.subject
						AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
						AND cr.valid_currently
						AND NOT cr.deleted
					JOIN descendant r ON cr.object = r.object AND NOT r.is_cycle
					WHERE c.valid_currently
				)
				UPDATE container
				SET organizational_unit = ${organizationalUnit}
				WHERE guid IN (SELECT DISTINCT unnest(path) AS guid FROM descendant)
					AND ${container.organizational_unit === null ? sql.fragment`organizational_unit IS NULL` : sql.fragment`organizational_unit = ${container.organizational_unit}`}
					AND valid_currently
					AND NOT deleted
			`);
		});
	};
}

export function bulkUpdateManagedBy(container: Container<AnyPayload>, managedBy: string) {
	return async (connection: DatabaseConnection) => {
		return connection.transaction(async (txConnection) => {
			// Descendants only: ancestors (e.g. the parent measure of a sub-measure)
			// must not follow a team assigned further down the hierarchy.
			const predicate = [
				predicates.enum['is-part-of'],
				predicates.enum['is-part-of-measure'],
				predicates.enum['is-part-of-program'],
				predicates.enum['is-section-of']
			];
			await txConnection.query(sql.typeAlias('void')`
				WITH RECURSIVE descendant(path, is_cycle) AS (
					SELECT ${sql.array([container.guid], 'uuid')} AS path, false, ${sql.uuid(container.guid)} AS object
					UNION ALL
					SELECT array_append(r.path, c.guid), c.guid = ANY(r.path), c.guid
					FROM container c
					JOIN container_relation cr ON c.guid = cr.subject
						AND cr.predicate IN (${sql.join(predicate, sql.fragment`, `)})
						AND cr.valid_currently
						AND NOT cr.deleted
					JOIN descendant r ON cr.object = r.object AND NOT r.is_cycle
					WHERE c.valid_currently
				)
				UPDATE container
				SET managed_by = ${managedBy}
				WHERE guid IN (SELECT DISTINCT unnest(path) AS guid FROM descendant)
					AND managed_by = ${container.managed_by[0]}
					AND valid_currently
					AND NOT deleted
			`);
		});
	};
}

export function createOrUpdateTaskPriority(taskPriority: TaskPriority[]) {
	return async (connection: DatabaseConnection) => {
		const taskPriorityValues = taskPriority.map(({ priority, task }) => [priority, task]);
		const tasks = taskPriority.map(({ task }) => task);

		await connection.transaction(async (txConnection) => {
			await txConnection.query(sql.typeAlias('void')`
				DELETE FROM task_priority WHERE task IN (${sql.join(tasks, sql.fragment`,`)})
			`);
			await txConnection.query(sql.typeAlias('void')`
				INSERT INTO task_priority (priority, task)
				SELECT *
				FROM ${sql.unnest(taskPriorityValues, ['int4', 'uuid'])}
			`);
		});

		await enqueueContainerUpserts(tasks);
	};
}

export function getManySpatialFeatures(guid: string[]) {
	return async (connection: DatabaseConnection) => {
		return connection.any(sql.typeAlias('spatialFeature')`
			SELECT geom::json, guid FROM spatial_feature WHERE guid = ANY (${sql.array(guid, 'uuid')})
		`);
	};
}

const administrativeArea = z
	.object({
		city_and_municipality_type: z.string().nullable(),
		geom: z.object({}).passthrough(),
		guid: z.string().uuid(),
		name: z.string(),
		official_municipality_key: z.string().nullable(),
		official_regional_code: z.string()
	})
	.transform((v) => ({
		boundary: { geometry: v.geom, id: v.guid, type: 'Feature' },
		cityAndMunicipalityTypeBBSR: v.city_and_municipality_type,
		nameOSM: v.name,
		officialMunicipalityKey: v.official_municipality_key,
		officialRegionalCode: v.official_regional_code
	}));

export function getAdministrativeAreasByName(name: string) {
	return async (connection: DatabaseConnection) => {
		return connection.any(sql.type(administrativeArea)`
			SELECT DISTINCT ON (osm.name)
				sf.geom::jsonb,
				sf.guid,
				osm.name,
				bbsr.city_and_municipality_type,
				COALESCE(
					osm.official_municipality_key,
					bbsr.official_municipality_key
				) AS official_municipality_key,
				osm.official_regional_code
			FROM administrative_area_open_street_map osm
			JOIN spatial_feature sf ON osm.boundary = sf.guid
			LEFT JOIN administrative_area_bbsr bbsr USING (official_regional_code)
			WHERE osm.official_regional_code IS NOT NULL
				AND regexp_replace(osm.name, '^(Landkreis|Kreis)\\s+', '') ILIKE ${name + '%'}
			ORDER BY osm.name, osm.valid_from DESC
		`);
	};
}

export function getAdministrativeAreaByGeometry(geometry: string) {
	return async (connection: DatabaseConnection) => {
		return connection.maybeOne(sql.type(administrativeArea)`
			SELECT
				sf.geom::jsonb,
				sf.guid,
				osm.name,
				bbsr.city_and_municipality_type,
				COALESCE(
					osm.official_municipality_key,
					bbsr.official_municipality_key
				) AS official_municipality_key,
				osm.official_regional_code
			FROM administrative_area_open_street_map osm
			JOIN spatial_feature sf ON osm.boundary = sf.guid
			LEFT JOIN administrative_area_bbsr bbsr USING (official_regional_code)
			WHERE osm.boundary = ${geometry}::uuid
			ORDER BY osm.valid_from DESC
			LIMIT 1
		`);
	};
}

export function getIndicatorDataWegweiserKommune(spatialReference: string, friendlyUrl: string) {
	return async (connection: DatabaseConnection) => {
		return await connection.maybeOne(sql.typeAlias('indicatorData')`
			SELECT DISTINCT ON (d.indicator_id) d.*, i.source
			FROM indicator_data_wegweiser_kommune d
			JOIN indicator_wegweiser_kommune i ON i.id = d.indicator_id
			WHERE d.spatial_reference = ${spatialReference}
			  AND i.friendly_url = ${friendlyUrl}
			ORDER BY d.indicator_id, d.valid_from DESC
		`);
	};
}

// Indicators of other sources may end their reference in the key of an indicator
// of the Wegweiser Kommune, so only references to it count.
export function getManyIndicatorDataWegweiserKommune(spatialReference: string) {
	return async (connection: DatabaseConnection) => {
		return await connection.any(sql.typeAlias('indicatorDataWithGuidAndTitle')`
			SELECT DISTINCT ON (d.indicator_id) d.*, i.source, c.guid AS indicator_guid, c.payload->>'title' AS indicator_title
			FROM indicator_data_wegweiser_kommune d
			JOIN indicator_wegweiser_kommune i ON i.id = d.indicator_id
			JOIN container c ON split_part(c.payload->>'externalReference', '/', -1) = i.friendly_url
				AND c.payload->>'externalReference' LIKE 'https://www.wegweiser-kommune.de/%'
				AND c.payload->>'type' = ${payloadTypes.enum.indicator}
				AND c.valid_currently
			WHERE d.spatial_reference = ${spatialReference}
			ORDER BY d.indicator_id, d.valid_from DESC
		`);
	};
}

export function setUp(name: string, realm: string) {
	return async (connection: DatabaseConnection) => {
		return await createContainer({
			managed_by: ['00000000-0000-0000-0000-000000000000'],
			organization: '00000000-0000-0000-0000-000000000000',
			organizational_unit: null,
			// the schema fills in the workspaces it shows by default
			payload: organizationPayload.parse({
				default: true,
				description: '',
				favorite: [],
				imageReplacesName: false,
				name,
				propertiesConfiguration: {},
				showPlatformFavorite: true,
				type: payloadTypes.enum.organization,
				useAnalytics: true,
				visibility: visibility.enum.public
			}),
			realm,
			relation: [],
			user: []
		})(connection);
	};
}
