import { error } from '@sveltejs/kit';
import {
	NotFoundError,
	type DatabaseConnection,
	type DatabaseTransactionConnection,
	UniqueIntegrityConstraintViolationError
} from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import { z } from 'zod';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions } from '$lib/features';
import {
	grantForNewContainer,
	isTemplateContainer,
	type NewContainer,
	newContainer,
	predicates,
	type Container,
	type AnyPayload
} from '$lib/models';
import {
	isHierarchyPredicate,
	isInclusionRelationPredicate,
	isServerOwnedCopyRelationPredicate,
	isStructuralPredicate,
	mayHaveStructuralParent
} from '$lib/relations';
import { isTemplateScope, requiresScopedTemplate } from '$lib/templateScopes';
import type { NewContainerWithGuid } from '$lib/server/containerCopyPlan';
import {
	createContainer,
	createManyContainers,
	getContainerByGuid,
	type AfterContainerCreated
} from '$lib/server/db';
import { enqueueIndexingEvents } from '$lib/server/indexingQueue';
import type { User } from '$lib/stores';

export type ContainerCreationErrorKind =
	'bad_request' | 'copy_invalid' | 'forbidden' | 'invalid_container' | 'scoped_template_required';

export class ContainerCreationError extends Error {
	constructor(
		public readonly kind: ContainerCreationErrorKind,
		public readonly validationError?: z.ZodError,
		// The position of the container that failed among several created
		// together.
		public readonly index?: number
	) {
		super(kind);
		this.name = 'ContainerCreationError';
	}
}

// Answers a failed creation with the matching HTTP error, or throws again
// what is not a creation error.
export function containerCreationHttpError(caught: unknown): never {
	if (caught instanceof ContainerCreationError) {
		if (caught.kind === 'invalid_container') error(422, caught.validationError!);
		if (caught.kind === 'copy_invalid') {
			error(422, { message: unwrapFunctionStore(_)('error.copy_invalid') });
		}
		if (caught.kind === 'scoped_template_required') {
			error(422, { message: unwrapFunctionStore(_)('error.scoped_template_required') });
		}
		if (caught.kind === 'forbidden') {
			error(403, { message: unwrapFunctionStore(_)('error.forbidden') });
		}
		error(422, { message: unwrapFunctionStore(_)('error.bad_request') });
	}
	if (
		caught instanceof UniqueIntegrityConstraintViolationError &&
		(caught.constraint === 'container_payload_organization_slug_key' ||
			caught.constraint === 'container_payload_organizational_unit_slug_key')
	) {
		error(409, { message: unwrapFunctionStore(_)('error.slug_not_available') });
	}
	if (
		caught instanceof UniqueIntegrityConstraintViolationError &&
		caught.constraint === 'container_guid_key'
	) {
		error(409, { message: unwrapFunctionStore(_)('error.guid_not_available') });
	}
	throw caught;
}

// Validates a new container and checks that the user may create it. The
// returned container carries its creator and is ready to be persisted, either
// alone by createAuthorizedContainer or with others by createManyContainers.
export function authorizeNewContainer({
	data,
	features,
	pending = new Set(),
	user
}: {
	data: unknown;
	features: string[];
	// Guids of containers created along with this one; relations may point to
	// them although they don't exist yet.
	pending?: ReadonlySet<string>;
	user: User;
}) {
	const parseResult = newContainer.safeParse(data);
	if (!parseResult.success) {
		throw new ContainerCreationError('invalid_container', parseResult.error);
	}

	if (
		parseResult.data.relation.some(({ predicate }) => isServerOwnedCopyRelationPredicate(predicate))
	) {
		throw new ContainerCreationError('copy_invalid');
	}

	// A template is included in a scope only after it exists, see is-included-in.
	if (parseResult.data.relation.some(({ predicate }) => isInclusionRelationPredicate(predicate))) {
		throw new ContainerCreationError('bad_request');
	}

	if (
		!mayHaveStructuralParent(parseResult.data.payload.type) &&
		parseResult.data.relation.some(({ predicate }) => isStructuralPredicate(predicate))
	) {
		throw new ContainerCreationError('bad_request');
	}

	if (
		createFeatureDecisions(features).useTemplateWorkspaces() &&
		requiresScopedTemplate(parseResult.data)
	) {
		throw new ContainerCreationError('scoped_template_required');
	}

	const ability = defineAbilityFor(user);

	const providedByRelations = parseResult.data.relation.filter(
		({ predicate }) => predicate === predicates.enum['is-provided-by']
	);
	const providerGuid = providedByRelations[0]?.object;
	if (providedByRelations.length > 0) {
		const [providedBy] = providedByRelations;
		if (
			providedByRelations.length !== 1 ||
			providedBy.subject !== undefined ||
			providerGuid === undefined ||
			!('template' in parseResult.data.payload) ||
			parseResult.data.payload.template !== true
		) {
			throw new ContainerCreationError('bad_request');
		}
	}

	return async (connection: DatabaseConnection): Promise<NewContainer> => {
		if (providerGuid !== undefined) {
			let scope: Container<AnyPayload>;
			try {
				scope = await getContainerByGuid(providerGuid)(connection);
			} catch (error) {
				if (error instanceof NotFoundError) {
					throw new ContainerCreationError('bad_request');
				}
				throw error;
			}

			if (!isTemplateScope(scope) || scope.organization !== parseResult.data.organization) {
				throw new ContainerCreationError('bad_request');
			}
			if (ability.cannot('read', scope) || ability.cannot('update', scope)) {
				throw new ContainerCreationError('forbidden');
			}
		}

		// Creating happens within a parent, whose computed grants decide: the
		// container the new one is part of, otherwise its area. Only sysadmins
		// create containers without a parent, such as organizations.
		const parentGuid =
			parseResult.data.relation.find(
				({ object, predicate }) => object !== undefined && isHierarchyPredicate(predicate)
			)?.object ??
			parseResult.data.organizational_unit ??
			parseResult.data.organization;
		// Grants derive from a parent that exists already.
		if (pending.has(parentGuid)) {
			throw new ContainerCreationError('bad_request');
		}
		let parent: Container<AnyPayload> | undefined;
		try {
			parent = await getContainerByGuid(parentGuid)(connection);
		} catch (error) {
			if (!(error instanceof NotFoundError)) {
				throw error;
			}
		}
		// The submitted container is tested with the grants derived from its
		// parent. Without a resolvable parent there are no grants, so only the
		// unconditional sysadmin rule passes; the persisted scope must be the one
		// the parent was authorized for.
		if (
			(parent && parseResult.data.organization !== parent.organization) ||
			ability.cannot('create', {
				...parseResult.data,
				...(parent ? { user_grant: grantForNewContainer(parent) } : {})
			})
		) {
			throw new ContainerCreationError('forbidden');
		}

		// Any structural parent can make the new container part of a template,
		// even when a different parent supplies its grants.
		const structuralParents = new Set(
			parseResult.data.relation.flatMap(({ object, predicate, subject }) =>
				object !== undefined &&
				(subject === undefined || subject === parseResult.data.guid) &&
				isStructuralPredicate(predicate)
					? [object]
					: []
			)
		);
		let inTemplate = false;

		// A relation must not reveal or link a container the user may not read,
		// which is therefore refused like one that does not exist.
		const ends = new Set(
			parseResult.data.relation.flatMap(({ object, subject }) => [object, subject])
		);
		for (const guid of ends) {
			if (guid === undefined || pending.has(guid)) {
				continue;
			}
			let container: Container<AnyPayload>;
			try {
				container = guid === parent?.guid ? parent : await getContainerByGuid(guid)(connection);
			} catch (error) {
				if (error instanceof NotFoundError) {
					throw new ContainerCreationError('bad_request');
				}
				throw error;
			}
			if (ability.cannot('read', container)) {
				throw new ContainerCreationError('bad_request');
			}
			inTemplate ||= structuralParents.has(guid) && isTemplateContainer(container);
		}

		const { payload } = parseResult.data;
		return {
			...parseResult.data,
			payload: inTemplate && 'template' in payload ? { ...payload, template: true } : payload,
			user: [
				{
					predicate: predicates.enum['is-creator-of'],
					subject: user.guid
				}
			]
		};
	};
}

export function createAuthorizedContainer({
	afterCreate,
	data,
	features,
	user
}: {
	afterCreate?: AfterContainerCreated;
	data: unknown;
	features: string[];
	user: User;
}) {
	const authorize = authorizeNewContainer({ data, features, user });

	return async (connection: DatabaseConnection) =>
		createContainer(await authorize(connection), { afterCreate })(connection);
}

// Relations without an end refer to the container itself, as with createContainer.
function withGuid(container: NewContainer, guid: string): NewContainerWithGuid {
	return {
		...container,
		guid,
		relation: container.relation.map((r) => ({
			...r,
			object: r.object ?? guid,
			subject: r.subject ?? guid
		}))
	};
}

// Creates several containers that may refer to each other by their guids, such
// as an effect and the new indicator it is measured by. Each brings its own
// guid. All of them are inserted in one transaction, together with the writes
// of afterCreate, and only indexed once it has been committed. The created
// containers are returned in the order they were given.
export function createAuthorizedContainers({
	afterCreate,
	containers,
	features,
	user
}: {
	afterCreate?: (
		created: Container<AnyPayload>[],
		connection: DatabaseTransactionConnection
	) => Promise<void>;
	containers: ReadonlyArray<NewContainer & { guid: string }>;
	features: string[];
	user: User;
}) {
	const pending = new Set(containers.map(({ guid }) => guid));

	return async (connection: DatabaseConnection) => {
		const { affectedIndexingGuids, containers: created } = await connection.transaction(
			async (txConnection) => {
				const inserts: NewContainerWithGuid[] = [];
				for (const [index, container] of containers.entries()) {
					let authorized: NewContainer;
					try {
						authorized = await authorizeNewContainer({
							data: container,
							features,
							pending,
							user
						})(txConnection);
					} catch (error) {
						if (error instanceof ContainerCreationError) {
							throw new ContainerCreationError(error.kind, error.validationError, index);
						}
						throw error;
					}
					inserts.push(withGuid(authorized, container.guid));
				}

				const result = await createManyContainers(inserts)(txConnection);
				await afterCreate?.(result.containers, txConnection);
				return result;
			}
		);

		const timestamp = new Date().toISOString();
		await enqueueIndexingEvents(
			affectedIndexingGuids.map((guid) => ({ action: 'upsert', guid, timestamp }))
		);

		return created;
	};
}
