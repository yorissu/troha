/**
 * A day, as Troha planned it (lib/planner.js): the Today page. Today by default; the
 * arrows go back to past days, which can still be changed (ticked, values entered),
 * and never past today (a day to come isn't planned yet).
 *
 * Tapping a goal's card ticks it, or unticks it, with Undo for a moment after (a tap
 * by mistake on a shared screen; skipping too). What's left to do stays on top: a goal
 * done (or skipped) moves to the end, after those done before it, and one unticked moves
 * to the very top. The cards move a moment after the last tap (a few ticks in a row move
 * together), sliding to their places, and taps wait while they slide (board_view). In its pop-up it can be skipped too
 * (ill, closed…): not done, not missed, its streak kept; a "times a week" goal goes to
 * another day of the week (lib/planner.js timesDays). Its open button shows the goal in its
 * pop-up: what helps doing it (instructions, QR codes, the meal Troha picked, with
 * "Something else" to pick another) and its value, if it takes one (always optional:
 * the goal can be ticked without it).
 *
 * A private goal goes by its cover name on the cards, the phone's menu and the shopping
 * list, with nothing of it shown (lib/schema.js shownName): only opened, it's itself.
 * Ticking it or opening it asks for the PIN first (controllers/privacy_controller).
 *
 * On a phone (controllers/hub_controller): today's goals to tick, each goal as its
 * pop-up shows it here (instructions, links, the meal with its recipe, values to enter),
 * and a shopping list for the days ahead.
 */

import { addDaysToKey, formatDate, fromKey } from '../lib/dates.js';
import { formatNumber, readValue } from '../lib/numbers.js';
import { nextMeal, planAhead } from '../lib/planner.js';
import { cleanBlock, MAX_TEXT_VALUE, PRIVATE_NAME, shownName } from '../lib/schema.js';
import { shoppingList } from '../lib/shopping.js';

const CHEER_AFTER_MS = 500; // the last card's wiggle, then the confetti (and the cards move)
/** After the last tick, the cards move: ticking a few in a row, they stay put till a pause. */
const SETTLE_MS = 1500;
const MOVE_MS = 500; // their slide: keep in step with --duration-move (style/theme.css)
const SHOPPING_DAYS = [1, 3, 7];
/** A goal's pop-up never scrolls: what's long in it is shown a part at a time. */
const RECIPE_LINES = 6; // ingredients, and steps, at once
const ABOUT_SHORT = { lines: 6, chars: 420 }; // instructions past this: cut short, "Read all" shows them whole

/** `text` cut to its first `lines` lines and `chars` characters, at a word, with "…". */
function cutShort(text, { lines, chars }) {
	let cut = text.split('\n').slice(0, lines).join('\n');
	if (cut.length > chars) cut = cut.slice(0, chars).replace(/\s+\S*$/, '');
	return `${cut.trimEnd()}…`;
}

export class DayController {
	/** The day on show ("YYYY-MM-DD"); null: today (it follows midnight). */
	picked = $state(null);
	/** The goal shown in its pop-up, or null. */
	opened = $state(null);
	/** In the pop-up: which of its QR codes is on show (one at a time), which part of its recipe, */
	shownLink = $state(0);
	recipePart = $state(0);
	/** …and whether its instructions are shown whole (in the pop-up's place). */
	reading = $state(false);
	/** Everything ticked today: { id (a new one each time), colors }, for the confetti; or null. */
	cheer = $state(null);
	/** Cards sliding to new places (taps wait meanwhile: board_view). */
	moving = $state(false);
	/** Counts the slides: a new count, and the cards slide from where they were (sections/today_grid). */
	moves = $state(0);

	#data;
	#clock;
	#toast;
	#privacy;
	#onCelebrate;
	/**
	 * The order of the day on show: stamps (goal id -> when it was finished, or unticked,
	 * here: later ones further down, or further up), and the goals ticked but not moved
	 * yet (waiting: id -> whether it was finished, as its card still shows).
	 */
	#order = $state.raw({ day: null, stamps: new Map(), waiting: new Map() });
	#stamp = 0;
	#settleTimer = 0;
	#moveTimer = 0;
	#cheerAfterMove = false;

	/**
	 * @param {object} options
	 * @param {import('./data_controller.svelte.js').DataController} options.data
	 * @param {import('./clock_controller.svelte.js').ClockController} options.clock
	 * @param {import('./toast_controller.svelte.js').ToastController} options.toast
	 * @param {import('./privacy_controller.svelte.js').PrivacyController} options.privacy
	 * @param {() => void} [options.onCelebrate]  everything done today (after the confetti starts)
	 */
	constructor({ data, clock, toast, privacy, onCelebrate = () => {} }) {
		this.#data = data;
		this.#clock = clock;
		this.#toast = toast;
		this.#privacy = privacy;
		this.#onCelebrate = onCelebrate;
	}

	/** A goal's name where it isn't opened (a private one's cover name). */
	coverOf(goalId) {
		return shownName(this.#data.data?.goals.find((goal) => goal.id === goalId));
	}

	/** Whether a goal is private (ticking it, opening it: the PIN first). */
	isPrivate(goalId) {
		return Boolean(this.#data.data?.goals.find((goal) => goal.id === goalId)?.private);
	}

	/** `run`, once the PIN's typed if the goal is private. */
	#guard(goalId, run) {
		const goal = this.#data.data?.goals.find((g) => g.id === goalId);
		this.#privacy.guard(Boolean(goal?.private), shownName(goal), run);
	}

	get today() {
		return this.#clock.today;
	}

	/** The day on show. */
	get day() {
		return this.picked && this.picked < this.today ? this.picked : this.today;
	}

	get isToday() {
		return this.day === this.today;
	}

	/** E.g. "Today", "Yesterday", "Mon, Dec 7". */
	get dayLabel() {
		if (this.isToday) return 'Today';
		if (this.day === addDaysToKey(this.today, -1)) return 'Yesterday';
		return formatDate(fromKey(this.day), undefined, 'short');
	}

	/** Back a day (as far as the first day planned). */
	earlier() {
		const first = this.#firstDay();
		if (this.day > first) this.#show(addDaysToKey(this.day, -1));
	}

	get canGoEarlier() {
		return this.day > this.#firstDay();
	}

	/** On a day (never past today). */
	later() {
		if (!this.isToday) this.#show(addDaysToKey(this.day, 1));
	}

	toToday() {
		this.#show(null);
	}

	#show(day) {
		this.picked = day && day < this.today ? day : null;
		this.opened = null;
	}

	#firstDay() {
		const days = Object.keys(this.#data.data?.days ?? {});
		return days.length ? days.reduce((min, day) => (day < min ? day : min)) : this.today;
	}

	/** The day's record, or null (not planned: before Troha was used, say). */
	get #record() {
		return this.#data.data?.days[this.day] ?? null;
	}

	/**
	 * The day's goals, as cards, what's left to do first: { id, name, color, done, skipped,
	 * detail (the meal picked, or the value entered), place (its place in the plan) }.
	 * Deleted goals keep their names.
	 */
	get cards() {
		const data = this.#data.data;
		const record = this.#record;
		if (!data || !record) return [];
		const goals = new Map(data.goals.map((goal) => [goal.id, goal]));
		return this.#arranged(record, this.#orderOf(this.day)).map(({ entry, place }) => {
			const goal = goals.get(entry.id);
			return { id: entry.id, name: shownName(goal), color: goal?.color ?? 'sky', done: entry.done, skipped: entry.skipped, detail: this.#detailLine(entry, goal), place };
		});
	}

	#orderOf(day) {
		return this.#order.day === day ? this.#order : { day, stamps: new Map(), waiting: new Map() };
	}

	/**
	 * A day's entries in the order their cards show: what's left to do (the latest unticked
	 * on top, then as planned), then what's finished, done or skipped (as planned, then in
	 * the order they were finished here). A goal ticked but not moved yet keeps its place.
	 */
	#arranged(record, order) {
		const items = record.goals.map((entry, place) => ({
			entry, place, stamp: order.stamps.get(entry.id) ?? 0,
			finished: order.waiting.has(entry.id) ? order.waiting.get(entry.id) : entry.done || entry.skipped,
		}));
		const open = items.filter((item) => !item.finished).sort((a, b) => b.stamp - a.stamp || a.place - b.place);
		const finished = items.filter((item) => item.finished).sort((a, b) => a.stamp - b.stamp || a.place - b.place);
		return [...open, ...finished];
	}

	#isFinished(day, id) {
		const entry = this.#data.data?.days[day]?.goals.find((goal) => goal.id === id);
		return Boolean(entry && (entry.done || entry.skipped));
	}

	/**
	 * A goal on `day` finished (done or skipped), or not any more (`before`: whether it was):
	 * its card moves once the ticks settle. Everything done today: the confetti (after the move).
	 */
	#changed(day, id, before) {
		if (day !== this.day) {
			// Not on show (ticked on a phone while a past day is): nothing moves here.
			if (day === this.today && this.#allDone()) setTimeout(() => day === this.today && this.#allDone() && this.#celebrate(), CHEER_AFTER_MS);
			return;
		}
		const order = this.#orderOf(day);
		this.#order = order.waiting.has(id) ? order : { ...order, waiting: new Map(order.waiting).set(id, before) };
		clearTimeout(this.#settleTimer);
		// Everything finished: nothing's left to tap, so they move once its wiggle has played.
		const allFinished = this.#data.data?.days[day]?.goals.every((goal) => goal.done || goal.skipped);
		this.#settleTimer = setTimeout(() => this.#settle(), allFinished ? CHEER_AFTER_MS : SETTLE_MS);
	}

	/** The ticks settled: the cards go to their new places (sliding there). */
	#settle() {
		const order = this.#order;
		const record = this.#data.data?.days[order.day];
		if (!record || !order.waiting.size) return;
		const stamps = new Map(order.stamps);
		let finishedNow = false;
		for (const [id, before] of order.waiting) {
			const entry = record.goals.find((goal) => goal.id === id);
			const finished = Boolean(entry && (entry.done || entry.skipped));
			if (!entry || finished === before) continue;
			stamps.set(id, (this.#stamp += 1));
			finishedNow ||= finished;
		}
		const next = { day: order.day, stamps, waiting: new Map() };
		const ids = (arranged) => arranged.map(({ entry }) => entry.id).join();
		const moved = ids(this.#arranged(record, order)) !== ids(this.#arranged(record, next));
		this.#order = next;
		const cheer = finishedNow && order.day === this.today && this.#allDone();
		if (moved && order.day === this.day) {
			this.moves += 1;
			this.moving = true;
			this.#cheerAfterMove ||= cheer;
			clearTimeout(this.#moveTimer);
			this.#moveTimer = setTimeout(() => {
				this.moving = false;
				if (this.#cheerAfterMove && this.#allDone()) this.#celebrate();
				this.#cheerAfterMove = false;
			}, MOVE_MS);
		} else if (cheer) {
			this.#celebrate();
		}
	}

	/**
	 * Under a goal's name: the meal picked for it, else the value entered, else nothing. A
	 * private goal: nothing of it (just "Private", under a cover name).
	 */
	#detailLine(entry, goal) {
		if (goal?.private) return goal.cover ? 'Private' : '';
		const meal = entry.meal && this.#data.data.meals.find((m) => m.id === entry.meal);
		if (meal) return meal.name;
		if (typeof entry.value === 'number') return `${formatNumber(entry.value, undefined, goal?.decimals ?? 0)}${goal?.unit ? ` ${goal.unit}` : ''}`;
		return typeof entry.value === 'string' ? entry.value.split('\n')[0] : '';
	}

	/** { done, total } today (the sidebar's ring): skipped ones aren't counted. */
	get progress() {
		const goals = this.#data.data?.days[this.today]?.goals.filter((goal) => !goal.skipped) ?? [];
		return { done: goals.filter((goal) => goal.done).length, total: goals.length };
	}

	/** Whether the day on show was planned at all. */
	get planned() {
		return this.#record !== null;
	}

	/** A card tapped: ticks it (a skipped one too), or unticks it. A private one: the PIN first. */
	tap(id) {
		const day = this.day;
		if (!this.#record?.goals.some((goal) => goal.id === id)) return;
		this.#guard(id, () => {
			const entry = this.#data.data?.days[day]?.goals.find((goal) => goal.id === id);
			if (!entry) return;
			const before = { done: entry.done, skipped: entry.skipped }; // (the change edits `entry` in place)
			this.#setDone(day, id, !before.done);
			this.#offerUndo(day, id, before, before.done ? 'Not done' : 'Done');
		});
	}

	/** "Done: Weigh yourself" (a private goal: its cover name), with Undo: back to `before` ({ done, skipped }). */
	#offerUndo(day, id, before, what) {
		this.#toast.show(`${what}: ${this.coverOf(id)}`, {
			action: {
				label: 'Undo',
				onTap: () => this.#guard(id, () => {
					const finished = this.#isFinished(day, id);
					this.#data.change((d) => {
						const entry = d.days[day]?.goals.find((goal) => goal.id === id);
						if (entry) Object.assign(entry, before);
					});
					this.#changed(day, id, finished);
				}),
			},
		});
	}

	/** Its pop-up. A private one: the PIN first. */
	open(id) {
		const day = this.day;
		if (!this.#record?.goals.some((goal) => goal.id === id)) return;
		this.#guard(id, () => {
			if (this.day !== day) return; // moved on meanwhile
			this.opened = id;
			this.shownLink = 0;
			this.recipePart = 0;
			this.reading = false;
		});
	}

	/** The opened goal skipped that day, or not any more (its pop-up's Skip). */
	toggleSkipOpened() {
		const detail = this.detail;
		if (!detail) return;
		this.#setSkipped(this.day, detail.id, !detail.skipped);
		this.#offerUndo(this.day, detail.id, { done: detail.done, skipped: detail.skipped }, detail.skipped ? 'Not skipped' : 'Skipped');
	}

	#setSkipped(day, id, skipped) {
		const before = this.#isFinished(day, id);
		this.#data.change((d) => {
			const entry = d.days[day]?.goals.find((goal) => goal.id === id);
			if (!entry) return;
			entry.skipped = skipped;
			if (skipped) entry.done = false;
		});
		this.#changed(day, id, before);
	}

	close() {
		this.opened = null;
		this.reading = false;
	}

	/** The next or the earlier QR code of the goal open (`step`: +1 or -1), round from the last to the first. */
	moreLinks(step) {
		const count = this.sheet?.links.length ?? 0;
		if (count > 1) this.shownLink = (((this.shownLink + Math.sign(step)) % count) + count) % count;
	}

	/** The next or the earlier part of the recipe on show. */
	moreRecipe(step) {
		const parts = this.sheet?.recipe?.parts ?? 1;
		this.recipePart = Math.min(parts - 1, Math.max(0, this.recipePart + Math.sign(step)));
	}

	/** The instructions whole, in the pop-up's place (or back). */
	read(whole) {
		this.reading = Boolean(whole);
	}

	/**
	 * The goal's pop-up, as it's shown now: the goal opened (see `detail`), with short
	 * (instructions cut short: "Read all"), shortAbout, shownLinks: [{ url, label }]
	 * (the one on show), linkPages: { at (from 1), count } or null (one link), recipe: { meal (with
	 * this part's ingredients and steps), firstStep, part, parts } or null, and reading;
	 * or null (none open).
	 */
	get sheet() {
		const goal = this.detail;
		if (!goal) return null;
		const host = (url) => {
			try {
				return new URL(url).host;
			} catch {
				return url;
			}
		};
		const short = goal.about.split('\n').length > ABOUT_SHORT.lines || goal.about.length > ABOUT_SHORT.chars;
		const at = Math.min(this.shownLink, Math.max(0, goal.links.length - 1));
		const meal = goal.meal;
		const parts = meal ? Math.max(1, Math.ceil(meal.ingredients.length / RECIPE_LINES), Math.ceil(meal.steps.length / RECIPE_LINES)) : 1;
		const part = Math.min(this.recipePart, parts - 1);
		const slice = (list) => list.slice(part * RECIPE_LINES, (part + 1) * RECIPE_LINES);
		return {
			...goal,
			short,
			shortAbout: short ? cutShort(goal.about, ABOUT_SHORT) : goal.about,
			shownLinks: goal.links.slice(at, at + 1).map((url) => ({ url, label: `QR code ${at + 1} of ${goal.links.length}: ${goal.name}, ${host(url)}` })),
			linkPages: goal.links.length > 1 ? { at: at + 1, count: goal.links.length } : null,
			recipe: meal ? { meal: { ...meal, ingredients: slice(meal.ingredients), steps: slice(meal.steps) }, firstStep: part * RECIPE_LINES + 1, part, parts } : null,
			reading: this.reading && short,
		};
	}

	/**
	 * The goal opened: { id, name, color, done, skipped, private, about, links, input, unit, decimals, value,
	 * group (a meal group, or null), meal (the meal picked: the whole of it, or null),
	 * others (whether another meal can be picked: today only) }, or null.
	 */
	get detail() {
		return this.#detailOf(this.day, this.opened);
	}

	#detailOf(day, goalId) {
		const data = this.#data.data;
		const entry = data?.days[day]?.goals.find((goal) => goal.id === goalId);
		if (!data || !entry) return null;
		const goal = data.goals.find((g) => g.id === entry.id);
		const meal = data.meals.find((m) => m.id === entry.meal) ?? null;
		const group = goal?.meal ?? null;
		return {
			id: entry.id, name: goal?.name || 'Untitled', color: goal?.color ?? 'sky', done: entry.done, skipped: entry.skipped, private: goal?.private ?? false,
			about: goal?.about ?? '', links: goal?.links ?? [], input: goal?.input ?? 'none', unit: goal?.unit ?? '',
			decimals: goal?.decimals ?? 0, value: entry.value, group, meal,
			// Another meal can be picked only today (done or not): a past day's meal is what was had.
			others: day === this.today && Boolean(group) && this.#nextMealOf(day, entry, group) !== null,
		};
	}

	/** The opened goal's done, flipped (its page has its own button). */
	toggleOpened() {
		if (this.opened) this.tap(this.opened);
	}

	/**
	 * The opened goal's value as typed: a number goal's read as a number, a text one's as
	 * it is; empty clears it. @returns null if it's saved, else what's wrong.
	 */
	enter(text) {
		return this.#enter(this.day, this.opened, text);
	}

	#enter(day, goalId, text) {
		const goal = this.#data.data?.goals.find((g) => g.id === goalId);
		if (!goal) return "That isn't here any more.";
		if (!String(text ?? '').trim()) return this.#setValue(day, goalId, null);
		if (goal.input === 'none') return "That doesn't take a value.";
		if (goal.input !== 'number') return this.#setValue(day, goalId, String(text));
		const result = readValue(text, { decimals: goal.decimals, signed: true });
		return 'problem' in result ? result.problem : this.#setValue(day, goalId, result.value);
	}

	#setValue(day, goalId, value) {
		const data = this.#data.data;
		if (!data?.days[day]?.goals.some((goal) => goal.id === goalId)) return "That isn't on this day any more.";
		const kept = typeof value === 'number' ? (Number.isFinite(value) ? value : null)
			: typeof value === 'string' ? cleanBlock(value, MAX_TEXT_VALUE) || null : null;
		this.#data.change((d) => {
			d.days[day].goals.find((goal) => goal.id === goalId).value = kept;
		});
		return null;
	}

	/** "Something else": another meal of the opened goal's group, not one on the day already. */
	otherMeal() {
		this.#otherMeal(this.day, this.opened);
	}

	/** @returns whether another meal was picked. */
	#otherMeal(day, goalId) {
		const data = this.#data.data;
		const record = data?.days[day];
		const entry = record?.goals.find((goal) => goal.id === goalId);
		const group = data?.goals.find((g) => g.id === goalId)?.meal;
		if (!entry || !group || day !== this.today) return false;
		const meal = this.#nextMealOf(day, entry, group);
		if (!meal) {
			this.#toast.show('No other meal to pick', { duration: 'short' });
			return false;
		}
		this.#data.change((d) => {
			const target = d.days[day].goals.find((g) => g.id === goalId);
			target.meal = meal;
			target.chosen = true; // a choice: kept when the day is built again
		});
		return true;
	}

	/** The meal "Something else" gives a day's entry: the next of `group` not on the day already, or null. */
	#nextMealOf(day, entry, group) {
		const data = this.#data.data;
		const taken = new Set(data.days[day].goals.filter((other) => other.id !== entry.id).map((other) => other.meal).filter(Boolean));
		return nextMeal(data.meals, group, entry.meal, taken, `${day}/${entry.id}`);
	}

	#setDone(day, id, done) {
		const before = this.#isFinished(day, id);
		this.#data.change((d) => {
			const entry = d.days[day]?.goals.find((goal) => goal.id === id);
			if (!entry) return;
			entry.done = done;
			if (done) entry.skipped = false;
		});
		this.#changed(day, id, before);
	}

	#allDone() {
		const record = this.#data.data?.days[this.today];
		// Everything done, but what was skipped (and something was done).
		return Boolean(record?.goals.some((goal) => goal.done)) && record.goals.every((goal) => goal.done || goal.skipped);
	}

	/** Confetti, in the colours of today's goals. */
	#celebrate() {
		const data = this.#data.data;
		const ids = new Set(data.days[this.today].goals.map((goal) => goal.id));
		const colors = [...new Set(data.goals.filter((g) => ids.has(g.id)).map((g) => g.color))];
		this.cheer = { id: (this.cheer?.id ?? 0) + 1, colors };
		this.#onCelebrate();
	}

	// ---------- On a phone (controllers/hub_controller: forms opened from Troha's QR codes) ----------

	/** Today's goals, for the phone's menu: [{ id, title, color, done, skipped, detail (the meal picked, or the value entered) }]. */
	phoneGoals() {
		const data = this.#data.data;
		const record = data?.days[this.today];
		if (!record) return [];
		return record.goals.map((entry) => {
			const goal = data.goals.find((g) => g.id === entry.id);
			return { id: entry.id, title: shownName(goal), color: goal?.color ?? 'sky', done: entry.done, skipped: entry.skipped, detail: this.#detailLine(entry, goal) };
		});
	}

	/** A goal skipped on the phone (today), or not any more, as its pop-up's Skip does. */
	skipFromPhone(id, skipped) {
		if (!this.#data.data?.days[this.today]?.goals.some((goal) => goal.id === id)) return { ok: false, message: "That goal isn't on today any more." };
		this.#setSkipped(this.today, id, Boolean(skipped));
		return { ok: true };
	}

	/** A goal ticked or unticked on the phone, as a tap on its card does (today only). */
	tickFromPhone(id, done) {
		if (!this.#data.data?.days[this.today]?.goals.some((goal) => goal.id === id)) return { ok: false, message: "That goal isn't on today any more." };
		this.#setDone(this.today, id, Boolean(done));
		return { ok: true };
	}

	/**
	 * A goal of today on the phone, as its pop-up shows it on Troha: { type: 'goal', title,
	 * goal, color, done, about, links, input, unit, value, group, others, meal (the recipe,
	 * or null) }, or null (not on today).
	 */
	goalForm(goalId) {
		const detail = this.#detailOf(this.today, goalId);
		if (!detail) return null;
		const { meal } = detail;
		return {
			type: 'goal', title: detail.name, goal: detail.id, color: detail.color, done: detail.done, skipped: detail.skipped, private: detail.private,
			about: detail.about, links: detail.links, input: detail.input, unit: detail.unit, value: detail.value,
			group: detail.group, others: detail.others,
			meal: meal && {
				name: meal.name, kcal: meal.kcal, protein: meal.protein, minutes: meal.minutes, keeps: meal.keeps,
				ingredients: meal.ingredients, steps: meal.steps, tip: meal.tip,
				sources: meal.sources.map((source) => ({ name: source.name, url: '' })),
			},
		};
	}

	/** A goal's value typed on the phone (today), as on Troha: { ok, message, field }. */
	valueFromPhone(goalId, text) {
		if (typeof text !== 'string' && text !== null) return { ok: false, field: 'value', message: "That isn't a value." };
		const problem = this.#enter(this.today, goalId, text ?? '');
		return problem ? { ok: false, field: 'value', message: problem } : { ok: true, message: 'Saved' };
	}

	/** "Something else" on the phone (today). */
	otherMealFromPhone(goalId) {
		return this.#otherMeal(this.today, goalId) ? { ok: true } : { ok: false, message: 'No other meal to pick.' };
	}

	/** Whether any goal is a meal (the phone's menu then offers a shopping list). */
	get hasMeals() {
		return Boolean(this.#data.data?.goals.some((goal) => !goal.archived && goal.meal));
	}

	/** A shopping list for the meals of `count` days from today (today included, as planned; the rest as they'd be). */
	shoppingForm(count = 3) {
		const data = this.#data.data;
		if (!data) return null;
		count = SHOPPING_DAYS.includes(count) ? count : 3;
		const meals = new Map(data.meals.map((meal) => [meal.id, meal]));
		const goals = new Map(data.goals.map((goal) => [goal.id, goal]));
		// A private goal's meal: what to buy for it, but not which meal it is (it goes by its cover name).
		const recipeFor = (entry) => {
			const meal = meals.get(entry.meal);
			return goals.get(entry.id)?.private ? { ...meal, name: PRIVATE_NAME } : meal;
		};
		const days = planAhead(data, this.today, count).map(({ day, goals: entries }, i) => ({
			day, label: i === 0 ? 'Today' : formatDate(fromKey(day), undefined, 'short'),
			// Not a meal skipped, nor one eaten already (today's, done): nothing to buy for those.
			meals: entries.filter((entry) => meals.has(entry.meal) && !entry.skipped && !entry.done)
				.map((entry) => ({ title: shownName(goals.get(entry.id)), recipe: recipeFor(entry) })),
		}));
		return { type: 'list', title: 'Shopping list', days: count, choices: SHOPPING_DAYS, ...shoppingList(days) };
	}
}
