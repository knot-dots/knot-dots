import { error } from '@sveltejs/kit';
import { NotFoundError } from 'slonik';
import { _, unwrapFunctionStore } from 'svelte-i18n';
import defineAbilityFor, { filterVisible } from '$lib/authorization';
import {
	type AnyPayload,
	type Container,
	findConnected,
	isEffectContainer,
	isGoalContainer,
	isMeasureContainer,
	isObjectiveContainer,
	isSimpleMeasureContainer,
	payloadTypes,
	predicates
} from '$lib/models';
import { getAllContainerRevisionsByGuid, getAllRelatedContainers } from '$lib/server/db';
import type { PageServerLoad } from './$types';

export const load = (async ({ depends, locals, params, url }) => {
	depends('app:containers');

	const t = unwrapFunctionStore(_);

	try {
		const revisions = await locals.pool.connect(getAllContainerRevisionsByGuid(params.contentGuid));
		const container = revisions.at(-1) as Container<AnyPayload>;

		if (!defineAbilityFor(locals.user).can('read', container)) {
			error(404, { message: t('error.not_found') });
		}

		if (
			!isGoalContainer(container) &&
			!isMeasureContainer(container) &&
			!isSimpleMeasureContainer(container)
		) {
			error(404, { message: t('error.not_found') });
		}

		let containers = await locals.pool.connect(
			getAllRelatedContainers(
				[container.organization],
				container.guid,
				[predicates.enum['is-part-of'], predicates.enum['is-section-of']],
				{
					type: [
						payloadTypes.enum.effect,
						payloadTypes.enum.indicator,
						payloadTypes.enum.objective,
						payloadTypes.enum.resource_data,
						payloadTypes.enum.resource_data_collection
					]
				},
				url.searchParams.get('sort') ?? ''
			)
		);

		const selectedContainer = containers.find(
			({ guid }) => guid === url.searchParams.get('related-to')
		);

		// Selecting an objective or effect hides those not connected to it.
		// Indicators and resource data stay, the cards and the input column
		// depend on them.
		if (
			selectedContainer &&
			(isEffectContainer(selectedContainer) || isObjectiveContainer(selectedContainer))
		) {
			const connected = findConnected(selectedContainer, containers, [
				predicates.enum['contributes-to']
			]);
			containers = containers.filter(
				(c) => (!isEffectContainer(c) && !isObjectiveContainer(c)) || connected.has(c)
			);
		}

		return {
			container,
			containers: filterVisible(containers, locals.user),
			revisions: filterVisible(revisions, locals.user),
			title: t('workspace.iooi')
		};
	} catch (e: unknown) {
		if (e instanceof NotFoundError) {
			error(404, { message: t('error.not_found') });
		} else {
			throw e;
		}
	}
}) satisfies PageServerLoad;
