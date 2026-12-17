
/**
 * Setting Troha up on a device (no data file yet): welcome, choose a PIN, repeat it,
 * then write down the recovery key.
 */

import { pinRules } from '../lib/pin_rules.js';

export class SetupController {
	/** 'welcome', 'choose', 'repeat' or 'recovery'. */
	step = $state('welcome');
	/** What the note under the title says (null: the step's usual words). */
	note = $state(null);
	busy = $state(false);
	/** The recovery key, while it's shown. */
	recoveryKey = $state(null);

	#vault;
	#onDone;
	#first = '';

	/** @param {{vault: import('./vault_controller.svelte.js').VaultController, onDone: () => void}} options */
	constructor({ vault, onDone }) {
		this.#vault = vault;
		this.#onDone = onDone;
	}

	begin() {
		this.#go('choose');
	}

	/** The first PIN. @returns 'ok' or 'too-easy'. */
	choose(pin) {
		if (!pinRules.allowed(pin)) {
			this.note = 'Too easy to guess. Pick another PIN';
			return 'too-easy';
		}
		this.#first = pin;
		this.#go('repeat');
		return 'ok';
	}

	/** The PIN again. @returns 'ok', 'mismatch' or 'error'. */
	async repeat(pin) {
		if (this.busy) return 'error'; // setting up already
		if (pin !== this.#first) {
			this.#go('choose');
			this.note = "PINs didn't match. Start again";
			return 'mismatch';
		}
		this.busy = true;
		this.note = 'Setting up…';
		const recoveryKey = await this.#vault.create(pin);
		this.busy = false;
		if (!recoveryKey) {
			this.#go('choose');
			this.note = "Couldn't set up the data file. Try again";
			return 'error';
		}
		this.recoveryKey = recoveryKey;
		this.#go('recovery');
		return 'ok';
	}

	/** How long the first PIN was (repeating it is checked as soon as it's that long). */
	get firstLength() {
		return this.#first.length || null;
	}

	tooShort() {
		this.note = `Use at least ${pinRules.minLength} digits`;
	}

	back() {
		this.#go(this.step === 'repeat' ? 'choose' : 'welcome');
	}

	/** The recovery key is written down: on to the board (it's forgotten here). */
	finish() {
		this.recoveryKey = null;
		this.#onDone();
	}

	#go(step) {
		this.step = step;
		this.note = null;
		if (step === 'choose' || step === 'welcome') this.#first = '';
	}
}
