/**
 * Private goals, guarded: anything done to one (ticking it, opening it, changing or
 * deleting it: those two only from its editor, opened here) asks for the profile's PIN
 * first. Once it's typed, private goals are free until Troha is left untouched for
 * FREE_MS (or it locks).
 *
 * A phone asks the same way (controllers/app_controller's #phoneForms): the PIN typed on
 * it, sealed like everything else, earns it a pass: a random word that lives only in that
 * page's memory, good until it goes unused for FREE_MS. The wall's own freedom isn't the
 * phone's, nor the other way round.
 *
 * Every try counts towards the PIN's waits after too many (core/src/vault.rs check_pin),
 * wherever it was typed.
 */

import { PIN_REMARKS, waitWords } from '../lib/pin_words.js';

/** Private goals stay free this long untouched, after the PIN. */
export const FREE_MS = 2 * 60 * 1000;

export class PrivacyController {
	/** The PIN was typed on Troha lately: private goals open without it. */
	free = $state(false);
	/** What's waiting for the PIN: { title (shown: a cover name), run }, or null. */
	asking = $state(null);
	checking = $state(false);
	note = $state(null);

	#vault;
	/** Phones' passes: pass -> when last used (ms). */
	#passes = new Map();
	#now;

	/** @param {{ vault: import('./vault_controller.svelte.js').VaultController, now?: () => number }} options */
	constructor({ vault, now = () => Date.now() }) {
		this.#vault = vault;
		this.#now = now;
	}

	get pinLength() {
		return this.#vault.pinLength;
	}

	get busy() {
		return this.checking || this.#vault.waitSeconds > 0;
	}

	/** Words over the pad: only when something's wrong. */
	get text() {
		const wait = this.#vault.waitSeconds;
		if (wait > 0) return waitWords(wait);
		return this.note ?? '';
	}

	/** Runs `run` now if it isn't private, or private goals are free; else once the PIN is typed. */
	guard(isPrivate, title, run) {
		if (!isPrivate || this.free) return run();
		this.note = null;
		this.asking = { title, run };
	}

	/** The PIN typed for what's asking. @returns 'ok', 'wrong', 'wait', 'nice-try' or 'error' (the pad shakes or wobbles). */
	async enter(pin) {
		if (this.checking || !this.asking) return 'error';
		this.checking = true;
		this.note = 'Checking…';
		const result = await this.#vault.checkPin(pin);
		this.checking = false;
		this.note = PIN_REMARKS[result] ?? null;
		if (result !== 'ok' || !this.asking) return result;
		this.note = null;
		this.free = true;
		const { run } = this.asking;
		this.asking = null;
		run();
		return 'ok';
	}

	cancel() {
		this.asking = null;
		this.note = null;
	}

	/**
	 * A phone's PIN. @returns { pass } (to send with what it asks next), or
	 * { problem: 'wrong'|'wait'|'nice-try'|'error', message }.
	 */
	async passFor(pin) {
		const result = typeof pin === 'string' ? await this.#vault.checkPin(pin) : 'wrong';
		if (result !== 'ok') {
			const wait = this.#vault.waitSeconds;
			const message = wait > 0 ? waitWords(wait) : PIN_REMARKS[result] ?? PIN_REMARKS.error;
			return { problem: result, message };
		}
		const bytes = crypto.getRandomValues(new Uint8Array(24));
		const pass = btoa(String.fromCharCode(...bytes));
		this.#passes.set(pass, this.#now());
		return { pass };
	}

	/** Whether a phone's pass is good (and it's used now: good for FREE_MS more). */
	passes(pass) {
		if (typeof pass !== 'string' || !this.#passes.has(pass)) return false;
		if (this.#now() - this.#passes.get(pass) >= FREE_MS) {
			this.#passes.delete(pass);
			return false;
		}
		this.#passes.set(pass, this.#now());
		return true;
	}

	/** Troha untouched for `idleMs`: free no more once it's FREE_MS (and old passes go). */
	idle(idleMs) {
		if (idleMs >= FREE_MS) this.free = false;
		for (const [pass, used] of this.#passes) if (this.#now() - used >= FREE_MS) this.#passes.delete(pass);
	}

	/** Locked, or another profile: nothing is free, no pass works, nothing waits. */
	reset() {
		this.free = false;
		this.asking = null;
		this.note = null;
		this.#passes.clear();
	}
}
