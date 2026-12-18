import { describe, expect, it } from 'vitest';
import {
	changeLibraryPicture,
	deliverImage,
	drawsMotif,
	findMotifs,
	imageFiles,
	libraryImageURL,
	motifLabel,
	pickerDirectory,
	planTemplateMotifs,
	shownImageSet,
	suitsImageSet,
	type ImageRequest,
	imageLibraryDirectory,
	imageLibraryVersion,
	libraryImage,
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
			ink: '#4A3F24',
			name: 'SDG 7'
		});
		expect(directory.imageSets.get('nachhaltigkeit')?.motifs).toEqual(new Set(['windkraft']));
		expect(directory.motifs.get('windkraft')).toEqual({
			animatedIn: ['minimal'],
			titles: ['Windkraft']
		});
		expect([...directory.motifs.keys()]).toEqual(['windkraft', 'solar']);
	});

	it('ignores fields it does not know, so that newer packages stay readable', () => {
		const newer = imageLibraryDirectory.parse({
			...directoryFixture,
			kuenftig: { irgendwas: true },
			motive: [{ ...directoryFixture.motive[0], neu: 1 }]
		});
		expect([...newer.motifs.keys()]).toEqual(['windkraft']);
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

	it('reads the motifs of the indicator templates', () => {
		expect(directory.templates).toEqual([
			{ guid: '667a82e7-1b38-478f-8f17-b70442dabb3d', motif: 'windkraft' }
		]);
	});

	it('refuses a template named twice', () => {
		const vorlagen = [directoryFixture.vorlagen[0], directoryFixture.vorlagen[0]];
		expect(imageLibraryDirectory.safeParse({ ...directoryFixture, vorlagen }).success).toBe(false);
	});

	it('refuses a template whose motif the package lacks', () => {
		const vorlagen = [{ guid: '667a82e7-1b38-478f-8f17-b70442dabb3d', motiv: 'mond', sets: [] }];
		expect(imageLibraryDirectory.safeParse({ ...directoryFixture, vorlagen }).success).toBe(false);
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

describe('pickerDirectory', () => {
	const picker = pickerDirectory(directory);

	it('lists what choosing a picture needs as plain JSON', () => {
		expect(JSON.parse(JSON.stringify(picker))).toEqual(picker);
		expect(picker.defaultImageSet).toBe('minimal');
		expect(picker.imageSets.find((s) => s.id === 'nachhaltigkeit')).toEqual({
			generalColorGroups: false,
			id: 'nachhaltigkeit',
			motifs: ['windkraft'],
			name: 'Nachhaltigkeit'
		});
		expect(picker.motifs[0]).toEqual({
			animatedIn: ['minimal'],
			id: 'windkraft',
			titles: ['Windkraft']
		});
	});

	it('names tones by their name in the package, otherwise by their key', () => {
		const klar = picker.colorGroups.find((g) => g.id === 'klar');
		expect(klar?.tones.map((t) => t.name)).toEqual(['leben-und-wohnen', 'SDG 7']);
	});

	it('offers set colors to their own image set only', () => {
		const bunt = picker.colorGroups.find((g) => g.id === 'bunt')!;
		const klar = picker.colorGroups.find((g) => g.id === 'klar')!;
		const set = (id: string) => picker.imageSets.find((s) => s.id === id)!;
		expect(suitsImageSet(bunt, set('bunt'))).toBe(true);
		expect(suitsImageSet(bunt, set('minimal'))).toBe(false);
		expect(suitsImageSet(klar, set('bunt'))).toBe(false);
		expect(suitsImageSet(klar, set('minimal'))).toBe(true);
	});
});

describe('libraryImageURL', () => {
	const version = '2026.12.1';

	it('leaves what is not chosen to the package', () => {
		expect(libraryImageURL({ motif: 'windkraft' }, 'quadrat', { version })).toBe(
			'/image-library/2026.12.1/standard/windkraft/quadrat.svg'
		);
	});

	it('passes the choice and the SDGs along', () => {
		expect(
			libraryImageURL(
				{
					colorGroup: 'klar',
					imageSet: 'kreidetafel',
					motif: 'windkraft',
					motion: true,
					tone: 'sdg-7'
				},
				'cover',
				{ sdg: [7, 13], version }
			)
		).toBe(
			'/image-library/2026.12.1/kreidetafel/windkraft/cover.svg?colorGroup=klar&tone=sdg-7&sdg=7%2C13&motion=1'
		);
		expect(libraryImageURL({ motif: 'windkraft', motion: false }, 'quadrat', { version })).toBe(
			'/image-library/2026.12.1/standard/windkraft/quadrat.svg?motion=0'
		);
		// Icons never move, so their address is the same with motion or without.
		expect(libraryImageURL({ motif: 'windkraft', motion: true }, 'icon', { version })).toBe(
			'/image-library/2026.12.1/standard/windkraft/icon.svg'
		);
	});

	it('gives addresses the picture route resolves', () => {
		const url = new URL(
			libraryImageURL({ colorGroup: 'klar', motif: 'windkraft', tone: 'sdg-7' }, 'quadrat', {
				sdg: [7],
				version
			}),
			'http://localhost'
		);
		const [, , , imageSet, motif, file] = url.pathname.split('/');
		expect(
			resolve({
				colorGroup: url.searchParams.get('colorGroup'),
				format: file.replace('.svg', ''),
				imageSet,
				motif,
				sdg: url.searchParams.get('sdg'),
				tone: url.searchParams.get('tone')
			})?.tone.background
		).toBe('#F2EFE6');
	});
});

describe('choosing a motif', () => {
	const motifs = pickerDirectory(directory).motifs;

	it('finds motifs by key and title, ignoring case, with every word of the search', () => {
		expect(findMotifs(motifs, 'photo').map((m) => m.id)).toEqual(['solar']);
		expect(findMotifs(motifs, 'WIND kraft').map((m) => m.id)).toEqual(['windkraft']);
		expect(findMotifs(motifs, 'wind solar')).toEqual([]);
		expect(findMotifs(motifs, ' ')).toEqual(motifs);
	});

	it('names a motif by its first title, otherwise by its key', () => {
		expect(motifLabel(motifs[1])).toBe('Photovoltaik');
		expect(motifLabel({ animatedIn: [], id: 'mond-und-sterne', titles: [] })).toBe(
			'mond und sterne'
		);
	});

	it('knows which motifs a set draws', () => {
		expect(drawsMotif({ motifs: ['windkraft'] }, 'solar')).toBe(false);
		expect(drawsMotif({}, 'solar')).toBe(true);
	});
});

describe('planTemplateMotifs', () => {
	const indicator = (libraryImage?: { imageSet?: string; motif: string }) => ({
		payload: { type: 'indicator', ...(libraryImage ? { libraryImage } : {}) }
	});
	const templates = [
		{ guid: 'a', motif: 'windkraft' },
		{ guid: 'b', motif: 'windkraft' },
		{ guid: 'c', motif: 'windkraft' },
		{ guid: 'd', motif: 'windkraft' },
		{ guid: 'e', motif: 'windkraft' },
		{ guid: 'f', motif: 'windkraft' }
	];
	const containers = new Map([
		['a', indicator()],
		['b', indicator({ motif: 'windkraft' })],
		['c', indicator({ motif: 'solar' })],
		['e', { payload: { type: 'binary_indicator' } }],
		['f', indicator({ imageSet: 'kreidetafel', motif: 'windkraft' })]
	]);

	it('sets a motif only where an indicator shows none, and keeps the choice of people', () => {
		expect(planTemplateMotifs(templates, containers)).toEqual([
			{ guid: 'a', kind: 'set', motif: 'windkraft' },
			{ guid: 'b', kind: 'unchanged', motif: 'windkraft' },
			{ current: 'solar', guid: 'c', kind: 'kept', motif: 'windkraft' },
			{ guid: 'd', kind: 'missing', motif: 'windkraft' },
			{ guid: 'e', kind: 'not_indicator', motif: 'windkraft', type: 'binary_indicator' },
			// More than the bare motif was chosen, so --remove leaves it alone.
			{ current: 'windkraft', guid: 'f', kind: 'kept', motif: 'windkraft' }
		]);
	});
});

describe('changing a picture in the picker', () => {
	const picker = pickerDirectory(directory);

	it('leaves empty choices to the package', () => {
		expect(
			changeLibraryPicture(
				picker,
				{ motif: 'windkraft' },
				{ imageSet: undefined, motion: undefined }
			)
		).toEqual({ motif: 'windkraft' });
	});

	it('keeps a color group that suits the image set the picture shows', () => {
		expect(
			changeLibraryPicture(
				picker,
				{ colorGroup: 'klar', motif: 'windkraft', tone: 'sdg-7' },
				{ imageSet: 'kreidetafel', motion: true }
			)
		).toEqual({
			colorGroup: 'klar',
			imageSet: 'kreidetafel',
			motif: 'windkraft',
			motion: true,
			tone: 'sdg-7'
		});
	});

	it('drops a color group, with its tone, that does not suit a newly chosen image set', () => {
		expect(
			changeLibraryPicture(
				picker,
				{ colorGroup: 'klar', motif: 'windkraft', tone: 'sdg-7' },
				{ imageSet: 'bunt' }
			)
		).toEqual({ imageSet: 'bunt', motif: 'windkraft' });
	});

	it('takes the colors of the default set where the chosen set does not draw the motif', () => {
		expect(shownImageSet(picker, { imageSet: 'nachhaltigkeit', motif: 'solar' })?.id).toBe(
			'minimal'
		);
		expect(
			changeLibraryPicture(
				picker,
				{ colorGroup: 'klar', motif: 'solar', tone: 'sdg-7' },
				{ imageSet: 'nachhaltigkeit' }
			)
		).toEqual({ colorGroup: 'klar', imageSet: 'nachhaltigkeit', motif: 'solar', tone: 'sdg-7' });
	});
});

describe('libraryImage', () => {
	it('names a motif, and optionally image set, color group, tone and motion', () => {
		expect(libraryImage.safeParse({ motif: 'windkraft' }).success).toBe(true);
		expect(
			libraryImage.safeParse({
				colorGroup: 'klar',
				imageSet: 'kreidetafel',
				motif: 'windkraft',
				motion: true,
				tone: 'sdg-7'
			}).success
		).toBe(true);
	});

	it.each([
		{},
		{ motif: '../windkraft' },
		{ motif: 'windkraft', size: 'large' },
		{ motif: 'a'.repeat(101) }
	])('refuses %j', (picture) => {
		expect(libraryImage.safeParse(picture).success).toBe(false);
	});
});
