import { z } from 'zod';
import { page } from '$app/state';
import withRequestCoalescing from '$lib/client/withRequestCoalescing';
import { anyContainer } from '$lib/models';
import { MAX_PAGE_SIZE } from '$lib/pagination';

const responseSchema = z.object({
	containers: z.array(anyContainer)
});

export default async function fetchContainers(
	filters: {
		[key: string]: boolean | string | string[] | undefined;
		assignee?: string[];
		availableIn?: string;
		guid?: string[];
		includedIn?: string;
		indicator?: string[];
		indicatorCategory?: string[];
		indicatorType?: string[];
		resource?: string[];
		organization?: string[];
		organizationalUnit?: string[];
		payloadType?: string[];
		programType?: string[];
		relatedTo?: string[];
		relationType?: string[];
		taskCategory?: string[];
		template?: string;
		templateRoot?: boolean;
		terms?: string;
	},
	sort?: string,
	init?: RequestInit
) {
	const params = new URLSearchParams();
	page.data.categoryContext.keys.forEach((key) => {
		for (const value of (filters[key] as string[]) ?? []) {
			params.append(key, value);
		}
	});
	for (const value of filters.assignee ?? []) {
		params.append('assignee', value);
	}
	if (filters.availableIn) {
		params.append('availableIn', filters.availableIn);
	}
	for (const value of filters.guid ?? []) {
		params.append('guid', value);
	}
	if (filters.includedIn) {
		params.append('includedIn', filters.includedIn);
	}
	for (const value of filters.indicator ?? []) {
		params.append('indicator', value);
	}
	for (const value of filters.indicatorCategory ?? []) {
		params.append('indicatorCategory', value);
	}
	for (const value of filters.indicatorType ?? []) {
		params.append('indicatorType', value);
	}
	for (const value of filters.organization ?? []) {
		params.append('organization', value);
	}
	for (const value of filters.organizationalUnit ?? []) {
		params.append('organizationalUnit', value);
	}
	for (const value of filters.payloadType ?? []) {
		params.append('payloadType', value);
	}
	for (const value of filters.programType ?? []) {
		params.append('programType', value);
	}
	for (const value of filters.relatedTo ?? []) {
		params.append('relatedTo', value);
	}
	for (const value of filters.resource ?? []) {
		params.append('resource', value);
	}
	for (const value of filters.relationType ?? []) {
		params.append('relationType', value);
	}
	if (sort) {
		params.append('sort', sort);
	}
	for (const value of filters.taskCategory ?? []) {
		params.append('taskCategory', value);
	}
	if (filters.template) {
		params.append('template', 'true');
	}
	if (filters.templateRoot !== undefined) {
		params.append('templateRoot', String(filters.templateRoot));
	}
	if (filters.terms) {
		params.append('terms', filters.terms);
	}
	params.set('limit', String(MAX_PAGE_SIZE));
	const response = await withRequestCoalescing(fetch)(`/container/v2?${params}`, init);
	if (!response.ok) {
		throw new Error(
			`Failed to fetch containers: ${response.status} ${await response.clone().text()}`
		);
	}
	return responseSchema.parse(await response.clone().json()).containers;
}
