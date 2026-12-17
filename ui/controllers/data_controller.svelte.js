/**
 * The profile's data, as the board uses it: cleaned (lib/schema.js), and saved soon
 * after every change. All of it is there only while the profile is open (unlocked).
 *
 * Changes are made with change(); saving follows a moment later (several changes in a
 * row save once), one save at a time, in order. A save that fails is retried, with a
 * sticky toast, until it works: nothing is dropped. Before leaving the profile, flush()
 * saves whatever is still waiting.
 *
 * The data is a plain object ($state.raw), not deeply reactive: after years of use it
 * holds thousands of days, and reading those through proxies (every scan, every save)
 * costs tens of times more. A change edits it in place, then replaces the top-level
 * object, so whatever read it reads it again. Nothing else may edit it: only change().
 *
 * Planning (lib/planner.js): planToday() builds today again from what's there (when the
 * profile opens, when the day changes, after every edit), keeping what happened.
 */

import { planDay } from '../lib/planner.js';
import { cleanData } from '../lib/schema.js';
import { starterMeals } from '../lib/starter.js';

const SAVE_DELAY_MS = 300;
const RETRY_MS = [2000, 5000, 10000, 30000];

export class DataController {
	/** The data, cleaned (null while the profile is locked). */
	data = $state.raw(null);

	#vault;
	#toast;
	#dirty = false;
	#timer = null;
	#chain = Promise.resolve(true); // nothing saved yet: nothing failed
	#failures = 0;

	/**
	 * @param {object} options
	 * @param {import('./vault_controller.svelte.js').VaultController} options.vault
	 * @param {import('./toast_controller.svelte.js').ToastController} options.toast
	 */
	constructor({ vault, toast }) {
		this.#vault = vault;
		this.#toast = toast;
	}

	get unlocked() {
		return this.data !== null;
	}

	/**
	 * Reads what the vault has (after it unlocks or locks). Data that's open already stays
	 * as it is: it's the newest (every change is made here, and may not be saved yet), so
	 * a refresh (e.g. after changing the PIN) never brings back an older copy. A new
	 * profile starts with Troha's own meals (lib/starter.js), unless it came with some.
	 */
	load() {
		if (!this.#vault.data) {
			this.data = null;
			return;
		}
		if (this.data) return;
		const raw = this.#vault.data;
		// Never opened here yet (just set up, or filled by --load-profile): Troha's own meals, unless it has some.
		const fresh = !('version' in raw);
		const meals = Array.isArray(raw.meals) && raw.meals.length ? raw.meals : starterMeals();
		this.data = cleanData(fresh ? { ...raw, meals } : raw);
		if (fresh) this.#markDirty();
	}

	/** Changes the data: `change(data)` edits it in place. @returns false if the profile is locked. */
	change(change) {
		if (!this.data) return false;
		change(this.data);
		this.data = { ...this.data }; // read again by whatever read it
		this.#markDirty();
		return true;
	}

	/**
	 * Builds `day` (today) again from the goals and meals as they are, keeping
	 * what happened (ticks, values, meals chosen): lib/planner.js planDay. Called when a
	 * profile opens, when the day changes and after every edit. A day before the newest
	 * one kept is the past: it stays as it was (the device's clock set back, say, mustn't
	 * replan it).
	 */
	planToday(day) {
		if (!this.data) return;
		if (Object.keys(this.data.days).some((other) => other > day)) return;
		const plan = planDay(this.data, day, day, this.data.days[day] ?? null);
		if (JSON.stringify(plan) === JSON.stringify(this.data.days[day])) return; // as it was: nothing to save
		this.change((data) => (data.days[day] = plan));
	}

	/** Saves whatever is waiting, now. @returns once it's saved (or failed: then false). */
	async flush() {
		clearTimeout(this.#timer);
		this.#timer = null;
		if (!this.#dirty) return this.#chain; // the save on its way: how it went
		return this.#save();
	}

	#markDirty() {
		this.#dirty = true;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#save(), SAVE_DELAY_MS);
	}

	/** Saves, after any save already on its way. */
	#save() {
		this.#timer = null;
		const run = this.#chain.then(async () => {
			if (!this.#dirty) return true;
			this.#dirty = false; // changes from now on save next time
			try {
				// Left before it got saved (exit flushes first, so only if that went wrong): kept, not lost.
				if (!this.data) throw new Error('the data was put away before it was saved');
				await this.#vault.save(this.data); // sent as it is (a plain object, turned into JSON as it's sent)
				if (this.#failures) this.#toast.show('Saved', { duration: 'short' });
				this.#failures = 0;
				return true;
			} catch (error) {
				console.error('Saving failed:', error?.reason ?? 'error');
				this.#dirty = true; // still to be saved
				const wait = RETRY_MS[Math.min(this.#failures, RETRY_MS.length - 1)];
				this.#failures += 1;
				this.#toast.show("Couldn't save. Retrying…", { tone: 'danger', sticky: true });
				clearTimeout(this.#timer);
				this.#timer = setTimeout(() => this.#save(), wait);
				return false;
			}
		});
		this.#chain = run.catch(() => false);
		return run;
	}
}
