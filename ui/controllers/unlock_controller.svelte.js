
/**
 * Opening a profile with its PIN (the PIN view, after it's picked on the profile
 * picker): the remarks after a try, and the wait after too many.
 */

import { PIN_REMARKS, waitWords } from '../lib/pin_words.js';

export class UnlockController {
	/** Words under the title after a try (null: the usual ones). */
	note = $state(null);
	checking = $state(false);

	#vault;

	/** @param {{vault: import('./vault_controller.svelte.js').VaultController}} options */
	constructor({ vault }) {
		this.#vault = vault;
	}

	get busy() {
		return this.checking || this.#vault.waitSeconds > 0;
	}

	/** What the note says now: only when something's wrong (else nothing). */
	get text() {
		const wait = this.#vault.waitSeconds;
		if (wait > 0) return waitWords(wait);
		return this.note ?? '';
	}

	get pinLength() {
		return this.#vault.pinLength;
	}

	/** @returns 'ok', 'wrong', 'wait', 'nice-try' or 'error' (the view shakes or wobbles the dots). */
	async unlock(pin) {
		if (this.checking) return 'error';
		this.checking = true;
		this.note = 'Checking…';
		const result = await this.#vault.unlock(pin);
		this.checking = false;
		this.note = PIN_REMARKS[result] ?? null;
		if (result === 'ok') this.note = null;
		return result;
	}

	/** A fresh start (another profile, or back to the picker). */
	cancel() {
		this.note = null;
	}
}
