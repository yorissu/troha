
/**
 * Looking after the screen (as the old Troha did):
 *   brightness  'bright', 'dim', or 'auto' (dim during the night time)
 *   screen      'never' (always on), 'idle' (off after a while without a touch), or
 *               'auto' (off when idle during the sleep time)
 * Dimming and going black are done by the app itself (a shade over everything), which
 * works on any screen; it also asks the core to set the real backlight and turn the
 * screen off, which is only written for some hardware so far (else: a TODO toast).
 * While black, the first tap only wakes it.
 */

import { invoke } from '@tauri-apps/api/core';
import { isInTimeRange } from '../lib/dates.js';

const OFF_AFTER_MS = 2 * 60 * 1000;
const DIM_LEVEL = 0.4; // the backlight while dim (0–1)

export class ScreenController {
	/** The shade: null, 'dim' or 'blank'. */
	shade = $state(null);
	/** How much is left until the screen goes off (1 to 0) while it would, else null (the Screen button's ring). */
	timeLeft = $state(null);

	#data;
	#clock;
	#toast;
	#idle;
	#backlight = undefined; // what the backlight was last set to (undefined: nothing yet; null: unknown, set it again)
	#poweredOff = false;

	constructor({ data, clock, toast, idle }) {
		this.#data = data;
		this.#clock = clock;
		this.#toast = toast;
		this.#idle = idle;
	}

	start() {
		this.#idle.onActivity(() => this.#update());
		this.#idle.onTick(() => this.#update());
	}

	/** The black shade was tapped: wake up (that tap does nothing else). */
	wake() {
		this.#idle.touch();
	}

	/** The brightness setting was changed by hand: say so at once if the backlight can't follow. */
	brightnessChanged() {
		this.#backlight = null;
		this.#update(true);
	}

	#update(asked = false) {
		const settings = this.#data.data?.settings;
		if (!settings) {
			this.shade = null;
			this.timeLeft = null;
			return;
		}
		const now = this.#clock.now;
		const night = isInTimeRange(now, settings.nightTime.from, settings.nightTime.until);
		const sleep = isInTimeRange(now, settings.sleepTime.from, settings.sleepTime.until);
		const goesOff = settings.screen === 'idle' || (settings.screen === 'auto' && sleep);
		const dim = settings.brightness === 'dim' || (settings.brightness === 'auto' && night);
		const blank = goesOff && this.#idle.idleMs >= OFF_AFTER_MS;
		this.timeLeft = goesOff && !blank ? this.#idle.fractionLeft(OFF_AFTER_MS) : null;

		this.shade = blank ? 'blank' : dim ? 'dim' : null;
		this.#setBacklight(dim ? DIM_LEVEL : 1, asked);
		this.#setPower(!blank);
	}

	async #setBacklight(level, asked) {
		if (this.#backlight === level) return;
		const starting = this.#backlight === undefined;
		this.#backlight = level;
		// Full brightness is how it starts: nothing to ask for then (but after a dim
		// night it must be asked for, or the screen would stay dim all day).
		if (starting && level === 1 && !asked) return;
		try {
			await invoke('screen_brightness', { level });
		} catch (error) {
			if (error?.reason === 'not-implemented') this.#toast.todo(error.feature, { asked });
			else if (this.#backlight === level) this.#backlight = null; // try again next time
		}
	}

	async #setPower(on) {
		if (this.#poweredOff === !on) return;
		this.#poweredOff = !on;
		try {
			await invoke('screen_power', { on });
		} catch (error) {
			// Said when it wakes up again (a toast on a black screen helps nobody).
			if (error?.reason === 'not-implemented' && on) this.#toast.todo(error.feature);
		}
	}
}
