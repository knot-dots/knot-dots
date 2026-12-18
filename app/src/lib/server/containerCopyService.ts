import { NotFoundError, type DatabaseConnection } from 'slonik';
import defineAbilityFor from '$lib/authorization';
import {
	templateCopyPreview,
	hasDuplicateRootPlacements,
	type ContainerCopyPreviewRequest,
	type ContainerCopyRequest,
	type ContainerCopyRootOperation,
	type RootCopyPlacement,
	type TemplateCopyPreview
} from '$lib/containerCopy';
import {
	type AnyPayload,
	type Container,
	containerOfType,
	getIncludingScopeGuids,
	getTemplateProviderGuids,
	isOrganizationContainer,
	isOrganizationalUnitContainer,
	isProgramContainer,
	isTemplateContainer,
	predicates,
	visibility
} from '$lib/models';
import {
	CopyPlanError,
	createContainerCopyPlan,
	type CopyReadPolicy,
	type CopyTarget,
	selectContainerCopySources,
	type ContainerCopySourceSelection
} from '$lib/server/containerCopyPlan';
import { persistContainerCopyPlan } from '$lib/server/containerCopyPersistence';
import { isIncludableTemplate } from '$lib/server/templateInclusion';
import { getContainerByGuid, getContainerCopyGraph, getManyContainers } from '$lib/server/db';
import type { User } from '$lib/stores';
import { isTemplateRoot } from '$lib/relations';
import { isMeasureTemplateScope, isTemplateScope } from '$lib/templateScopes';
import { createFeatureDecisions } from '$lib/features';

export type ContainerCopyServiceErrorCode =
	| 'source_unavailable'
	| 'invalid_target'
	| 'unsupported_copy_source'
	| 'create_forbidden'
	| 'copy_too_large'
	| 'individual_profile_exists'
	| 'persisted_root_missing';

export class ContainerCopyServiceError extends Error {
	constructor(readonly code: ContainerCopyServiceErrorCode) {
		super(code);
		this.name = 'ContainerCopyServiceError';
	}
}

function rootOperation(request: ContainerCopyRequest): ContainerCopyRootOperation {
	switch (request.operation) {
		case 'copy':
			return { kind: 'copy', rootPayload: request.rootPayload };
		case 'template-instance':
			return { kind: 'template-instance', rootPayload: request.rootPayload };
		case 'create-template':
			return { kind: 'create-template', rootPayload: request.rootPayload };
		case 'individual-profile':
			return { kind: 'individual-profile' };
	}
}

function isIndividualProfile(source: Container<AnyPayload>) {
	return source.relation.some(
		({ predicate, subject }) =>
			predicate === predicates.enum['is-individual-profile-of'] && subject === source.guid
	);
}

function hasExistingIndividualProfile(source: Container<AnyPayload>) {
	return source.relation.some(
		({ object, predicate, subject }) =>
			predicate === predicates.enum['is-individual-profile-of'] &&
			object === source.guid &&
			subject !== source.guid
	);
}

/**
 * Checks that the source is available in the program or measure it is used in: provided by it or
 * included in it. A template included in the scope comes from elsewhere, possibly from another
 * organization, so the copy graph does not reach the scope, which is loaded on its own then.
 */
async function validateTemplateScope(
	source: Container<AnyPayload>,
	graph: readonly Container<AnyPayload>[],
	availableIn: string | null,
	canRead: (container: Container<AnyPayload>) => boolean,
	connection: DatabaseConnection,
	features: string[]
) {
	const providers = getTemplateProviderGuids(source);
	// Without template workspaces, no templates are included anywhere. An included template may be
	// provided by a program or measure, whose instance includes it.
	const included =
		createFeatureDecisions(features).useTemplateWorkspaces() &&
		availableIn !== null &&
		getIncludingScopeGuids(source).includes(availableIn);
	if (
		(availableIn === null && providers.length !== 0) ||
		(availableIn !== null && !included && (providers.length !== 1 || providers[0] !== availableIn))
	) {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	if (availableIn !== null) {
		const program =
			graph.find(({ guid }) => guid === availableIn) ??
			(included
				? await getContainerByGuid(availableIn)(connection).catch((caught) => {
						if (caught instanceof NotFoundError) {
							return undefined;
						}
						throw caught;
					})
				: undefined);
		if (
			!program ||
			!isTemplateScope(program) ||
			(!included && program.organization !== source.organization) ||
			!canRead(program)
		) {
			throw new ContainerCopyServiceError('source_unavailable');
		}
		return program;
	}
}

/**
 * A source that becomes unreadable while the plan is built is the same failure as one that was
 * never readable, so both the preview and the copy report it with the same service error.
 */
function rethrowCopyPlanError(caught: unknown): never {
	if (caught instanceof CopyPlanError && caught.code === 'source_unavailable') {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	throw caught;
}

/**
 * Flattens the main copy hierarchy below the root into a depth-annotated outline. Program-scoped
 * template branches stay out of the preview: they are copied as templates, not as instantiated
 * objects, so they never appear as part of the new object.
 */
function previewRows(selection: ContainerCopySourceSelection): TemplateCopyPreview['rows'] {
	const rows: TemplateCopyPreview['rows'] = [];
	const visited = new Set<string>([selection.root.guid]);
	const stack = childrenOf(selection, selection.root.guid, 0);

	while (stack.length > 0) {
		const { guid, depth } = stack.pop()!;
		const container = selection.containersByGuid.get(guid);
		if (visited.has(guid) || !selection.mainHierarchyGuids.has(guid) || !container) {
			continue;
		}
		visited.add(guid);
		rows.push({
			guid,
			depth,
			type: container.payload.type,
			title: 'title' in container.payload ? container.payload.title : container.payload.name
		});
		stack.push(...childrenOf(selection, guid, depth + 1));
	}
	return rows;
}

/**
 * Structural children in reverse display order, so a depth-first pop visits them left to right.
 */
function childrenOf(selection: ContainerCopySourceSelection, guid: string, depth: number) {
	return [...(selection.structuralRelationsByObject.get(guid) ?? [])]
		.sort(
			(a, b) =>
				a.position - b.position ||
				a.predicate.localeCompare(b.predicate) ||
				a.subject.localeCompare(b.subject)
		)
		.reverse()
		.map((relation) => ({ guid: relation.subject, depth }));
}

export async function loadContainerCopyPreview({
	request,
	connection,
	user,
	features = [],
	maxGraphSize,
	maxPreviewSize = maxGraphSize
}: {
	request: ContainerCopyPreviewRequest;
	connection: DatabaseConnection;
	user: User;
	features?: string[];
	maxGraphSize: number;
	maxPreviewSize?: number;
}): Promise<TemplateCopyPreview> {
	const graph = await getContainerCopyGraph(request.sourceGuid)(connection);
	const source = graph.containers.find(({ guid }) => guid === request.sourceGuid);
	const ability = defineAbilityFor(user);

	if (!source || ability.cannot('read', source) || !isTemplateContainer(source)) {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	if (!isTemplateRoot(source)) {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	if (graph.containers.length > maxGraphSize) {
		throw new ContainerCopyServiceError('copy_too_large');
	}
	await validateTemplateScope(
		source,
		graph.containers,
		request.availableIn,
		(container) => ability.can('read', container),
		connection,
		features
	);

	let selection;
	try {
		selection = selectContainerCopySources({
			graph,
			canReadSource: (container) => ability.can('read', container)
		});
	} catch (caught) {
		rethrowCopyPlanError(caught);
	}
	if (selection.includedGuids.size > maxPreviewSize) {
		throw new ContainerCopyServiceError('copy_too_large');
	}

	return templateCopyPreview.parse({
		rootGuid: selection.root.guid,
		// Expose source content, not the overinclusive internal graph. Keep only relations
		// between visible main-hierarchy objects; scoped templates and reference-only
		// containers must not leak through the preview response.
		containers: [...selection.mainHierarchyGuids].map((guid) => {
			const container = selection.containersByGuid.get(guid)!;
			return {
				...container,
				relation: container.relation.filter(
					({ subject, object }) =>
						selection.mainHierarchyGuids.has(subject) && selection.mainHierarchyGuids.has(object)
				)
			};
		}),
		rows: previewRows(selection)
	});
}

async function loadTarget(
	request: ContainerCopyRequest,
	source: Container<AnyPayload>,
	connection: DatabaseConnection
) {
	const targetOrganizationGuid =
		request.operation === 'individual-profile'
			? source.organization
			: request.targetOrganizationGuid;

	let organization: Container<AnyPayload>;
	try {
		organization = await getContainerByGuid(targetOrganizationGuid)(connection);
	} catch (caught) {
		if (caught instanceof NotFoundError) {
			throw new ContainerCopyServiceError('invalid_target');
		}
		throw caught;
	}
	if (!isOrganizationContainer(organization) || organization.guid !== organization.organization) {
		throw new ContainerCopyServiceError('invalid_target');
	}

	if (request.operation === 'individual-profile') {
		return { organization, organizationalUnit: null };
	}

	if (request.targetOrganizationalUnitGuid === null) {
		return { organization, organizationalUnit: null };
	}

	let organizationalUnit: Container<AnyPayload>;
	try {
		organizationalUnit = await getContainerByGuid(request.targetOrganizationalUnitGuid)(connection);
	} catch (caught) {
		if (caught instanceof NotFoundError) {
			throw new ContainerCopyServiceError('invalid_target');
		}
		throw caught;
	}
	if (
		!isOrganizationalUnitContainer(organizationalUnit) ||
		organizationalUnit.organization !== organization.guid
	) {
		throw new ContainerCopyServiceError('invalid_target');
	}

	return { organization, organizationalUnit };
}

async function resolveRootPlacement(
	request: ContainerCopyRequest,
	source: Container<AnyPayload>,
	resolvedTarget: Awaited<ReturnType<typeof loadTarget>>,
	connection: DatabaseConnection,
	ability: ReturnType<typeof defineAbilityFor>,
	features: string[],
	scopeOwner?: Container<AnyPayload>
) {
	let managedBy = resolvedTarget.organizationalUnit?.guid ?? resolvedTarget.organization.guid;
	let rootPlacement: readonly RootCopyPlacement[] = [];
	let inTemplate = false;
	if (request.operation === 'template-instance') {
		managedBy = request.targetManagedByGuid ?? managedBy;
		rootPlacement = request.rootPlacement ?? [];

		// Two placements under the same parent would emit conflicting relations, so this is the single
		// point where a request is rejected for them; the plan trusts what this function returns.
		if (hasDuplicateRootPlacements(rootPlacement)) {
			throw new ContainerCopyServiceError('invalid_target');
		}

		const referencedGuids = new Set([
			managedBy,
			...rootPlacement.map(({ parentGuid }) => parentGuid)
		]);
		const referencedContainers = new Map<string, Container<AnyPayload>>([
			[resolvedTarget.organization.guid, resolvedTarget.organization],
			...(resolvedTarget.organizationalUnit
				? ([[resolvedTarget.organizationalUnit.guid, resolvedTarget.organizationalUnit]] as const)
				: [])
		]);
		const missingGuids = [...referencedGuids].filter((guid) => !referencedContainers.has(guid));
		if (missingGuids.length > 0) {
			const containers = await getManyContainers([], { guid: missingGuids }, 'alpha')(connection);
			for (const container of containers) {
				referencedContainers.set(container.guid, container);
			}
		}

		const manager = referencedContainers.get(managedBy);
		if (
			!manager ||
			(!isOrganizationContainer(manager) &&
				!isOrganizationalUnitContainer(manager) &&
				(!isTemplateScope(manager) ||
					(request.availableIn !== manager.guid &&
						!(
							scopeOwner &&
							isMeasureTemplateScope(scopeOwner) &&
							scopeOwner.managed_by.includes(manager.guid)
						)))) ||
			manager.organization !== resolvedTarget.organization.guid ||
			ability.cannot('read', manager)
		) {
			throw new ContainerCopyServiceError('invalid_target');
		}
		if (
			isOrganizationalUnitContainer(source) &&
			manager.guid !== resolvedTarget.organization.guid
		) {
			throw new ContainerCopyServiceError('invalid_target');
		}

		const scopePlacements = rootPlacement.filter(
			({ parentGuid, predicate }) =>
				predicate === predicates.enum['is-part-of-program'] ||
				(predicate === predicates.enum['is-part-of-measure'] &&
					referencedContainers.has(parentGuid) &&
					isMeasureTemplateScope(referencedContainers.get(parentGuid)!))
		);
		if (
			new Set(scopePlacements.map(({ parentGuid }) => parentGuid)).size > 1 ||
			(scopeOwner &&
				isMeasureTemplateScope(scopeOwner) &&
				!scopePlacements.some(({ parentGuid }) => parentGuid === request.availableIn))
		) {
			throw new ContainerCopyServiceError('invalid_target');
		}

		for (const { parentGuid, predicate } of rootPlacement) {
			const parent = referencedContainers.get(parentGuid);
			if (
				!parent ||
				parent.organization !== resolvedTarget.organization.guid ||
				ability.cannot('read', parent) ||
				(predicate === predicates.enum['is-part-of-program'] &&
					(!isProgramContainer(parent) ||
						request.availableIn === null ||
						parentGuid !== request.availableIn)) ||
				(predicate === predicates.enum['is-part-of-measure'] &&
					(!isMeasureTemplateScope(parent) ||
						((request.availableIn !== null ||
							createFeatureDecisions(features).useTemplateWorkspaces()) &&
							parentGuid !== request.availableIn)))
			) {
				throw new ContainerCopyServiceError('invalid_target');
			}
			inTemplate ||= isTemplateContainer(parent);
		}
	}

	return { inTemplate, managedBy, rootPlacement };
}

export async function executeContainerCopy({
	request,
	connection,
	user,
	maxPlanSize,
	features = [],
	maxGraphSize = maxPlanSize
}: {
	request: ContainerCopyRequest;
	connection: DatabaseConnection;
	user: User;
	maxGraphSize?: number;
	maxPlanSize: number;
	features?: string[];
}) {
	const graph = await getContainerCopyGraph(request.sourceGuid)(connection);
	const source = graph.containers.find(({ guid }) => guid === request.sourceGuid);
	const ability = defineAbilityFor(user);

	if (!source || ability.cannot('read', source)) {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	const scopedProgram =
		request.operation === 'template-instance'
			? await validateTemplateScope(
					source,
					graph.containers,
					request.availableIn,
					(container) => ability.can('read', container),
					connection,
					features
				)
			: undefined;
	if (
		request.operation === 'template-instance' &&
		(!isTemplateContainer(source) || !isTemplateRoot(source))
	) {
		throw new ContainerCopyServiceError('source_unavailable');
	}
	if (isOrganizationContainer(source)) {
		throw new ContainerCopyServiceError('unsupported_copy_source');
	}
	if (
		request.operation === 'create-template' &&
		(!('template' in source.payload) || source.payload.template)
	) {
		throw new ContainerCopyServiceError('unsupported_copy_source');
	}
	if (request.operation === 'individual-profile') {
		if (!isOrganizationalUnitContainer(source)) {
			throw new ContainerCopyServiceError('unsupported_copy_source');
		}
		if (isIndividualProfile(source)) {
			throw new ContainerCopyServiceError('unsupported_copy_source');
		}
		if (hasExistingIndividualProfile(source)) {
			throw new ContainerCopyServiceError('individual_profile_exists');
		}
	}
	if (
		request.operation !== 'individual-profile' &&
		isOrganizationalUnitContainer(source) &&
		request.targetOrganizationalUnitGuid !== null
	) {
		throw new ContainerCopyServiceError('invalid_target');
	}
	if (graph.containers.length > maxGraphSize) {
		throw new ContainerCopyServiceError('copy_too_large');
	}

	const resolvedTarget = await loadTarget(request, source, connection);
	if (scopedProgram && scopedProgram.organization !== resolvedTarget.organization.guid) {
		throw new ContainerCopyServiceError('invalid_target');
	}
	if (ability.cannot('read', resolvedTarget.organization)) {
		throw new ContainerCopyServiceError('invalid_target');
	}
	if (
		resolvedTarget.organizationalUnit &&
		ability.cannot('read', resolvedTarget.organizationalUnit)
	) {
		throw new ContainerCopyServiceError('invalid_target');
	}

	const { inTemplate, managedBy, rootPlacement } = await resolveRootPlacement(
		request,
		source,
		resolvedTarget,
		connection,
		ability,
		features,
		scopedProgram
	);

	// A copy of a template stays available where the template is, as long as it stays in the same
	// organization and the user may add templates there, as when creating a template in a scope.
	const rootAvailableIn =
		request.operation === 'copy' &&
		'template' in request.rootPayload &&
		request.rootPayload.template
			? getTemplateProviderGuids(source).filter((guid) => {
					const scope = graph.containers.find((container) => container.guid === guid);
					return (
						scope !== undefined &&
						isTemplateScope(scope) &&
						scope.organization === resolvedTarget.organization.guid &&
						ability.can('read', scope) &&
						ability.can('update', scope)
					);
				})
			: [];

	const target: CopyTarget = {
		inTemplate,
		managedBy,
		organization: resolvedTarget.organization.guid,
		organizationalUnit: resolvedTarget.organizationalUnit?.guid ?? null,
		realm: resolvedTarget.organization.realm,
		creatorGuid: user.guid
	};
	const readPolicy: CopyReadPolicy = {
		canReadSource: (container) => ability.can('read', container),
		canRetainCollectionItem: (container, copyTarget) =>
			container.organization === copyTarget.organization && ability.can('read', container),
		canUseNewItemTemplate: (container, copyTarget) => {
			const providers = getTemplateProviderGuids(container);
			if (providers.length > 0) {
				return (
					request.operation === 'template-instance' &&
					request.availableIn !== null &&
					providers.includes(request.availableIn)
				);
			}
			return (
				container.payload.visibility === visibility.enum.public ||
				container.organization === copyTarget.organization
			);
		},
		// Creating the program or measure is permission enough, as for the templates it provides,
		// but the template must still be one the target organization may include.
		canKeepTemplateInclusion: (container, copyTarget) =>
			createFeatureDecisions(features).useTemplateWorkspaces() &&
			isIncludableTemplate(container, copyTarget.organization),
		// Likewise for the templates its original provides. Without template workspaces, or where
		// the target organization may not include one, the instance gets a copy of it instead.
		canIncludeProvidedTemplate: (container, copyTarget) =>
			createFeatureDecisions(features).useTemplateWorkspaces() &&
			isIncludableTemplate(container, copyTarget.organization)
	};

	let plan;
	try {
		plan = createContainerCopyPlan({
			graph,
			target,
			operation: rootOperation(request),
			readPolicy,
			rootAvailableIn,
			rootPlacement
		});
	} catch (caught) {
		rethrowCopyPlanError(caught);
	}

	if (plan.size > maxPlanSize) {
		throw new ContainerCopyServiceError('copy_too_large');
	}
	// creating happens within the target scope, whose computed grants decide
	const creationScope = resolvedTarget.organizationalUnit ?? resolvedTarget.organization;
	if (
		[...plan.values()].some((container) =>
			ability.cannot('create', containerOfType(container.payload.type, creationScope))
		)
	) {
		throw new ContainerCopyServiceError('create_forbidden');
	}

	const persisted = await persistContainerCopyPlan(plan)(connection);
	const root = persisted.get(request.sourceGuid);
	if (!root) {
		throw new ContainerCopyServiceError('persisted_root_missing');
	}
	return root;
}
