
/**
 * The whole app: which view is on screen, and the controllers each one uses. It's
 * the top of the controllers: it builds the others and passes each what it needs
 * (none of them reach up to it).
 *
 *   profiles   who's this? (the profiles set up on this Troha, and adding one): it opens
 *              here; leaving a profile comes back here (locked)
 *   pin        the chosen profile's PIN
 *   setup      the chosen profile has no data file yet (the very first one skips the picker)
 *   recovery   this device can't open the chosen profile's file: only its recovery key can
 *   board      the profile's board (unlocked: nothing locks by itself; exit leaves it)
 *   forgot     the recovery key, for a forgotten PIN
 *   problem    the data file can't be read (it's left as it is)
 *   gallery    every component (development builds: #gallery)
 */

import { formatDate, fromKey, weekdayNames } from '../lib/dates.js';
import { hideout } from '../lib/motion.js';
import { pictureIcon } from '../lib/pictures.js';
import { BoardController } from './board_controller.svelte.js';
import { ClockController } from './clock_controller.svelte.js';
import { DataController } from './data_controller.svelte.js';
import { DeviceController } from './device_controller.svelte.js';
import { GalleryController } from './gallery_controller.svelte.js';
import { DayController } from './day_controller.svelte.js';
import { FunController } from './fun_controller.svelte.js';
import { GoalsController } from './goals_controller.svelte.js';
import { HubController } from './hub_controller.svelte.js';
import { IdleController } from './idle_controller.svelte.js';
import { KeyboardController } from './keyboard_controller.svelte.js';
import { MealsController } from './meals_controller.svelte.js';
import { PeopleController } from './people_controller.svelte.js';
import { PrivacyController } from './privacy_controller.svelte.js';
import { RecoveryController } from './recovery_controller.svelte.js';
import { ScreenController } from './screen_controller.svelte.js';
import { SettingsController } from './settings_controller.svelte.js';
import { SetupController } from './setup_controller.svelte.js';
import { ThemeController } from './theme_controller.svelte.js';
import { ToastController } from './toast_controller.svelte.js';
import { UnlockController } from './unlock_controller.svelte.js';
import { VaultController } from './vault_controller.svelte.js';

/** The gallery is there in development builds (and test builds made with VITE_GALLERY=1). */
const GALLERY = import.meta.env.DEV || import.meta.env.VITE_GALLERY === '1';
/** "Forgot PIN?" left untouched this long goes back to the PIN (a typed recovery key opens everything). */
const FORGOT_IDLE_MS = 2 * 60 * 1000;
/** A private goal opened (its pop-up or editor) and left untouched this long is put away: walked away from, it isn't left on the wall. */
const PRIVATE_IDLE_MS = 45 * 1000;

export class AppController {
	clock = new ClockController();
	toast = new ToastController();
	theme = new ThemeController({ clock: this.clock });
	vault = new VaultController();
	data = new DataController({ vault: this.vault, toast: this.toast });
	unlocking = new UnlockController({ vault: this.vault });
	/** Private goals: the PIN before anything's done to one. */
	privacy = new PrivacyController({ vault: this.vault });
	device = new DeviceController();
	idle = new IdleController();
	keyboard = new KeyboardController();
	/** The hub: forms on a phone, opened from Troha's QR codes. */
	hub;
	/** Who's on this Troha (each fully separate), and switching between them. */
	people = new PeopleController({ beforeSwitch: () => this.#beforeSwitch(), toast: this.toast });
	screen = new ScreenController({ data: this.data, clock: this.clock, toast: this.toast, idle: this.idle });
	/** Easter eggs on the board (the screen takes no taps while one plays). */
	fun = new FunController({
		idle: this.idle,
		canVisit: () => this.view === 'board' && this.screen.shade !== 'blank', // (dimmed for the night: it still comes)
		picture: () => pictureIcon(this.people.currentPicture),
		hideout,
	});
	/** 'profiles' (the picker), 'chosen' (a profile picked: its PIN, setup or recovery) or 'forgot'. */
	mode = $state('profiles');
	/** The address's #part (the gallery is #gallery). */
	hash = $state(location.hash);

	board;
	/** Today (and past days): the plan, ticking goals, their values. */
	day;
	goals;
	meals;
	settings;
	setup;
	recovery;
	forgot;
	gallery = null;

	constructor() {
		const toBoard = () => (this.mode = 'chosen'); // unlocked by then: the board
		const dayNames = weekdayNames(undefined, 'short');
		const { data, clock, toast, privacy } = this;
		this.day = new DayController({ data, clock, toast, privacy, onCelebrate: () => this.fun.celebrate() });
		this.board = new BoardController({
			idle: this.idle, dayNames, dayLetters: weekdayNames(undefined, 'narrow'),
			onExit: () => this.exit(), active: () => this.view === 'board',
			home: { away: () => Boolean(this.day.picked || this.day.opened), back: () => this.day.toToday() },
		});
		this.hub = new HubController({ inUse: () => this.board.inUse(), toast: this.toast });
		this.goals = new GoalsController({ data, clock, toast, dayNames, privacy });
		this.meals = new MealsController({ data, clock, toast });
		this.keyboard.useHub(this.hub);
		this.#phoneForms();
		this.settings = new SettingsController({
			data: this.data, vault: this.vault, theme: this.theme, toast: this.toast, screen: this.screen, hub: this.hub,
		});
		this.setup = new SetupController({ vault: this.vault, onDone: toBoard });
		this.recovery = new RecoveryController({ vault: this.vault, onDone: toBoard, onCancel: null });
		this.forgot = new RecoveryController({ vault: this.vault, onDone: toBoard, onCancel: () => (this.mode = 'chosen') });
		if (GALLERY) this.gallery = new GalleryController({ toast: this.toast, theme: this.theme });
	}

	/** What's on screen: see the list at the top. */
	get view() {
		if (this.gallery && this.hash === '#gallery') return 'gallery';
		const state = this.vault.state;
		if (state === 'loading' || state === 'problem') return state;
		if (!this.people.loaded) return 'loading';
		// Setup stays until its recovery key is written down (the file exists, and is unlocked, by then).
		if (this.setup.recoveryKey) return 'setup';
		if (state === 'unlocked') return 'board';
		if (this.mode === 'profiles' && this.people.anySetUp) return 'profiles';
		if (state === 'new') return 'setup';
		if (state === 'recovery') return 'recovery';
		return this.mode === 'forgot' ? 'forgot' : 'pin';
	}

	/** A profile picked on the picker: its PIN (another one opens first: the page starts afresh, then asks). */
	choose(id) {
		if (id === this.people.current) {
			this.unlocking.cancel(); // a fresh PIN pad
			this.mode = 'chosen';
		} else {
			this.people.switchTo(id, 'unlock');
		}
	}

	/** Back to the picker from a profile's PIN. */
	toProfiles() {
		this.unlocking.cancel();
		this.mode = 'profiles';
	}

	/** "Forgot PIN?" on a profile's PIN. */
	showForgot() {
		this.unlocking.cancel();
		this.mode = 'forgot';
	}

	/**
	 * Leaves the profile: whatever is waiting is saved, it locks, its phone links stop,
	 * and the page starts afresh on the picker (nothing of it stays in memory).
	 */
	async exit() {
		this.#closeEditors();
		const saved = (await this.data.flush()) !== false;
		if (!saved) {
			this.toast.show("Couldn't save, so it stays open. Retrying…", { tone: 'danger', sticky: true });
			return;
		}
		try {
			await this.vault.lock();
		} catch (error) {
			console.error('Locking failed:', error?.reason ?? 'error');
			await this.hub.locked();
			this.toast.show("Couldn't lock it. Try again", { tone: 'danger' });
			return;
		}
		await this.hub.locked();
		location.reload();
	}

	start() {
		window.addEventListener('hashchange', () => (this.hash = location.hash));
		this.vault.onChange(() => {
			this.data.load();
			// Up to date with the goals as they are (they may have changed since, e.g. --load-profile).
			this.data.planToday(this.clock.today);
			this.#applySettings();
			if (this.vault.state !== 'unlocked') this.#putAway();
		});
		this.idle.onTick(() => {
			if (this.view === 'forgot' && this.idle.idleMs >= FORGOT_IDLE_MS) this.forgot.cancel();
			// This screen's own touches only: a phone at work elsewhere doesn't keep private things open here.
			if (this.idle.screenIdleMs >= PRIVATE_IDLE_MS) this.#putPrivateAway();
			this.privacy.idle(this.idle.screenIdleMs);
		});
		this.clock.onDayChange((today) => this.data.planToday(today));
		this.clock.start();
		this.theme.start();
		this.keyboard.start();
		this.idle.start();
		this.screen.start();
		// Just picked on the picker, or just added: straight to their PIN (or setup).
		if (this.people.after) this.mode = 'chosen';
		return Promise.all([this.people.start(), this.vault.start()]);
	}

	/** Before another person opens: what's waiting saved (false: it couldn't be, so no switch). */
	async #beforeSwitch() {
		this.#closeEditors();
		this.unlocking.cancel();
		const saved = (await this.data.flush()) !== false; // nothing waiting: fine too
		if (!saved) this.toast.show("Couldn't save, so it stays as it is. Retrying…", { tone: 'danger', sticky: true });
		return saved;
	}

	/** Locked (however it happened): nothing PIN-only stays on screen or on offer. */
	#putAway() {
		this.#closeEditors();
		this.fun.stop();
		this.privacy.reset();
		this.day.toToday();
		this.settings.reset();
		this.toast.dropActions(); // e.g. Undo a delete
		this.hub.locked(); // links to private things stop working
	}

	#closeEditors() {
		this.privacy.cancel();
		this.goals.closeEditor();
		this.meals.closeEditor();
		this.day.close();
	}

	/**
	 * What a phone can do, by kind of form (controllers/hub_controller.svelte.js; the
	 * keyboard answers 'text' itself). Each builds its form from the board as it is now,
	 * and applies an answer as the board's own buttons would.
	 */
	#phoneForms() {
		const notHere = { ok: false, message: "That isn't on Troha any more." };
		const locked = { ok: false, reason: 'locked', message: 'Troha is locked. Open your profile, then scan a new code.' };
		const unlocked = (work) => (this.data.unlocked ? work() : locked);
		const menu = () => {
			const progress = this.day.progress;
			return {
				type: 'menu', title: 'Today', date: formatDate(fromKey(this.clock.today), undefined, 'full'),
				progress: { ...progress, text: progress.total ? `${progress.done} of ${progress.total} done` : 'Nothing planned today' },
				goals: this.day.phoneGoals(), shopping: this.day.hasMeals,
			};
		};
		const goalPage = (goal, extra = {}) => {
			const form = this.day.goalForm(goal);
			return form ? { ok: true, form, back: true, ...extra } : notHere;
		};
		// A private goal: anything done to it, or opening it, needs the PIN typed on the
		// phone (its pass after that: controllers/privacy_controller). Its form keeps what
		// was asked, done once the PIN's right.
		const pinPage = (goal, then) => ({
			ok: true, back: true,
			form: { type: 'pin', title: this.day.coverOf(goal), goal, length: this.privacy.pinLength, then },
		});
		const act = (answer) => {
			const goal = typeof answer?.goal === 'string' ? answer.goal : null;
			// What was asked, all of it (a value typed too), to be done once the PIN's right.
			const asked = {
				do: answer?.do, goal, done: answer?.done === true, skipped: answer?.skipped === true, from: answer?.from === 'goal' ? 'goal' : null,
				value: typeof answer?.value === 'string' ? answer.value : null,
			};
			if (goal && ['tick', 'skip', 'goal', 'value', 'other-meal'].includes(answer?.do) && this.day.isPrivate(goal) && !this.privacy.passes(answer.pass)) {
				return pinPage(goal, asked);
			}
			switch (answer?.do) {
				case 'menu':
					return { ok: true, form: menu() };
				case 'tick': {
					const reply = this.day.tickFromPhone(goal, answer.done === true);
					if (!reply.ok) return reply;
					return answer.from === 'goal' ? goalPage(goal) : { ok: true, form: menu() };
				}
				case 'skip': {
					const reply = this.day.skipFromPhone(goal, answer.skipped === true);
					return reply.ok ? goalPage(goal) : reply;
				}
				case 'goal':
					return goalPage(goal);
				case 'value': {
					const reply = this.day.valueFromPhone(goal, answer.value ?? null);
					return reply.ok ? goalPage(goal, { message: reply.message }) : reply;
				}
				case 'other-meal': {
					const reply = this.day.otherMealFromPhone(goal);
					return reply.ok ? goalPage(goal) : reply;
				}
				case 'shopping': {
					const form = this.day.shoppingForm(Number(answer.days));
					return form ? { ok: true, form, back: true } : notHere;
				}
				default:
					return { ok: false, message: "Troha can't do that (yet)." };
			}
		};
		// One link (the menu's QR code) does it all: the menu, a goal's page (and what's done
		// on it), the shopping list. Every answer is checked here, as a tap on Troha would be.
		this.hub.handle('menu', {
			open: () => unlocked(() => ({ ok: true, form: menu() })),
			submit: (_params, answer) => unlocked(async () => {
				if (answer?.do !== 'pin') return act(answer);
				const then = answer.then && typeof answer.then === 'object' && answer.then.do !== 'pin' ? answer.then : { do: 'menu' };
				const { pass, problem, message } = await this.privacy.passFor(answer.pin);
				if (problem) return { ok: false, field: 'pin', reason: problem, message };
				if (!this.data.unlocked) return locked; // locked while it was checked
				return { ...act({ ...then, pass }), pass };
			}),
		});
	}

	/** A private goal left open (its pop-up, or its editor: unsaved changes go) is closed. */
	#putPrivateAway() {
		const goals = this.data.data?.goals ?? [];
		if (this.day.opened && goals.find((goal) => goal.id === this.day.opened)?.private) this.day.close();
		// Private as it's being made, or as it's kept (Private switched off, not saved yet: still private).
		const editor = this.goals.editor;
		if (editor && (editor.draft.private || goals.find((goal) => goal.id === editor.id)?.private)) this.goals.closeEditor();
		this.privacy.cancel(); // the PIN asked for, and walked away from
	}

	#applySettings() {
		const settings = this.data.data?.settings;
		if (!settings) return;
		this.hub.setOn(settings.phone !== 'off');
		this.theme.setNight(settings.nightTime);
		this.theme.set(settings.theme);
	}
}
