import { z } from 'zod';

// The image library is a versioned package of SVG pictures, built in the repository
// knotdots-bildbibliothek: one file per image set, motif and format, drawn without a fixed tone,
// plus verzeichnis.json describing the package. The package uses German field names; the schema
// below reads them and hands the application English names.
//
// This module imports nothing of the application ($lib, $env …): the import workspace reads it
// directly to check a package before uploading it (import/src/uploadImageLibrary.ts).

export const imageLibraryVersion = z.string().regex(/^\d{4}\.\d{1,2}\.\d{1,2}$/);

// Where a package lies in the bucket: image-library/<version>/, with verzeichnis.json and one file per
// image set, motif and format (imageFilePath).
export const imageLibraryKey = (version: string, path: string) =>
	`image-library/${version}/${path}`;

export const directoryFile = 'verzeichnis.json';

// The version in the address makes every answer of the image library immutable.
export const cacheForAYear = 'public, max-age=31536000, immutable';

export const imageFilePath = (imageSet: string, motif: string, format: string) =>
	`${imageSet}/${motif}/${format}.svg`;

// The path segment for the image set the package uses by default
const defaultImageSet = 'standard';

// Up to 48 pixels an image set shows the pictogram of the set Minimal, in the colors of its other
// pictures, unless the package says that the set brings a miniature of its own (eigene_miniatur).
const iconImageSet = 'minimal';

const slug = z
	.string()
	.max(100)
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

// A tone colors a picture: its ground, its ink and, for set colors drawn in more colors, further
// named colors, which the files read from --kd-<name>. The schema only lets plain color values
// through, so they cannot break out of the style block they are written into (deliverImage).
const tone = z
	.object({
		farben: z.record(slug, hexColor).optional(),
		grund: hexColor,
		name: z.string().optional(),
		tinte: hexColor
	})
	.transform(({ farben, grund, name, tinte }) => ({
		background: grund,
		ink: tinte,
		...(farben ? { colors: farben } : {}),
		...(name ? { name } : {})
	}));

type ImageLibraryTone = z.infer<typeof tone>;

// Only what delivering and choosing pictures needs; the package holds more (templates, building
// blocks …). Unknown fields are ignored, so newer packages stay readable.
const directoryFields = z.object({
	version: imageLibraryVersion,
	pfad: z.literal('{bilderset}/{motiv}/{format}.svg'),
	standard: z.object({ bilderset: slug, bewegung: z.boolean() }),
	formate: z.record(slug, z.object({ bewegung: z.boolean() })),
	// farbgruppe is the color group a set shows without a choice; allgemeine_farbgruppen false means
	// it only shows its own set colors; motive names the motifs of a set that does not draw all of
	// them.
	bildersets: z.array(
		z.object({
			id: slug,
			name: z.string(),
			farbgruppe: slug,
			allgemeine_farbgruppen: z.boolean().default(true),
			eigene_miniatur: z.boolean().default(false),
			formate: z.array(slug),
			motive: z.array(slug).optional()
		})
	),
	// A color group with bilderset holds the set colors of that image set, which no other set can
	// take. With sdg_vorrang an indicator of an SDG always takes the color of its goal.
	farbgruppen: z.array(
		z.object({
			id: slug,
			name: z.string(),
			bilderset: slug.optional(),
			standard: slug,
			toene: z.record(slug, tone),
			zuordnung: z.object({ sdg: z.record(z.string(), slug) }),
			sdg_vorrang: z.boolean().default(false)
		})
	),
	// bewegt: the motif moves in the default image set; bewegt_in: the image sets it moves in
	motive: z.array(
		z.object({
			id: slug,
			titel: z.array(z.string()),
			bewegt: z.boolean(),
			bewegt_in: z.array(slug).optional()
		})
	),
	// The indicator templates of the indicator sets (SDG, MPSC …), each with its motif
	vorlagen: z.array(z.object({ guid: z.uuid(), motiv: slug })).default([])
});

// The names a package refers to must exist in it, or pictures would answer 404 for good: a version
// never changes once uploaded. The import command checks a package with this schema before uploading.
function checkReferences(d: z.infer<typeof directoryFields>, context: z.RefinementCtx) {
	const missing = (what: string, name: string) =>
		context.addIssue({ code: 'custom', message: `${what} ${name} is not in the package` });
	const formats = new Set(Object.keys(d.formate));
	const imageSets = new Map(d.bildersets.map((s) => [s.id, s]));
	const colorGroups = new Set(d.farbgruppen.map((g) => g.id));
	const motifs = new Set(d.motive.map((m) => m.id));

	if (!imageSets.has(d.standard.bilderset)) {
		missing('The default image set', d.standard.bilderset);
	}
	// Other sets and the icons fall back to these two, so they must draw every motif.
	for (const id of new Set([d.standard.bilderset, iconImageSet])) {
		if (imageSets.get(id)?.motive) {
			context.addIssue({ code: 'custom', message: `The image set ${id} must draw every motif` });
		}
	}
	for (const s of d.bildersets) {
		if (!colorGroups.has(s.farbgruppe)) {
			missing('The color group', s.farbgruppe);
		}
		s.formate.filter((f) => !formats.has(f)).forEach((f) => missing('The format', f));
		s.motive?.filter((m) => !motifs.has(m)).forEach((m) => missing('The motif', m));
	}
	d.vorlagen
		.filter((v) => !motifs.has(v.motiv))
		.forEach((v) => missing(`The motif of the template ${v.guid}`, v.motiv));
	if (new Set(d.vorlagen.map((v) => v.guid)).size < d.vorlagen.length) {
		context.addIssue({ code: 'custom', message: 'A template is named more than once' });
	}
	for (const g of d.farbgruppen) {
		[g.standard, ...Object.values(g.zuordnung.sdg)]
			.filter((t) => !Object.hasOwn(g.toene, t))
			.forEach((t) => missing(`The tone of ${g.id}`, t));
	}
}

export const imageLibraryDirectory = directoryFields
	.superRefine(checkReferences)
	.transform((d) => ({
		version: d.version,
		defaults: { imageSet: d.standard.bilderset, motion: d.standard.bewegung },
		formats: new Map(Object.entries(d.formate).map(([id, f]) => [id, { motion: f.bewegung }])),
		imageSets: new Map(
			d.bildersets.map((s) => [
				s.id,
				{
					colorGroup: s.farbgruppe,
					formats: new Set(s.formate),
					generalColorGroups: s.allgemeine_farbgruppen,
					id: s.id,
					name: s.name,
					ownIcon: s.eigene_miniatur,
					...(s.motive ? { motifs: new Set(s.motive) } : {})
				}
			])
		),
		colorGroups: new Map(
			d.farbgruppen.map((g) => [
				g.id,
				{
					defaultTone: g.standard,
					id: g.id,
					...(g.bilderset ? { imageSet: g.bilderset } : {}),
					name: g.name,
					sdgFirst: g.sdg_vorrang,
					sdgTones: new Map(Object.entries(g.zuordnung.sdg)),
					tones: new Map(Object.entries(g.toene))
				}
			])
		),
		motifs: new Map(
			d.motive.map((m) => [
				m.id,
				{
					animatedIn: m.bewegt_in ?? (m.bewegt ? [d.standard.bilderset] : []),
					titles: m.titel
				}
			])
		),
		templates: d.vorlagen.map((v) => ({ guid: v.guid, motif: v.motiv })),
		// The names of the tones of all color groups, as a request may name any of them
		tones: new Set(d.farbgruppen.flatMap((g) => Object.keys(g.toene)))
	}));

export type ImageLibraryDirectory = z.infer<typeof imageLibraryDirectory>;

type ImageSet = ImageLibraryDirectory['imageSets'] extends Map<string, infer S> ? S : never;

// What a request for a picture names: image set, motif and format in the path, the rest as parameters
export interface ImageRequest {
	colorGroup?: string | null;
	format: string;
	imageSet: string;
	motif: string;
	motion?: string | null;
	// The numbers of the SDGs of the indicator, such as "7,13", for its automatic tone
	sdg?: string | null;
	tone?: string | null;
}

interface ResolvedImage {
	motion: boolean;
	// The file within the package version
	path: string;
	tone: ImageLibraryTone;
}

// A color group suits an image set when it holds the set colors of that set, or when it is a general
// color group and the set takes general ones.
export function suitsImageSet(
	colorGroup: { imageSet?: string },
	imageSet: { generalColorGroups: boolean; id: string }
) {
	return colorGroup.imageSet ? colorGroup.imageSet === imageSet.id : imageSet.generalColorGroups;
}

// The image set whose colors a picture takes, and the one whose file draws it. A set that draws only
// some motifs gives way to the default image set for all others, so that every indicator keeps a
// picture when a whole unit chooses such a set. The icon of a set without a miniature of its own is
// the pictogram of the set Minimal, in the colors of the set it stands for.
function imageSetsOf(
	directory: ImageLibraryDirectory,
	chosen: ImageSet | undefined,
	motif: string,
	format: string
) {
	const imageSet =
		chosen?.motifs && !chosen.motifs.has(motif)
			? directory.imageSets.get(directory.defaults.imageSet)
			: chosen;
	const drawnBy =
		imageSet && format === 'icon' && !imageSet.ownIcon
			? (directory.imageSets.get(iconImageSet) ?? imageSet)
			: imageSet;
	return { drawnBy, imageSet };
}

// Every file a request may read, for the import command to check and upload: those the image sets
// draw themselves, without the icons the pictogram of the set Minimal stands in for.
export function imageFiles(directory: ImageLibraryDirectory) {
	const paths = new Set<string>();
	for (const chosen of directory.imageSets.values()) {
		for (const motif of directory.motifs.keys()) {
			for (const format of chosen.formats) {
				const { drawnBy } = imageSetsOf(directory, chosen, motif, format);
				if (drawnBy?.formats.has(format)) {
					paths.add(imageFilePath(drawnBy.id, motif, format));
				}
			}
		}
	}
	return [...paths];
}

// The opening <svg> tag a file of the package starts with, behind which deliverImage writes the tone
export const svgOpeningTag = (svg: string) => /^<svg\b[^>]*>/.exec(svg)?.[0];

// Checks a request against the directory. Unknown values yield undefined, which the route answers
// with 404 rather than guessing a substitute. Known values that do not suit the image set give way:
// a color group to the one the set shows by default, a tone to the automatic tone. Motion stays off
// unless the package or the request switch it on.
export function resolveImage(
	directory: ImageLibraryDirectory,
	request: ImageRequest
): ResolvedImage | undefined {
	const chosen = directory.imageSets.get(
		request.imageSet === defaultImageSet ? directory.defaults.imageSet : request.imageSet
	);
	const { drawnBy, imageSet } = imageSetsOf(directory, chosen, request.motif, request.format);
	const format = directory.formats.get(request.format);
	if (!imageSet || !drawnBy || !format || !drawnBy.formats.has(request.format)) {
		return undefined;
	}
	if (!directory.motifs.has(request.motif)) {
		return undefined;
	}

	const requestedColorGroup =
		request.colorGroup != null ? directory.colorGroups.get(request.colorGroup) : undefined;
	if (request.colorGroup != null && !requestedColorGroup) {
		return undefined;
	}
	const colorGroup =
		requestedColorGroup && suitsImageSet(requestedColorGroup, imageSet)
			? requestedColorGroup
			: directory.colorGroups.get(imageSet.colorGroup);
	if (!colorGroup) {
		return undefined;
	}

	if (request.tone != null && !directory.tones.has(request.tone)) {
		return undefined;
	}
	if (request.sdg != null && !/^\d{1,2}(?:,\d{1,2}){0,16}$/.test(request.sdg)) {
		return undefined;
	}
	// The automatic tone is the tone of the first SDG the color group has one for. It comes after a
	// chosen tone of the color group, except in a color group of the original SDG colors: there the
	// goal decides, so that an indicator of an SDG never shows the color of another goal.
	const sdgTone = (request.sdg?.split(',') ?? [])
		.map((n) => colorGroup.sdgTones.get(String(Number(n))))
		.find((t) => t !== undefined);
	const chosenTone =
		request.tone != null && colorGroup.tones.has(request.tone) ? request.tone : undefined;
	const tone = colorGroup.tones.get(
		(colorGroup.sdgFirst ? (sdgTone ?? chosenTone) : (chosenTone ?? sdgTone)) ??
			colorGroup.defaultTone
	);
	if (!tone) {
		return undefined;
	}

	const motion = request.motion ?? (directory.defaults.motion ? '1' : '0');
	if (motion !== '0' && motion !== '1') {
		return undefined;
	}

	return {
		motion: motion === '1' && format.motion,
		path: imageFilePath(drawnBy.id, request.motif, request.format),
		tone
	};
}

// Colors a picture and switches its motion by inserting a style block right after the opening <svg>
// tag. The drawing stays untouched: the files read their colors from --kd-grund, --kd-tinte and
// --kd-<name>. Names and values passed the schema of the directory, so they cannot break out of the
// block.
export function deliverImage(svg: string, tone: ImageLibraryTone, motion: boolean) {
	const opening = svgOpeningTag(svg);
	if (!opening) {
		throw new Error('The image does not start with an <svg> element.');
	}
	const colors = Object.entries(tone.colors ?? {})
		.map(([name, value]) => `;--kd-${name}:${value}`)
		.join('');
	const style = `<style>svg{--kd-grund:${tone.background};--kd-tinte:${tone.ink}${colors}}${
		motion ? '' : '*{animation:none!important}'
	}</style>`;
	return `${opening}${style}${svg.slice(opening.length)}`;
}

// ---- Choosing a picture
//
// The browser loads what choosing a picture needs as plain JSON from /image-library/<version>. Its
// shape follows this code while the answer is kept for a year, so the address carries pickerSchema:
// a change of the shape raises it, and the route answers only the current one.

export const pickerSchema = 1;

export function pickerDirectory(directory: ImageLibraryDirectory) {
	return {
		colorGroups: [...directory.colorGroups.values()].map((g) => ({
			id: g.id,
			...(g.imageSet ? { imageSet: g.imageSet } : {}),
			name: g.name,
			tones: [...g.tones].map(([id, t]) => ({ background: t.background, id, name: t.name ?? id }))
		})),
		defaultImageSet: directory.defaults.imageSet,
		imageSets: [...directory.imageSets.values()].map((s) => ({
			generalColorGroups: s.generalColorGroups,
			id: s.id,
			...(s.motifs ? { motifs: [...s.motifs] } : {}),
			name: s.name
		})),
		motifs: [...directory.motifs].map(([id, m]) => ({
			animatedIn: m.animatedIn,
			id,
			titles: m.titles
		}))
	};
}

export type PickerDirectory = ReturnType<typeof pickerDirectory>;

type PickerMotif = PickerDirectory['motifs'][number];

// The credit of every picture of the library. They were drawn with the help of AI, which the credit
// says next to it (see image_library.credit in the translations).
export const imageLibraryAttribution = 'knot dots UG, CC BY 4.0';

export type ImageLibraryFormat = 'icon' | 'quadrat' | 'cover';

// A picture as a container chooses it, stored as libraryImage of an indicator: the motif, and
// optionally image set, color group, tone and motion; what it leaves out is the default of the
// package. While a motif is set, the picture is shown, and an uploaded icon and cover stay stored but
// hidden.
export const libraryImage = z
	.strictObject({
		colorGroup: slug.optional(),
		imageSet: slug.optional(),
		motif: slug,
		motion: z.boolean().optional(),
		tone: slug.optional()
	})
	.describe(
		'A picture from the image library: its motif, and optionally image set, color group, tone and motion.'
	);

export type LibraryPicture = z.infer<typeof libraryImage>;

// The address of a picture of the package version. The SDGs go along even with a chosen tone, as a
// color group of the original SDG colors puts the goal first (resolveImage).
export function libraryImageURL(
	picture: LibraryPicture,
	format: ImageLibraryFormat,
	{ sdg = [], version }: { sdg?: number[]; version: string }
) {
	const params = new URLSearchParams();
	if (picture.colorGroup) {
		params.set('colorGroup', picture.colorGroup);
	}
	if (picture.tone) {
		params.set('tone', picture.tone);
	}
	if (sdg.length > 0) {
		params.set('sdg', sdg.join(','));
	}
	// Icons never move, so their address leaves motion out and is the same with it or without.
	if (picture.motion !== undefined && format !== 'icon') {
		params.set('motion', picture.motion ? '1' : '0');
	}
	const query = params.size > 0 ? `?${params}` : '';
	const imageSet = picture.imageSet ?? defaultImageSet;
	return `/image-library/${version}/${imageSet}/${picture.motif}/${format}.svg${query}`;
}

// Whether an image set draws a motif; a set without a list of its own draws every one.
export function drawsMotif(imageSet: { motifs?: string[] }, motif: string) {
	return !imageSet.motifs || imageSet.motifs.includes(motif);
}

// The image set a picture shows: the chosen one, or the default of the package where none is chosen
// or the chosen one does not draw the motif (as resolveImage does on the server)
export function shownImageSet(directory: PickerDirectory, picture: LibraryPicture) {
	const chosen = directory.imageSets.find(({ id }) => id === picture.imageSet);
	return chosen && drawsMotif(chosen, picture.motif)
		? chosen
		: directory.imageSets.find(({ id }) => id === directory.defaultImageSet);
}

// A picture after a change in the picker. Empty choices are left out, so that the defaults of the
// package apply, and a color group that does not suit the image set the picture then shows goes,
// together with its tone.
export function changeLibraryPicture(
	directory: PickerDirectory,
	picture: LibraryPicture,
	change: Partial<LibraryPicture>
): LibraryPicture {
	const next = { ...picture, ...change };
	const imageSet = shownImageSet(directory, next);
	const colorGroup = directory.colorGroups.find(({ id }) => id === next.colorGroup);
	const keepsColor = Boolean(colorGroup && imageSet && suitsImageSet(colorGroup, imageSet));
	return {
		motif: next.motif,
		...(next.imageSet ? { imageSet: next.imageSet } : {}),
		...(keepsColor && next.colorGroup ? { colorGroup: next.colorGroup } : {}),
		...(keepsColor && next.tone ? { tone: next.tone } : {}),
		...(next.motion !== undefined ? { motion: next.motion } : {})
	};
}

// The motifs whose key or one of whose titles contains every word of the search, in their order
export function findMotifs(motifs: PickerMotif[], search: string) {
	const words = search.toLocaleLowerCase('de').split(/\s+/).filter(Boolean);
	if (words.length === 0) {
		return motifs;
	}
	return motifs.filter((m) => {
		const text = [m.id.replaceAll('-', ' '), ...m.titles].join(' ').toLocaleLowerCase('de');
		return words.every((w) => text.includes(w));
	});
}

// The name of a motif: its first title, otherwise its key
export function motifLabel(motif: PickerMotif) {
	return motif.titles[0] ?? motif.id.replaceAll('-', ' ');
}

// ---- Motifs of the indicator templates

type TemplateDecision =
	// The indicator gets the motif of the package.
	| { kind: 'set'; guid: string; motif: string }
	// It shows that motif already.
	| { kind: 'unchanged'; guid: string; motif: string }
	// Someone chose another motif for it, or more than its motif, and that choice stays.
	| { current: string; kind: 'kept'; guid: string; motif: string }
	// There is no current indicator with this GUID in this installation.
	| { kind: 'missing'; guid: string; motif: string }
	// The GUID names an object of another type.
	| { kind: 'not_indicator'; guid: string; motif: string; type: string };

// What happens to the indicator each template of a package names. A choice made by people wins over
// the package, so a motif is only set where the indicator shows none yet.
export function planTemplateMotifs(
	templates: Array<{ guid: string; motif: string }>,
	containers: Map<string, { payload: { libraryImage?: LibraryPicture; type: string } }>
): TemplateDecision[] {
	return templates.map(({ guid, motif }) => {
		const container = containers.get(guid);
		if (!container) {
			return { guid, kind: 'missing', motif };
		}
		if (container.payload.type !== 'indicator') {
			return { guid, kind: 'not_indicator', motif, type: container.payload.type };
		}
		const current = container.payload.libraryImage;
		if (!current) {
			return { guid, kind: 'set', motif };
		}
		// Only the bare motif of the package counts as unchanged; image set, color or motion chosen on
		// top of it are a choice of people as much as another motif.
		return current.motif === motif && Object.keys(current).length === 1
			? { guid, kind: 'unchanged', motif }
			: { current: current.motif, guid, kind: 'kept', motif };
	});
}
