/**
 * The hub, from the board's side: Troha's little web server for phones (core/src/hub.rs).
 *
 * Troha shows a QR code holding a link (made here: `link`); a phone opens it and gets a
 * form. The core passes every request from a phone on to this page (the event "hub"):
 * whoever handles that kind of form (`handle(kind, …)`: the day, the
 * keyboard…) builds it from what's on the board now ('open'), or applies the answer the
 * same way a tap would ('submit'), and the reply goes back to the phone.
 *
 * Kinds of form:
 *   menu     today on the phone: tick goals, open one (its instructions, links, meal and
 *            values, as its pop-up here), a shopping list
 *   text     the text field the on-screen keyboard is typing into
 *
 * What passes over the network is sealed with the link's own key (core/src/hub.rs), so
 * nothing on the home network can read it, or answer in its place.
 *
 * A phone at work counts as someone using Troha (the phone page checks in while a form
 * is open). Links stop working when the profile is left. The setting Phone (on/off) starts
 * and stops the server.
 */

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/** How long links last (minutes), and how many answers they take (null: any number). */
const LINK_RULES = {
	menu: { minutes: 15, uses: null },
	text: { minutes: 10, uses: 1 },
};

export class HubController {
	/** { running, address, port, problem } (the core's). */
	status = $state({ running: false, address: null, port: null, problem: null });
	/** The menu's QR code on show (the sidebar's Phone button): { token, url }, or null. */
	menu = $state(null);

	#handlers = new Map();
	#inUse;
	#toast;
	#want = null; // the setting: true (on), false (off), null (not read yet)
	#listening = false;

	/**
	 * @param {object} options
	 * @param {() => void} options.inUse  a phone is at work: counts as someone using Troha
	 * @param {import('./toast_controller.svelte.js').ToastController} options.toast
	 */
	constructor({ inUse, toast }) {
		this.#inUse = inUse;
		this.#toast = toast;
	}

	get running() {
		return this.status.running;
	}

	/**
	 * Who answers a kind of form: { open(params) → form, submit(params, answer) → reply }.
	 * A reply is { ok: true, form?, message? } or { ok: false, message }; either may be async.
	 */
	handle(kind, handler) {
		this.#handlers.set(kind, handler);
	}

	/** The setting: on starts the server, off stops it (and every link stops working). */
	async setOn(on) {
		if (this.#want === on) return;
		this.#want = on;
		await this.#listen();
		let status;
		try {
			status = await invoke(on ? 'hub_start' : 'hub_stop');
		} catch (error) {
			console.error(error);
			status = { running: false, address: null, port: null, problem: String(error) };
		}
		if (this.#want !== on) return; // switched again meanwhile: that answer is the one that counts
		this.status = status;
		if (!status.running) this.menu = null;
	}

	/**
	 * A new link for a form: { token, url }, or null (the server isn't running).
	 * @param {keyof LINK_RULES} kind
	 * @param {object} params  what it's about (back to the handler with each request)
	 */
	async link(kind, params = {}) {
		if (!this.status.running) return null;
		const { minutes, uses } = LINK_RULES[kind];
		try {
			const link = await invoke('hub_link', { kind, params, minutes, uses, private: true });
			return link.url ? link : null;
		} catch (error) {
			console.error(error);
			this.#toast.show("Couldn't make a link for your phone", { tone: 'danger' });
			return null;
		}
	}

	/** A link stops working (e.g. its QR code was put away before it was used). */
	forget(token) {
		if (token) invoke('hub_forget', { token }).catch((error) => console.error(error));
	}

	/** The sidebar's Phone button: the menu's QR code. */
	async showMenu() {
		const link = await this.link('menu');
		this.menu = link ?? { token: null, url: null };
	}

	closeMenu() {
		this.menu = null;
	}

	/** Troha locked: links to private things (all of them, for now) stop working. */
	async locked() {
		this.menu = null;
		await invoke('hub_forget_private').catch((error) => console.error(error));
	}

	async #listen() {
		if (this.#listening) return;
		this.#listening = true;
		try {
			await listen('hub', (event) => this.#request(event.payload));
		} catch (error) {
			console.error(error);
			this.#listening = false;
		}
	}

	/** A phone's request: { id, token, action ('open'|'submit'), kind, params, answer }. */
	async #request({ id, token, action, kind, params, answer }) {
		this.#inUse?.(); // someone's using Troha (from their phone)
		const handler = this.#handlers.get(kind);
		let reply;
		try {
			if (!handler) reply = { ok: false, message: "Troha can't do that (yet)." };
			else reply = await (action === 'open' ? handler.open(params) : handler.submit(params, answer));
		} catch (error) {
			console.error(error);
			reply = { ok: false, message: 'Something went wrong on Troha. Try again.' };
		}
		if (action === 'open' && reply?.ok && this.menu?.token === token) {
			this.menu = null; // it's on the phone now
			this.#toast.show('Opened on your phone', { duration: 'short' });
		}
		invoke('hub_reply', { id, reply: reply ?? { ok: false } }).catch((error) => console.error(error));
	}
}
