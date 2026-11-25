/* global figma, __html__ */

/**
 * The part of the plugin that runs in Figma's sandbox: it exports the color
 * variables of the open file and hands them to the plugin window (ui.html),
 * which compares them with the repository and opens the pull request.
 *
 * Build code.js from this file with `npm run tokens:plugin`.
 */
import { exportColorTokens } from '../export-figma.js';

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
	try {
		const { files } = await exportColorTokens(figma);
		message.files = {};
		for (const [name, file] of Object.entries(files)) {
			if (!IGNORED.includes(name)) {
				// The same formatting as the token files in the repository
				message.files[name] = JSON.stringify(file, null, '\t') + '\n';
			}
		}
	} catch (error) {
		message.error = error.message;
	}
	return message;
}
