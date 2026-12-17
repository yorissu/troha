
/**
 * The time, for everything that shows it or depends on the day. Ticks once a minute,
 * on the minute (nothing shows seconds; a tick every second woke the whole board 60
 * times as often for nothing). `today` changes at midnight, and also when the device's
 * clock is changed or it wakes from sleep (the time is read afresh on every tick,
 * never counted on: a timer that slept fires late, and catches up then).
 */

import { toKey } from '../lib/dates.js';

const MINUTE_MS = 60 * 1000;
const AFTER_MS = 50; // just past the minute, so the new one shows

export class ClockController {
	/** Now (updated each minute). */
	now = $state(new Date());
	/** Today's day key, "YYYY-MM-DD" (local time). */
	today = $state(toKey(new Date()));

	#dayListeners = new Set();
	#timer = null;

	start() {
		if (this.#timer !== null) return;
		this.#tick();
	}

	stop() {
		clearTimeout(this.#timer);
		this.#timer = null;
	}

	/** Calls `listener(today)` whenever the day changes. @returns {() => void} Stops it. */
	onDayChange(listener) {
		this.#dayListeners.add(listener);
		return () => this.#dayListeners.delete(listener);
	}

	#tick() {
		const now = new Date();
		this.now = now;
		this.#timer = setTimeout(() => this.#tick(), MINUTE_MS - (now.getTime() % MINUTE_MS) + AFTER_MS);
		const day = toKey(now);
		if (day === this.today) return;
		this.today = day; // forward at midnight, or either way when the clock is set
		for (const listener of this.#dayListeners) listener(day);
	}
}
