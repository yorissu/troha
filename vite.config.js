
/**
 * Building the UI (npm run build -> dist/, which the core packs into the app) and
 * trying it out (npm run tauri dev, which starts this on port 5174 and opens the app on it).
 */

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
	root: 'ui',
	publicDir: 'public',
	// No hot swapping of components: app.svelte makes the app's controllers, and a swapped-in
	// copy would make a second set while the first lives on (its timers too: two theme
	// controllers taking turns, light and dark; an old data controller saving an old copy).
	// So any change to the UI's code reloads the page, and the CSS still updates in place.
	plugins: [svelte({ compilerOptions: { hmr: false } })],
	clearScreen: false, // keep the core's (Rust) messages on screen
	build: {
		outDir: '../dist',
		emptyOutDir: true,
		assetsDir: 'build',
		// Two pages: the board (index.html) and the phone page (phone.html: served by the hub, core/src/hub.rs).
		rollupOptions: { input: { board: 'ui/index.html', phone: 'ui/phone.html' } },
		target: 'es2022',
	},
	server: {
		port: 5174,
		strictPort: true, // the core opens exactly this port
		watch: { ignored: ['**/core/**'] },
		// Only the UI and its dependencies are served: never the rest of the project (the
		// hub passes phones' requests on to this in dev: dev_profiles/ is plain text).
		fs: {
			strict: true,
			allow: [fileURLToPath(new URL('./ui', import.meta.url)), fileURLToPath(new URL('./node_modules', import.meta.url))],
		},
	},
});
