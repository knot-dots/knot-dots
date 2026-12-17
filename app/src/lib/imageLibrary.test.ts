import { describe, expect, it } from 'vitest';
import {
	deliverImage,
	imageFiles,
	type ImageRequest,
	imageLibraryDirectory,
	imageLibraryVersion,
	resolveImage
} from '$lib/imageLibrary';
import { directoryFixture } from '$lib/imageLibrary.fixture';

const directory = imageLibraryDirectory.parse(directoryFixture);

const resolve = (request: Partial<ImageRequest>) =>
	resolveImage(directory, {
		format: 'quadrat',
		imageSet: 'minimal',
		motif: 'windkraft',
		...request
	});

const svg =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" style="fill:var(--kd-grund)"/></svg>';

describe('imageLibraryDirectory', () => {
	it('reads the German package format into English names', () => {
		expect(directory.defaults).toEqual({ imageSet: 'minimal', motion: false });
		expect(directory.colorGroups.get('klar')?.tones.get('sdg-7')).toEqual({
			background: '#F2EFE6',
			ink: '#4A3F24'
		});
		expect(directory.imageSets.get('nachhaltigkeit')?.motifs).toEqual(new Set(['windkraft']));
		expect(directory.motifs).toEqual(new Set(['windkraft', 'solar']));
	});

	it('ignores fields it does not know, so that newer packages stay readable', () => {
		const newer = imageLibraryDirectory.parse({
			...directoryFixture,
			kuenftig: { irgendwas: true },
			motive: [{ ...directoryFixture.motive[0], neu: 1 }]
		});
		expect(newer.motifs).toEqual(new Set(['windkraft']));
	});

	it('refuses a tone that is not a plain color value', () => {
		const tones = { 'leben-und-wohnen': { grund: 'red;}*{x:y', tinte: '#FFFFFF' } };
		const farbgruppen = [{ ...directoryFixture.farbgruppen[0], toene: tones }];
		expect(imageLibraryDirectory.safeParse({ ...directoryFixture, farbgruppen }).success).toBe(
			false
		);
	});

	it('refuses names that could leave the folder of the package', () => {
		const bildersets = [{ ...directoryFixture.bildersets[0], id: '../minimal' }];
		expect(imageLibraryDirectory.safeParse({ ...directoryFixture, bildersets }).success).toBe(
			false
		);
	});

	it.each<[string, Record<string, unknown>]>([
		[
			'a default image set it lacks',
			{ standard: { ...directoryFixture.standard, bilderset: 'aquarell' } }
		],
		[
			'a default image set that draws only some motifs',
			{
				bildersets: directoryFixture.bildersets.map((s) =>
					s.id === 'minimal' ? { ...s, motive: ['windkraft'] } : s
				)
			}
		],
		[
			'a color group, format or motif of an image set it lacks',
			{
				bildersets: [
					{ id: 'minimal', farbgruppe: 'grell', formate: ['quadrat', 'breit'], motive: ['mond'] }
				]
			}
		],
		[
			'a tone of a color group it lacks',
			{
				farbgruppen: directoryFixture.farbgruppen.map((g) =>
					g.id === 'klar'
						? { ...g, standard: 'constructor', zuordnung: { sdg: { '7': 'sdg-8' } } }
						: g
				)
			}
		]
	])('refuses a package that refers to %s, as its pictures would answer 404', (_, change) => {
		expect(imageLibraryDirectory.safeParse({ ...directoryFixture, ...change }).success).toBe(false);
	});

	it('accepts versions like 2026.12.1 only', () => {
		expect(imageLibraryVersion.safeParse('2026.12.1').success).toBe(true);
		expect(imageLibraryVersion.safeParse('latest').success).toBe(false);
		expect(imageLibraryVersion.safeParse('2026.12.1/../x').success).toBe(false);
	});
});

describe('resolveImage', () => {
	it('takes the default color group and its default tone without parameters', () => {
		expect(resolve({})).toEqual({
			motion: false,
			path: 'minimal/windkraft/quadrat.svg',
			tone: { background: '#C99880', ink: '#FFFFFF' }
		});
	});

	it('resolves "standard" to the default image set of the package', () => {
		expect(resolve({ imageSet: 'standard' })?.path).toBe('minimal/windkraft/quadrat.svg');
	});

	it('takes color group and tone from the parameters', () => {
		expect(resolve({ colorGroup: 'klar', tone: 'sdg-7' })?.tone.background).toBe('#F2EFE6');
	});

	it('takes the tone of the first SDG that has one, without a chosen tone', () => {
		expect(resolve({ sdg: '1,13,7' })?.tone.background).toBe('#7E9A6F');
		expect(resolve({ sdg: '1' })?.tone.background).toBe('#C99880');
	});

	it('takes the automatic tone where the chosen tone is not one of the color group', () => {
		expect(resolve({ colorGroup: 'klar', sdg: '7', tone: 'sdg-13' })?.tone.background).toBe(
			'#F2EFE6'
		);
	});

	it('puts the SDG before a chosen tone in a color group of the original SDG colors', () => {
		const image = resolve({ imageSet: 'nachhaltigkeit', sdg: '7', tone: 'ziel-13' });
		expect(image?.tone.background).toBe('#FCC30B');
	});

	it('keeps motion off unless the request asks for it, and never moves a format without motion', () => {
		expect(resolve({})?.motion).toBe(false);
		expect(resolve({ motion: '1' })?.motion).toBe(true);
		expect(resolve({ format: 'icon', motion: '1' })?.motion).toBe(false);
	});

	describe('set colors', () => {
		it('deliver further colors of a tone', () => {
			expect(resolve({ imageSet: 'bunt' })?.tone).toEqual({
				background: '#2E7D32',
				colors: { akzent: '#FFC107' },
				ink: '#FFFFFF'
			});
		});

		it('are not carried over to another image set', () => {
			expect(resolve({ colorGroup: 'bunt', tone: 'gruen' })?.tone.background).toBe('#C99880');
		});

		it('replace a general color group in a set that refuses those', () => {
			expect(resolve({ colorGroup: 'klar', imageSet: 'bunt' })?.tone.background).toBe('#2E7D32');
		});
	});

	describe('the icon', () => {
		it('is the miniature of a set that brings one', () => {
			expect(resolve({ format: 'icon', imageSet: 'scherenschnitt' })?.path).toBe(
				'scherenschnitt/windkraft/icon.svg'
			);
		});

		it('is the pictogram of the set Minimal everywhere else', () => {
			expect(resolve({ format: 'icon', imageSet: 'kreidetafel' })?.path).toBe(
				'minimal/windkraft/icon.svg'
			);
			expect(resolve({ format: 'quadrat', imageSet: 'kreidetafel' })?.path).toBe(
				'kreidetafel/windkraft/quadrat.svg'
			);
		});

		it('takes the colors of the other pictures of its set', () => {
			expect(resolve({ format: 'icon', imageSet: 'bunt' })).toEqual({
				motion: false,
				path: 'minimal/windkraft/icon.svg',
				tone: { background: '#2E7D32', colors: { akzent: '#FFC107' }, ink: '#FFFFFF' }
			});
		});
	});

	describe('an image set that draws only some motifs', () => {
		it('draws its own', () => {
			expect(resolve({ imageSet: 'nachhaltigkeit' })?.path).toBe(
				'nachhaltigkeit/windkraft/quadrat.svg'
			);
		});

		it('gives way to the default image set and its colors for every other motif', () => {
			expect(resolve({ imageSet: 'nachhaltigkeit', motif: 'solar' })).toEqual({
				motion: false,
				path: 'minimal/solar/quadrat.svg',
				tone: { background: '#C99880', ink: '#FFFFFF' }
			});
		});
	});

	it.each<[string, Partial<ImageRequest>]>([
		['an unknown image set', { imageSet: 'unbekannt' }],
		['an unknown motif', { motif: 'mond' }],
		['an unknown format', { format: 'breit' }],
		['a path in the motif', { motif: '../../verzeichnis' }],
		['an unknown color group', { colorGroup: 'grell' }],
		['an unknown tone', { tone: 'sdg-99' }],
		['a malformed SDG list', { sdg: '7;13' }],
		['too many SDGs', { sdg: Array.from({ length: 18 }, (_, i) => i + 1).join(',') }],
		['an unknown motion', { motion: 'ja' }]
	])('knows nothing of %s', (_, request) => {
		expect(resolve(request)).toBeUndefined();
	});
});

describe('deliverImage', () => {
	const tone = { background: '#C99880', ink: '#FFFFFF' };

	it('sets the tone right after the opening svg tag and stops motion', () => {
		expect(deliverImage(svg, tone, false)).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><style>svg{--kd-grund:#C99880;--kd-tinte:#FFFFFF}*{animation:none!important}</style><rect width="240" height="240" style="fill:var(--kd-grund)"/></svg>'
		);
	});

	it('leaves motion alone when it is switched on, and sets further colors', () => {
		const image = deliverImage(svg, { ...tone, colors: { akzent: '#FFC107' } }, true);
		expect(image).toContain(
			'<style>svg{--kd-grund:#C99880;--kd-tinte:#FFFFFF;--kd-akzent:#FFC107}</style>'
		);
		expect(image).not.toContain('animation');
	});

	it('refuses a file that is not an SVG image', () => {
		expect(() => deliverImage('<html></html>', tone, false)).toThrow();
	});
});

describe('imageFiles', () => {
	it('lists the files requests may read, without the icons Minimal stands in for', () => {
		expect(imageFiles(directory).toSorted()).toEqual(
			[
				'bunt/solar/quadrat.svg',
				'bunt/windkraft/quadrat.svg',
				'kreidetafel/solar/quadrat.svg',
				'kreidetafel/windkraft/quadrat.svg',
				'minimal/solar/icon.svg',
				'minimal/solar/quadrat.svg',
				'minimal/windkraft/icon.svg',
				'minimal/windkraft/quadrat.svg',
				'nachhaltigkeit/windkraft/icon.svg',
				'nachhaltigkeit/windkraft/quadrat.svg',
				'scherenschnitt/solar/icon.svg',
				'scherenschnitt/solar/quadrat.svg',
				'scherenschnitt/windkraft/icon.svg',
				'scherenschnitt/windkraft/quadrat.svg'
			].toSorted()
		);
	});

	it('lists every file resolveImage may read', () => {
		const files = new Set(imageFiles(directory));
		for (const imageSet of [
			'standard',
			'minimal',
			'scherenschnitt',
			'kreidetafel',
			'bunt',
			'nachhaltigkeit'
		]) {
			for (const motif of ['windkraft', 'solar']) {
				for (const format of ['icon', 'quadrat']) {
					const path = resolve({ format, imageSet, motif })?.path;
					expect(path === undefined || files.has(path)).toBe(true);
				}
			}
		}
	});
});
