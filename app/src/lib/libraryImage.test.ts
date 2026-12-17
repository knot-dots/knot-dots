import { describe, expect, it, vi } from 'vitest';
import type { CategoryContext } from '$lib/categoryOptions';
import {
	iconSources,
	indicatorImageURL,
	sdgNumberOfLabel,
	sdgNumbers,
	shownImageLibraryVersion
} from '$lib/libraryImage';
import type { Container, IndicatorPayload } from '$lib/models';

const env = vi.hoisted(() => ({
	PUBLIC_CDN_URL: 'https://cdn.example.org',
	PUBLIC_IMAGE_LIBRARY_VERSION: '2026.12.1' as string | undefined
}));

vi.mock('$env/dynamic/public', () => ({ env }));

const sdgCategory = '00000000-0000-4000-8000-000000000001';
const topicCategory = '00000000-0000-4000-8000-000000000002';

const context: CategoryContext = {
	keys: [sdgCategory, topicCategory],
	labels: new Map([
		[sdgCategory, 'SDG'],
		[topicCategory, 'Themenfeld']
	]),
	objectTypesPerKey: {},
	options: {
		[sdgCategory]: [
			{
				label: '7 - Bezahlbare und saubere Energie',
				subOptions: [
					{ label: 'Bis 2030 den Anteil erneuerbarer Energie erhöhen', value: 'target-7' }
				],
				value: 'sdg-7'
			},
			{ label: '13 - Maßnahmen zum Klimaschutz', value: 'sdg-13' }
		],
		[topicCategory]: [{ label: '11 - Elf Freunde', value: 'topic-11' }]
	}
};

describe('sdgNumbers', () => {
	it('reads the SDGs of an indicator from the labels of its terms, in their order, each once', () => {
		expect(sdgNumbers({ [sdgCategory]: ['sdg-13', 'sdg-7', 'target-7'] }, context)).toEqual([
			13, 7
		]);
	});

	it('takes the number of the goal for a target without one of its own', () => {
		expect(sdgNumbers({ [sdgCategory]: ['target-7'] }, context)).toEqual([7]);
	});

	it('ignores numbered terms of other categories and terms the page does not know', () => {
		expect(
			sdgNumbers(
				{ [sdgCategory]: ['unknown'], [topicCategory]: ['topic-11'], other: ['x'] },
				context
			)
		).toEqual([]);
		expect(sdgNumbers(undefined, context)).toEqual([]);
	});
});

describe('shownImageLibraryVersion', () => {
	it('names the version of the installation to those with the feature flag', () => {
		expect(shownImageLibraryVersion(['image_library'])).toBe('2026.12.1');
		expect(shownImageLibraryVersion(['indicator_dashboard'])).toBeUndefined();
	});

	it('names none without a valid version', () => {
		env.PUBLIC_IMAGE_LIBRARY_VERSION = 'latest';
		expect(shownImageLibraryVersion(['image_library'])).toBeUndefined();
		env.PUBLIC_IMAGE_LIBRARY_VERSION = '';
		expect(shownImageLibraryVersion(['image_library'])).toBeUndefined();
		env.PUBLIC_IMAGE_LIBRARY_VERSION = '2026.12.1';
	});
});

describe('picture addresses', () => {
	const payload = {
		category: { [sdgCategory]: ['sdg-7'] },
		libraryImage: { motif: 'windkraft' }
	};
	const indicator = (p: Partial<IndicatorPayload>) =>
		({ payload: { type: 'indicator', ...p } }) as Container<IndicatorPayload>;

	it('give the picture of an indicator with its SDGs', () => {
		expect(indicatorImageURL(payload, 'cover', context, '2026.12.1')).toBe(
			'/image-library/2026.12.1/standard/windkraft/cover.svg?sdg=7'
		);
	});

	it('give none without a motif or without a version shown', () => {
		expect(indicatorImageURL({ category: {} }, 'cover', context, '2026.12.1')).toBeUndefined();
		expect(indicatorImageURL(payload, 'cover', context, undefined)).toBeUndefined();
	});

	it('give a card the miniature of the picture and the uploaded icon to fall back on', () => {
		const uploaded = 'http://localhost/icon.svg';
		expect(iconSources(indicator({ ...payload, icon: uploaded }), context, '2026.12.1')).toEqual({
			library: '/image-library/2026.12.1/standard/windkraft/icon.svg?sdg=7',
			upload: 'https://cdn.example.org/icon.svg'
		});
		expect(iconSources(indicator({ ...payload }), context, undefined)).toEqual({
			library: undefined,
			upload: undefined
		});
	});
});

describe('sdgNumberOfLabel', () => {
	it.each([
		['7 - Bezahlbare und saubere Energie', 7],
		['13 - Maßnahmen zum Klimaschutz', 13],
		['7.2 Anteil erneuerbarer Energie', 7],
		['7.A Internationale Zusammenarbeit', 7],
		['SDG 11', 11],
		['07 - Energie', 7]
	])('reads the number of %s', (label, number) => {
		expect(sdgNumberOfLabel(label)).toBe(number);
	});

	it.each(['18 - Kein SDG', '0 - Kein SDG', '2030 Agenda', '3D-Druck', 'Klimaschutz', ''])(
		'finds no SDG in %s',
		(label) => {
			expect(sdgNumberOfLabel(label)).toBeUndefined();
		}
	);
});
