
/**
 * Keeps the UI's dependencies one way: fails (exit 1) if an import goes sideways,
 * upward, or round in a circle. Runs before every build (npm run build), or alone:
 *
 *     npm run check:layers
 *
 * The layers, bottom to top (each may import only from layers below it):
 *
 *   lib            plain helpers (dates, rules, taps…); only other lib files, svelte, and
 *                  qrcode-generator (lib/qr.js wraps it)
 *   primitives     components/primitives: rectangle, text, icon, stack…
 *   controls       components/controls: built on primitives
 *   composites     components/composites: built on controls (and primitives)
 *   widgets        components/widgets: built on composites (and below)
 *   sections       components/sections: whole parts of a screen (the sidebar, an editor), built on widgets
 *   views          whole screens, built from components; they get controllers as props
 *   app            the files at the top of ui/ (app.svelte and main.js, phone_app.svelte and
 *                  phone.js): they wire views to controllers
 *
 * Beside them, controllers (the state and what taps do): they may import lib and
 * other controllers (never in a circle), and talk to the core; never components or
 * views. Components and views never import controllers.
 *
 * Within a layer, components don't import each other (a sideways branch): if one
 * needs another, it belongs a layer up. lib files and controllers may import their
 * own kind, as long as nothing goes round in a circle.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const UI = join(ROOT, 'ui');

const COMPONENT_RANK = { primitives: 1, controls: 2, composites: 3, widgets: 4, sections: 5 };
const PACKAGES = {
	lib: ['svelte', 'qrcode-generator'],
	component: ['svelte'],
	view: ['svelte'],
	controller: ['svelte', '@tauri-apps/api/core', '@tauri-apps/api/event'],
	app: ['svelte'],
};

/** What a file is: { kind, rank, name }. */
function layerOf(path) {
	const parts = relative(UI, path).split(sep);
	if (parts[0] === 'lib') return { kind: 'lib', rank: 0, name: 'lib' };
	if (parts[0] === 'components' && parts[1] in COMPONENT_RANK) return { kind: 'component', rank: COMPONENT_RANK[parts[1]], name: parts[1] };
	if (parts[0] === 'views') return { kind: 'view', rank: 6, name: 'views' };
	if (parts[0] === 'controllers') return { kind: 'controller', rank: null, name: 'controllers' };
	if (parts[0] === 'style') return { kind: 'style', rank: null, name: 'style' };
	if (parts.length === 1) return { kind: 'app', rank: 7, name: 'app' };
	return { kind: 'unknown', rank: null, name: parts.slice(0, 2).join('/') };
}

function filesIn(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return entry.name === 'public' ? [] : filesIn(path);
		return /\.(js|svelte)$/.test(entry.name) ? [path] : [];
	});
}

/** The modules a file imports (static, re-exported and dynamic). */
function importsOf(text) {
	const specifiers = [];
	const pattern = /\b(?:import|export)\s+(?:[\s\S]*?\sfrom\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
	for (const match of text.matchAll(pattern)) specifiers.push(match[1] ?? match[2]);
	return specifiers;
}

const problems = [];
const graph = new Map(); // file -> files it imports

for (const file of filesIn(UI)) {
	const from = layerOf(file);
	const where = relative(ROOT, file);
	const edges = [];
	graph.set(file, edges);
	if (from.kind === 'unknown') problems.push(`${where}  isn't in any layer (lib, components/<layer>, views, controllers)`);

	for (const specifier of importsOf(readFileSync(file, 'utf8'))) {
		if (!specifier.startsWith('.')) {
			const allowed = PACKAGES[from.kind] ?? [];
			if (!allowed.some((name) => specifier === name || specifier.startsWith(`${name}/`))) {
				problems.push(`${where}  imports the package "${specifier}": ${from.name} may only use ${allowed.join(', ') || 'none'}`);
			}
			continue;
		}
		const target = resolve(dirname(file), specifier);
		if (!existsSync(target)) {
			problems.push(`${where}  imports "${specifier}", which doesn't exist`);
			continue;
		}
		const to = layerOf(target);
		const rule = check(from, to);
		if (rule) problems.push(`${where}  imports ${relative(ROOT, target)}: ${rule}`);
		if (/\.(js|svelte)$/.test(target) && !edges.includes(target)) edges.push(target);
	}
}

/** Why `from` may not import `to` (null: it may). */
function check(from, to) {
	if (to.kind === 'style') return from.kind === 'app' ? null : 'only the app (main.js, phone.js) loads the style file';
	if (from.kind === 'app') return null;
	if (to.kind === 'app') return 'nothing imports the app';
	if (from.kind === 'controller') {
		return to.kind === 'lib' || to.kind === 'controller' ? null : 'controllers use only lib and other controllers';
	}
	if (to.kind === 'controller') return `no controllers in ${from.name}: they come in as props`;
	if (from.kind === 'lib') return to.kind === 'lib' ? null : 'lib uses only lib';
	if (to.kind === 'view') return 'views are only put on screen by the app';
	if (from.kind === 'component' && to.kind === 'component' && to.rank >= from.rank) {
		return to.rank === from.rank
			? `${from.name} don't import each other (move it a layer up)`
			: `${from.name} can't use ${to.name} (it's a layer up)`;
	}
	return null;
}

// Components used in markup must be imported (Svelte only finds out when it's drawn).
for (const file of graph.keys()) {
	if (!file.endsWith('.svelte')) continue;
	const text = readFileSync(file, 'utf8');
	const markup = text.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
	const imported = new Set([...text.matchAll(/import\s+(\w+)\s+from\s+['"][^'"]+\.svelte['"]/g)].map((m) => m[1]));
	const snippets = new Set([...text.matchAll(/\{#snippet\s+(\w+)/g)].map((m) => m[1]));
	for (const [, name] of markup.matchAll(/<([A-Z]\w*)[\s/>]/g)) {
		if (!imported.has(name) && !snippets.has(name)) problems.push(`${relative(ROOT, file)}  uses <${name}> without importing it`);
	}
}

// Circles (possible among lib files and among controllers).
const state = new Map(); // file -> 'visiting' | 'done'
function visit(file, path) {
	if (state.get(file) === 'done') return;
	if (state.get(file) === 'visiting') {
		const circle = path.slice(path.indexOf(file)).concat(file).map((f) => relative(ROOT, f));
		problems.push(`circle: ${circle.join(' -> ')}`);
		return;
	}
	state.set(file, 'visiting');
	for (const next of graph.get(file) ?? []) visit(next, path.concat(file));
	state.set(file, 'done');
}
for (const file of graph.keys()) visit(file, []);

if (problems.length) {
	console.error(`Layers broken (${problems.length}):\n  ${problems.join('\n  ')}`);
	process.exit(1);
}
console.log(`Layers: ${graph.size} files, every import goes one way.`);
