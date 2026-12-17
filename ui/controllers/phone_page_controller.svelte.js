/**
 * The phone page (ui/phone_app.svelte): what a phone shows after scanning one of
 * Troha's QR codes. The code's link (/f/<token>#<key>) is its only key: this asks Troha's
 * hub (core/src/hub.rs) for the form behind it, and sends the answer back. Troha builds
 * the forms from its board as it is now, and checks every answer itself: nothing here is
 * trusted, it only shows and sends.
 *
 *   loading   asking for the form
 *   form      showing it (the menu, a goal, the shopping list, a text to type)
 *   sent      the answer went through (a form for one answer)
 *   gone      the code ran out, was used already, or Troha locked: scan a new one
 *   offline   Troha can't be reached (not on its Wi-Fi?)
 *   none      no code at all (the address typed by hand, or the page opened again)
 *
 * Private, as Troha is:
 *   - Everything sent or received is sealed with the link's key (lib/seal.js), which
 *     comes in the link's #fragment: a browser never sends that anywhere, so the home
 *     network sees only sealed bytes, and nothing else on it can answer for this phone.
 *   - The token and key are taken out of the address bar (and this page's entry in the
 *     tab's history) as soon as they're read: they live only in this page's memory.
 *   - Nothing is stored: no cookies, no storage, no cache (the hub says no-store), and the
 *     fields ask the browser not to remember what's typed.
 *   - A private goal asks for the PIN (typed here, sealed); Troha answers with a pass,
 *     kept only in this page's memory and sent with what's asked next, until it's hidden.
 *   - Hidden (another app, the screen off), it forgets what's on show at once; back on
 *     screen, it asks Troha again (if the code still works). Left or closed, it forgets
 *     the key too: opening the page again shows nothing.
 *
 * While the menu is open (and the page is on screen), it checks in with Troha every
 * CHECK_IN_MS, so it shows what's ticked on Troha meanwhile.
 */

import { answerContext, openJson, readKey, replyContext, sealJson } from '../lib/seal.js';

const TOKEN = /^\/f\/([A-Za-z0-9_-]{22})\/?$/;
/** While the menu is open, the page checks in this often (it stays up to date). */
const CHECK_IN_MS = 20 * 1000;

export class PhonePageController {
	state = $state('loading');
	/** The form on show: { type: 'menu'|'goal'|'pin'|'list'|'text', title, … }, or null. */
	form = $state(null);
	/** The form to go back to (the menu, from a goal or the shopping list), or null. */
	back = $state(null);
	/** What Troha said last: { tone: 'ok'|'error', text, field? }, or null. */
	message = $state(null);
	busy = $state(false);

	#token = null;
	#key = null;
	/** Troha's pass for private goals (after the PIN), or null. */
	#pass = null;
	/** What to ask for to show the form on show again (after the page was hidden): an answer, or null (the link's own form). */
	#view = null;
	#timer = 0;
	/** Counts hidings: a reply asked for before the last one comes too late (nothing of it shows, nor its pass). */
	#era = 0;

	constructor(where = globalThis.location) {
		this.#token = TOKEN.exec(where?.pathname ?? '')?.[1] ?? null;
		this.#key = readKey(String(where?.hash ?? '').replace(/^#/, ''));
	}

	start() {
		// Out of the address bar and the tab's history: the link lives only in memory now.
		if (location.pathname !== '/' || location.hash) history.replaceState(null, '', '/');
		// The phone's own light or dark.
		const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
		const apply = () => (document.documentElement.dataset.theme = dark?.matches ? 'dark' : 'light');
		apply();
		dark?.addEventListener('change', apply);
		if (!this.#token || !this.#key) {
			this.#forgetAll();
			return;
		}
		document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? this.#hide() : this.#reopen()));
		window.addEventListener('pagehide', () => this.#forgetAll());
		// Back from the browser's page cache: what it kept is forgotten (the key went with pagehide).
		window.addEventListener('pageshow', (event) => event.persisted && this.#forgetAll());
		this.#timer = setInterval(() => this.#checkIn(), CHECK_IN_MS);
		return this.#open();
	}

	async #open() {
		this.state = 'loading';
		const reply = this.#view ? await this.#call('POST', this.#view) : await this.#call('GET');
		if (reply?.ok && reply.form) {
			if (!reply.back) this.back = null;
			this.#show(reply.form);
		} else if (reply) {
			this.#problem(reply);
		}
	}

	/**
	 * Sends an answer (what it is depends on the form: see controllers/app_controller's
	 * #phoneForms). @returns Troha's reply (null: it couldn't be reached).
	 */
	async send(answer) {
		if (this.busy || !this.#key) return null;
		this.busy = true;
		this.message = null;
		const era = this.#era;
		const reply = await this.#call('POST', answer);
		if (era !== this.#era) return null; // hidden meanwhile: it's asked for again as it comes back
		this.busy = false;
		if (!reply) return null;
		if (typeof reply.pass === 'string') this.#pass = reply.pass;
		if (!reply.ok) {
			this.#problem(reply);
			return reply;
		}
		if (reply.form) {
			if (reply.back) {
				if (this.form?.type === 'menu') this.back = this.form; // from the menu (from a goal: it stays)
				this.#view = reply.form.type === 'goal' ? { do: 'goal', goal: reply.form.goal }
					: reply.form.type === 'list' ? { do: 'shopping', days: reply.form.days } : null;
			} else {
				this.back = null;
				this.#view = null;
			}
			this.#show(reply.form);
			if (reply.message) this.message = { tone: 'ok', text: reply.message };
			return reply;
		}
		this.state = 'sent';
		this.form = null;
		this.message = { tone: 'ok', text: reply.message ?? 'Sent to Troha.' };
		return reply;
	}

	/** Back to the menu, as it is on Troha now. */
	goBack() {
		if (!this.back || this.busy) return;
		const menu = this.back.goals ? this.back : null; // after the page was hidden, only that there was one
		this.back = null;
		this.#view = null;
		this.message = null;
		if (!menu) return this.#open();
		this.#show(menu);
		return this.#call('GET').then((reply) => {
			if (reply?.ok && reply.form && !this.#view) this.#show(reply.form);
			else if (reply && !reply.ok) this.#problem(reply);
		});
	}

	/** Hidden: what's on show is forgotten (the link stays in memory, to ask again). */
	#hide() {
		if (!this.#key) return;
		this.#era += 1;
		this.busy = false;
		this.#pass = null; // private goals ask for the PIN again
		this.form = null;
		this.back = this.back ? { type: 'menu' } : null; // only that there was one
		this.message = null;
		if (this.state === 'form' || this.state === 'sent') this.state = 'loading';
	}

	/** Back on screen: asked for again, if the code still works. */
	#reopen() {
		if (this.#key && this.state === 'loading' && !this.form) this.#open();
	}

	/** Left or closed: everything, the link's key too. */
	#forgetAll() {
		this.#era += 1;
		clearInterval(this.#timer);
		this.#token = null;
		this.#key = null;
		this.#pass = null;
		this.#view = null;
		this.form = null;
		this.back = null;
		this.message = null;
		this.busy = false;
		this.state = 'none';
	}

	async #checkIn() {
		if (this.state !== 'form' || this.form?.type !== 'menu' || this.busy || document.visibilityState === 'hidden') return;
		const reply = await this.#call('GET');
		if (!reply) return;
		if (reply.ok && reply.form?.type === 'menu' && this.form?.type === 'menu') this.form = reply.form;
		else if (!reply.ok && (reply.reason === 'gone' || reply.reason === 'locked')) this.#problem(reply);
	}

	#show(form) {
		this.form = form;
		this.state = 'form';
	}

	#problem(reply) {
		if (reply.reason === 'gone' || reply.reason === 'locked' || reply.reason === 'not-sealed') {
			this.state = 'gone';
			this.form = null;
			this.back = null;
			this.message = { tone: 'error', text: reply.message ?? 'This code has run out. Scan a new one on Troha.' };
			return;
		}
		if (this.state === 'loading') this.state = 'gone';
		this.message = { tone: 'error', text: reply.message ?? "Troha couldn't do that.", field: reply.field ?? null };
	}

	/** GET or POST the link's form, sealed both ways: Troha's reply, or null (it couldn't be reached: state 'offline'). */
	async #call(method, answer) {
		const token = this.#token;
		const key = this.#key;
		const era = this.#era;
		if (!token || !key) return null;
		const late = () => !this.#key || era !== this.#era; // forgotten, or hidden, meanwhile
		try {
			const response = await fetch(`/api/f/${token}`, {
				method,
				headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
				body: method === 'POST' ? JSON.stringify({ sealed: sealJson(key, { ...answer, ...(this.#pass ? { pass: this.#pass } : {}) }, answerContext(token)) }) : undefined,
				cache: 'no-store',
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
			});
			const body = await response.json().catch(() => null);
			if (late()) return null;
			if (!body) return { ok: false, message: `Troha answered ${response.status}` };
			// Not sealed: only ever the hub's own refusal (gone, busy…), never a form or anything to act on.
			if (typeof body.sealed !== 'string') {
				const text = (value) => (typeof value === 'string' ? value.slice(0, 200) : undefined);
				return { ok: false, reason: text(body.reason), message: text(body.message) ?? `Troha answered ${response.status}` };
			}
			const reply = openJson(key, body.sealed, replyContext(token));
			return reply && typeof reply === 'object' ? reply : { ok: false, reason: 'gone', message: "That didn't come from Troha. Scan the code again." };
		} catch {
			if (late()) return null;
			this.busy = false;
			this.state = 'offline';
			this.form = null;
			return null;
		}
	}
}
