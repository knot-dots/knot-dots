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

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

// A tone colors a picture: its ground, its ink and, for set colors drawn in more colors, further
// named colors, which the files read from --kd-<name>. The schema only lets plain color values
// through, so they cannot break out of the style block they are written into (deliverImage).
const tone = z
	.object({ farben: z.record(slug, hexColor).optional(), grund: hexColor, tinte: hexColor })
	.transform(({ farben, grund, tinte }) => ({
		background: grund,
		ink: tinte,
		...(farben ? { colors: farben } : {})
	}));

type ImageLibraryTone = z.infer<typeof tone>;

// Only what delivering pictures needs; the package holds more (names, titles, templates …), which
// later steps read when they need it. Unknown fields are ignored, so newer packages stay readable.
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
			bilderset: slug.optional(),
			standard: slug,
			toene: z.record(slug, tone),
			zuordnung: z.object({ sdg: z.record(z.string(), slug) }),
			sdg_vorrang: z.boolean().default(false)
		})
	),
	motive: z.array(z.object({ id: slug }))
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
					...(g.bilderset ? { imageSet: g.bilderset } : {}),
					sdgFirst: g.sdg_vorrang,
					sdgTones: new Map(Object.entries(g.zuordnung.sdg)),
					tones: new Map(Object.entries(g.toene))
				}
			])
		),
		motifs: new Set(d.motive.map((m) => m.id)),
		// The names of the tones of all color groups, as a request may name any of them
		tones: new Set(d.farbgruppen.flatMap((g) => Object.keys(g.toene)))
	}));

export type ImageLibraryDirectory = z.infer<typeof imageLibraryDirectory>;

type ImageSet = ImageLibraryDirectory['imageSets'] extends Map<string, infer S> ? S : never;
type ColorGroup = ImageLibraryDirectory['colorGroups'] extends Map<string, infer G> ? G : never;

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
function suitsImageSet(colorGroup: ColorGroup, imageSet: ImageSet) {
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
