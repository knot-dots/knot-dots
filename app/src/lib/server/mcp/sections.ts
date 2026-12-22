import type { DatabaseConnection } from 'slonik';
import defineAbilityFor from '$lib/authorization';
import { createFeatureDecisions, type FeatureDecisions } from '$lib/features';
import de from '$lib/locales/de.json';
import {
	getPayloadSchema,
	isCustomCollectionContainer,
	isGoalContainer,
	isIndicatorListContainer,
	isOrganizationContainer,
	isTaskContainer,
	payloadTypes,
	predicates,
	type AnyPayload,
	type Container,
	type OrganizationPayload,
	type PayloadType
} from '$lib/models';
import { authorizeContainerRelationChanges } from '$lib/server/containerRelations';
import {
	changeManyContainerRelations,
	getContainerByGuid,
	getManyContainers,
	recordMcpWriteEvent
} from '$lib/server/db';
import { getFeatures, getUserFeatures } from '$lib/server/features';
import type { McpAuth } from '$lib/server/mcp/auth';
import { summarizeContainer } from '$lib/server/mcp/containers';
import { contentSectionTypes } from '$lib/server/mcp/contracts/creation';
import {
	addSectionToolName,
	dataViewSectionParentTypes,
	isMcpDataViewSectionType,
	reorderSectionsToolName,
	sectionSettingsIssue,
	updateSectionToolName,
	type AddSectionInput,
	type McpDataViewSectionType,
	type ReorderSectionsInput,
	type ReorderSectionsOutput,
	type SectionOutput,
	type UpdateSectionInput
} from '$lib/server/mcp/contracts/sections';
import {
	createMcpContainerAs,
	findVisibleContainer,
	McpCreationError,
	payloadValidationMessage
} from '$lib/server/mcp/creation';
import { conflict, McpUpdateError, writeMcpRevision } from '$lib/server/mcp/update';
import { loadMcpUserContext } from '$lib/server/mcp/userContext';
import { runAsRequestUser } from '$lib/server/requestUser';
import { workspaceChoiceOf } from '$lib/workspaces';

function isPartOfMeasure(container: Container<AnyPayload>) {
	return container.relation.some(
		({ predicate }) => predicate === predicates.enum['is-part-of-measure']
	);
}

// What the web application requires of a parent beyond its type, as each
// condition's reason for refusing the section.
const parentConditions: Partial<
	Record<
		McpDataViewSectionType,
		(
			parent: Container<AnyPayload>,
			features: FeatureDecisions,
			input: AddSectionInput,
			connection: DatabaseConnection
		) => string | undefined | Promise<string | undefined>
	>
> = {
	[payloadTypes.enum.demographic_data]: (parent) =>
		'geometry' in parent.payload && parent.payload.geometry
			? undefined
			: 'A demographic_data section needs an organizational unit with a geometry.',
	[payloadTypes.enum.effect_collection]: (parent) =>
		isGoalContainer(parent) && !isPartOfMeasure(parent)
			? 'An effect_collection can only be added to a goal that is part of a measure.'
			: undefined,
	// An organizational unit may follow the choice of its organization. An indicator list shows
	// its own indicators.
	[payloadTypes.enum.indicator_collection]: async (parent, _features, _input, connection) => {
		if (isIndicatorListContainer(parent)) {
			return undefined;
		}
		const organization = isOrganizationContainer(parent)
			? parent
			: ((await getContainerByGuid(parent.organization)(
					connection
				)) as Container<OrganizationPayload>);
		return workspaceChoiceOf(parent, organization).includes('indicators')
			? undefined
			: 'An indicator_collection needs the indicators workspace to be visible.';
	},
	[payloadTypes.enum.objective_collection]: (parent) =>
		isPartOfMeasure(parent)
			? 'An objective_collection cannot be added to a goal that is part of a measure.'
			: undefined,
	[payloadTypes.enum.resource_collection]: (_parent, features) =>
		features.useResourcePlanning()
			? 'With resource planning, add a resource_data_collection instead.'
			: undefined,
	[payloadTypes.enum.resource_data_collection]: (parent, features, { resourceDataType }) => {
		if (!features.useResourcePlanning()) {
			return 'A resource_data_collection needs resource planning (the ResourceV2 feature).';
		}
		const isBudget = resourceDataType === 'resource_data_type.budget';
		if (isBudget === isGoalContainer(parent)) {
			return undefined;
		}
		return isBudget
			? 'Only a goal can show its budget.'
			: 'Only a measure or a simple measure can show its resource allocation.';
	}
};

// The titles the web application gives these sections, in the default
// language. The schema defaults depend on the dictionaries of the web
// application, which the server does not necessarily load.
const titleKeys: Record<McpDataViewSectionType, keyof typeof de> = {
	[payloadTypes.enum.administrative_area_basic_data]: 'administrative_area.basic_data',
	[payloadTypes.enum.demographic_data]: 'demographic_data',
	[payloadTypes.enum.effect_collection]: 'effects',
	[payloadTypes.enum.goal_collection]: 'goals',
	[payloadTypes.enum.indicator_collection]: 'indicators',
	[payloadTypes.enum.indicator_list_figures]: 'indicator_list_figures',
	[payloadTypes.enum.map]: 'administrative_area.boundary',
	[payloadTypes.enum.measure_collection]: 'measures',
	[payloadTypes.enum.objective_collection]: 'objectives',
	[payloadTypes.enum.program_collection]: 'programs',
	[payloadTypes.enum.progress]: 'progress',
	[payloadTypes.enum.resource_collection]: 'resources',
	[payloadTypes.enum.resource_data_collection]: 'resource_data',
	[payloadTypes.enum.summary]: 'summary',
	[payloadTypes.enum.task_collection]: 'tasks'
};

// A resource data collection is titled like the heading the web application
// shows for its type of resource data, so that the table of contents tells
// the collections of a parent apart.
function titleOf({ resourceDataType, type }: AddSectionInput, parent: Container<AnyPayload>) {
	if (resourceDataType) {
		return de[resourceDataType];
	}
	return type === payloadTypes.enum.task_collection && isTaskContainer(parent)
		? de.subtasks
		: de[titleKeys[type]];
}

// Like the web application, a parent shows each of these sections once, and
// a resource data collection once per type of resource data.
async function hasSectionOfSameKind(
	connection: DatabaseConnection,
	parent: Container<AnyPayload>,
	{ resourceDataType, type }: AddSectionInput
) {
	const sectionGuids = parent.relation
		.filter(
			({ object, predicate }) =>
				object === parent.guid && predicate === predicates.enum['is-section-of']
		)
		.flatMap(({ subject }) => (subject ? [subject] : []));
	if (sectionGuids.length === 0) {
		return false;
	}
	const sections = await getManyContainers([], { guid: sectionGuids }, 'alpha')(connection);
	return sections.some(
		({ payload }) =>
			payload.type === type &&
			(!('resourceDataType' in payload) || payload.resourceDataType === resourceDataType)
	);
}

function definedValues(settings: Record<string, unknown>) {
	return Object.fromEntries(Object.entries(settings).filter(([, value]) => value !== undefined));
}

function asSection(container: Container<AnyPayload>): SectionOutput {
	return { ...summarizeContainer(container), revision: container.revision };
}

// Appends a section showing data related to its parent, created like any
// other section through create_container.
export function addMcpSection(input: AddSectionInput & McpAuth) {
	return (connection: DatabaseConnection): Promise<SectionOutput> =>
		runAsRequestUser(input.userId, async () => {
			const { clientId, parentGuid, tokenId, type, userId, ...options } = input;
			const user = await loadMcpUserContext(connection, userId);
			const parent = await findVisibleContainer(connection, user, parentGuid);
			if (!parent) {
				throw new McpCreationError('Parent container not found or inaccessible.');
			}

			const parentTypes: readonly PayloadType[] = dataViewSectionParentTypes[type];
			if (!parentTypes.includes(parent.payload.type)) {
				throw new McpCreationError(
					`Sections of type ${type} can only be added to containers of type ${parentTypes.join(', ')}.`
				);
			}
			// Like the web application: the flags of the deployment and those the
			// user has chosen.
			const features = createFeatureDecisions([
				...getFeatures(),
				...(await getUserFeatures(user.settings))
			]);
			const refusal = await parentConditions[type]?.(parent, features, input, connection);
			if (refusal) {
				throw new McpCreationError(refusal);
			}
			if (await hasSectionOfSameKind(connection, parent, input)) {
				throw new McpCreationError(
					`The ${parent.payload.type} has a section of type ${type}${input.resourceDataType ? ` for ${input.resourceDataType}` : ''} already.`
				);
			}

			const created = await createMcpContainerAs(
				connection,
				user,
				{
					organizationGuid: parent.organization,
					organizationalUnitGuid: null,
					parentRelations: [{ parentGuid, predicate: predicates.enum['is-section-of'] }],
					payload: {
						...definedValues(options),
						title: titleOf(input, parent),
						type
					},
					clientId,
					tokenId,
					userId
				},
				addSectionToolName
			);
			return asSection(created);
		});
}

// Changes the given settings of a section added with add_section and keeps
// the others, like the settings of the section in the web application.
export function updateMcpSection(input: UpdateSectionInput & McpAuth) {
	return (connection: DatabaseConnection): Promise<SectionOutput> =>
		runAsRequestUser(input.userId, async () => {
			const { clientId, expectedRevision, guid, tokenId, userId, ...settings } = input;
			const user = await loadMcpUserContext(connection, userId);
			const current = await findVisibleContainer(connection, user, guid);
			if (current && contentSectionTypes.includes(current.payload.type)) {
				throw new McpUpdateError(`Change ${current.payload.type} sections with update_container.`);
			}
			if (current && isCustomCollectionContainer(current)) {
				throw new McpUpdateError(
					'Change custom collection sections with update_custom_collection_section.'
				);
			}
			if (!current || !isMcpDataViewSectionType(current.payload.type)) {
				throw new McpUpdateError('Section not found or inaccessible.');
			}
			if (current.revision !== expectedRevision) {
				throw conflict(expectedRevision);
			}
			const issue = sectionSettingsIssue(current.payload.type, settings);
			if (issue) {
				throw new McpUpdateError(issue.message);
			}

			const payloadResult = getPayloadSchema(current.payload.type).safeParse({
				...current.payload,
				...definedValues(settings)
			});
			if (!payloadResult.success) {
				throw new McpUpdateError(payloadValidationMessage(payloadResult.error));
			}

			const updated = await writeMcpRevision({
				auth: { clientId, tokenId, userId },
				current,
				payload: payloadResult.data,
				tool: updateSectionToolName,
				user
			})(connection);
			return asSection(updated);
		});
}

// The positions for the sections the user can see, in the order of their
// current positions: they take the places these sections have now, so that
// sections hidden from the user keep theirs. Equal positions become
// consecutive ones, so that the new order is unambiguous.
function positionsOf(currentPositions: number[]) {
	let previous = -1;
	return currentPositions
		.toSorted((first, second) => first - second)
		.map((position) => (previous = Math.max(position, previous + 1)));
}

// Puts the sections of a container in the given order, like moving them in
// the web application, which numbers their is-section-of relations anew.
// The list must hold every section the user can see; the others keep their
// positions. Only relations whose position changes are written.
export function reorderMcpSections(input: ReorderSectionsInput & McpAuth) {
	return (connection: DatabaseConnection): Promise<ReorderSectionsOutput> =>
		runAsRequestUser(input.userId, async () => {
			const { clientId, parentGuid, sectionGuids, tokenId, userId } = input;
			const user = await loadMcpUserContext(connection, userId);
			const parent = await findVisibleContainer(connection, user, parentGuid);
			if (!parent) {
				throw new McpUpdateError('Container not found or inaccessible.');
			}
			if ('template' in parent.payload && parent.payload.template === true) {
				throw new McpUpdateError(
					'The sections of containers marked as templates (template: true) cannot be reordered by this tool.'
				);
			}

			const relations = parent.relation.filter(
				({ object, predicate }) =>
					object === parentGuid && predicate === predicates.enum['is-section-of']
			);
			const ability = defineAbilityFor(user);
			const sections =
				relations.length > 0
					? await getManyContainers(
							[],
							{ guid: relations.map(({ subject }) => subject) },
							'alpha'
						)(connection)
					: [];
			const visibleSections = new Map(
				sections
					.filter((section) => ability.can('read', section))
					.map((section) => [section.guid, section])
			);
			const visibleRelations = new Map(
				relations
					.filter(({ subject }) => visibleSections.has(subject))
					.map((relation) => [relation.subject, relation])
			);

			const unknown = sectionGuids.filter((guid) => !visibleRelations.has(guid));
			if (unknown.length > 0) {
				throw new McpUpdateError(
					`Not sections of the container, or not visible to you: ${unknown.join(', ')}.`
				);
			}
			const missing = [...visibleRelations.keys()].filter((guid) => !sectionGuids.includes(guid));
			if (missing.length > 0) {
				throw new McpUpdateError(
					`List every section of the container that you can see; missing: ${missing.join(', ')}.`
				);
			}

			const positions = positionsOf([...visibleRelations.values()].map(({ position }) => position));
			const requested = sectionGuids.map((subject, index) => ({
				deleted: false,
				object: parentGuid,
				position: positions[index],
				predicate: predicates.enum['is-section-of'],
				subject
			}));
			// Like moving the sections in the web application, which changes
			// their relations through the container.
			const { rejected } = authorizeContainerRelationChanges({
				changes: requested,
				containers: [parent, ...visibleSections.values()],
				features: getFeatures(),
				guid: parentGuid,
				user
			});
			if (rejected.length > 0) {
				throw new McpUpdateError('You are not allowed to change the sections of this container.');
			}

			const changes = requested.filter(
				({ position, subject }) => visibleRelations.get(subject)?.position !== position
			);
			if (changes.length > 0) {
				await changeManyContainerRelations(
					{ removed: [], upserted: changes },
					{
						afterChange: async (txConnection) => {
							for (const change of changes) {
								await recordMcpWriteEvent({
									clientId,
									containerGuid: change.subject,
									relation: { predicate: change.predicate, relatedContainerGuid: change.object },
									revision: null,
									tokenId,
									tool: reorderSectionsToolName,
									userId
								})(txConnection);
							}
						}
					}
				)(connection);
			}

			return {
				changed: changes.length > 0,
				sections: sectionGuids.map((guid) => summarizeContainer(visibleSections.get(guid)!))
			};
		});
}
