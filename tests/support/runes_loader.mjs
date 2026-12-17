/**
 * Lets Node's test runner import the controllers (ui/controllers/*.svelte.js): their
 * runes ($state, $derived) are compiled with Svelte's own compiler as they're loaded.
 * Vite's `import.meta.env` isn't there in Node: it reads as empty (not a development
 * build, no VITE_ settings).
 * Used with: node --import ./tests/support/register.mjs --test …
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

export async function load(url, context, nextLoad) {
	if (!url.endsWith('.svelte.js')) return nextLoad(url, context);
	const filename = fileURLToPath(url);
	const { js } = compileModule(await readFile(filename, 'utf8'), { filename, generate: 'client', dev: false });
	return { format: 'module', source: js.code.replaceAll('import.meta.env', '({})'), shortCircuit: true };
}
