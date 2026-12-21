/* global figma, __html__ */

/**
 * The part of the plugin that runs in Figma's sandbox: it exports the color
 * variables of the open file and hands them to the plugin window (ui.html),
 * which compares them with the repository and opens the pull request.
 *
 * Build code.js from this file with `npm run tokens:plugin`.
 */
import { exportColorTokens } from '../export-figma.js';

// The color collections the repository keeps, by their key. A copy of a
// library or a scratch file can have a collection of the same name, but its
// key differs, so the plugin cannot remove the library's tokens from there.
const COLLECTIONS = {
	// Design System Variables
	'23bf61019639c42fb0c34996c59d090dc17803f1': 'Colors',
	// Design-Bibliothek
	'18ff29751475b660b29a6240a74b5e577c85318f': '01 - Theme',
	fafb45487c15dfff029d1c13c95d10fe04fef234: '02 - System',
	'4f8c292af0a132258155d808677ef34a21f568a5': '02 - Module',
	cd6acdf166a08a0e4a516583aa7233ef3be857be: '02 - Status',
	'0b587e5b8d1884fa02917810b0172afd38aca04e': '02 - Content',
	'50acb4336a3feeb8113a3b404c6dc3f4cc4150ed': 'Neutral',
	cc250471ae02ab45d4fd90343409ecb5ac9e0e0d: 'Chart'
};

// Exported files the repository does not keep. Flowbite is the original
// palette of the UI kit the design system started from.
const IGNORED = ['colors/flowbite.tokens.json'];

// The GitHub token and base branch, stored by Figma on this computer only
const SETTINGS = 'github-settings';

figma.showUI(__html__, { width: 380, height: 540, themeColors: true });

// Puts the "Export tokens to GitHub" button into the sidebar of this file,
// shown whenever nothing is selected. Dev Mode cannot change the file.
if (figma.editorType === 'figma') {
	try {
		figma.root.setRelaunchData({ export: 'Export the color variables as design tokens' });
	} catch {
		// Without edit access the file keeps no button, the export still works.
	}
}

figma.ui.onmessage = async (message) => {
	if (message.type === 'ready') {
		figma.ui.postMessage(await initialize());
	} else if (message.type === 'save-settings') {
		await figma.clientStorage.setAsync(SETTINGS, message.settings);
	} else if (message.type === 'notify') {
		figma.notify(message.text);
	} else if (message.type === 'close') {
		figma.closePlugin();
	}
};

async function initialize() {
	const message = {
		type: 'init',
		settings: (await figma.clientStorage.getAsync(SETTINGS)) || { token: '', base: 'main' },
		fileName: figma.root.name,
		user: figma.currentUser ? figma.currentUser.name : null
	};
	const collections = await figma.variables.getLocalVariableCollectionsAsync();
	const withColors = new Set(
		(await figma.variables.getLocalVariablesAsync('COLOR')).map(
			(variable) => variable.variableCollectionId
		)
	);
	// Color collections the repository does not keep, like a new one in the library
	message.ignored = collections
		.filter((collection) => withColors.has(collection.id) && !(collection.key in COLLECTIONS))
		.map((collection) => collection.name);
	if (!collections.some((collection) => collection.key in COLLECTIONS)) {
		message.error =
			'This file has none of the color collections the repository keeps. Run the plugin in the libraries Design-Bibliothek or Design System Variables.';
		return message;
	}

	try {
		const { files } = await exportColorTokens(figma, { keys: Object.keys(COLLECTIONS) });
		message.files = {};
		for (const [name, file] of Object.entries(files)) {
			if (!IGNORED.includes(name)) {
				// The same formatting as the token files in the repository
				message.files[name] = JSON.stringify(file, null, '\t') + '\n';
			}
		}
	} catch (error) {
		message.error = `The export failed: ${error.message}`;
	}
	return message;
}
