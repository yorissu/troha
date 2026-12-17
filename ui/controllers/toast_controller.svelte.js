

/**
 * Toasts (as the old Troha's): short messages at the bottom ("Saved", "Couldn't save.
 * Retrying…"), which go by themselves. One at a time: a new one takes the place of the
 * one showing at once (one already on its way out finishes leaving). A toast can carry an
 * action, e.g. Undo. components/composites/toast.svelte draws them; each one's outline
 * counts down to when it goes (a sticky one has none).
 *
 * Kinds, all the same shape: a message; with an action (stays long enough to tap it);
 * sticky (until hide(), or another takes its place); and tone 'danger' (something went wrong).
 */

const DURATIONS = { short: 1600, normal: 2400, long: 3600 };
const ACTION_MS = 6000;  // a toast with an action (Undo) stays this long
const LEAVE_MS = 700;    // its way out (--duration-toast-out in style/theme.css)
const TODO_QUIET_MS = 60 * 1000;

let lastId = 0;

export class ToastController {
	/**
	 * What's on screen: the toast, and any still leaving.
	 * @type {{id: number, message: string, tone: string, action: {label: string}|null, durationMs: number|null, leaving: boolean}[]}
	 */
	items = $state([]);

	#actions = new Map(); // item id -> its action (only while it's offered)
	#timers = new Map();  // item id -> its timer (going, or leaving)
	#todos = new Map();   // feature -> when it was last said

	/** The toast showing (not one leaving), or null. */
	get current() {
		return this.items.find((item) => !item.leaving) ?? null;
	}

	/**
	 * Shows `message`, replacing the toast showing.
	 * @param {string} message
	 * @param {{duration?: 'short'|'normal'|'long', sticky?: boolean, tone?: 'panel'|'danger',
	 *          action?: {label: string, onTap: () => void}}} [options]
	 *   sticky: stays until hide() or another toast (e.g. while retrying); an action keeps it up long enough to be tapped.
	 */
	show(message, { duration = 'normal', sticky = false, tone = 'panel', action = null } = {}) {
		const current = this.current;
		if (current) this.#remove(current.id); // replaced at once: the new one pops in where it was
		const id = ++lastId;
		const durationMs = sticky ? null : action ? ACTION_MS : DURATIONS[duration] ?? DURATIONS.normal;
		if (action) this.#actions.set(id, action.onTap);
		this.items.push({ id, message, tone, action: action ? { label: action.label } : null, durationMs, leaving: false });
		if (durationMs !== null) this.#later(id, durationMs, () => this.#leave(id));
	}

	/** Its action was tapped: it goes, and the action runs. */
	tapAction(id) {
		const action = this.#actions.get(id);
		this.#leave(id);
		action?.();
	}

	/**
	 * Says that something isn't written yet (it needs the real device, say): "TODO: not
	 * implemented yet". The same thing again within a minute says nothing more, unless
	 * someone asked for it just now (`asked`: always said).
	 * @param {string} feature  what, e.g. "turning the screen off"
	 * @param {{asked?: boolean}} [options]
	 */
	todo(feature, { asked = false } = {}) {
		const now = Date.now();
		if (!asked && this.#todos.get(feature) > now - TODO_QUIET_MS) return;
		this.#todos.set(feature, now);
		this.show(`TODO: not implemented yet (${feature})`, { duration: 'long' });
	}

	/** Takes back every action on offer (e.g. Undo, once locked): their toasts go. */
	dropActions() {
		for (const id of [...this.#actions.keys()]) this.#leave(id);
	}

	/** Sends the toast away (the end-to-end test clears an Undo with it). */
	hide() {
		const current = this.current;
		if (current) this.#leave(current.id);
	}

	/** Hops away, then is gone. Its action is no longer on offer. */
	#leave(id) {
		const item = this.items.find((entry) => entry.id === id);
		this.#actions.delete(id);
		if (!item || item.leaving) return;
		item.leaving = true;
		this.#later(id, LEAVE_MS, () => this.#remove(id));
	}

	#remove(id) {
		clearTimeout(this.#timers.get(id));
		this.#timers.delete(id);
		this.#actions.delete(id);
		const index = this.items.findIndex((item) => item.id === id);
		if (index !== -1) this.items.splice(index, 1);
	}

	#later(id, ms, then) {
		clearTimeout(this.#timers.get(id));
		this.#timers.set(id, setTimeout(then, ms));
	}
}
