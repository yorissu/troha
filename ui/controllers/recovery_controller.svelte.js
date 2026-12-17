
/**
 * Opening the data file with the recovery key, with a new PIN: for a forgotten PIN,
 * or on a device that can't open the file by itself (a new device secret is made).
 */

import { pinRules } from '../lib/pin_rules.js';

export class RecoveryController {
	/** 'key', 'choose' or 'repeat'. */
	step = $state('key');
	key = $state('');
	note = $state(null);
	invalidKey = $state(false);
	busy = $state(false);

	#vault;
	#onDone;
	#onCancel;
	#first = '';

	/**
	 * @param {object} options
	 * @param {import('./vault_controller.svelte.js').VaultController} options.vault
	 * @param {() => void} options.onDone
	 * @param {(() => void) | null} options.onCancel  null when there's no going back (the file can't open otherwise)
	 */
	constructor({ vault, onDone, onCancel }) {
		this.#vault = vault;
		this.#onDone = onDone;
		this.#onCancel = onCancel;
	}

	get canCancel() {
		return this.#onCancel !== null;
	}

	/** The key is typed: on to the new PIN (it's checked with the PIN, at the end). */
	submitKey() {
		const letters = this.key.replace(/[^a-z0-9]/gi, '');
		if (letters.length !== 32) {
			this.invalidKey = true;
			this.note = 'A recovery key has 32 letters and digits';
			return;
		}
		this.invalidKey = false;
		this.#go('choose');
	}

	choose(pin) {
		if (!pinRules.allowed(pin)) {
			this.note = 'Too easy to guess. Pick another PIN';
			return 'too-easy';
		}
		this.#first = pin;
		this.#go('repeat');
		return 'ok';
	}

	get firstLength() {
		return this.#first.length || null;
	}

	tooShort() {
		this.note = `Use at least ${pinRules.minLength} digits`;
	}

	/** @returns 'ok', 'mismatch', 'bad-recovery-key' or 'error'. */
	async repeat(pin) {
		if (this.busy) return 'error'; // opening already
		if (pin !== this.#first) {
			this.#go('choose');
			this.note = "PINs didn't match. Start again";
			return 'mismatch';
		}
		this.busy = true;
		this.note = 'Opening…';
		const result = await this.#vault.recover(this.key, pin);
		this.busy = false;
		if (result === 'ok') {
			this.reset();
			this.#onDone();
			return 'ok';
		}
		this.#go('key');
		this.invalidKey = result === 'bad-recovery-key';
		this.note = this.invalidKey ? "That recovery key doesn't open this data file" : "Couldn't open it. Try again";
		return result;
	}

	back() {
		if (this.step === 'key') this.cancel();
		else this.#go(this.step === 'repeat' ? 'choose' : 'key');
	}

	cancel() {
		this.reset();
		this.#onCancel?.();
	}

	reset() {
		this.key = '';
		this.invalidKey = false;
		this.#first = '';
		this.#go('key');
	}

	#go(step) {
		this.step = step;
		this.note = null;
	}
}
