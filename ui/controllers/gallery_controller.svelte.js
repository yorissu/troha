
/**
 * The component gallery (a screen for developing: #gallery in a development build).
 * Every component, in its states, with what the demos have picked.
 */

export class GalleryController {
	censored = $state(false);
	choice = $state('week');
	days = $state([1, 3, 5]);
	color = $state('sky');
	weeks = $state(2);
	text = $state('');
	code = $state('');
	sheetOpen = $state(false);
	confirmOpen = $state(false);
	confirmBusy = $state(false);
	dateOpen = $state(false);
	date = $state(null);
	timeOpen = $state(false);
	time = $state('22:30');
	numberOpen = $state(false);
	weight = $state(74.2);
	pinNote = $state('Try 2468 (or 0000)');

	#toast;
	#theme;

	/** @param {{toast: import('./toast_controller.svelte.js').ToastController, theme: import('./theme_controller.svelte.js').ThemeController}} options */
	constructor({ toast, theme }) {
		this.#toast = toast;
		this.#theme = theme;
	}

	get theme() {
		return this.#theme.choice;
	}

	setTheme(choice) {
		this.#theme.set(choice);
	}

	pickDate(day) {
		this.date = day;
		this.dateOpen = false;
	}

	pickTime(time) {
		this.time = time;
		this.timeOpen = false;
	}

	saveWeight(value) {
		this.weight = value;
		this.numberOpen = false;
		this.#toast.show(`Saved ${value} kg`);
	}

	/** @returns 'ok' | 'wrong' | 'nice-try' */
	tryPin(pin) {
		const result = pin === '2468' ? 'ok' : pin === '0000' ? 'nice-try' : 'wrong';
		this.pinNote = { ok: 'Right!', wrong: 'Wrong PIN', 'nice-try': 'Nice try 😏' }[result];
		return result;
	}

	async confirm() {
		this.confirmBusy = true;
		await new Promise((resolve) => setTimeout(resolve, 1200));
		this.confirmBusy = false;
		this.confirmOpen = false;
		this.#toast.show('Deleted', { action: { label: 'Undo', onTap: () => this.#toast.show('Brought back') } });
	}

	toastShort() {
		this.#toast.show('Saved');
	}

	toastProblem() {
		this.#toast.show("Couldn't save. Retrying…", { tone: 'danger' });
	}
}
