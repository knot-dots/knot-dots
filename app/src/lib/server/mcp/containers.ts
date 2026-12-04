import { NotFoundError, type DatabaseConnection } from 'slonik';
import defineAbilityFor, { filterVisible } from '$lib/authorization';
import {
	payloadTypes,
	predicates,
	type AnyPayload,
	type Container,
	type PayloadType
} from '$lib/models';
import { getContainerByGuid, getIndicatorGuidsInUse } from '$lib/server/db';
import { getManyContainersWithES } from '$lib/server/elasticsearch';
import type {
	ContainerSummary,
	GetContainerOutput,
	SearchContainersInput,
	SearchContainersOutput
} from '$lib/server/mcp/contracts/containers';
import { withoutLegacyFields } from '$lib/server/mcp/contracts/payloads';
import { loadMcpUserContext } from '$lib/server/mcp/userContext';
import { runAsRequestUser } from '$lib/server/requestUser';
import type { User } from '$lib/stores';

const searchBatchSize = 250;

export function serializeMcpContainer(container: Container<AnyPayload>): GetContainerOutput {
	return {
		container: {
			...container,
			payload: withoutLegacyFields(container.payload.type, container.payload),
			valid_from: container.valid_from.toISOString()
		}
	};
}

export interface SearchMcpContainersOptions extends SearchContainersInput {
	connection: DatabaseConnection;
	user: User;
}

const indicatorTypes: readonly PayloadType[] = [
	payloadTypes.enum.indicator,
	payloadTypes.enum.binary_indicator
];

// Like the indicator catalog of the web application, a search for indicators
// includes those the organization uses: indicators its effects and objectives
// measure and those it records actual data for, which other organizations may
// own.
function findIndicatorsInUse({
	connection,
	organizationGuid,
	organizationalUnitGuid,
	types
}: SearchMcpContainersOptions) {
	if (types.length > 0 && !types.some((type) => indicatorTypes.includes(type))) {
		return Promise.resolve([]);
	}
	const organizationalUnits = organizationalUnitGuid ? [organizationalUnitGuid] : undefined;
	return getIndicatorGuidsInUse(
		{ organizations: [organizationGuid], organizationalUnits },
		{
			organizations: [organizationGuid],
			organizationalUnits: organizationalUnitGuid === null ? null : organizationalUnits
		}
	)(connection);
}

export function summarizeContainer(container: Container<AnyPayload>): ContainerSummary {
	const { payload } = container;
	const label = 'title' in payload ? payload.title : 'name' in payload ? payload.name : null;

	return {
		assigneeGuids: 'assignee' in payload && Array.isArray(payload.assignee) ? payload.assignee : [],
		creatorGuids: container.user
			.filter(({ predicate }) => predicate === predicates.enum['is-creator-of'])
			.map(({ subject }) => subject),
		guid: container.guid,
		label: typeof label === 'string' ? label : null,
		organizationGuid: container.organization,
		organizationalUnitGuid: container.organizational_unit,
		status: 'status' in payload ? payload.status : null,
		summary: 'summary' in payload && typeof payload.summary === 'string' ? payload.summary : null,
		type: payload.type
	};
}

export async function searchMcpContainers(
	options: SearchMcpContainersOptions
): Promise<SearchContainersOutput> {
	const {
		assigneeGuids,
		limit,
		offset,
		organizationGuid,
		organizationalUnitGuid,
		statuses,
		terms,
		types,
		user
	} = options;
	const indicatorsInUse = await findIndicatorsInUse(options);
	const visibleContainers: Container<AnyPayload>[] = [];
	let rawOffset = 0;
	let total = Number.POSITIVE_INFINITY;

	while (visibleContainers.length < offset + limit + 1 && rawOffset < total) {
		const result = await runAsRequestUser(user.guid, () =>
			getManyContainersWithES(
				[organizationGuid],
				{
					assignees: assigneeGuids,
					includeGuids: indicatorsInUse,
					organizationalUnits:
						organizationalUnitGuid === undefined
							? undefined
							: organizationalUnitGuid === null
								? null
								: [organizationalUnitGuid],
					statuses,
					template: false,
					terms,
					type: types
				},
				terms ? 'relevance' : 'alpha',
				{ includeFacets: false, limit: searchBatchSize, offset: rawOffset }
			)
		);

		total = result.total;
		visibleContainers.push(...filterVisible(result.containers, user));
		rawOffset += result.containers.length;

		if (result.containers.length === 0) {
			break;
		}
	}

	const visiblePage = visibleContainers.slice(offset, offset + limit + 1);
	const hasNextPage = visiblePage.length > limit;

	return {
		containers: visiblePage.slice(0, limit).map(summarizeContainer),
		nextOffset: hasNextPage ? offset + limit : null
	};
}

export function getMcpContainer({ guid, userId }: { guid: string; userId: string }) {
	return async (connection: DatabaseConnection): Promise<Container<AnyPayload> | null> => {
		const user = await loadMcpUserContext(connection, userId);

		try {
			const container = await runAsRequestUser(user.guid, () =>
				getContainerByGuid(guid)(connection)
			);
			return defineAbilityFor(user).can('read', container) ? container : null;
		} catch (error) {
			if (error instanceof NotFoundError) {
				return null;
			}
			throw error;
		}
	};
}
