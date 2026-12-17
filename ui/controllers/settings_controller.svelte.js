
/**
 * Settings: the theme, the screen (brightness, going off, night and sleep times), the
 * PIN and the recovery key. All of it is the profile's own, sealed with the rest of its
 * data (so the profile picker, before any PIN, looks as it does by default).
 */

import { PIN_REMARKS } from '../lib/pin_words.js';
import { pinRules } from '../lib/pin_rules.js';
import { fitInside } from '../lib/time_ranges.js';

export class SettingsController {
	/**
	 * Asking for PINs: { step: 'current' | 'new' | 'repeat', note, for: 'change' | 'recovery' },
	 * or null. Changing the PIN asks for the current one, then a new one twice; a new
	 * recovery key, the current one only.
	 */
	pin = $state(null);
	/** A new recovery key, while it's shown (once). */
	recoveryKey = $state(null);
	busy = $state(false);

	#data;
	#vault;
	#theme;
	#hub;
	#toast;
	#screen;
	#current = '';
	#first = '';

	constructor({ data, vault, theme, toast, screen, hub = null }) {
		this.#hub = hub;
		this.#data = data;
		this.#vault = vault;
		this.#theme = theme;
		this.#toast = toast;
		this.#screen = screen;
	}

	get theme() {
		return this.#data.data?.settings.theme ?? 'auto';
	}

	get brightness() {
		return this.#data.data?.settings.brightness ?? 'auto';
	}

	get screen() {
		return this.#data.data?.settings.screen ?? 'auto';
	}

	/** The night and sleep times: { nightTime: {from, until}, sleepTime: {from, until} }. */
	get times() {
		const settings = this.#data.data?.settings;
		return {
			nightTime: settings?.nightTime ?? { from: '20:00', until: '07:00' },
			sleepTime: settings?.sleepTime ?? { from: '22:00', until: '07:00' },
		};
	}

	setBrightness(choice) {
		this.#data.change((data) => (data.settings.brightness = choice));
		this.#screen.brightnessChanged();
	}

	setScreen(choice) {
		this.#data.change((data) => (data.settings.screen = choice));
	}

	/**
	 * The night or the sleep time ({ from, until }). The sleep time always lies inside
	 * the night: a new night pulls it in (the sleep time's own picker can't leave it).
	 */
	setRange(range, value) {
		if (value.from === value.until) return; // the picker doesn't allow it; nor does this
		const changed = this.#data.change((data) => {
			data.settings[range] = { ...value };
			data.settings.sleepTime = fitInside(data.settings.nightTime, data.settings.sleepTime);
		});
		if (changed) this.#theme.setNight(this.#data.data.settings.nightTime); // Auto turns dark by it
	}

	/** How long until the screen goes off (1 to 0) while it would, else null (the Screen button's ring). */
	get screenLeft() {
		return this.#screen?.timeLeft ?? null;
	}

	/** Phone forms: 'on' (Troha's QR codes open forms on a phone on this network) or 'off'. */
	get phone() {
		return this.#data.data?.settings.phone ?? 'on';
	}

	/** Where phones reach Troha (e.g. "http://192.168.1.20:8765"), why they can't, or null: off. */
	get phoneStatus() {
		const status = this.#hub?.status;
		if (this.phone === 'off' || !status) return null;
		return status.running ? { address: status.address, problem: null } : { address: null, problem: status.problem ?? 'Starting…' };
	}

	setPhone(choice) {
		this.#data.change((data) => (data.settings.phone = choice));
		this.#hub?.setOn(choice === 'on');
	}

	setTheme(choice) {
		this.#data.change((data) => (data.settings.theme = choice));
		this.#theme.set(choice);
	}

	// ---------- The PIN ----------

	startPinChange() {
		this.#current = '';
		this.#first = '';
		this.pin = { step: 'current', note: null, for: 'change' };
	}

	get pinLength() {
		return this.pin?.step === 'current' ? this.#vault.pinLength : this.pin?.step === 'repeat' ? this.#first.length : null;
	}

	/**
	 * A PIN typed on the step the change is at: the current one (checked at once), the new
	 * one, then the new one again. @returns 'ok', or why not ('wrong', 'too-easy', 'mismatch'…).
	 */
	async enterPin(entry) {
		const pin = this.pin;
		if (!pin || this.busy) return 'busy';
		if (pin.for === 'recovery') return this.#makeRecoveryKey(pin, entry);
		if (pin.step === 'current') {
			// Checked at once (and counted, as any try): a wrong one is said before a new one is chosen.
			this.busy = true;
			const result = await this.#vault.checkPin(entry);
			this.busy = false;
			if (this.pin !== pin) return 'busy'; // cancelled, or locked, meanwhile
			if (result !== 'ok') {
				this.pin = { ...pin, note: problemNote(result, "Couldn't check it. Try again") };
				return result;
			}
			this.#current = entry;
			this.pin = { step: 'new', note: null, for: 'change' };
			return 'ok';
		}
		if (pin.step === 'new') {
			if (!pinRules.allowed(entry)) {
				this.pin = { ...pin, note: 'Too easy to guess. Pick another PIN' };
				return 'too-easy';
			}
			this.#first = entry;
			this.pin = { step: 'repeat', note: null, for: 'change' };
			return 'ok';
		}
		if (entry !== this.#first) {
			this.pin = { step: 'new', note: "PINs didn't match. Start again", for: 'change' };
			return 'mismatch';
		}
		this.busy = true;
		const result = await this.#vault.changePin(this.#current, entry);
		this.busy = false;
		if (result === 'ok') {
			this.cancelPinChange(); // (the PINs typed are forgotten too)
			this.#toast.show('PIN changed');
			return 'ok';
		}
		if (this.pin !== pin) return 'busy'; // cancelled, or locked, meanwhile: not asked again
		this.pin = { step: 'current', note: problemNote(result, "Couldn't change it. Try again"), for: 'change' };
		return result;
	}

	/** Back a step: from repeating the new PIN to choosing it again. */
	backPin() {
		if (this.pin?.step !== 'repeat') return;
		this.#first = '';
		this.pin = { step: 'new', note: null, for: 'change' };
	}

	pinTooShort() {
		if (this.pin) this.pin = { ...this.pin, note: `Use at least ${pinRules.minLength} digits` };
	}

	cancelPinChange() {
		this.pin = null;
		this.#current = '';
		this.#first = '';
	}

	// ---------- The recovery key ----------

	/** A new recovery key: asks for the PIN first (whoever has the key can open everything). */
	makeRecoveryKey() {
		this.pin = { step: 'current', note: null, for: 'recovery' };
	}

	async #makeRecoveryKey(pin, entry) {
		this.busy = true;
		const result = await this.#vault.newRecoveryKey(entry);
		this.busy = false;
		if (result.key && this.#vault.state !== 'unlocked') return 'busy'; // locked meanwhile: never on show then
		if (result.key) {
			// Shown even if the pad was cancelled meanwhile: the old key no longer works.
			this.pin = null;
			this.recoveryKey = result.key;
			return 'ok';
		}
		if (this.pin !== pin) return 'busy'; // cancelled, or locked, meanwhile: not asked again
		this.pin = { step: 'current', note: problemNote(result.problem, "Couldn't make a new recovery key. Try again"), for: 'recovery' };
		return result.problem;
	}

	closeRecoveryKey() {
		this.recoveryKey = null;
	}

	/** Locked: nothing PIN-only stays on screen (a recovery key, a PIN half changed). */
	reset() {
		this.recoveryKey = null;
		this.cancelPinChange();
	}
}

function problemNote(problem, otherwise) {
	if (problem === 'wrong') return 'The current PIN was wrong';
	if (problem === 'wait') return 'Too many tries: wait a little';
	return problem === 'nice-try' ? PIN_REMARKS['nice-try'] : otherwise;
}
