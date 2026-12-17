
/**
 * How long nobody has touched the screen (or pressed a key), as the old Troha measured
 * it: with the steady timer (performance.now), not the clock, so the device's clock
 * being set never makes it look idle for hours.
 *
 * What waits on it: going back to Today, a private goal left open being put away, and
 * the screen going off (each counts in its own controller).
 *
 * A phone at work counts as a touch too (touch({ remote: true })), but not for
 * `screenIdleMs`: how long nobody has touched this screen itself. What's private on it
 * waits on that (a phone checking in elsewhere mustn't keep a private goal open here).
 */

const TICK_MS = 1000;

export class IdleController {
	/** Milliseconds since the last touch (updated every second, and at once on a touch). */
	idleMs = $state(0);
	/** …and since the last touch of this screen itself (a phone's don't count). */
	screenIdleMs = $state(0);

	#last = performance.now();
	#lastScreen = this.#last;
	#activity = new Set();
	#ticks = new Set();

	start(root = document) {
		// Every kind of input counts (some, e.g. automated clicks, come without pointer events).
		for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'wheel', 'input']) root.addEventListener(type, () => this.touch(), { capture: true, passive: true });
		setInterval(() => {
			const now = performance.now();
			this.idleMs = now - this.#last;
			this.screenIdleMs = now - this.#lastScreen;
			for (const listener of [...this.#ticks]) listener();
		}, TICK_MS);
	}

	/** Counts as a touch (e.g. the tap that wakes the screen). `remote`: a phone's (not this screen's). */
	touch({ remote = false } = {}) {
		this.#last = performance.now();
		this.idleMs = 0;
		if (!remote) {
			this.#lastScreen = this.#last;
			this.screenIdleMs = 0;
		}
		for (const listener of [...this.#activity]) listener();
	}

	/** How much of `limitMs` is left, from 1 (just touched) to 0. */
	fractionLeft(limitMs) {
		return Math.max(0, 1 - this.idleMs / limitMs);
	}

	/** Calls `listener()` on every touch. @returns {() => void} Stops it. */
	onActivity(listener) {
		this.#activity.add(listener);
		return () => this.#activity.delete(listener);
	}

	/** Calls `listener()` every second. @returns {() => void} Stops it. */
	onTick(listener) {
		this.#ticks.add(listener);
		return () => this.#ticks.delete(listener);
	}
}
