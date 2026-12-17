/**
 * The board's frame: which page is on screen, and leaving the profile (the header's
 * exit button asks first; then it saves, locks and goes back to the profile picker;
 * nothing locks by itself). While nobody touches it, as in the old Troha: after two minutes any pop-up
 * closes and Today comes back; meanwhile the Today button's ring fills toward it.
 */

import { anyLayerOpen, closeAll } from '../lib/layers.js';

const HOME = 'today';
const HOME_AFTER_MS = 2 * 60 * 1000;

const PAGES = [
	{ value: 'today', icon: 'today', label: 'Today', add: null },
	{ value: 'goals', icon: 'manage', label: 'Goals', add: 'Add a goal' },
	{ value: 'meals', icon: 'meal', label: 'Meals', add: 'Add a meal' },
	{ value: 'device', icon: 'device', label: 'Device', add: null },
	{ value: 'settings', icon: 'settings', label: 'Settings', add: null },
];

export class BoardController {
	page = $state(HOME);
	/** "Leave the profile?" is up; 'leaving' once it's on its way (saving, locking). */
	confirmingExit = $state(null);
	pages = PAGES;
	locale = undefined; // the system's own (dates, numbers)
	dayNames;
	/** Weekday initials, Monday first (the Goals page's week strips). */
	dayLetters;

	#idle;
	#onExit;
	#active;
	#home;

	/**
	 * @param {object} options
	 * @param {import('./idle_controller.svelte.js').IdleController} options.idle
	 * @param {string[]} options.dayNames
	 * @param {string[]} options.dayLetters
	 * @param {() => Promise<void>} options.onExit  leaves the profile (saving, then locking)
	 * @param {{ away: () => boolean, back: () => void }} [options.home]  Today's own part of home: whether it shows
	 *   something else (another day, a goal opened), and putting today's cards back
	 * @param {() => boolean} [options.active]     whether the board is on screen: idle only counts then
	 */
	constructor({ idle, dayNames, dayLetters, onExit, home = { away: () => false, back: () => {} }, active = () => true }) {
		this.#home = home;
		this.#idle = idle;
		this.dayNames = dayNames;
		this.dayLetters = dayLetters;
		this.#onExit = onExit;
		this.#active = active;
		idle?.onTick(() => this.#tick());
	}

	/** How close going back to Today is (0 just touched, 1 now), for its button's ring; null on Today. */
	get homeLeft() {
		return this.page === HOME ? null : Math.min(1, (this.#idle?.idleMs ?? 0) / HOME_AFTER_MS);
	}

	/** The page on screen: { value, icon, label, add }. */
	get current() {
		return PAGES.find((item) => item.value === this.page);
	}

	/** A page's button. Today's, on Today: back to today's cards (from another day, or a goal opened). */
	setPage(page) {
		if (page === HOME && this.page === HOME) this.#home.back();
		if (PAGES.some((item) => item.value === page)) this.page = page;
	}

	/** The header's exit: asks first (leaving locks it: coming back needs the PIN). */
	askExit() {
		this.confirmingExit = 'asking';
	}

	cancelExit() {
		if (this.confirmingExit === 'asking') this.confirmingExit = null;
	}

	/** Leaves the profile (it locks; the picker comes back). If it can't (not saved), it stays, asked again next time. */
	async exit() {
		this.confirmingExit = 'leaving';
		try {
			await this.#onExit();
		} finally {
			this.confirmingExit = null;
		}
	}

	/** Someone's using Troha from their phone: as a touch. */
	inUse() {
		this.#idle?.touch({ remote: true });
	}

	/** Every second: going back to Today after a while untouched. */
	#tick() {
		if (!this.#active()) return;
		if (this.#idle.idleMs >= HOME_AFTER_MS && (this.page !== HOME || this.#home.away() || anyLayerOpen())) {
			closeAll();
			this.page = HOME;
			this.#home.back(); // home is today's cards
		}
	}
}
