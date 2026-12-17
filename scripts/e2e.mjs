
/**
 * End-to-end test: drives the real app (the core and the UI together) the way a person
 * would, on a screen of its own, and saves a screenshot of each step.
 *
 *     npm run test:e2e              build (debug, with the component gallery), then test
 *     npm run test:e2e -- --no-build
 *     TROHA_E2E_APP=<binary> npm run test:e2e -- --no-build   test another build (e.g. one kept apart
 *                                                       from a running `tauri dev`)
 *     npm run test:e2e -- --editor  only the goal editor at its fullest, in every window shape
 *
 * Needs (Linux): Xvfb, WebKitWebDriver (Fedora: webkitgtk6.0), tauri-driver
 * (cargo install tauri-driver), and WebKit's MiniBrowser (PHONE_BROWSER) to play the
 * phone. It uses a throwaway data folder and keeps the device secret in a file there
 * (TROHA_NO_KEYRING), so the real keyring and data are never touched. Screenshots go
 * to e2e_screens/ (ignored by git). Another run at the same time (of this or another
 * app) needs its own display and ports: E2E_DISPLAY (default :99), E2E_PORT
 * (tauri-driver's, 4444) and E2E_NATIVE_PORT (WebKitWebDriver's, 4445).
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const APP = process.env.TROHA_E2E_APP || join(ROOT, 'core', 'target', 'debug', process.platform === 'win32' ? 'troha.exe' : 'troha');
const SCREENS = join(ROOT, 'e2e_screens');
const DRIVER_PORT = process.env.E2E_PORT || '4444';
const NATIVE_PORT = process.env.E2E_NATIVE_PORT || '4445';
const DRIVER = `http://127.0.0.1:${DRIVER_PORT}`;
const DISPLAY = process.env.E2E_DISPLAY || ':99';
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
// The hub (phone forms): where the app listens, and a browser playing the phone (WebKit's MiniBrowser).
const HUB_PORT = 18765;
const HUB = `http://127.0.0.1:${HUB_PORT}`;
const PHONE_DRIVER = 'http://127.0.0.1:4461';
const PHONE_BROWSER = '/usr/libexec/webkit2gtk-4.1/MiniBrowser';

const children = [];
let failures = 0;

// ---------- Setting up ----------

function start(command, args, env = {}) {
	const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] });
	children.push(child);
	return child;
}

function stopAll() {
	for (const child of children.reverse()) child.kill();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, what, timeoutMs = 15000) {
	const until = Date.now() + timeoutMs;
	for (;;) {
		try {
			const result = await check();
			if (result) return result;
		} catch {
			// not yet
		}
		if (Date.now() > until) throw new Error(`Timed out waiting for ${what}`);
		await sleep(200);
	}
}

// ---------- WebDriver ----------

async function webdriver(method, path, body) {
	const response = await fetch(`${DRIVER}${path}`, {
		signal: AbortSignal.timeout(60000), // a request that never comes back fails the test instead of hanging it
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const answer = await response.json();
	if (!response.ok) throw new Error(`${method} ${path}: ${answer.value?.message ?? response.status}`);
	return answer.value;
}

let session;
const call = (method, path, body) => webdriver(method, `/session/${session}${path}`, body);

async function find(xpath) {
	return waitFor(async () => (await call('POST', '/element', { using: 'xpath', value: xpath }))[ELEMENT], xpath);
}

/** A button by its words or spoken name: in the top pop-up if one is open (only that can be tapped). */
async function button(label) {
	const name = JSON.stringify(label);
	const match = `//button[normalize-space()=${name} or @aria-label=${name}]`;
	try {
		return await waitFor(async () => {
			const popups = await call('POST', '/execute/sync', { script: 'return document.querySelectorAll(".layer[data-dim]").length', args: [] });
			const scope = popups ? '(//div[contains(@class,"layer") and @data-dim])[last()]' : '';
			return (await call('POST', '/element', { using: 'xpath', value: scope + match }))[ELEMENT];
		}, `the button "${label}"`);
	} catch (error) {
		const seen = await call('POST', '/execute/sync', { script: `return document.querySelectorAll('.layer[data-dim]').length + ' pop-ups; buttons: '
			+ [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.innerText.trim()).join(' | ')
			+ '; errors: ' + (window.__errors ?? []).join(' || ')`, args: [] });
		throw new Error(`${error.message} (${seen})`);
	}
}

/** Goes to a page of the board (its header button), and makes sure it's there. */
async function goTo(page) {
	await press(page);
	const title = () => call('POST', '/execute/sync', { script: 'return document.querySelector(".page-grid h1")?.innerText', args: [] });
	try {
		await waitFor(async () => (await title()) === page, `the ${page} page`, 5000);
	} catch {
		console.log(`  NOTE  a tap on ${page} didn't change the page (it showed ${await title()}); tapping again`);
		await press(page);
		await waitFor(async () => (await title()) === page, `the ${page} page`);
	}
}

/** Taps a button; if the tap doesn't land (e.g. it's still swinging in), taps again, as a person would. */
async function press(label) {
	// A toast over the bottom of the page goes in a moment: wait for it, as a person would.
	// (Not when the button is in the toast itself, e.g. Undo.)
	const inToast = await call('POST', '/execute/sync', { script: 'return [...(document.querySelector(".toast")?.querySelectorAll("button") ?? [])].some((b) => b.innerText.trim() === arguments[0])', args: [label] });
	if (!inToast) {
		// (One with Undo stays a while: sent away now, as tapping on would.)
		await call('POST', '/execute/sync', { script: 'if (window.__troha?.toast.current?.action) window.__troha.toast.hide()', args: [] });
		await waitFor(async () => !(await call('POST', '/execute/sync', { script: 'return Boolean(document.querySelector(".toast"))', args: [] })), 'the toast to go', 8000).catch(() => {});
	}
	// Cards sliding, or an easter egg playing: the screen takes no taps till it's done. Wait, as a person would.
	await waitFor(async () => !(await call('POST', '/execute/sync', { script: 'return Boolean(document.querySelector(".fun-layer"))', args: [] })), 'the screen to take taps', 10000).catch(() => {});
	for (let attempt = 1; ; attempt += 1) {
		try {
			await call('POST', `/element/${await button(label)}/click`, {});
			break;
		} catch (error) {
			if (attempt >= 4) throw error;
			await sleep(400);
		}
	}
	await sleep(250);
	await checkPopupsFit();
}

/** Leaves the profile (the header's exit): it saves, locks, and the picker comes back. */
async function exitProfile() {
	const id = await find('//button[starts-with(@aria-label, "Exit ")]');
	await call('POST', `/element/${id}/click`, {});
	await press('Leave');
	await reloaded('profiles');
}

/** The toast's Undo (over any pop-up: it's above them). */
async function pressUndo() {
	const id = await waitFor(async () => (await call('POST', '/element', { using: 'xpath', value: '//*[contains(@class,"toast")]//button[normalize-space()="Undo"]' }).catch(() => null))?.[ELEMENT], 'the Undo');
	await call('POST', `/element/${id}/click`, {});
	await sleep(250);
}

/** Picks a profile on the picker, and types its PIN. */
async function enterProfile(name, pin) {
	const switching = (await script('return window.__troha.people.currentName')) !== name;
	await press(name);
	if (switching) await reloaded('pin');
	await waitForText(`Hi, ${name}`);
	await pressDigits(pin);
	await waitFor(async () => (await script('return window.__troha.vault.state')) === 'unlocked', `${name}'s board`);
}

async function pressDigits(digits) {
	for (const digit of digits) await press(digit);
}

/** Types a name into the profile's name field, and makes sure it's all there (retyping once if a key went missing). */
async function typeName(text) {
	const xpath = '//input[@id="person-name"]';
	const value = () => script('return document.getElementById("person-name")?.value');
	await retypeInto(xpath, text);
	if (await waitFor(async () => (await value()) === text, `"${text}" typed`, 3000).catch(() => false)) return;
	console.log(`  NOTE  typing "${text}" gave "${await value()}"; typing it again`);
	await retypeInto(xpath, text);
	await waitFor(async () => (await value()) === text, `"${text}" typed`);
}

/** Empties a field (as the app sees it: an input event), then types `text` into it. */
async function retypeInto(xpath, text) {
	const id = await find(xpath);
	await call('POST', '/execute/sync', { script: 'arguments[0].value = ""; arguments[0].dispatchEvent(new Event("input", { bubbles: true }))', args: [{ [ELEMENT]: id }] });
	await typeInto(xpath, text);
}

/** Types into a field with the physical keyboard, then puts Troha's on-screen keyboard away (Done), as a person would. */
async function typeInto(xpath, text) {
	const id = await find(xpath);
	await call('POST', `/element/${id}/value`, { text });
	const done = await call('POST', '/elements', { using: 'xpath', value: '//div[contains(@class,"keyboard")]//button[@aria-label="done"]' });
	if (done.length) {
		// (Still sliding in, it may not take the tap yet: tapped again, as a person would.)
		for (let attempt = 1; ; attempt += 1) {
			try {
				await call('POST', `/element/${done[0][ELEMENT]}/click`, {});
				break;
			} catch (error) {
				if (attempt >= 4) throw error;
				await sleep(400);
			}
		}
		// Gone, not going: a tap while it slides away lands on it, not on what's under it.
		await waitFor(async () => !(await script('return Boolean(document.querySelector(".keyboard"))')), 'the keyboard to go', 3000).catch(() => {});
		await sleep(150);
	}
}

async function pageText() {
	return call('POST', '/execute/sync', { script: 'return document.body.innerText', args: [] });
}

async function waitForText(text) {
	return waitFor(async () => (await pageText()).includes(text), `"${text}" on screen`);
}

let shot = 0;
async function screenshot(name) {
	await sleep(900); // let the animations settle
	shot += 1;
	const file = join(SCREENS, `${String(shot).padStart(2, '0')}_${name}.png`);
	writeFileSync(file, Buffer.from(await call('GET', '/screenshot'), 'base64'));
}

function check(condition, what) {
	console.log(`${condition ? '  ok  ' : '  FAIL'}  ${what}`);
	if (!condition) failures += 1;
}

/** Starts the app, collecting any errors on the page (the nested pop-up guard reports one too). */
async function newSession() {
	session = (await webdriver('POST', '/session', {
		capabilities: { alwaysMatch: { 'tauri:options': { application: APP } } },
	})).sessionId;
	await arm();
}

/** Collects errors on the page (again after it starts afresh, e.g. switching people). */
async function arm() {
	await script(`window.__errors = [];
		addEventListener('error', (e) => window.__errors.push(e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
		addEventListener('unhandledrejection', (e) => window.__errors.push('rejection: ' + (e.reason?.stack || e.reason)));
		const original = console.error; console.error = (...a) => { window.__errors.push('console: ' + a.map((x) => x?.stack || x).join(' ')); original(...a); };`);
}

/** Ends the session, after checking nothing went wrong on the page meanwhile. */
async function endSession(what) {
	const errors = await script('return window.__errors ?? []');
	check(errors.length === 0, `no errors ${what}${errors.length ? `: ${errors.join(' || ')}` : ''}`);
	await call('DELETE', '');
	session = null;
}

/** Pop-ups that didn't fit (each one opened is checked: none may need a scrollbar). */
const misfits = new Set();
/** Scrollbars outside a page's content (none allowed). */
const strayScrollbars = new Set();
async function checkPopupsFit() {
	const bad = await script(`return [...document.querySelectorAll('.sheet')]
		.filter((sheet) => sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1)
		.map((sheet) => (sheet.querySelector('h2')?.innerText ?? '?') + ' (' + sheet.scrollWidth + '×' + sheet.scrollHeight + ' in ' + sheet.clientWidth + '×' + sheet.clientHeight + ', window ' + innerWidth + '×' + innerHeight + ')')`);
	for (const misfit of bad) misfits.add(misfit);
	// Scrollbars only in a page's content: nothing else may scroll (the gallery, a development page, aside).
	const scrolling = await script(`if (document.querySelector('.stage-content[data-view="gallery"]')) return [];
		const scrolls = (el) => { const s = getComputedStyle(el);
			return (/auto|scroll|overlay/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1)
				|| (/auto|scroll|overlay/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1)
				|| s.overflowY === 'scroll' || s.overflowX === 'scroll'; };
		return [...document.querySelectorAll('body *')].filter((el) => !el.classList.contains('page-body') && scrolls(el))
			.map((el) => el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' (' + el.scrollWidth + '×' + el.scrollHeight + ' in ' + el.clientWidth + '×' + el.clientHeight + ', window ' + innerWidth + '×' + innerHeight + ')')
			.concat(document.documentElement.scrollHeight > innerHeight + 1 ? ['the window itself'] : []);`);
	for (const where of scrolling) strayScrollbars.add(where);
}

/** Steps a cycle button (spoken "Name: Choice") round until it shows `choice`. */
async function cycleTo(name, choice) {
	for (let i = 0; i < 5; i += 1) {
		const id = await find(`//button[starts-with(@aria-label, ${JSON.stringify(`${name}:`)})]`);
		const label = await call('GET', `/element/${id}/attribute/aria-label`);
		if (label === `${name}: ${choice}`) return;
		await call('POST', `/element/${id}/click`, {});
		await sleep(400);
	}
	throw new Error(`${name} never showed ${choice}`);
}

/** Types on Troha's own on-screen keyboard, key by key (lowercase letters and spaces; it capitalises the start). */
async function typeOnScreen(text) {
	for (const character of text) {
		const name = character === ' ' ? 'space' : character;
		const key = await find(`//div[contains(@class,"keyboard")]//button[@aria-label=${JSON.stringify(name)} or @aria-label=${JSON.stringify(name.toUpperCase())}]`);
		await call('POST', `/element/${key}/click`, {});
		await sleep(110); // the keys' own state (shift after a capital) settles between taps
	}
}

/** Double-clicks an element (the way words get selected). */
async function doubleClick(id) {
	await call('POST', '/actions', { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
		{ type: 'pointerMove', origin: { [ELEMENT]: id }, x: 0, y: 0 },
		{ type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 },
		{ type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 },
	] }] });
	await sleep(200);
}

// ---------- The test ----------

let dataDirOf = null;

async function run(dataDir) {
	dataDirOf = dataDir;
	await newSession();
	console.log('Setting up');
	check(!(await pageText()).includes("Who's this?"), 'the very first time, setup comes straight away (no one to pick yet)');
	await typeName('Ana');
	await press('Fox');
	await screenshot('welcome');
	await press('Set up');
	await waitForText('Choose a PIN');
	await screenshot('choose_pin');
	await pressDigits('0000');
	await press('OK');
	await waitForText('Too easy to guess');
	check(true, '0000 is turned away');
	await pressDigits('2468');
	await press('OK');
	await waitForText('Repeat your PIN');
	await pressDigits('2468');
	await waitForText('Your recovery key');
	const recoveryKey = await call('POST', '/execute/sync', {
		script: 'return document.querySelector(\'[data-variant="code"]\').innerText', args: [],
	});
	check(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/.test(recoveryKey), `a recovery key is shown (${recoveryKey})`);
	await screenshot('recovery_key');
	const selectable = await script(`return [
		getComputedStyle(document.querySelector('[data-variant="code"]')).getPropertyValue('-webkit-user-select'),
		getComputedStyle(document.querySelector('h2')).getPropertyValue('-webkit-user-select'),
	]`);
	check(selectable[0] === 'text' && selectable[1] === 'none', `the recovery key can be selected, other words can't (${selectable})`);
	for (const xpath of ['//h2']) { // (the only other words here are the key itself, which can be selected)
		await doubleClick(await find(xpath));
		const selected = await script('const text = getSelection().toString(); getSelection().removeAllRanges(); return text');
		check(selected === '', `double-clicking ${xpath.slice(2)} selects nothing${selected ? ` (it selected "${selected}")` : ''}`);
	}
	await press("I've written it down");

	console.log('The board');
	await script("window.__troha.settings.setBrightness('bright')"); // screenshots in full light, whatever the hour
	await doubleClick(await find('//button[@aria-label="Today"]'));
	const buttonSelection = await script('const text = getSelection().toString(); getSelection().removeAllRanges(); return text');
	check(buttonSelection === '', `double-clicking a button selects nothing${buttonSelection ? ` ("${buttonSelection}")` : ''}`);
	await waitForText('Nothing planned today');
	await screenshot('board_empty');
	if (process.argv.includes('--editor')) return editorProbe();

	console.log('Goals');
	await goTo('Goals');
	await waitForText('No goals yet');
	await press('Add a goal');
	await press('Add');
	await waitFor(async () => (await script('return document.getElementById("goal-title").placeholder')) === 'Give it a name', 'the name to be asked for');
	check(true, 'a goal needs a name (its field says so)');

	console.log("Troha's own keyboard");
	const nameField = await find('//input[@id="goal-title"]');
	check((await call('GET', `/element/${nameField}/attribute/inputmode`)) === 'none', "text fields never call up the system's keyboard");
	await call('POST', `/element/${nameField}/click`, {});
	await waitFor(async () => script('return Boolean(document.querySelector(".keyboard"))'), 'the on-screen keyboard');
	check(true, 'focusing a text field brings up the on-screen keyboard');
	await typeOnScreen('weigh yourself');
	const typedName = await script('return document.getElementById("goal-title").value');
	check(typedName === 'Weigh yourself', `it types into the field (capitalising the start)${typedName === 'Weigh yourself' ? '' : `: got "${typedName}"`}`);
	await sleep(700);
	const clear = await script(`const field = document.getElementById('goal-title').getBoundingClientRect();
		const keyboard = document.querySelector('.keyboard').getBoundingClientRect();
		return field.bottom <= keyboard.top`);
	check(clear, 'the pop-up slides up so the field stays clear of the keyboard');
	await screenshot('keyboard_in_editor');
	await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="done"]')}/click`, {});
	await waitFor(async () => !(await script('return Boolean(document.querySelector(".keyboard"))')), 'the keyboard to go');
	check(true, 'Done puts the keyboard away');
	await press('Value: None');
	check((await script('return document.querySelectorAll(".layer[data-dim]").length')) === 1, 'its value is set inside the editor (no second pop-up)');
	await press('A number');
	await typeInto('//input[@id="goal-unit"]', 'kg');
	await press('More');
	await screenshot('goal_editor_value');
	await press('Done');
	await waitFor(async () => script('return Boolean(document.querySelector(\'[aria-label="Value: Number, kg"]\'))'), 'the value described');
	await press('Add');
	await waitForText('Added “Weigh yourself”');
	check(true, 'a goal that takes a number (kg, 1 decimal) is added');

	await press('Add a goal');
	await typeInto('//input[@id="goal-title"]', '  Pay   heating ');
	await press('Value: None');
	await press('A number');
	await typeInto('//input[@id="goal-unit"]', '€');
	await press('Done');
	await press('Links: None');
	check((await script('return document.querySelectorAll(".layer[data-dim]").length')) === 1, 'links are edited inside the editor (no second pop-up)');
	const lineHint = () => script('return document.querySelector(".sheet p[role=alert]")?.textContent.trim()');
	await typeInto('//input[@aria-label="New link"]', 'not a link');
	await press('Add');
	await waitFor(async () => (await lineHint())?.startsWith('That isn’t a web address'), 'the address to be turned away');
	await retypeInto('//input[@aria-label="New link"]', 'https://example.com/pay');
	await press('Add');
	await waitForText('1 link');
	check(true, 'links must be web addresses');
	await typeInto('//input[@aria-label="New link"]', 'https://example.com/receipts');
	await press('Add');
	await waitForText('2 links');
	await screenshot('goal_links');
	await press('Done');
	await press('Instructions: None');
	const about = await find('//textarea[@aria-label="Instructions"]');
	await call('POST', `/element/${about}/click`, {});
	await waitFor(async () => script('return Boolean(document.querySelector(\'.keyboard button[aria-label="new line"]\'))'), 'the Return key');
	await typeOnScreen('scan it');
	await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="new line"]')}/click`, {});
	await sleep(200);
	await typeOnScreen('pay');
	const typed = await waitFor(async () => {
		const value = await script('return document.querySelector("textarea").value');
		return value === 'Scan it\npay' ? value : null;
	}, 'the two lines', 3000).catch(() => script('return document.querySelector("textarea").value'));
	check(typed === 'Scan it\npay', `a text area gets a Return key: instructions of several lines (${JSON.stringify(typed)})`);
	await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="done"]')}/click`, {});
	await press('Done');
	await press('Add');
	await waitForText('Added “Pay heating”');

	console.log('A goal: when, its colour, a meal');
	await press('Add a goal');
	await typeInto('//input[@id="goal-title"]', 'Make breakfast');
	await press('Meal: None');
	await press('Breakfast');
	await waitFor(async () => script('return Boolean(document.querySelector(\'[aria-label="Meal: Breakfast"]\'))'), 'the meal picked (and back to the form)');
	const scheduleLabel = () => script('return document.querySelector(\'[aria-label^="When: "]\')?.getAttribute("aria-label") ?? ""');
	await press(await scheduleLabel());
	await waitFor(async () => script('return Boolean(document.querySelector(".schedule-day"))'), 'the schedule calendar');
	check((await script('return document.querySelectorAll(".layer[data-dim]").length')) === 1, 'the schedule is marked inside the editor (no second pop-up)');
	// Today is marked (it lands, every day). Mark today+3 "doesn't" (two taps): today lands, then 3 days off.
	const later = await script(`const d = new Date(); d.setDate(d.getDate() + 3);
		return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')`);
	const tapDay = async (key) => {
		const label = await script(`return [...document.querySelectorAll('.schedule-day')].find((b) => {
			const [y, m, d] = arguments[0].split('-').map(Number);
			return b.getAttribute('aria-label').startsWith(new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
		})?.getAttribute('aria-label')`, key);
		if (!label) throw new Error(`no day ${key} on the calendar`);
		await press(label);
	};
	await tapDay(later);
	await tapDay(later);
	await waitFor(async () => (await script('return document.querySelectorAll(\'.schedule-day[data-mark="off"]\').length')) === 1, 'a day marked "doesn\'t"');
	check((await script('return document.querySelectorAll(\'.schedule-day[data-mark="repeat"]\').length')) > 0,
		'after the last mark the pattern repeats (shown on the calendar)');
	await screenshot('goal_schedule');
	await press(await script('return document.querySelector(\'[aria-label^="Choose month and year"]\').getAttribute("aria-label")'));
	const nextYear = new Date().getFullYear() + 1;
	await press(String(nextYear + 1));
	await press(`March ${nextYear + 1}`);
	await waitFor(async () => (await script('return document.querySelector(\'[aria-label^="Choose month and year"]\')?.getAttribute("aria-label") ?? ""')).includes(String(nextYear + 1)),
		'the calendar on another year');
	check((await script('return document.querySelectorAll(\'.schedule-day[data-mark="repeat"]\').length')) > 0,
		'the calendar jumps straight to any month and year (the pattern still repeating there)');
	await press('Done');
	await waitFor(async () => (await scheduleLabel()).includes('1 day in every 4'), 'the schedule described');
	check(true, 'marking today and "doesn\'t" three days later makes one day in every four');
	await press(await scheduleLabel());
	await press('Monthly (off)');
	check((await script('return document.querySelectorAll(\'.schedule-day[data-mark="on"]\').length')) === 1, 'monthly keeps one day: the earliest it lands on');
	await press('Done');
	await waitFor(async () => (await scheduleLabel()).includes('Monthly on the'), 'the monthly schedule described');
	check(true, 'a goal can repeat monthly, on a day of the month');
	await press(await scheduleLabel());
	await press('Monthly (on)');
	await press('Done');
	await waitFor(async () => (await scheduleLabel()).includes('Every day'), 'back to a pattern');
	const colourBefore = await script('return document.querySelector(\'[aria-label^="Colour: "]\').getAttribute("aria-label")');
	await press(colourBefore);
	await waitFor(async () => script('return Boolean(document.querySelector(".color-wheel"))'), 'the colour wheel');
	check((await script('return document.querySelectorAll(".layer[data-dim]").length')) === 1, 'the colour wheel shows inside the editor (no second pop-up)');
	const wheel = await find('//*[contains(@class,"color-wheel")]');
	await call('POST', `/element/${wheel}/click`, {}); // a tap in the middle chooses nothing
	await script('document.querySelector(".color-wheel").focus()');
	await pressKey('\uE014'); // arrow right: the next colour round the dial
	await screenshot('colour_wheel');
	await press('Set');
	const colourAfter = await script('return document.querySelector(\'[aria-label^="Colour: "]\').getAttribute("aria-label")');
	check(colourAfter !== colourBefore, `the wheel chooses another colour (${colourBefore} → ${colourAfter})`);
	await screenshot('goal_editor');
	await checkPopupsFit();
	await press('Add');
	await waitForText('Added “Make breakfast”');
	check((await script('return document.querySelectorAll(".goal-tile").length')) === 3, 'three goals on the Goals page');
	check((await pageText()).includes('Breakfast') && (await pageText()).includes('Number, €'), "each goal's tile says what it has (a meal, a value)");

	console.log('N times a week');
	await press('Add a goal');
	await typeInto('//input[@id="goal-title"]', 'Jog');
	await press('Times a week or month');
	await waitFor(async () => script('return Boolean(document.querySelector(\'[aria-label="How many times"]\'))'), 'the times');
	await screenshot('goal_times');
	await waitFor(async () => (await scheduleLabel()).includes('3 times a week'), 'the times described');
	await press('Add');
	await waitForText('Added “Jog”');
	const jogDays = await script(`return [...document.querySelectorAll('.goal-tile')].find((t) => t.innerText.includes('Jog')).querySelectorAll('.week-day[data-on]').length`);
	const daysLeft = await script('const d = new Date().getDay(); return d === 0 ? 1 : 8 - d');
	check(jogDays === Math.min(3, daysLeft), `"3 times a week": Troha picks the days this week (${jogDays} of the ${daysLeft} left)`);
	check((await pageText()).includes('3 times a week'), "its tile says so");

	console.log('A private goal');
	await press('Add a goal');
	await typeInto('//input[@id="goal-title"]', 'Call the clinic');
	await press('Links: None');
	await typeInto('//input[@aria-label="New link"]', 'https://clinic.example/book');
	await press('Add');
	await waitForText('1 link');
	await press('Done');
	await press('Private (off)');
	await typeInto('//input[@id="goal-cover"]', 'Evening');
	await screenshot('goal_editor_private');
	// The fullest the editor gets: times a week, a number, a link, private. It fits in every window shape.
	await press('Times a week or month');
	await press('Value: None');
	await press('A number');
	await press('Done');
	await fitsEverywhere('the goal editor at its fullest');
	await press('On days I mark');
	await press('Value: Number');
	await press('Nothing');
	await press('Done');
	await press('Add');
	await waitForText('Added “Evening”');
	const html = () => script('return document.documentElement.outerHTML');
	check(!(await pageText()).includes('clinic'), "a private goal goes by its cover name on the Goals page, even in the message saying it's added");
	check(!/clinic/i.test(await html()), 'nothing of it is anywhere in the page, not even in labels or attributes (only its cover name)');
	await screenshot('goals');

	console.log('Today');
	await goTo('Today');
	await waitFor(async () => (await cardPressed('Make breakfast')) === 'false', "the breakfast's card");
	const mealOnCard = await script('return [...document.querySelectorAll(".goal-card")].find((c) => c.getAttribute("aria-label") === "Make breakfast").innerText');
	const breakfastMeal = () => script(`const app = window.__troha; const data = app.data.data; const g = data.goals.find((x) => x.name === 'Make breakfast');
		return data.meals.find((m) => m.id === data.days[app.clock.today].goals.find((x) => x.id === g.id)?.meal)?.name ?? null`);
	const firstMeal = await breakfastMeal();
	check(Boolean(firstMeal) && mealOnCard.includes(firstMeal), `Troha picked a breakfast for the day: it's on the card (${firstMeal})`);
	await screenshot('today');
	// While it's tapped, and moves to the end, every card's faintest moment: it wiggles in place and
	// slides over, never fading out to rise in again.
	await script(`window.__faintest = 1; const end = performance.now() + 3600;
		const look = () => { for (const cell of document.querySelectorAll(".goal-card-cell")) window.__faintest = Math.min(window.__faintest, Number(getComputedStyle(cell).opacity)); if (performance.now() < end) requestAnimationFrame(look); };
		requestAnimationFrame(look);`);
	await press('Weigh yourself');
	await waitFor(async () => (await cardPressed('Weigh yourself')) === 'true', 'the card ticked');
	await sleep(3700);
	const faintest = await script('return window.__faintest');
	check(faintest > 0.99, `a tapped card wiggles in place and slides to the end, no card vanishing and rising in again (faintest ${faintest})`);
	const cardOrder = () => script(SHOWN_CARDS);
	check((await cardOrder()).at(-1) === 'Weigh yourself', `a goal done moves to the end of Today (${(await cardOrder()).join(', ')})`);
	await press('Weigh yourself');
	await waitFor(async () => (await cardPressed('Weigh yourself')) === 'false', 'the card unticked');
	const coveredCard = await waitFor(async () => script(`if (!document.querySelector('.fun-layer')) return false;
		const r = document.querySelector('.goal-card').getBoundingClientRect();
		return String(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.className).includes('fun-layer')`), 'the cards sliding', 4000).catch(() => false);
	check(coveredCard, 'while the cards slide to their places, a clear cover takes the taps');
	await waitFor(async () => !(await script('return Boolean(document.querySelector(".fun-layer"))')), 'the cards in place', 3000);
	check((await cardOrder())[0] === 'Weigh yourself', `unticked, it moves to the very top (${(await cardOrder()).join(', ')})`);
	check((await script('return document.querySelectorAll(".layer[data-dim]").length')) === 0, 'tapping a card ticks it, or unticks it, asking nothing');

	const sheetText = () => script('return document.querySelector(".sheet")?.innerText ?? ""');
	const closeSheet = async () => {
		await press('Close');
		await waitFor(async () => !(await script('return Boolean(document.querySelector(".sheet"))')), 'the pop-up to close');
	};
	await press('Weigh yourself: open');
	await waitFor(async () => (await sheetText()).includes('Mark it done'), "the goal's pop-up");
	check((await script('return document.querySelectorAll(".goal-card").length')) > 0, 'the open button shows the goal in a pop-up over the cards');
	await typeInto('//input[@aria-label="Weigh yourself"]', '74.55');
	await press('Save');
	await waitForText('At most 1 decimal');
	check(true, "a value is checked against the goal's decimals");
	await retypeInto('//input[@aria-label="Weigh yourself"]', '74.5');
	await press('Save');
	await waitFor(async () => (await script('return window.__troha.day.detail?.value')) === 74.5, 'the weight saved');
	if (await script('return Boolean(document.querySelector(".keyboard"))')) {
		await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="done"]')}/click`, {});
	}
	check((await cardPressed('Weigh yourself')) === 'false' && !(await script('return window.__troha.day.detail.done')), 'a value is saved without ticking the goal (always optional)');
	await closeSheet();
	await waitFor(async () => (await script('return [...document.querySelectorAll(".goal-card")].find((c) => c.getAttribute("aria-label") === "Weigh yourself").innerText')).includes('74.5 kg'), 'the value on its card');
	check(true, 'the value entered shows on its card');

	await press('Make breakfast: open');
	await waitFor(async () => (await sheetText()).includes('Ingredients') && (await sheetText()).includes(firstMeal), 'the breakfast');
	check(true, "a meal goal's pop-up shows the meal Troha picked, with its recipe");
	await press('Something else');
	await waitFor(async () => !(await sheetText()).includes(firstMeal), 'another breakfast');
	check(true, '"Something else" picks another meal');
	await screenshot('goal_popup_meal');
	await fitsEverywhere('a meal goal\'s pop-up');
	await closeSheet();

	check((await cardPressed('Evening')) === 'false' && !/clinic/i.test(await html()), "a private goal's card shows only its cover name, nothing of it (labels and attributes too)");
	// Anything done to a private goal: the PIN first. Then they're free for a while.
	await press('Evening');
	await waitFor(async () => (await sheetText()).includes('Your PIN to open it'), 'the PIN asked for');
	check((await cardPressed('Evening')) === 'false' && !/clinic/i.test(await html()), 'ticking a private goal asks for the PIN first (nothing of it shows meanwhile)');
	await screenshot('private_pin');
	await fitsEverywhere("a private goal's PIN");
	await pressDigits('1111');
	await waitFor(async () => (await sheetText()).includes('Wrong PIN'), 'the wrong PIN turned away');
	check((await cardPressed('Evening')) === 'false', 'a wrong PIN does nothing');
	await pressDigits('2468');
	await waitFor(async () => (await cardPressed('Evening')) === 'true', 'ticked after the PIN');
	check(!(await script('return Boolean(document.querySelector(".layer[data-dim]"))')), 'the right PIN does what was asked (ticked), and the pop-up goes');
	await press('Evening');
	await waitFor(async () => (await cardPressed('Evening')) === 'false', 'unticked');
	check(true, 'after the PIN, private goals are free for a while (unticked without it)');
	await press('Evening: open');
	await waitFor(async () => (await sheetText()).includes('Call the clinic'), 'the private goal, opened');
	check(await script('return Boolean(document.querySelector(".sheet .qr-code"))'), 'opened, a private goal shows itself (its link as a QR code too)');
	await fitsEverywhere('a private goal with a link, its pop-up');
	await closeSheet();
	check(!/clinic/i.test(await html()), 'closed again, nothing of it is left in the page');
	// Opened and walked away from: it closes by itself (the clock moved on 45 s, as if nobody touched it).
	await press('Evening: open');
	await waitFor(async () => (await sheetText()).includes('Call the clinic'), 'the private goal, opened again');
	await script(`const now = performance.now.bind(performance); performance.now = () => now() + 46000; window.__restoreNow = () => (performance.now = now);`);
	await waitFor(async () => !/clinic/i.test(await html()), 'the private pop-up to close itself', 5000);
	await script('window.__restoreNow()');
	check(true, 'a private goal left open, untouched for 45 s, closes by itself: not left on the wall for anyone');
	await press('Evening: open');
	await waitFor(async () => (await sheetText()).includes('Call the clinic'), 'opened again');
	await closeSheet();
	// Left untouched 2 minutes: the PIN again, for opening it, and for its editor (changing or deleting it).
	await script(`const now = performance.now.bind(performance); performance.now = () => now() + 121000; window.__restoreNow = () => (performance.now = now);`);
	await waitFor(async () => !(await script('return window.__troha.privacy.free')), 'private goals guarded again', 5000);
	await script('window.__restoreNow()');
	await press('Evening: open');
	await waitFor(async () => (await sheetText()).includes('Your PIN to open it'), 'the PIN asked for again');
	check(!/clinic/i.test(await html()), 'untouched for 2 minutes, a private goal asks for the PIN again');
	await press('Cancel');
	await waitFor(async () => !(await script('return Boolean(document.querySelector(".layer[data-dim]"))')), 'the PIN put away');
	await goTo('Goals');
	await script('[...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith("Change Evening,")).click()');
	await waitFor(async () => (await sheetText()).includes('Your PIN to open it'), "the PIN asked for, for its editor");
	check(!(await script('return Boolean(window.__troha.goals.editor)')) && !/clinic/i.test(await html()), "a private goal's editor (to change or delete it) asks for the PIN first");
	await pressDigits('2468');
	await waitFor(async () => script('return document.querySelector("#goal-title")?.value === "Call the clinic"'), 'its editor, after the PIN');
	await press('Cancel');
	await goTo('Today');

	// A tick by mistake: Undo, for a moment after.
	const weighWas = await cardPressed('Weigh yourself');
	await press('Weigh yourself');
	await waitFor(async () => (await cardPressed('Weigh yourself')) !== weighWas, 'the tick');
	check((await pageText()).includes(`${weighWas === 'true' ? 'Not done' : 'Done'}: Weigh yourself`), 'a tick says what it did, with Undo');
	await screenshot('tick_undo');
	await pressUndo();
	await waitFor(async () => (await cardPressed('Weigh yourself')) === weighWas, 'undone');
	check(true, 'Undo puts a tick back as it was');

	// Skipped: not done, not missed; it doesn't count, and it can be undone.
	const totalBefore = await script('return window.__troha.day.progress.total');
	await press('Pay heating: open');
	await press('Skip Pay heating');
	await waitFor(async () => (await todayOf('Pay heating', 'skipped')) === true, 'skipped');
	check((await script('return window.__troha.day.progress.total')) === totalBefore - 1
		&& (await script('return Boolean(document.querySelector(\'.goal-card[data-skipped][aria-label="Pay heating (skipped)"]\'))')),
		"a goal skipped shows as skipped, and doesn't count today");
	await pressUndo();
	await waitFor(async () => (await todayOf('Pay heating', 'skipped')) === false, 'the skip undone');
	check(true, 'a skip can be undone too');
	await press('Skip Pay heating');
	await waitFor(async () => (await todayOf('Pay heating', 'skipped')) === true, 'skipped again');
	await closeSheet();
	await screenshot('goal_skipped');
	await press('Pay heating (skipped)');
	await waitFor(async () => (await cardPressed('Pay heating')) === 'true' && (await todayOf('Pay heating', 'skipped')) === false, 'done instead');
	check(true, 'a skipped goal tapped is done after all');
	await press('Pay heating');
	await waitFor(async () => (await cardPressed('Pay heating')) === 'false', 'not done');

	await press('Pay heating: open');
	await waitFor(async () => (await sheetText()).includes('Scan it'), 'the instructions');
	check(await script('return Boolean(document.querySelector(".sheet .qr-code path.qr-ink"))') && !/example\.com/.test(await sheetText()),
		"a goal's link shows as a QR code, with nothing written under it");
	const qrShown = () => script('return [document.querySelectorAll(".sheet .qr-code").length, document.querySelector(".sheet .goal-links")?.innerText.trim()]');
	check(JSON.stringify(await qrShown()) === '[1,"1 of 2"]', `QR codes show one at a time, saying which (${JSON.stringify(await qrShown())})`);
	await press('The next QR code');
	await waitFor(async () => (await qrShown())[1] === '2 of 2', 'the second QR code');
	await press('The next QR code');
	await waitFor(async () => (await qrShown())[1] === '1 of 2', 'round to the first');
	await press('The QR code before');
	await waitFor(async () => (await qrShown())[1] === '2 of 2', 'round to the last');
	check(true, 'the arrows either side go to the next or the one before, round from the last to the first and back');
	await screenshot('goal_popup');
	await checkPopupsFit();
	await press('Mark Pay heating done');
	await waitFor(async () => script('return window.__troha.day.detail.done'), 'the goal done');
	check(true, "the goal's pop-up ticks it off");
	await closeSheet();
	await waitFor(async () => (await cardPressed('Pay heating')) === 'true', 'the cards, Pay heating ticked');
	const cards = await script('return [...document.querySelectorAll(".goal-card")].map((c) => c.getAttribute("aria-label"))');
	// One at a time, each once the cards have settled (a tap while they slide may not land: looked at again, and tapped again).
	const settled = () => waitFor(async () => !(await script('return Boolean(document.querySelector(".fun-layer")) || window.__troha.day.moving')), 'the cards to settle', 6000).catch(() => {});
	for (let round = 0; round < 3; round += 1) {
		for (const name of cards) {
			await settled();
			if ((await cardPressed(name)) === 'false') await press(name);
		}
		await sleep(1800); // (the last tap's settle)
		if (!(await Promise.all(cards.map(cardPressed))).includes('false')) break;
	}
	await waitFor(async () => (await script('return document.querySelectorAll(".confetti-piece").length')) > 0, 'the confetti');
	check(true, `everything planned today ticked: confetti (${cards.join(', ')})`);
	check(await script('return Boolean(document.querySelector(".goal-card-cell[data-hop]"))'), '…and the cards hop, one after another');
	await waitForText(`${cards.length} of ${cards.length} done`);
	await screenshot('today_done');
	await funChecks();

	console.log('A past day');
	await script(`const app = window.__troha; const d = new Date(app.clock.today + 'T12:00'); d.setDate(d.getDate() - 1);
		const day = d.toISOString().slice(0, 10); const weigh = app.data.data.goals.find((g) => g.name === 'Weigh yourself');
		const cook = app.data.data.goals.find((g) => g.name === 'Make breakfast'); const oats = app.data.data.meals.find((m) => m.groups.includes('breakfast'));
		app.data.change((data) => (data.days[day] = { goals: [{ id: weigh.id, done: false, meal: null, chosen: false, value: null },
			{ id: cook.id, done: true, meal: oats.id, chosen: false, value: null }] }));`);
	await press('The day before');
	await waitForText('Yesterday');
	await press('Weigh yourself');
	await waitFor(async () => (await cardPressed('Weigh yourself')) === 'true', "yesterday's card ticked");
	check(true, 'a past day can still be changed: ticked late');
	check((await script('return window.__troha.day.progress.done')) === cards.length, "today's count stays as it is");
	const somethingElse = () => script('return [...document.querySelectorAll(".sheet button")].some((b) => b.innerText.trim() === "Something else")');
	await press('Make breakfast: open');
	await waitFor(async () => (await sheetText()).includes('Ingredients'), "yesterday's breakfast");
	check(!(await somethingElse()), 'a past day\'s meal is what was had: no "Something else"');
	await closeSheet();
	await press('Back to today');
	await waitFor(async () => !(await pageText()).includes('Yesterday'), 'today again');
	await press('Make breakfast: open');
	await waitFor(async () => (await sheetText()).includes('Ingredients'), "today's breakfast");
	check((await cardPressed('Make breakfast')) === 'true' && (await somethingElse()), 'today\'s meal, done or not, still offers "Something else"');
	await closeSheet();
	await press('The day before');
	await waitForText('Yesterday');
	await press('Back to today');
	await waitFor(async () => !(await pageText()).includes('Yesterday'), 'today again');
	await press('The day before');
	await waitForText('Yesterday');
	await press('Today');
	await waitFor(async () => !(await pageText()).includes('Yesterday'), 'today again');
	check(true, "Today's own button (or the page's) goes back to today");

	console.log('Meals');
	await goTo('Meals');
	await waitFor(async () => (await script('return document.querySelectorAll(".meal-tile").length')) > 3, "Troha's own breakfasts");
	check(true, "a new profile starts with Troha's own meals, grouped");
	await screenshot('meals');
	await press('Lunch · ' + (await script("return window.__troha.meals.groups.find((g) => g.value === 'lunch').count")));
	await press(await script('return document.querySelector(".meal-tile").getAttribute("aria-label")'));
	await waitForText('Ingredients');
	await press('Change');
	await press(await script('return [...document.querySelectorAll(".sheet button")].find((b) => / ingredients?$/.test(b.innerText.trim())).innerText.trim()'));
	await typeInto('//input[@aria-label="New ingredient"]', 'a pinch of salt');
	await press('Add');
	await waitFor(async () => (await pageText()).includes('a pinch of salt'), 'the ingredient added');
	await press('Done');
	await press('Save');
	await waitForText('a pinch of salt');
	check(true, "a meal's ingredients can be changed (specific: amounts and all)");
	await press('Back');
	await press('Add a meal');
	await typeInto('//input[@id="meal-name"]', 'Test soup');
	await press('Details: None');
	await typeInto('//input[@id="meal-kcal"]', 'lots');
	await press('Done');
	await press('Add');
	await waitForText('Something there needs fixing');
	await press('Details: lots kcal');
	await waitForText('Not a number');
	await retypeInto('//input[@id="meal-kcal"]', '350');
	await press('Done');
	await press('Add');
	await waitForText('Added “Test soup”');
	check((await pageText()).includes('Test soup'), 'a meal is added to the group on show');

	await goTo('Goals');
	await waitForText('Last: 74.5 kg');
	check(true, "a number goal's tile shows its latest value");

	console.log('Leaving the profile');
	await call('POST', `/element/${await find('//button[starts-with(@aria-label, "Exit ")]')}/click`, {});
	await waitForText("Leave Ana's profile?");
	await screenshot('leave_profile');
	await press('Cancel');
	await waitFor(async () => !(await script('return Boolean(document.querySelector(".layer[data-dim]"))')), 'the question to go');
	check((await script('return window.__troha.view')) === 'board', 'the exit button asks first; Cancel stays in the profile');
	await exitProfile();
	const pickerText = await pageText();
	check(pickerText.includes("Who's this?") && pickerText.includes('Ana') && !/Weigh|74\.5|Morning/.test(pickerText),
		'exiting the profile locks it: Troha shows the profile picker, and nothing of the profile');
	check((await script('return [...document.querySelectorAll(\'[aria-label="Profiles"] button use\')].map((u) => u.getAttribute("href").split("#")[1]).join()')) === 'pic_fox',
		'the profile shows its picture on the picker');
	await screenshot('profiles');
	await press('Ana');
	await waitForText('Hi, Ana');
	await screenshot('profile_pin');
	await press('Back');
	await waitForText("Who's this?");
	check(true, "the PIN's Back goes back to the picker");
	await press('Ana');
	await waitForText('Hi, Ana');
	await pressDigits('1111');
	await waitForText('Wrong PIN');
	check(true, 'a wrong PIN is turned away');
	await pressDigits('0000');
	await waitForText('Nice try');
	check(true, '0000 gets a "nice try" (and is not counted)');
	await pressDigits('2468');
	await waitFor(async () => (await script('return window.__troha.view')) === 'board', 'the board');
	check(true, 'the right PIN opens the profile');
	await goTo('Goals');
	await waitForText('74.5');
	await press(await script('return document.querySelector(".goal-tile").getAttribute("aria-label")'));
	await waitFor(async () => (await script('return document.getElementById("goal-title")?.value')) === 'Weigh yourself', 'the goal editor');
	check(true, "it's all there again: tapping a goal opens its editor");
	await press('Cancel');

	console.log('Forgot the PIN');
	await exitProfile();
	await press('Ana');
	await waitForText('Hi, Ana');
	await press('Forgot PIN?');
	await waitForText('Forgot your PIN?');
	await typeInto('//input[@aria-label="Recovery key"]', recoveryKey.toLowerCase());
	await screenshot('forgot_pin');
	await press('Next');
	await waitForText('Choose a new PIN');
	await pressDigits('135790');
	await press('OK');
	await pressDigits('135790');
	await waitFor(async () => (await script('return window.__troha.view')) === 'board', 'the board');
	check(true, 'the recovery key opens it with a new PIN');
	await endSession('in the first session');

	console.log('Restarted');
	await newSession();
	await waitForText("Who's this?");
	check(!(await pageText()).includes('Weigh yourself'), 'after a restart it opens on the profile picker');
	await enterProfile('Ana', '135790');
	await waitForText('Weigh yourself');
	check(true, 'the new PIN unlocks it after a restart');

	console.log('Settings');
	await goTo('Settings');
	await press('Change the PIN');
	await waitForText('Your current PIN');
	await pressDigits('111111');
	await waitForText('The current PIN was wrong');
	check(!(await pageText()).includes('A new PIN'), 'changing the PIN needs the right current one, said at once (before a new one is chosen)');
	// Every step of it is the same pop-up: the same size, in the same place (only its title changes).
	const sheetBox = () => script('const r = document.querySelector(".layer[data-dim] .sheet").getBoundingClientRect(); return [r.top, r.height, r.width].map(Math.round).join()');
	await sleep(600); // its entrance
	const boxes = [await sheetBox()];
	await pressDigits('135790');
	await waitForText('A new PIN');
	await sleep(600);
	boxes.push(await sheetBox());
	await pressDigits('2580');
	await press('OK');
	await waitForText('The new PIN again');
	await sleep(600);
	boxes.push(await sheetBox());
	check(new Set(boxes).size === 1, `every step of changing the PIN keeps the pop-up's size and place (${boxes.join(' / ')})`);
	await pressDigits('2580');
	await waitForText('PIN changed');
	check(true, 'the PIN is changed');
	await press('New recovery key');
	await waitForText('Confirm your PIN');
	await pressDigits('1111');
	await waitForText('The current PIN was wrong');
	check(true, 'a new recovery key needs the PIN (whoever has the key can open everything)');
	await pressDigits('2580');
	await waitForText('Your new recovery key');
	await screenshot('new_recovery_key');
	await press("I've written it down");
	await cycleTo('Theme', 'Light');
	await waitFor(async () => (await script('return document.documentElement.dataset.theme')) === 'light', 'the light theme');
	await sleep(20000); // past the theme's clock check (every 15 s)
	const themeAfter = await script('return document.documentElement.dataset.theme + " / setting " + window.__troha.data.data.settings.theme + " / choice " + window.__troha.theme.choice');
	check(themeAfter.startsWith('light'), `Light stays light (${themeAfter})`);
	await cycleTo('Brightness', 'Dim');
	await waitForText('TODO: not implemented yet');
	check((await script('return document.querySelector(".shade").dataset.level')) === 'dim',
		'Dim dims the app, and the backlight it can\'t reach yet says TODO');
	await screenshot('settings');
	const spare = await script(`return [...document.querySelectorAll('.page-body .cell[data-fit]')].filter((cell) => {
		const inside = cell.firstElementChild; const range = document.createRange(); range.selectNodeContents(inside);
		const grid = getComputedStyle(cell.parentElement);
		return cell.getBoundingClientRect().height - (range.getBoundingClientRect().bottom - inside.getBoundingClientRect().top) >= parseFloat(grid.gridAutoRows) + parseFloat(grid.rowGap) + 40;
	}).map((cell) => cell.innerText.split('\\n')[0])`);
	check(!spare.length, `Settings: no card takes a row more than it needs (${spare.join(', ')})`);
	await cycleTo('Brightness', 'Bright');
	// Back to Bright, the shade is gone: faded out, then not drawn at all (nothing dim left behind).
	await waitFor(async () => script('const s = getComputedStyle(document.querySelector(".shade")); return s.visibility === "hidden" && s.opacity === "0"'),
		'the shade to be gone', 5000);
	check(true, 'Bright takes the dimming away completely');
	await press('Night: 20:00 to 07:00');
	await waitFor(async () => script('return Boolean(document.querySelector(\'[aria-label="From 20:00"][data-selected]\'))'), 'the start being picked');
	await screenshot('night_range');
	await press('Until 07:00');
	await waitFor(async () => script('return Boolean(document.querySelector(\'[aria-label="Until 07:00"][data-selected]\'))'), 'the end being picked');
	await press('Set');
	check(true, 'the night is picked as a range, on the clock dial');
	check(!(await script('return document.querySelector(".sidebar").innerText')).includes('CPU'), 'the sidebar keeps to the date and time');
	await goTo('Device');
	await waitForText('Memory');
	await waitFor(async () => (await script('return document.querySelectorAll(".split-ring").length')) >= 2, 'the split rings');
	const rings = await script('return [...document.querySelectorAll(".split-ring")].map((r) => r.getAttribute("aria-label"))');
	check(rings.every((label) => /Troha [0-9]+%, everything else [0-9]+%, free [0-9]+%/.test(label)) && rings.some((label) => label.startsWith('CPU')),
		"the Device page splits CPU, memory and disk three ways: Troha, everything else, free");
	await sleep(11000); // a few readings, for the little charts
	await screenshot('device');
	await exitProfile();
	await enterProfile('Ana', '2580');
	check(true, 'the changed PIN opens the profile');
	const widths = [];
	const heads = [];
	for (const page of ['Today', 'Goals', 'Meals', 'Device', 'Settings']) {
		await press(page);
		widths.push(await script('return document.querySelector(".page-body .page-grid").getBoundingClientRect().width'));
		heads.push(Math.round(await script('return document.querySelector(".page-head").getBoundingClientRect().height')));
		const sideways = await script('const body = document.querySelector(".page-body"); return body.scrollWidth - body.clientWidth');
		if (sideways > 1) check(false, `${page} doesn't scroll sideways (it's ${sideways}px too wide)`);
		await sleep(900); // the cells' entrances
		const offGrid = await script(`
			const grid = document.querySelector('.page-body .page-grid');
			const style = getComputedStyle(grid);
			const column = parseFloat(style.gridTemplateColumns), row = parseFloat(style.gridAutoRows), gap = parseFloat(style.rowGap);
			const whole = (size, unit) => { const n = (size + gap) / (unit + gap); return Math.abs(n - Math.round(n)) < 0.02; };
			return [...grid.children].filter((cell) => cell.classList.contains('cell')).flatMap((cell) => {
				const box = cell.getBoundingClientRect();
				const inside = cell.firstElementChild;
				const problems = [];
				if (!whole(box.width, column) || !whole(box.height, row)) problems.push('off the grid (' + Math.round(box.width) + '×' + Math.round(box.height) + ')');
				if (inside && inside.scrollHeight > inside.clientHeight + 2) problems.push('its contents spill out (' + inside.scrollHeight + ' in ' + inside.clientHeight + ')');
				if (inside && cell.hasAttribute('data-fit')) {
					const range = document.createRange();
					range.selectNodeContents(inside);
					const own = getComputedStyle(inside);
					const natural = range.getBoundingClientRect().bottom - inside.getBoundingClientRect().top + parseFloat(own.paddingBottom) + parseFloat(own.borderBottomWidth);
					if (box.height - natural >= row + gap) problems.push('a row more than it needs (' + Math.round(natural) + ' in ' + Math.round(box.height) + ')');
				}
				return problems.map((problem) => (cell.innerText.split('\\n')[0] || cell.firstElementChild?.className || '?').slice(0, 30) + ': ' + problem);
			});`);
		check(!offGrid.length, `${page}: every card is whole grid cells, and holds what's in it${offGrid.length ? ' (' + offGrid.join('; ') + ')' : ''}`);
	}
	check(new Set(widths).size === 1, `every page lays out the same width, scrolling or not (${widths.join(', ')})`);
	check(new Set(heads.slice(1)).size === 1, `every page's head is as tall (${heads.join(', ')}; Today's has its day's arrows under the title)`);
	await phoneChecks();
	await insightChecks();
	await peopleChecks();
	await goTo('Meals');
	await script('document.querySelector(".page-body").scrollTop = 400');
	await sleep(300);
	const gap = await script(`const head = document.querySelector('.page-head').getBoundingClientRect().bottom;
		const header = document.querySelector('.page-head header').getBoundingClientRect().bottom;
		return head - header`);
	check(gap > 10, `scrolled content stays clear of the page's head (${Math.round(gap)}px between them)`);
	await script('document.querySelector(".page-body").scrollTop = 0');
	await goTo('Today');
	await setWindow(900, 1200);
	await screenshot('today_portrait');
	await setWindow(1280, 720);
	await endSession('after the restart');

	// Every file Troha keeps: the data files, their daily backups, every profile's folder.
	const files = spawnSync('sh', ['-c', `find ${JSON.stringify(dataDir)} -type f | wc -l`], { encoding: 'utf8' }).stdout.trim();
	const raw = spawnSync('sh', ['-c', `find ${JSON.stringify(dataDir)} -type f -exec cat {} +`], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
	const readable = raw.match(/Weigh|Morning|74\.5|"kg"|"Ana"|pic_fox|breakfast|clinic|Evening|clinic\.example/g);
	check(raw.length > 0 && !readable, `the files Troha keeps (backups too) (${files}) hold nothing readable: not the profiles' names, nor a private goal's${readable ? ` (found ${[...new Set(readable)]})` : ''}`);

	await manyProfilesChecks(dataDir);
	await galleryChecks();
}

/** Easter eggs (controllers/fun_controller): each plays, the screen takes no taps meanwhile, and all's as it was after. */
async function funChecks() {
	console.log('Easter eggs');
	const covered = () => script('return Boolean(document.querySelector(".fun-layer"))');
	const page = () => script('return window.__troha.board.page');
	const tapWord = async (css) => call('POST', `/element/${(await call('POST', '/element', { using: 'css selector', value: css }))[ELEMENT]}/click`, {});
	const ended = async (what) => {
		await waitFor(async () => !(await covered()), what, 12000);
		await sleep(200);
	};

	await ended('the cards to stop hopping'); // everything was just done

	// The sidebar: the longest weekday on one line (the Phone button's in the row of round buttons, not beside it), and those all inside.
	const sidebarFits = await script(`const word = document.querySelector('.sidebar .toy-word');
		const lineOf = (text) => { const copy = word.cloneNode(false); copy.textContent = text; word.after(copy); const height = copy.getBoundingClientRect().height; copy.remove(); return height; };
		const sidebar = document.querySelector('.sidebar'); const box = sidebar.getBoundingClientRect(); const pad = getComputedStyle(sidebar);
		const panel = { left: box.left + parseFloat(pad.paddingLeft) - 0.5, right: box.right - parseFloat(pad.paddingRight) + 0.5 };
		const buttons = [...document.querySelectorAll('.sidebar-buttons .button')].map((b) => b.getBoundingClientRect());
		return { oneLine: lineOf('Wednesday') < lineOf('W') * 1.4, buttons: buttons.length, inside: buttons.every((b) => b.left >= panel.left && b.right <= panel.right) }`);
	check(sidebarFits.oneLine && sidebarFits.buttons === 4 && sidebarFits.inside, `the sidebar: "Wednesday" on one line, and Theme, Brightness, Screen and Phone in a row inside its padding (${JSON.stringify(sidebarFits)})`);
	check(!(await script('return window.__troha.fun.visits')), "the visitor doesn't come by itself while a test drives Troha");
	await tapWord('.sidebar .toy-word[data-variant="day"]');
	check((await covered()) && (await script('return Boolean(document.querySelector(\'.toy-word[data-play="swing"]\'))')),
		`the big day number tapped: it swings from its top, and settles${(await covered()) ? '' : ` (playing: ${JSON.stringify(await script('return window.__troha.fun.playing'))})`}`);
	// (The driver's clicks go straight to their element, under any cover: what a finger hits is asked of the page.)
	const underFinger = () => script(`const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Goals');
		const r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.className ?? ''`);
	check(String(await underFinger()).includes('fun-layer') && (await page()) === 'today', '…and while it does, a tap on anything else lands on a clear cover: it does nothing');
	await ended('the spin to end');
	check(true, '…till it ends');

	await tapWord('.sidebar .toy-word[data-variant="clock"]');
	await waitFor(async () => (await script('return document.querySelectorAll(\'.toy-word[data-play="wave"] .letter\').length')) > 0, 'the letters');
	await sleep(250);
	await screenshot('egg_clock');
	check(true, "the clock tapped: its digits hop, one after another");
	await ended('the wave to end');

	const before = (await script(SHOWN_CARDS)).join();
	await tapWord('.page-head h1');
	await waitFor(async () => (await script('return document.querySelectorAll(\'.page-head h1[data-play="wave"] .letter\').length')) > 0, "the title's letters");
	check((await script(SHOWN_CARDS)).join() === before, "a page's title tapped: its letters rise and settle (the cards stay as they are)");
	await ended('the wave to end');

	// The visitor, on each of its routes: in sight when it's meant to be, and gone after.
	const visitorInSight = `const body = document.querySelector(".visitor-body")?.getBoundingClientRect();
		return Boolean(body) && body.right > 0 && body.left < innerWidth && body.bottom > 0 && body.top < innerHeight`;
	const routes = [
		['stroll', 4400, "peeks up at one side, trots across, jumps halfway and trots off"],
		['corner', 4200, "peeks out from behind a card, ducks, pops up and hugs the card's corner, hops, and sinks back"],
		['romp', 3000, 'runs in, chases its tail, dashes, hops twice, turns back, and dashes off'],
		['drop', 3400, 'falls in from the top, bounces, sits dazed, shakes its head and rolls away'],
		['peek', 2700, 'leans in from the side, hops in and waves, startles, and slips out'],
	];
	const visitorGone = (what) => waitFor(async () => !(await script('return Boolean(document.querySelector(".visitor-layer"))')), what, 12000);
	for (const [route, middle, what] of routes) {
		await script(`window.__troha.fun.visit(${JSON.stringify(route)})`);
		await waitFor(async () => script(`return Boolean(document.querySelector('.visitor-way[data-route="${route}"]'))`), `the visitor (${route})`, 3000);
		if (route === 'corner') {
			const onCard = await script(`const way = document.querySelector(".visitor-way").getBoundingClientRect();
				return [...document.querySelectorAll('.board-page .page-body .cell:not([data-span="all"])')].some((cell) => {
					const card = cell.getBoundingClientRect();
					return Math.abs(card.top - way.top) < 1.5 && Math.abs(card.left - way.left) < 1.5 && Math.abs(card.width - way.width) < 1.5;
				})`);
			check(onCard, "…behind a card (a goal's, not a row across the page): its way is the card's top edge");
		}
		await sleep(middle);
		const inSight = await script(visitorInSight);
		await screenshot(`egg_visitor_${route}`);
		check(inSight, `the profile's picture ${what}`);
		await visitorGone(`the visitor (${route}) to go`);
	}

	// It never holds the screen: a tap goes through to Troha, and shoos it (it fades away).
	await script("window.__troha.fun.visit('romp')");
	await waitFor(async () => script('return Boolean(document.querySelector(".visitor-layer"))'), 'the visitor', 3000);
	await sleep(1500);
	check(!(await covered()) && !String(await underFinger()).includes('visitor'), 'the visitor holds nothing: a tap lands on Troha, as always');
	await call('POST', `/element/${(await call('POST', '/element', { using: 'css selector', value: 'button[aria-label="Goals"]' }))[ELEMENT]}/click`, {});
	const shooed = await waitFor(async () => script('return Boolean(document.querySelector(".visitor-way[data-leaving]"))'), 'the visitor shooed', 1500).catch(() => false);
	await visitorGone('the visitor to fade away');
	check(shooed && (await page()) === 'goals', `…the tap does what it does (Goals opened), and the visitor fades away (${shooed ? 'shooed' : 'not shooed'}, on ${await page()})`);
	// By itself (as it would but for the test driving Troha): it comes right in the middle of use, no waiting for quiet.
	await script('window.__troha.fun.visits = true');
	await goTo('Meals');
	await goTo('Today');
	const cameAlone = await waitFor(async () => script('return Boolean(document.querySelector(".visitor-layer"))'), 'the visitor, by itself', 4000).catch(() => false);
	await script('window.__troha.fun.visits = false');
	check(cameAlone, 'the visitor comes by itself, while Troha is in use (no waiting for the screen to be left alone)');
	await visitorGone('the visitor to go');
	await goTo('Today');
	await goTo('Goals');
	check(true, 'after it, everything works as before');
	await goTo('Today');
}

async function script(code, ...args) {
	return call('POST', '/execute/sync', { script: code, args });
}

async function pressKey(key) {
	await call('POST', '/actions', {
		actions: [{ type: 'key', id: 'keys', actions: [{ type: 'keyDown', value: key }, { type: 'keyUp', value: key }] }],
	});
	await sleep(250);
}

async function editorProbe() {
	await goTo('Goals');
	await press('Add a goal');
	await typeInto('//input[@id="goal-title"]', 'Call the clinic');
	await press('Links: None');
	await typeInto('//input[@aria-label="New link"]', 'https://clinic.example/book');
	await press('Add');
	await press('Done');
	await press('Private (off)');
	await press('Times a week or month');
	await press('Value: None');
	await press('A number');
	await press('Done');
	for (const [width, height] of [[1280, 720], [1024, 768], [1280, 1024], [800, 600], [900, 1200]]) {
		await setWindow(width, height);
		await sleep(600);
		await checkPopupsFit();
		await screenshot(`editor_${width}x${height}`);
	}
	check(!misfits.size, `the goal editor fits everywhere (${[...misfits].join('; ')})`);
}

/** The pop-up on screen fits (no scrollbar, nothing cut off) in landscape and upright windows of every common shape. */
async function fitsEverywhere(what) {
	const before = misfits.size;
	for (const [width, height] of [[1280, 720], [1366, 768], [1280, 800], [1024, 768], [1280, 1024], [800, 600], [900, 1200]]) {
		await setWindow(width, height);
		await sleep(500);
		await checkPopupsFit();
	}
	await setWindow(1280, 720);
	await sleep(400);
	check(misfits.size === before, `${what}: fits in every window shape (16:9, 16:10, 4:3, 5:4, upright)`);
}

/** The setup card (welcome: name, picture, Set up) is all on screen, in every window shape (it never scrolls). */
async function setupCardFits(what) {
	const misfit = [];
	for (const [width, height] of [[1280, 720], [1366, 768], [1280, 800], [1024, 768], [1280, 1024], [1024, 600], [800, 600], [900, 1200]]) {
		await setWindow(width, height);
		await sleep(500);
		const inside = await script(`const r = document.querySelector('section.rectangle').getBoundingClientRect();
			return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5`);
		if (!inside) misfit.push(`${width}×${height}`);
	}
	await setWindow(1280, 720);
	check(!misfit.length, `${what} fits on the screen in every window shape${misfit.length ? ` (cut off at ${misfit.join(', ')})` : ''}`);
}

async function setWindow(width, height) {
	await call('POST', '/window/rect', { width, height });
	await sleep(600);
}

let phone = null; // the phone browser's session

async function phoneCall(method, path, body) {
	const response = await fetch(`${PHONE_DRIVER}/session/${phone}${path}`, {
		signal: AbortSignal.timeout(60000), // as webdriver(): fail rather than hang
		method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
	});
	const { value } = await response.json();
	if (value?.error) throw new Error(`phone: ${value.error}: ${value.message}`);
	return value;
}

/** The phone's browser (phone-sized) opens `url`, as scanning a QR code would. */
async function phoneOpen(url) {
	if (!phone) {
		const response = await fetch(`${PHONE_DRIVER}/session`, {
			method: 'POST', headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: PHONE_BROWSER, args: ['--automation'] } } } }),
		});
		phone = (await response.json()).value.sessionId;
		await phoneCall('POST', '/window/rect', { width: 412, height: 860 });
	}
	await phoneCall('POST', '/url', { url });
}

const phoneScript = (code, ...args) => phoneCall('POST', '/execute/sync', { script: code, args });
const phoneText = () => phoneScript('return document.body.innerText');

async function phoneWaitText(text) {
	return waitFor(async () => (await phoneText()).includes(text), `"${text}" on the phone`);
}

/** Taps the phone page's button (or row) whose words or spoken name start with `label`. */
async function phoneTap(label) {
	const name = JSON.stringify(label);
	const id = await waitFor(async () => (await phoneCall('POST', '/element', {
		using: 'xpath', value: `//button[starts-with(normalize-space(), ${name}) or starts-with(@aria-label, ${name})]`,
	}).catch(() => null))?.[ELEMENT], `the phone's "${label}"`);
	await phoneCall('POST', `/element/${id}/click`, {});
	await sleep(300);
}

async function phoneTapCss(css) {
	const id = await waitFor(async () => (await phoneCall('POST', '/element', { using: 'css selector', value: css }).catch(() => null))?.[ELEMENT], `the phone's ${css}`);
	await phoneCall('POST', `/element/${id}/click`, {});
	await sleep(300);
}

async function phoneType(css, text) {
	const id = (await phoneCall('POST', '/element', { using: 'css selector', value: css }))[ELEMENT];
	await phoneCall('POST', `/element/${id}/clear`, {});
	await phoneCall('POST', `/element/${id}/value`, { text });
}

async function phoneScreenshot(name) {
	const png = await phoneCall('GET', '/screenshot');
	writeFileSync(join(SCREENS, `${String(++shot).padStart(2, '0')}_${name}.png`), Buffer.from(png, 'base64'));
}

/** Straight to the hub, as anything on the network could: { status, json, text, type }. */
async function hubCall(path, method = 'GET', body) {
	const response = await fetch(HUB + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
	const text = await response.text();
	let json = null;
	try {
		json = JSON.parse(text);
	} catch {
		// not JSON (a page, a file)
	}
	return { status: response.status, json, text, type: response.headers.get('content-type') ?? '' };
}

const tokenOf = (url) => new URL(url).pathname.split('/').pop();
/** Today's cards (their names), in the order they're drawn (their elements keep the plan's order; each cell's grid order says where it shows). */
const SHOWN_CARDS = `return [...document.querySelectorAll(".goal-card")].map((c) => [Number(getComputedStyle(c.closest(".cell")).order), c.getAttribute("aria-label")])
	.sort(([a], [b]) => a - b).map(([, name]) => name)`;
const cardPressed = (title) => script(`return [...document.querySelectorAll(".goal-card")].find((c) => c.getAttribute("aria-label") === ${JSON.stringify(title)})?.getAttribute("aria-pressed")`);
const todayOf = (goal, key) => script(`const app = window.__troha; const data = app.data.data;
	const g = data.goals.find((x) => x.name === arguments[0]);
	return data.days[app.clock.today].goals.find((x) => x.id === g.id)?.[arguments[1]] ?? null`, goal, key);

async function phoneChecks() {
	console.log('On a phone');
	await goTo('Settings');
	await waitForText(`Phones reach it at ${HUB}`);
	check(true, 'Settings: phone forms are on, and say where phones reach Troha');

	// The sidebar's Phone button: today, on the phone.
	await goTo('Today');
	await press('On your phone');
	await waitFor(async () => script('return Boolean(window.__troha.hub.menu?.url)'), 'the menu link');
	const menuUrl = await script('return window.__troha.hub.menu.url');
	check(menuUrl.startsWith(`${HUB}/f/`) && await script('return Boolean(document.querySelector(".qr-code path.qr-ink"))'),
		"the sidebar's Phone button shows a QR code for today on a phone");
	await screenshot('phone_sheet');
	await phoneOpen(menuUrl);
	await phoneWaitText('Weigh yourself');
	await waitFor(async () => !(await script('return Boolean(window.__troha.hub.menu)')), 'the QR code to go once the phone has it');
	check(true, "scanned, the phone shows today's goals by name, and the QR code goes away on Troha");
	check((await phoneText()).includes('Evening') && !/clinic/i.test(await phoneScript('return document.documentElement.outerHTML')),
		"the phone's menu shows a private goal by its cover name only (nothing else of it in the page)");
	await phoneScreenshot('phone_menu');
	const weighBefore = await cardPressed('Weigh yourself');
	const tickWeigh = () => phoneTapCss('[aria-label="Mark Weigh yourself done"], [aria-label="Weigh yourself: done (tap to undo)"]');
	await tickWeigh();
	await waitFor(async () => (await cardPressed('Weigh yourself')) !== weighBefore, 'the tick from the phone');
	check(true, `the round button beside a goal on the phone ticks (or unticks) its card on Troha (${weighBefore} → ${await cardPressed('Weigh yourself')})`);
	await tickWeigh();
	await waitFor(async () => (await cardPressed('Weigh yourself')) === weighBefore, 'the untick from the phone');

	// Nothing kept on the phone, and nothing readable on the network.
	check((await phoneScript('return location.pathname + location.hash')) === '/', "the link (its code and key) is out of the phone's address bar at once");
	check((await phoneScript('return localStorage.length + sessionStorage.length + document.cookie.length')) === 0, 'the phone page stores nothing');
	const sniffed = await hubCall(`/api/f/${tokenOf(menuUrl)}`);
	check(sniffed.status === 200 && typeof sniffed.json?.sealed === 'string' && !/Weigh|breakfast|heating|done|Evening|clinic/.test(sniffed.text),
		'what the menu sends over the network is sealed: nothing in it can be read');
	const forged = await hubCall(`/api/f/${tokenOf(menuUrl)}`, 'POST', { do: 'tick', goal: 'x', done: true });
	check(forged.status === 400 && forged.json?.reason === 'not-sealed', "an answer not sealed with the link's key (anything else on the network) is turned away");

	// A goal, as its pop-up on Troha: the meal, links, its value.
	await phoneTap('Make breakfast: open');
	await phoneWaitText('Ingredients');
	const mealPage = await phoneText();
	check(mealPage.includes('Steps') && /Mark it done|Done/.test(mealPage), "a meal goal opened on the phone: the meal's whole recipe, and ticking it off");
	await phoneScreenshot('phone_goal');
	const mealBefore = await todayOf('Make breakfast', 'meal');
	await phoneTap('Something else');
	await waitFor(async () => (await todayOf('Make breakfast', 'meal')) !== mealBefore, 'another meal');
	check(true, '"Something else" on the phone picks another meal on Troha');
	await phoneTap('Back');
	await phoneTap('Pay heating: open');
	await phoneWaitText('Scan it');
	const links = await phoneScript('return [...document.querySelectorAll("a.phone-link")].map((a) => a.href)');
	check(links.some((url) => url.startsWith('https://example.com/pay')), "a goal's instructions and its links, to open right on the phone");
	await phoneTap('Back');

	// A private goal on the phone: the PIN first (typed on the phone, sealed), then it's free there.
	const eveningWas = await cardPressed('Evening');
	const tickEvening = () => phoneTapCss('[aria-label="Mark Evening done"], [aria-label="Evening: done (tap to undo)"]');
	await tickEvening();
	await waitFor(async () => phoneScript('return Boolean(document.querySelector("input[aria-label=PIN]"))'), "the phone's PIN field");
	check((await cardPressed('Evening')) === eveningWas && !/clinic/i.test(await phoneScript('return document.documentElement.outerHTML')),
		'ticking a private goal on the phone asks for the PIN first');
	await phoneScreenshot('phone_pin');
	await phoneType('input[aria-label=PIN]', '2580'); // the PIN as changed in Settings, before
	await waitFor(async () => (await cardPressed('Evening')) !== eveningWas, 'ticked from the phone, after its PIN');
	check(true, 'the right PIN on the phone does what was asked');
	await phoneWaitText('Weigh yourself');
	await tickEvening();
	await waitFor(async () => (await cardPressed('Evening')) === eveningWas, 'back as it was, from the phone (no PIN again)');
	await phoneTap('Evening: open');
	await phoneWaitText('Call the clinic');
	check(true, 'after the PIN, the phone opens private goals for a while');
	check((await phoneText()).includes('keeps it in its history'), "a private goal opened on the phone: itself, and a word that its links go into the browser's history");
	await phoneTap('Back');
	await phoneWaitText('Weigh yourself');
	check(!/clinic/i.test(await phoneScript('return document.documentElement.outerHTML')), 'back on the menu, nothing of it is left in the phone page');

	await phoneTap('Weigh yourself: open');
	await waitFor(async () => phoneScript('return Boolean(document.querySelector("input[aria-label=\'Weigh yourself\']"))'), 'its value field');
	check((await phoneScript('return document.querySelector("input[aria-label=\'Weigh yourself\']").value')) === '74.5', "a value starts from what's there (74.5)");
	await phoneType("input[aria-label='Weigh yourself']", '74.55');
	await phoneTap('Save');
	await phoneWaitText('At most 1 decimal');
	check(true, 'a value with too many decimals is turned away on the phone, as on Troha');
	await phoneScreenshot('phone_value_problem');
	await phoneType("input[aria-label='Weigh yourself']", '73,9');
	await phoneTap('Save');
	await waitFor(async () => (await todayOf('Weigh yourself', 'value')) === 73.9, 'the value on Troha');
	check((await cardPressed('Weigh yourself')) === weighBefore, 'values typed on the phone ("73,9") are saved on Troha, as there (the goal is ticked on its own)');
	const doneBefore = await cardPressed('Weigh yourself');
	await tickWeigh();
	await waitFor(async () => (await cardPressed('Weigh yourself')) !== doneBefore, 'ticked from the goal page');
	await phoneWaitText(doneBefore === 'true' ? 'Mark it done' : 'Done');
	await tickWeigh();
	await waitFor(async () => (await cardPressed('Weigh yourself')) === doneBefore, 'and back');
	check(true, "a goal's page on the phone ticks it off (or not), as its pop-up on Troha does");

	// Hidden (another app, the screen off): forgotten; back: asked for again.
	const visibility = (state) => phoneScript(`Object.defineProperty(document, 'visibilityState', { value: arguments[0], configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));`, state);
	const valueShown = () => phoneScript('return Boolean(document.querySelector("input[aria-label=\'Weigh yourself\']"))');
	await visibility('hidden');
	await waitFor(async () => !(await phoneText()).includes('Weigh yourself') && !(await valueShown()), 'the page to forget');
	check(true, 'hidden, the phone page forgets what was on it');
	await visibility('visible');
	await waitFor(valueShown, 'the goal again');
	check(true, 'back on screen, it asks Troha again (the code still works)');

	await phoneTap('Back');
	await phoneWaitText('Shopping list');
	await phoneTap('Shopping list');
	await phoneWaitText(', Make breakfast:');
	// Today's breakfast was eaten (ticked) already: nothing to buy for it.
	const breakfasts = async () => (await phoneText()).split(', Make breakfast:').length - 1;
	const eatenToday = !(await phoneText()).includes('Today, Make breakfast:');
	await phoneTap('7 days');
	await waitFor(async () => (await phoneScript('return document.querySelectorAll("[aria-label=\'To buy\'] li").length')) > 0
		&& (await breakfasts()) >= (eatenToday ? 6 : 7), 'a week of breakfasts');
	check(true, "the phone's shopping list: the ingredients of the meals Troha plans for the coming days (today, 3 or 7), and what they're for, without a meal eaten already");
	await phoneScreenshot('phone_shopping');
	await phoneTap('Back');
	await phoneWaitText('Weigh yourself');
	await phoneCall('POST', '/refresh', {});
	await phoneWaitText('This page keeps nothing');
	check(!(await phoneText()).includes('Weigh yourself'), 'opened again, the phone page shows nothing (the link went with it)');

	// Anything else on the network gets nothing.
	const madeUp = await hubCall('/api/f/AAAAAAAAAAAAAAAAAAAAAA');
	check(madeUp.status === 410 && madeUp.json?.reason === 'gone', 'a made-up code gets nothing');
	check((await hubCall('/index.html')).status === 404 && (await hubCall('/main.js')).status === 404, "Troha's own page isn't served to phones");
	const phonePage = await hubCall('/');
	check(phonePage.status === 200 && /no-referrer/.test(phonePage.text), 'only the phone page is');

	// The on-screen keyboard's Phone key: a goal's title typed on the phone.
	await goTo('Goals');
	await press('Add a goal');
	await call('POST', `/element/${await find('//input[@id="goal-title"]')}/click`, {});
	await waitFor(async () => script('return Boolean(document.querySelector(".keyboard"))'), 'the on-screen keyboard');
	// Pressed once it's still (a tap while it slides up can land beside the key).
	let keyboardTop = null;
	await waitFor(async () => {
		const top = await script('return document.querySelector(".keyboard").getBoundingClientRect().top');
		const still = top === keyboardTop;
		keyboardTop = top;
		return still;
	}, 'the keyboard to settle');
	await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="Type it on your phone"]')}/click`, {});
	await waitFor(async () => script('return Boolean(window.__troha.keyboard.phone?.url)'), "the keyboard's QR code");
	await screenshot('keyboard_phone');
	await phoneOpen(await script('return window.__troha.keyboard.phone.url'));
	await phoneWaitText('Send to Troha');
	await phoneType('input', 'Drink water');
	await phoneTap('Send to Troha');
	await phoneWaitText('You can close this page');
	await waitFor(async () => (await script('return document.getElementById("goal-title").value')) === 'Drink water', 'the title from the phone');
	check(await script('return Boolean(document.querySelector(".keyboard")) && !window.__troha.keyboard.phone'),
		"the keyboard's Phone key: what's typed on the phone lands in the field, and the keys come back");
	await phoneScreenshot('phone_text_sent');
	await call('POST', `/element/${await find('//div[contains(@class,"keyboard")]//button[@aria-label="done"]')}/click`, {});
	await press('Cancel');
	await waitFor(async () => !(await script('return Boolean(document.querySelector(".layer[data-dim]"))')), 'the editor to close');

	// Locking: every link stops working. Off: no server at all.
	await exitProfile();
	check((await hubCall(`/api/f/${tokenOf(menuUrl)}`)).status === 410, "leaving the profile ends the phone's menu");
	await enterProfile('Ana', '2580');
	await goTo('Settings');
	await press('Off');
	await waitFor(async () => hubCall('/').then(() => false, () => true), 'the hub to stop');
	check(!(await script('return Boolean(document.querySelector(\'[aria-label="On your phone"]\'))')), 'Phone forms off: no server, no Phone button');
	await press('On');
	await waitFor(async () => hubCall('/').then((r) => r.status === 200, () => false), 'the hub to start again');
	await phoneCall('DELETE', '').catch(() => {});
	phone = null;
	await goTo('Today');
}

/** Insights: streaks, and where a number goal's values are heading (four weeks of them seeded). */
async function insightChecks() {
	console.log('Insights');
	await script(`const app = window.__troha;
		const today = app.clock.today;
		const shift = (back) => { const d = new Date(today + 'T12:00'); d.setDate(d.getDate() - back); return d.toISOString().slice(0, 10); };
		const weigh = app.data.data.goals.find((g) => g.name === 'Weigh yourself');
		app.data.change((data) => {
			for (let back = 28; back >= 2; back -= 1) {
				data.days[shift(back)] = { goals: [{ id: weigh.id, done: back < 8, meal: null, chosen: false, value: Math.round((82 - (28 - back) * 0.1) * 10) / 10 }] };
			}
		});`);
	await goTo('Goals');
	await waitFor(async () => /a week/.test(await pageText()), 'the trend');
	const text = await pageText();
	check(/[6-9] in a row/.test(text), "a goal's tile shows its streak");
	check(/−[0-9.,]+ kg a week/.test(text), `a number goal's tile says where it's heading (${text.match(/[+−][0-9.,]+ kg a week|steady/)?.[0]})`);
	await screenshot('insights_goals');
}

/** The page started afresh (switching people): it's up again, and errors are collected again. */
async function reloaded(view) {
	await sleep(500);
	await waitFor(async () => (await script('return window.__troha?.view')) === view && !(await script('return window.__errors')), `the page again (${view})`);
	await arm();
}

/** Profiles: each fully separate (their own file and PIN), with a name and picture on the picker. */
async function peopleChecks() {
	console.log('Profiles');
	const appState = (what) => script(`return window.__troha.${what}`);
	await goTo('Settings');
	await typeName('Ana B');
	await press('Keep');
	await waitFor(async () => (await appState('people.ownName')) === 'Ana B', 'the name kept');
	await press('Owl');
	await waitFor(async () => (await appState('people.ownPicture')) === 'pic_owl', 'the picture kept');
	check(true, "Settings changes the profile's name and picture");
	await typeName('Ana');
	await press('Keep');
	await press('Fox');
	await waitFor(async () => (await appState('people.ownName')) === 'Ana' && (await appState('people.ownPicture')) === 'pic_fox', 'Ana, the fox, again');

	const link = await script("return window.__troha.hub.link('menu', {})");
	await exitProfile();
	check((await hubCall(`/api/f/${tokenOf(link.url)}`)).status === 410, "leaving a profile forgets its phone links");
	await press('Add a profile');
	await reloaded('setup');
	check((await pageText()).includes('Back') && (await appState('vault.state')) === 'new', 'adding a profile: its own setup, with a way back');
	await screenshot('profile_welcome');
	await setupCardFits('adding a profile: the setup card');
	await press('Back');
	await reloaded('profiles');
	check((await appState('people.list.people.length')) === 1, 'Back: the picker again, and the new profile taken off');

	await press('Add a profile');
	await reloaded('setup');
	await typeName('ANA');
	await press('Set up');
	await waitForText('Another profile is called that');
	check((await appState('vault.state')) === 'new' && !(await pageText()).includes('Choose a PIN'), "a name another profile has (any case) isn't taken");
	await screenshot('name_taken');
	await setupCardFits("…and with the name's problem under it");
	await typeName('Bo');
	check(!(await pageText()).includes('Another profile is called that'), 'typing again clears it');
	await press('Rocket');
	await press('Set up');
	await waitForText('Choose a PIN');
	await pressDigits('1357');
	await press('OK');
	await waitForText('Repeat your PIN');
	await pressDigits('1357');
	await waitForText('Your recovery key');
	await press("I've written it down");
	await waitForText('Nothing planned today');
	await script("window.__troha.settings.setBrightness('bright')");
	await goTo('Goals');
	check((await pageText()).includes('No goals yet') && !(await pageText()).includes('Weigh'), "a new profile starts with nothing of anyone else's");

	await exitProfile();
	const tiles = await script(`return [...document.querySelectorAll('[aria-label="Profiles"] button')].map((b) => b.getAttribute('aria-label') + ':' + b.querySelector('use').getAttribute('href').split('#')[1])`);
	check(JSON.stringify(tiles) === '["Ana:pic_fox","Bo:pic_rocket"]', `the picker shows every profile with its picture (${tiles})`);
	await screenshot('profiles_two');
	await press('Bo');
	await waitForText('Hi, Bo');
	await pressDigits('2580');
	await waitForText('Wrong PIN');
	check(true, "one profile's PIN doesn't open another's");
	await press('Back');
	await enterProfile('Ana', '2580');
	check((await appState('people.current')) === 'main', 'picking another profile opens it, after its own PIN');
	await goTo('Goals');
	const theirs = await waitFor(async () => (await pageText()).includes('Weigh yourself'), 'their goals', 5000).catch(() => false);
	if (!theirs) await screenshot('theirs_again');
	check(theirs, "and it's theirs again, as it was");
	const files = spawnSync('sh', ['-c', `ls ${JSON.stringify(dataDirOf)}/people/*/troha.vault | wc -l`], { encoding: 'utf8' }).stdout.trim();
	check(files === '1', `each profile has a file of its own (${files} beside the first's)`);
}

/** As many profiles as Troha takes (made with --load-profile while it's closed), long names too: the picker. */
async function manyProfilesChecks(dataDir) {
	console.log('Many profiles');
	const empty = join(dataDir, 'empty-profile.json');
	writeFileSync(empty, JSON.stringify({ goals: [] }));
	const people = [['Grandmother Aldona', 'pic_owl'], ['Konstantinas Vaitkevičius', 'pic_bear'], ['Ūla', 'pic_flower'],
		['Mėta Žvirblytė-Kairienė', 'pic_bird'], ['Bob', 'pic_bike'], ['The guest room tablet', 'pic_star']];
	const made = people.map(([name, picture]) => spawnSync(APP, ['--load-profile', empty, '--person', name.slice(0, 24), '--picture', picture], {
		encoding: 'utf8', env: { ...process.env, DISPLAY, TROHA_DATA_DIR: dataDir, TROHA_NO_KEYRING: '1', TROHA_PIN: '1111' },
	}));
	const failed = made.filter((run) => run.status !== 0).map((run) => run.stderr.trim());
	check(!failed.length, `six more profiles made from the command line${failed.length ? ` (${failed.join(' | ')})` : ''}`);
	await newSession();
	await waitForText("Who's this?");
	const fits = () => script(`const tiles = [...document.querySelectorAll('[aria-label="Profiles"] button')];
		const note = [...document.querySelectorAll('p')].find((p) => p.innerText.includes('as many profiles'));
		const inside = [...tiles, ...(note ? [note] : [])].every((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; });
		const cut = tiles.filter((tile) => { const box = tile.getBoundingClientRect(); const name = tile.querySelector('.text').getBoundingClientRect();
			return name.left < box.left - 1 || name.right > box.right + 1 || name.bottom > box.bottom + 1; }).length;
		return { count: tiles.length, inside, cut, add: Boolean([...document.querySelectorAll('button')].find((b) => b.innerText.includes('Add a profile'))) }`);
	for (const [width, height] of [[1280, 720], [1024, 600], [900, 1200]]) {
		await setWindow(width, height);
		await sleep(400);
		const seen = await fits();
		await checkPopupsFit();
		check(seen.count === 8 && seen.inside && seen.cut === 0, `${width}×${height}: the picker shows all 8 profiles, every one on screen, long names inside their tiles (${JSON.stringify(seen)})`);
		await screenshot(`profiles_many_${width}x${height}`);
	}
	const seen = await fits();
	check(!seen.add && (await pageText()).includes("That's as many profiles as Troha takes"), "with as many as Troha takes, there's no Add, and it says why");
	await setWindow(1280, 720);
	await endSession('with many profiles');
}

/** The components, their edge cases, and how they look at other window sizes. */
async function galleryChecks() {
	await newSession();
	await waitForText("Who's this?");
	await script('location.hash = "#gallery"');
	await waitForText('Components');
	console.log('Gallery');
	const themeButton = '//button[starts-with(@aria-label, "Theme:")]';
	const showTheme = async (theme) => {
		for (let i = 0; i < 3 && (await script('return document.documentElement.dataset.theme')) !== theme; i += 1) {
			await call('POST', `/element/${await find(themeButton)}/click`, {});
			await sleep(400);
		}
	};
	await showTheme('light');
	await screenshot('gallery_light');
	await showTheme('dark');
	check((await script('return document.documentElement.dataset.theme')) === 'dark', 'the theme switches');
	await screenshot('gallery_dark');

	await press('Censored');
	const censored = await script('return [...document.querySelectorAll(".text.censored")].map((e) => e.innerText.trim())');
	check(censored.length > 0 && censored.every((text) => text === ''), 'sensitive text is censored (none of it reaches the page)');
	await press('Censored');

	console.log('Sheets');
	await press('Sheet');
	await waitForText('A sheet with a long title');
	await pressKey('\uE00C'); // Escape
	check(!(await pageText()).includes('A sheet with a long title'), 'Escape closes the pop-up');
	await press('Pick a date');
	await waitForText('Starts on');
	await screenshot('calendar');
	await pressKey('\uE00C');

	console.log('Number entry');
	await press('74.2 kg');
	await waitForText('20 to 300');
	for (let i = 0; i < 4; i += 1) await pressKey('\uE003'); // Backspace: 74.2 gone
	await pressDigits('9');
	await pressKey('.');
	await pressDigits('5');
	await pressKey('\uE007'); // Enter: 9.5 is under the range
	await waitForText("That's outside the range");
	check(true, 'a value outside the range is turned away');
	await screenshot('number_entry_out_of_range');
	for (let i = 0; i < 3; i += 1) await pressKey('\uE003'); // 9.5 gone
	await pressDigits('81');
	await pressKey('.');
	await pressDigits('35'); // one decimal only: the 5 doesn't fit
	await press('Save');
	await waitForText('Saved 81.3 kg');
	check(true, 'a value is typed and saved (decimals beyond the limit dropped)');

	console.log('Confirm');
	await press('Delete…');
	await press('Delete');
	await waitForText('Deleted');
	await screenshot('toast_with_undo');
	await press('Undo');
	await waitForText('Brought back');
	check(true, 'a busy confirm, then a toast with Undo');

	console.log('Window sizes');
	for (const [width, height, name] of [[1920, 1080, 'wide'], [800, 1100, 'portrait'], [520, 520, 'small']]) {
		await setWindow(width, height);
		await screenshot(`gallery_${name}`);
		const overflow = await script('const c = document.querySelector(".stage-content"); return c.scrollWidth - c.clientWidth');
		check(overflow <= 1, `nothing sticks out sideways at ${width}×${height}`);
	}
	await press('Sheet');
	await screenshot('sheet_small_window');
	await pressKey('\uE00C');
	await setWindow(1280, 720);
	await endSession('in the gallery');
	check(misfits.size === 0, `no pop-up needs a scrollbar${misfits.size ? `: ${[...misfits].join('; ')}` : ''}`);
	check(strayScrollbars.size === 0, `scrollbars only in pages' content${strayScrollbars.size ? `: ${[...strayScrollbars].join('; ')}` : ''}`);
}

async function main() {
	if (!process.argv.includes('--no-build')) {
		console.log('Building (debug)…');
		const build = spawnSync('npx', ['tauri', 'build', '--debug', '--no-bundle'], {
			cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_GALLERY: '1' }, // the gallery is tested too
		});
		if (build.status !== 0) process.exit(build.status ?? 1);
	}
	rmSync(SCREENS, { recursive: true, force: true });
	mkdirSync(SCREENS, { recursive: true });
	const dataDir = mkdtempSync(join(tmpdir(), 'troha-e2e-'));
	const env = { DISPLAY, TROHA_DATA_DIR: dataDir, TROHA_NO_KEYRING: '1', GDK_BACKEND: 'x11', TROHA_HUB_PORT: String(HUB_PORT), TROHA_HUB_HOST: '127.0.0.1' };

	start('Xvfb', [DISPLAY, '-screen', '0', '1920x1080x24', '-nolisten', 'tcp']);
	await sleep(500);
	start('tauri-driver', ['--port', DRIVER_PORT, '--native-port', NATIVE_PORT], env);
	start('WebKitWebDriver', [`--port=${new URL(PHONE_DRIVER).port}`], env); // for the phone's browser
	await waitFor(() => fetch(`${DRIVER}/status`).then((r) => r.ok), 'tauri-driver');

	try {
		await run(dataDir);
	} catch (error) {
		failures += 1;
		console.error(`  FAIL  ${error.message}`);
		if (session) await screenshot('failure').catch(() => {});
	} finally {
		if (session) await call('DELETE', '').catch(() => {});
		if (phone) await phoneCall('DELETE', '').catch(() => {});
		stopAll();
		rmSync(dataDir, { recursive: true, force: true });
	}
	console.log(failures ? `\n${failures} failed (screenshots in e2e_screens/)` : '\nAll passed (screenshots in e2e_screens/)');
	process.exit(failures ? 1 : 0);
}

main();
