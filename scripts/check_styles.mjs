
/**
 * Keeps the look in one place: fails (exit 1) if a style turns up anywhere but
 * ui/style/theme.css. Runs before every build (npm run build), or alone:
 *
 *     npm run check:styles
 *
 * The rules:
 *   1. The only CSS file is ui/style/theme.css.
 *   2. No component, view or HTML page has a <style> block.
 *   3. No inline styles (style="…" or style:prop), except that primitives may set a
 *      custom property from a prop (style:--columns={columns}): a value, not a look.
 *   4. Views (ui/views/) don't pick classes (class="…" or class:name): they say what
 *      they want with components' props (tone="primary"), and the theme draws it.
 *   5. No raw style values in markup: colours (#abc, rgb(…)), lengths (12px, 2rem),
 *      times (300ms), angles (8deg).
 *   6. Scripts don't set styles (element.style…), except custom properties ('--…').
 *   7. Scrollbars only in a page's content (its body): the only rules that may scroll
 *      are the Scroll primitive's (and the phone page's own document), and only the
 *      Page widget uses Scroll. Everything else fits, or is cut.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const UI = join(ROOT, 'ui');
const THEME = join(UI, 'style', 'theme.css');
const PRIMITIVES = join(UI, 'components', 'primitives') + sep;
const VIEWS = join(UI, 'views') + sep;

const RAW_VALUE = /(#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|color-mix|cubic-bezier)\(|(?<![\w$.-])\d*\.?\d+(?:px|rem|em|vh|vw|vmin|vmax|ms|deg|fr)\b)/i;

const problems = [];

/** The only rules that may scroll (rule 7). */
const SCROLLING_RULES = new Set(['.scroll[data-axis="y"]', 'html[data-app="phone"] body', '.stage-content[data-view="gallery"]']);
const PAGE = join(UI, 'components', 'widgets', 'page.svelte');
const SCROLL = join(UI, 'components', 'primitives', 'scroll.svelte');

function filesIn(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return entry.name === 'public' ? [] : filesIn(path);
		return [path];
	});
}

function report(path, text, index, rule) {
	const line = text.slice(0, index).split('\n').length;
	problems.push(`${relative(ROOT, path)}:${line}  ${rule}`);
}

/** The markup of a .svelte file: everything outside <script> blocks and comments (blanked, so line numbers stay). */
function markupOf(text) {
	return text.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, ' '));
}

for (const path of filesIn(UI)) {
	const text = readFileSync(path, 'utf8');

	if (path.endsWith('.css') && path !== THEME) {
		report(path, text, 0, 'CSS outside ui/style/theme.css: move it there');
		continue;
	}

	if (path === THEME) {
		const css = text.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '));
		for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			if (!/overflow(-[xy])?\s*:\s*[^;]*\b(auto|scroll|overlay)\b/.test(rule[2])) continue;
			const selector = rule[1].trim();
			if (!SCROLLING_RULES.has(selector)) report(path, css, rule.index + rule[0].indexOf(selector), `"${selector}" scrolls: only a page's content may (the Scroll primitive)`);
		}
	}

	// By the file it imports, whatever name it's given there.
	const SCROLL_IMPORT = /<Scroll\b|['"][^'"]*primitives\/scroll\.svelte['"]/;
	if (path.endsWith('.svelte') && path !== PAGE && path !== SCROLL && SCROLL_IMPORT.test(text)) {
		report(path, text, text.search(SCROLL_IMPORT), "Scroll outside the Page widget: only a page's content scrolls");
	}

	// Markup: the components and views, and the two HTML pages (index.html, phone.html).
	if (/\.(svelte|html)$/.test(path)) {
		const markup = markupOf(text);
		for (const match of markup.matchAll(/<style\b/g)) {
			report(path, markup, match.index, '<style> block: put the rules in ui/style/theme.css');
		}
		for (const match of markup.matchAll(/\bstyle(=|:(?!--)[\w-]+)/g)) {
			report(path, markup, match.index, 'inline style: give the component a prop, and draw it in ui/style/theme.css');
		}
		if (!path.startsWith(PRIMITIVES)) {
			for (const match of markup.matchAll(/\bstyle:--/g)) {
				report(path, markup, match.index, 'custom property set outside a primitive: pass a prop to a primitive instead');
			}
		}
		if (path.startsWith(VIEWS)) {
			for (const match of markup.matchAll(/\sclass(=|:[\w-]+)/g)) {
				report(path, markup, match.index, 'class in a view: use components and their props (tone, size, gap…)');
			}
		}
		for (const match of markup.matchAll(/<[^>]*>/g)) {
			const raw = RAW_VALUE.exec(match[0]);
			if (raw) report(path, markup, match.index + raw.index, `raw style value "${raw[0]}": use a token from ui/style/theme.css`);
		}
	}

	if (/\.(js|svelte)$/.test(path)) {
		for (const match of text.matchAll(/\.style\.(?!setProperty\(\s*['"`]--)\w+|\.style\s*=|\.style\.setProperty\(\s*['"`](?!--)/g)) {
			report(path, text, match.index, 'script sets a style: switch a class or data attribute, drawn in ui/style/theme.css');
		}
	}
}

if (problems.length) {
	console.error(`Styles outside ui/style/theme.css (${problems.length}):\n  ${problems.join('\n  ')}`);
	process.exit(1);
}
console.log('Styles: all in ui/style/theme.css.');
