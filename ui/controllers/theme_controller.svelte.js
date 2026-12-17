
/**
 * Light or dark: sets the page's theme (style/theme.css has both). 'auto' is dark
 * during the night time (Settings: Night), light the rest of the day, as the old
 * Troha did. Before the settings are read, it shows the theme it showed last (kept
 * in the webview's storage), so opening or reloading the app doesn't flash the
 * other one; with nothing kept (the very first start, setting up), the system's.
 */

import { isInTimeRange } from '../lib/dates.js';

const CHECK_MS = 15 * 1000; // how often 'auto' looks at the clock
const KEPT = 'troha.theme';   // the theme last shown (storage key)

export class ThemeController {
	/** 'light', 'dark' or 'auto'. */
	choice = $state('auto');
	/** What's on screen now: 'light' or 'dark'. */
	shown = $state('light');

	#clock;
	#night = null; // { from, until } ("HH:MM"), once the settings are read
	#system = null;
	#known = false; // the settings' choice has been given (set)
	#kept = null;   // the theme shown last time: 'light', 'dark', or null

	constructor({ clock } = {}) {
		this.#clock = clock;
		this.#kept = readKept();
		// At once, before anything is drawn.
		if (this.#kept) document.documentElement.dataset.theme = this.shown = this.#kept;
	}

	start() {
		this.#system = window.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
		this.#system?.addEventListener('change', () => this.#apply());
		setInterval(() => this.#apply(), CHECK_MS);
		this.#apply();
	}

	set(choice) {
		this.choice = choice;
		this.#known = true;
		this.#apply();
	}

	/** The night time, which 'auto' follows ({ from, until }, "HH:MM"). */
	setNight(range) {
		this.#night = range ? { from: range.from, until: range.until } : null;
		this.#apply();
	}

	#apply() {
		if (!this.#known && this.#kept) return; // the kept one stays until the settings say
		const shown = this.choice === 'auto' ? (this.#autoDark() ? 'dark' : 'light') : this.choice;
		if (shown === this.shown && document.documentElement.dataset.theme === shown) return; // nothing to change (or to write)
		this.shown = shown;
		document.documentElement.dataset.theme = shown;
		if (this.#known) keep(shown);
	}

	#autoDark() {
		if (!this.#night) return Boolean(this.#system?.matches);
		const now = this.#clock?.now ?? new Date();
		return isInTimeRange(now, this.#night.from, this.#night.until);
	}
}

function readKept() {
	try {
		const theme = localStorage.getItem(KEPT);
		return theme === 'light' || theme === 'dark' ? theme : null;
	} catch {
		return null;
	}
}

function keep(theme) {
	try {
		localStorage.setItem(KEPT, theme);
	} catch {
		// no storage: it just starts from the system's next time
	}
}
