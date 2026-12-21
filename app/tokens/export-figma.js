/**
 * Export the color variables of a Figma file as design tokens in the DTCG
 * format (2025.10).
 *
 * The script runs inside Figma with the Plugin API, because Figma's REST API
 * for variables needs an Enterprise plan. Our Figma plugin (figma-plugin/)
 * calls it, and so can the use_figma tool of the Figma connector. It returns
 * the token files instead of writing them, since a Figma script has no file
 * system.
 *
 * DTCG has no notion of modes, so each mode of a collection becomes a file
 * of its own: `<collection>/<mode>.tokens.json`. Aliases become references
 * like "{color.gray.900}", also when they point into another library file.
 *
 * Figma can also alias a color with an opacity, which DTCG cannot express.
 * Such a token gets the resolved color as its value, and the reference and
 * opacity in `$extensions["de.knotdots.figma-alias"]`, so that the CSS can
 * keep pointing to the palette.
 */

// Variables in these collections get a group prepended to their path, because
// their names ("gray/900") lack the "color/" group the other collections have.
const PATH_PREFIX = { Colors: ['color'] };

const EXTENSION = 'de.knotdots.figma-alias';

/**
 * @param {PluginAPI} figma The Plugin API object
 * @param {{ collections?: string[], keys?: string[], modes?: string[] }} [options]
 *   Only export the collections with these names or keys, and the modes with
 *   these names
 * @returns {Promise<{ files: Record<string, object>, checksums: Record<string, string> }>}
 *   Token files by path, and a checksum of each file's JSON for verifying a copy
 */
export async function exportColorTokens(figma, options = {}) {
	const collectionsById = new Map();

	async function getCollection(id) {
		if (!collectionsById.has(id)) {
			collectionsById.set(id, await figma.variables.getVariableCollectionByIdAsync(id));
		}
		return collectionsById.get(id);
	}

	async function getTarget(variable, alias) {
		const target = await figma.variables.getVariableByIdAsync(alias.id);
		if (!target) {
			throw new Error(`Variable ${variable.name} refers to a missing variable`);
		}
		return target;
	}

	async function reference(variable) {
		const collection = await getCollection(variable.variableCollectionId);
		if (!collection) {
			throw new Error(`The collection of variable ${variable.name} is missing`);
		}
		const path = [...(PATH_PREFIX[collection.name] || []), ...variable.name.split('/')];
		for (const segment of path) {
			if (!segment || segment.startsWith('$') || /[{}.]/.test(segment)) {
				throw new Error(`Variable ${variable.name} cannot be named like this in DTCG`);
			}
		}
		return path;
	}

	// The color of a variable. `modes` maps the ids of the collections being
	// exported to the mode being exported; other collections count with their
	// default mode, which is what Figma shows where no mode is chosen.
	async function resolveColor(variable, modes, seen = []) {
		if (seen.includes(variable.id)) {
			throw new Error(`Variable ${variable.name} refers to itself`);
		}
		const collection = await getCollection(variable.variableCollectionId);
		const value = variable.valuesByMode[modes[collection.id] || collection.defaultModeId];
		if (isAlias(value)) {
			return resolveColor(await getTarget(variable, value), modes, [...seen, variable.id]);
		}
		if (isColor(value)) {
			return value;
		}
		if (isColorWithOpacity(value)) {
			const base = isAlias(value.color)
				? await resolveColor(await getTarget(variable, value.color), modes, [...seen, variable.id])
				: value.color;
			return { ...base, a: alpha(base) * (value.opacity / 100) };
		}
		throw new Error(`Variable ${variable.name} has the unexpected value ${JSON.stringify(value)}`);
	}

	async function token(variable, value, modes) {
		if (isAlias(value)) {
			return { $value: `{${(await reference(await getTarget(variable, value))).join('.')}}` };
		}
		if (isColor(value)) {
			return { $value: color(value) };
		}
		if (isColorWithOpacity(value)) {
			const opacity = round(value.opacity / 100);
			if (isColor(value.color)) {
				return { $value: color({ ...value.color, a: alpha(value.color) * opacity }) };
			}
			const target = await getTarget(variable, value.color);
			const base = await resolveColor(target, modes);
			return {
				$value: color({ ...base, a: alpha(base) * opacity }),
				$extensions: {
					[EXTENSION]: { token: `{${(await reference(target)).join('.')}}`, opacity }
				}
			};
		}
		throw new Error(`Variable ${variable.name} has the unexpected value ${JSON.stringify(value)}`);
	}

	const files = {};
	const checksums = {};
	// The collection and mode each file comes from
	const origins = {};

	for (const collection of await figma.variables.getLocalVariableCollectionsAsync()) {
		if (options.collections && !options.collections.includes(collection.name)) {
			continue;
		}
		if (options.keys && !options.keys.includes(collection.key)) {
			continue;
		}

		const variables = [];
		for (const id of collection.variableIds) {
			const variable = await figma.variables.getVariableByIdAsync(id);
			if (variable && variable.resolvedType === 'COLOR') {
				variables.push(variable);
			}
		}
		if (variables.length === 0) {
			continue;
		}

		for (const mode of collection.modes) {
			if (options.modes && !options.modes.includes(mode.name)) {
				continue;
			}

			const file = { $description: `Figma: ${collection.name} / ${mode.name}` };
			for (const variable of variables) {
				const path = await reference(variable);
				let group = file;
				for (let i = 0; i < path.length - 1; i++) {
					if (!group[path[i]]) {
						group[path[i]] = i === 0 ? { $type: 'color' } : {};
					}
					group = group[path[i]];
					if ('$value' in group) {
						throw new Error(`Variable ${variable.name} is nested in a token`);
					}
				}
				const last = path[path.length - 1];
				if (last in group) {
					throw new Error(
						`Variable ${variable.name} has the name of another variable or group in ${collection.name}`
					);
				}
				const result = await token(variable, variable.valuesByMode[mode.modeId], {
					[collection.id]: mode.modeId
				});
				if (variable.description) {
					result.$description = variable.description;
				}
				group[last] = result;
			}

			const name = `${slug(collection.name)}/${slug(mode.name)}.tokens.json`;
			const origin = `${collection.name} / ${mode.name}`;
			if (name in files) {
				throw new Error(`${origins[name]} and ${origin} would both be exported to ${name}`);
			}
			origins[name] = origin;
			files[name] = file;
			checksums[name] = checksum(JSON.stringify(file));
		}
	}

	return { files, checksums };
}

function isAlias(value) {
	return Boolean(value) && value.type === 'VARIABLE_ALIAS';
}

function isColor(value) {
	return Boolean(value) && typeof value === 'object' && 'r' in value;
}

// Figma stores an alias with opacity as { color, opacity }, the opacity in percent
function isColorWithOpacity(value) {
	return (
		Boolean(value) &&
		typeof value === 'object' &&
		typeof value.opacity === 'number' &&
		(isAlias(value.color) || isColor(value.color))
	);
}

function alpha(value) {
	return value.a === undefined ? 1 : value.a;
}

// Figma stores floats with noise, 15 % opacity comes back as 0.15000000953674317
function round(x) {
	return Math.round(x * 10000) / 10000;
}

function color({ r, g, b, a }) {
	const value = { colorSpace: 'srgb', components: [r, g, b].map(round) };
	if (a !== undefined && a < 1) {
		value.alpha = round(a);
	}
	value.hex =
		'#' +
		[r, g, b]
			.map((x) =>
				Math.round(x * 255)
					.toString(16)
					.padStart(2, '0')
			)
			.join('');
	return value;
}

// "02 - System" becomes "system", "in_planning" becomes "in-planning"
function slug(name) {
	const result = name
		.replace(/^\d+\s*-\s*/, '')
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	if (!result) {
		throw new Error(`"${name}" gives no file name, it needs letters or digits`);
	}
	return result;
}

// FNV-1a, enough to notice a token file that changed on its way to the repo
function checksum(text) {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(16).padStart(8, '0');
}
