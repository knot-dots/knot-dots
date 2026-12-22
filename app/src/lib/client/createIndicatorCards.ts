import { z } from 'zod';
import { env } from '$env/dynamic/public';
import {
	type Container,
	createContainerSchema,
	type IndicatorDashboardPayload,
	indicatorCardPayload,
	newContainer,
	payloadTypes
} from '$lib/models';

// The bulk endpoint creates 20 containers at most at once.
const batchSize = 20;

const createdCards = z.array(createContainerSchema(indicatorCardPayload));

/**
 * Creates a card for each indicator, in the organization or organizational unit of the dashboard
 * and visible like it. A card is titled like its indicator.
 */
export default async function createIndicatorCards(
	dashboard: Container<IndicatorDashboardPayload>,
	indicators: Array<{ guid: string; payload: { title: string } }>
) {
	const cards = indicators.map((indicator) =>
		newContainer.parse({
			guid: crypto.randomUUID(),
			managed_by: dashboard.managed_by,
			organization: dashboard.organization,
			organizational_unit: dashboard.organizational_unit,
			payload: {
				indicator: indicator.guid,
				title: indicator.payload.title,
				type: payloadTypes.enum.indicator_card,
				visibility: dashboard.payload.visibility
			},
			realm: env.PUBLIC_KC_REALM,
			relation: [],
			user: []
		})
	);

	const created = [];
	for (let start = 0; start < cards.length; start += batchSize) {
		const response = await fetch('/container/bulk-action/create', {
			method: 'POST',
			body: JSON.stringify(cards.slice(start, start + batchSize)),
			credentials: 'include',
			headers: { 'Content-Type': 'application/json' }
		});
		if (!response.ok) {
			const { message } = await response.json().catch(() => ({ message: undefined }));
			throw new Error(message ?? response.statusText);
		}
		created.push(...createdCards.parse(await response.json()));
	}
	return created;
}
