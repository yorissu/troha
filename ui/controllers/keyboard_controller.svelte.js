
/**
 * The on-screen keyboard (US QWERTY, with 123 and symbols layers): Troha's own, and
 * the only one: every text field asks the system never to show its keyboard
 * (inputmode="none", see controls/text_input.svelte). It comes up whenever a text
 * field of Troha's is focused, however (a touch, a click, Tab), and types into it;
 * a physical keyboard types too. components/composites/keyboard.svelte draws it.
 *
 * It comes up over everything, across the whole width, and nothing makes room for it
 * (the layout never jumps). A pop-up holding the field slides up just enough to keep
 * the field clear of it (--keyboard-lift); a page gets room below its content as tall
 * as the keyboard (--keyboard-room) and scrolls the field into view above it.
 *
 * A field of several lines (a textarea) gets a Return key, before Done.
 *
 * Shift: one tap capitalises the next letter; a quick double tap is caps lock.
 * Holding backspace keeps deleting. Fields marked data-keyboard="plain" (codes) don't
 * start with a capital. It goes when the field loses focus, is disabled, or is
 * removed from the page (e.g. its pop-up closed).
 *
 * With the hub running (controllers/hub_controller), it has a Phone key: the keys make
 * way for a QR code, and the field can be typed on the phone instead (its own keyboard;
 * the text replaces the field's when it's sent). Not for codes (a recovery key never
 * leaves the device).
 */

// Special keys are written in {braces}.
const LAYOUTS = {
	letters: [
		['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
		['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
		['{shift}', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '{back}'],
		['{numbers}', '{space}', '{done}'],
	],
	numbers: [
		['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
		['-', '/', ':', ';', '(', ')', '&', '@', '"'],
		['{symbols}', '.', ',', '?', '!', "'", '+', '{back}'],
		['{letters}', '{space}', '{done}'],
	],
	symbols: [
		['[', ']', '{', '}', '#', '%', '^', '*', '+', '='],
		['_', '\\', '|', '~', '<', '>', '$', '€', '£'],
		['{numbers}', '.', ',', '?', '!', "'", '`', '{back}'],
		['{letters}', '{space}', '{done}'],
	],
};
const TEXT_FIELDS = 'input:not([type]), input[type="text"], input[type="search"], textarea';
const REPEAT_DELAY_MS = 450; // hold backspace this long...
const REPEAT_EVERY_MS = 70;  // ...then it repeats this often
const DOUBLE_TAP_MS = 350;   // two shift taps within this time: caps lock
const BLUR_GRACE_MS = 120;   // focus moving between fields doesn't close it in between
const WATCH_MS = 400;        // while open: is the field still there?
const LIFT_GAP_PX = 24;      // a lifted pop-up's field ends this far above the keyboard

export class KeyboardController {
	open = $state(false);
	layout = $state('letters');
	/** The field being typed on a phone: its link { token, url } (the keys make way for its QR code), or null. */
	phone = $state(null);
	/** The Phone key is there (the hub is running, and the field isn't a code). */
	phoneReady = $state(false);
	/** The field takes several lines (a textarea): a Return key, before Done. */
	multiline = $state(false);
	shift = $state(false);
	capsLock = $state(false);

	#target = null;
	#hub = null;
	#field = 0; // which field it's typing into (counts up with every field shown), so a phone's text lands in that one only
	#lastShiftTap = 0;
	#holdTimer;
	#repeatTimer;
	#watchTimer;

	get rows() {
		const rows = LAYOUTS[this.layout];
		let last = rows.at(-1);
		if (this.multiline) last = [...last.slice(0, -1), '{return}', last.at(-1)];
		if (this.phoneReady) last = [last[0], '{phone}', ...last.slice(1)];
		return [...rows.slice(0, -1), last];
	}

	/** Typing on a phone (the hub's 'text' forms). Called once, by the app. */
	useHub(hub) {
		this.#hub = hub;
		hub.handle('text', {
			open: ({ field }) => {
				if (field !== this.#field || !this.#usable()) return { ok: false, message: 'That field isn\'t open on Troha any more.' };
				const target = this.#target;
				return { ok: true, form: { type: 'text', title: labelOf(target), value: target.value, maxLength: target.maxLength > 0 ? target.maxLength : null } };
			},
			submit: ({ field }, answer) => {
				if (field !== this.#field || !this.#usable()) return { ok: false, message: 'That field isn\'t open on Troha any more.' };
				const target = this.#target;
				const text = String(answer?.value ?? '').replace(/\r\n?/g, '\n').replace(target.tagName === 'TEXTAREA' ? /(?!)/ : /\n+/g, ' ');
				target.value = target.maxLength > 0 ? text.slice(0, target.maxLength) : text;
				target.setSelectionRange(target.value.length, target.value.length);
				target.dispatchEvent(new Event('input', { bubbles: true }));
				this.phone = null;
				return { ok: true, message: 'Sent to Troha.' };
			},
		});
	}

	/** Starts watching for text fields being focused (once, for the whole page). */
	start(root = document) {
		root.addEventListener('focusin', (event) => {
			const field = event.target;
			if (field instanceof HTMLElement && field.matches(TEXT_FIELDS)) this.#show(field);
		});
		root.addEventListener('focusout', () => {
			setTimeout(() => {
				if (this.#target && document.activeElement !== this.#target) this.hide();
			}, BLUR_GRACE_MS);
		});
		// A tap on a field that's already focused (after Done, say) brings it back.
		root.addEventListener('pointerup', (event) => {
			const field = event.target;
			if (!this.open && field instanceof HTMLElement && field.matches(TEXT_FIELDS) && field === document.activeElement) this.#show(field);
		});
	}

	hide() {
		this.#dropPhone();
		this.release();
		clearInterval(this.#watchTimer);
		this.open = false;
		this.#target = null;
		setLift(0);
		setRoom(0);
	}

	/** A key pressed (its name, e.g. 'q' or '{shift}'). */
	press(key) {
		if (!this.#usable()) {
			this.hide();
			return;
		}
		if (key === '{back}') {
			this.#holdBackspace();
			return;
		}
		switch (key) {
			case '{shift}': this.#tapShift(); break;
			case '{numbers}': this.layout = 'numbers'; break;
			case '{symbols}': this.layout = 'symbols'; break;
			case '{letters}': this.layout = 'letters'; this.#autoShift(); break;
			case '{space}': this.#type(' '); break;
			case '{return}': this.#type('\n'); break;
			case '{phone}': this.#usePhone(); return;
			case '{done}': this.#done(); return;
			default: this.#type(this.shift ? key.toLocaleUpperCase() : key);
		}
		if (this.#target && document.activeElement !== this.#target) this.#target.focus({ preventScroll: true });
	}

	/** A key let go: a held backspace stops. */
	release() {
		clearTimeout(this.#holdTimer);
		clearInterval(this.#repeatTimer);
	}

	#usable() {
		const target = this.#target;
		return Boolean(target?.isConnected && !target.disabled && !target.readOnly);
	}

	#show(field) {
		if (field !== this.#target) this.#dropPhone();
		this.#target = field;
		this.#field += 1;
		this.phoneReady = Boolean(this.#hub?.running) && field.dataset.variant !== 'code';
		this.multiline = field.tagName === 'TEXTAREA';
		this.layout = 'letters';
		this.capsLock = false;
		this.#autoShift();
		this.open = true;
		clearInterval(this.#watchTimer);
		this.#watchTimer = setInterval(() => {
			if (!this.#usable()) this.hide();
		}, WATCH_MS);
		// Once the keyboard is up: in a pop-up, slide it up just enough; on a page, scroll the field into view.
		requestAnimationFrame(() => requestAnimationFrame(() => this.#keepInView(field)));
	}

	#keepInView(field) {
		if (this.#target !== field) return;
		const keyboard = document.querySelector('.keyboard');
		if (!keyboard) return;
		// A card that slides up whole (e.g. "Forgot PIN?": its buttons under the field must show too).
		const card = field.closest('[data-lifts]');
		if (!field.closest('.layer') && !card) {
			setLift(0);
			setRoom(keyboard.getBoundingClientRect().height);
			requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
			return;
		}
		setRoom(0);
		const lifted = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--keyboard-lift')) || 0;
		const bottom = (card ?? field).getBoundingClientRect().bottom + lifted; // where it is when not lifted
		let lift = Math.max(0, bottom - keyboard.getBoundingClientRect().top + LIFT_GAP_PX);
		if (card) lift = Math.min(lift, Math.max(0, card.getBoundingClientRect().top + lifted - LIFT_GAP_PX)); // never off the top
		setLift(lift);
	}

	/** The Phone key: the QR code for typing this field on a phone; again (its Keyboard key): back to the keys. */
	async #usePhone() {
		if (this.phone) {
			this.#dropPhone();
			return;
		}
		const field = this.#field;
		const link = await this.#hub?.link('text', { field });
		if (link && field === this.#field && this.open) this.phone = link;
		else if (link) this.#hub.forget(link.token);
	}

	#dropPhone() {
		if (this.phone) this.#hub?.forget(this.phone.token);
		this.phone = null;
	}

	/** Done: the keyboard goes away, and the field lets go of the focus. It doesn't save
	 * anything (a half-filled form stays open; its Save button saves). */
	#done() {
		this.#target.blur();
		this.hide();
	}

	#type(text) {
		const target = this.#target;
		const { selectionStart: start, selectionEnd: end } = target;
		const room = target.maxLength > 0 ? target.maxLength - (target.value.length - (end - start)) : Infinity;
		if (room <= 0) return;
		target.setRangeText(text.slice(0, room), start, end, 'end');
		this.#changed();
	}

	#backspace() {
		if (!this.#usable()) {
			this.release();
			return;
		}
		const target = this.#target;
		const { selectionStart: start, selectionEnd: end } = target;
		if (start !== end) target.setRangeText('', start, end, 'end');
		else if (start > 0) target.setRangeText('', start - 1, start, 'end');
		else return;
		this.#changed();
	}

	/** Tells the page the text changed (as real typing does), then updates Shift. */
	#changed() {
		this.#target.dispatchEvent(new Event('input', { bubbles: true }));
		this.#autoShift();
	}

	/** One tap: a capital for the next letter. Double tap: caps lock. Tap again: off. */
	#tapShift() {
		const now = performance.now();
		if (this.capsLock) {
			this.capsLock = false;
			this.shift = false;
			this.#lastShiftTap = 0;
		} else if (now - this.#lastShiftTap < DOUBLE_TAP_MS) {
			this.capsLock = true;
			this.shift = true;
			this.#lastShiftTap = 0; // a third quick tap isn't another double tap
		} else {
			this.shift = !this.shift;
			this.#lastShiftTap = now;
		}
	}

	/** A capital at the start of a field, lowercase after that (unless caps lock is on). */
	#autoShift() {
		const plain = this.#target?.dataset.keyboard === 'plain';
		this.shift = this.capsLock || (!plain && this.#target?.selectionStart === 0 && this.layout === 'letters');
	}

	#holdBackspace() {
		this.release();
		this.#backspace();
		this.#holdTimer = setTimeout(() => {
			this.#repeatTimer = setInterval(() => this.#backspace(), REPEAT_EVERY_MS);
		}, REPEAT_DELAY_MS);
	}
}

/** What a field is called, for the phone: its aria-label, its label, or its placeholder. */
function labelOf(field) {
	const label = field.getAttribute('aria-label') || (field.id && document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.textContent) || field.placeholder;
	return label?.trim() || 'Text';
}

/** How far pop-ups are slid up, out of the keyboard's way (px; style/theme.css uses it). */
function setLift(px) {
	document.documentElement.style.setProperty('--keyboard-lift', `${Math.round(px)}px`);
}

/** How much room a page keeps below its content for the keyboard (px; style/theme.css uses it). */
function setRoom(px) {
	document.documentElement.style.setProperty('--keyboard-room', `${Math.round(px)}px`);
}
