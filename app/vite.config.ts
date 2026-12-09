import { sveltekit } from '@sveltejs/kit/vite';
import { FileSystemIconLoader } from 'unplugin-icons/loaders';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit(),
		Icons({
			compiler: 'svelte',
			customCollections: {
				knotdots: FileSystemIconLoader('./src/lib/assets/icons')
			},
			iconCustomizer(collection, icon, props) {
				if (collection === 'heroicons') {
					props.width = '20px';
					props.height = '20px';
				} else if (collection === 'flowbite') {
					props.width = '20px';
					props.height = '20px';
				} else if (collection === 'knotdots') {
					props.width = '20px';
					props.height = '20px';
				}
			}
		})
	],
	resolve: {
		// Uppy renders with Preact. @auth/core pins an older Preact, which keeps
		// npm from hoisting one copy for all Uppy packages, so each of them ends
		// up with its own. Bundle a single copy for all of Uppy. Vite resolves it
		// from the app root, where it would otherwise find the copy @auth/core
		// pins, so app/package.json lists the Preact version that Uppy requires.
		dedupe: ['preact']
	},
	test: {
		// The app container enables Roarr for the dev server, but in tests the
		// logs of Slonik and the indexing queue drown out the results.
		env: { ROARR_LOG: 'false' },
		include: ['src/**/*.{test,spec}.{js,ts}']
	}
});
