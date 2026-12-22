import { env } from '$env/dynamic/public';
import createInitialSections from '$lib/client/createInitialSections';
import saveContainer from '$lib/client/saveContainer';
import {
	type Container,
	createContainerSchema,
	type IndicatorDashboardPayload,
	indicatorListPayload,
	newContainer,
	payloadTypes
} from '$lib/models';

/**
 * Creates a list of the indicators in their order, in the organization or organizational unit of
 * the dashboard and visible like it, with the sections a list starts with. The list is titled
 * like its lead indicator.
 */
export default async function createIndicatorList(
	dashboard: Container<IndicatorDashboardPayload>,
	indicators: Array<{ guid: string; payload: { title: string } }>
) {
	const response = await saveContainer(
		newContainer.parse({
			managed_by: dashboard.managed_by,
			organization: dashboard.organization,
			organizational_unit: dashboard.organizational_unit,
			payload: {
				item: indicators.map(({ guid }) => guid),
				title: indicators[0].payload.title,
				type: payloadTypes.enum.indicator_list,
				visibility: dashboard.payload.visibility
			},
			realm: env.PUBLIC_KC_REALM,
			relation: [],
			user: []
		})
	);
	if (!response.ok) {
		const { message } = await response.json().catch(() => ({ message: undefined }));
		throw new Error(message ?? response.statusText);
	}
	const list = createContainerSchema(indicatorListPayload).parse(await response.json());
	await createInitialSections(list);
	return list;
}
