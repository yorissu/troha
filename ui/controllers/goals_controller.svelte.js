/**
 * Goals: the Goals page (every goal, to change) and the goal editor.
 *
 * A goal is what to get done: a name, a colour, a priority, when it lands (days marked
 * on a calendar: lib/schedule.js, or "N times a week/month": Troha picks the days,
 * lib/planner.js), and what helps doing it: instructions (`about`), links (shown as QR
 * codes), a meal group (Troha picks a meal of it each day: controllers/meals_controller),
 * and a value it may take (a number with its unit, or text), always optional. Ticking it
 * off and entering its value happen on Today (controllers/day_controller).
 *
 * A goal can be private: on its tile (and anywhere it isn't opened) it goes by a cover
 * name ("Private" if none), and nothing of what it has, its values or trend shows; its
 * editor and its pop-up show it as it is, after the PIN (controllers/privacy_controller):
 * changing it or deleting it starts there.
 *
 * After any change, today's plan is built again (DataController.planToday): past days
 * stay as they were.
 */

import { addDaysToKey, formatDate, fromKey } from '../lib/dates.js';
import { goalDaily, streakOf, trendOf } from '../lib/insights.js';
import { periodOf, timesDays } from '../lib/planner.js';
import { comingWeek, describeSchedule, describeTimes, marksOf, scheduleOf } from '../lib/schedule.js';
import {
	cleanBlock, cleanUrl, COLORS, INPUTS, MAX_ABOUT, MAX_DECIMALS, MAX_LINKS, MAX_TIMES, MAX_TITLE, MAX_UNIT, MEAL_GROUPS, newId, PRIVATE_NAME, shownName,
} from '../lib/schema.js';

export class GoalsController {
	/** The goal editor: { id (null: new), draft: {...} }, or null when closed. */
	editor = $state(null);
	/** Problems with the draft, by field (shown once Save is tried). */
	problems = $state({});
	/** The goal waiting to be deleted (the "Delete?" question is up), or null. */
	deleting = $state(null);

	#privacy;
	#data;
	#clock;
	#toast;
	#dayNames;

	/**
	 * @param {object} options
	 * @param {import('./data_controller.svelte.js').DataController} options.data
	 * @param {import('./clock_controller.svelte.js').ClockController} options.clock
	 * @param {import('./toast_controller.svelte.js').ToastController} options.toast
	 * @param {string[]} options.dayNames  short weekday names, Monday first
	 * @param {import('./privacy_controller.svelte.js').PrivacyController} options.privacy
	 */
	constructor({ data, clock, toast, dayNames, privacy }) {
		this.#privacy = privacy;
		this.#data = data;
		this.#clock = clock;
		this.#toast = toast;
		this.#dayNames = dayNames;
	}

	get today() {
		return this.#clock.today;
	}

	/**
	 * Every goal (not archived), in order, for the Goals page: with its coming week, what it
	 * has (instructions, links, meal, value: `has`), its latest value and trend (a number
	 * goal: lib/insights.js), and tags. A private goal: its cover name, and when it lands,
	 * but nothing of what it has, its values or trend, until its editor opens it.
	 */
	get all() {
		const data = this.#data.data;
		if (!data) return [];
		const today = this.today;
		return data.goals.filter((goal) => !goal.archived).map((goal) => {
			const daily = goal.input === 'number' && !goal.private ? goalDaily(goal.id, data.days) : null;
			const last = daily?.size ? [...daily].at(-1) : null;
			const trend = daily ? trendOf(daily, today) : null;
			return {
				id: goal.id,
				name: shownName(goal),
				private: goal.private,
				color: goal.color,
				schedule: this.describe(goal),
				week: goal.times ? this.#timesWeek(goal, data) : comingWeek(goal, today),
				has: goal.private ? [PRIVATE_NAME] : [
					goal.about && 'Instructions',
					goal.links.length && `${goal.links.length} ${goal.links.length === 1 ? 'link' : 'links'}`,
					goal.meal && goal.meal[0].toUpperCase() + goal.meal.slice(1),
					goal.input === 'number' && (goal.unit ? `Number, ${goal.unit}` : 'Number'),
					goal.input === 'text' && 'Text',
				].filter(Boolean),
				last: last ? { day: last[0], value: last[1], unit: goal.unit, decimals: goal.decimals } : null,
				trend: trend ? { perWeek: trend.perWeek, unit: goal.unit, decimals: goal.decimals } : null,
				tags: [
					goal.times && describeTimes(goal.times),
					goal.startDate > today && `starts ${this.#friendlyDate(goal.startDate)}`,
					goal.endDate && (goal.endDate < today ? 'ended' : `ends ${this.#friendlyDate(goal.endDate)}`),
					goal.priority !== 'medium' && `${goal.priority} priority`,
					this.#streakTag(goal.id, data.days, today),
				].filter(Boolean),
			};
		});
	}

	/** A goal's schedule in words: "Mon, Thu", "3 times a week". */
	describe(goal) {
		return goal.times ? describeTimes(goal.times) : describeSchedule(goal, this.#dayNames);
	}

	/** A times goal's days this week, Monday first: the week strip (done ones, and those to come). */
	#timesWeek(goal, data) {
		const monday = periodOf(this.today, 'week').start;
		return [...Array(7).keys()].map((i) => {
			const day = addDaysToKey(monday, i);
			return timesDays(goal, day, data.days, this.today).includes(day);
		});
	}

	/** "today", "tomorrow", or e.g. "Mon, Dec 7". */
	#friendlyDate(day) {
		if (day === this.today) return 'today';
		if (day === addDaysToKey(this.today, 1)) return 'tomorrow';
		return formatDate(fromKey(day), undefined, 'short');
	}

	/** Its streak, when there is one (lib/insights.js): "5 in a row", or "4 in a row: today keeps it". */
	#streakTag(id, days, today) {
		const { count, atRisk } = streakOf(id, days, today);
		if (count < 2) return null;
		return atRisk ? `${count} in a row: today keeps it` : `${count} in a row`;
	}

	// ---------- The editor ----------

	/** Opens the editor for a new goal: from today, every day. */
	startNew() {
		const goals = this.#data.data?.goals ?? [];
		const used = new Set(goals.filter((g) => !g.archived).map((g) => g.color));
		this.problems = {};
		this.editor = {
			id: null,
			draft: {
				name: '', color: COLORS.find((c) => !used.has(c)) ?? COLORS[goals.length % COLORS.length], priority: 'medium',
				about: '', links: [], input: 'none', unit: '', decimals: 0, meal: null, private: false, cover: '', mode: 'days', marks: { [this.today]: true }, monthly: false, monthDay: null,
				times: { count: 3, period: 'week', repeat: true }, startDate: this.today, endDate: null,
			},
		};
	}

	/** Opens the editor for goal `id` (changing or deleting it: a private one, the PIN first). */
	edit(id) {
		const goal = this.#data.data?.goals.find((g) => g.id === id);
		if (goal) this.#privacy.guard(goal.private, shownName(goal), () => this.#edit(id));
	}

	#edit(id) {
		const goal = this.#data.data?.goals.find((g) => g.id === id);
		if (!goal) return; // gone meanwhile
		this.problems = {};
		const { name, color, priority, endDate, startDate, about, links, input, unit, decimals, meal, cover } = goal;
		this.editor = {
			id,
			draft: {
				name, color, priority, endDate, startDate, about, links: [...links], input, unit, decimals, meal, private: goal.private, cover,
				mode: goal.times ? 'times' : 'days',
				marks: goal.times ? { [this.today]: true } : marksOf(goal),
				// Kept as it is: its mark is the first day it lands, which may be earlier in a short
				// month (the 31st shows as Feb 28th); only a new mark changes it.
				monthly: Boolean(goal.monthDay), monthDay: goal.monthDay,
				times: goal.times ? { ...goal.times } : { count: 3, period: 'week', repeat: true },
			},
		};
	}

	/** The value it takes: 'none', 'number' or 'text'. */
	setInput(input) {
		if (this.editor && INPUTS.includes(input)) this.editor.draft.input = input;
	}

	setDecimals(decimals) {
		if (this.editor) this.editor.draft.decimals = Math.max(0, Math.min(MAX_DECIMALS, decimals));
	}

	/** A meal group, or null: not a meal. */
	setMeal(meal) {
		if (this.editor) this.editor.draft.meal = MEAL_GROUPS.includes(meal) ? meal : null;
	}

	/** A link typed: added if it's a web address. @returns true if it went in. */
	addLink(text) {
		const draft = this.editor?.draft;
		if (!draft) return false;
		const url = cleanUrl(text);
		if (!url) {
			this.problems = { ...this.problems, link: 'That isn’t a web address (http:// or https://)' };
			return false;
		}
		if (draft.links.length >= MAX_LINKS) {
			this.problems = { ...this.problems, link: `${MAX_LINKS} links at most` };
			return false;
		}
		const { link: _gone, ...rest } = this.problems;
		this.problems = rest;
		if (!draft.links.includes(url)) draft.links = [...draft.links, url];
		return true;
	}

	removeLink(index) {
		const draft = this.editor?.draft;
		if (draft) draft.links = draft.links.filter((_, i) => i !== index);
	}

	/** Days on a calendar ('days') or N times a period ('times'). */
	setMode(mode) {
		if (this.editor && (mode === 'days' || mode === 'times')) {
			this.editor.draft.mode = mode;
			delete this.problems.schedule;
		}
	}

	/** Times: how many (within what the period holds). */
	setTimes(change) {
		const draft = this.editor?.draft;
		if (!draft) return;
		const times = { ...draft.times, ...change };
		const most = times.period === 'month' ? MAX_TIMES : 7;
		times.count = Math.max(1, Math.min(most, times.count));
		draft.times = times;
	}

	/**
	 * The schedule the editor makes, for its button and the calendar's preview:
	 * { startDate, pattern, endDate, text } or { problem }.
	 */
	get draftSchedule() {
		const draft = this.editor?.draft;
		if (!draft) return null;
		if (draft.mode === 'times') return { startDate: draft.startDate, pattern: '1', endDate: draft.endDate, text: describeTimes(draft.times) };
		const schedule = this.#scheduleOf(draft);
		if (schedule.problem) return schedule;
		return { ...schedule, endDate: draft.endDate, text: describeSchedule(schedule, this.#dayNames) };
	}

	/**
	 * A day tapped on the schedule's calendar: unmarked → lands → doesn't → unmarked.
	 * Monthly: it becomes the day (of every month, from then on); tapped again, none.
	 * Times: it's the day it starts.
	 */
	markDay(day) {
		const draft = this.editor?.draft;
		if (!draft) return;
		delete this.problems.schedule;
		if (draft.mode === 'times') {
			draft.startDate = day;
			return;
		}
		const marks = draft.marks;
		if (draft.monthly) {
			draft.marks = marks[day] ? {} : { [day]: true };
			draft.monthDay = marks[day] ? null : Number(day.slice(8));
			return;
		}
		if (!(day in marks)) marks[day] = true;
		else if (marks[day]) marks[day] = false;
		else delete marks[day];
	}

	/** Monthly on or off. On: only the earliest day marked "lands" stays (its day of the month). */
	setMonthly(monthly) {
		const draft = this.editor?.draft;
		if (!draft || draft.monthly === monthly) return;
		draft.monthly = monthly;
		if (monthly) {
			const first = Object.keys(draft.marks).sort().find((day) => draft.marks[day]);
			draft.marks = first ? { [first]: true } : {};
			draft.monthDay = first ? Number(first.slice(8)) : null;
		}
		delete this.problems.schedule;
	}

	/** Clears every mark (to start the pattern over). */
	clearMarks() {
		if (this.editor) this.editor.draft.marks = {};
	}

	/** The day it stops (included), or null: never. */
	setEnd(day) {
		if (!this.editor) return;
		this.editor.draft.endDate = day;
		delete this.problems.schedule;
	}

	closeEditor() {
		this.editor = null;
		this.problems = {};
		this.deleting = null;
	}

	/** Saves the draft. @returns true if it was saved (else `problems` says why). */
	saveEditor() {
		const editor = this.editor;
		const data = this.#data.data;
		if (!editor || !data) return false;
		const { draft } = editor;
		const name = draft.name.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
		const problems = {};
		if (!name) problems.name = 'Give it a name';
		const schedule = draft.mode === 'times' ? { startDate: draft.startDate, pattern: '1' } : this.#scheduleOf(draft);
		if (schedule.problem) problems.schedule = schedule.problem;
		else if (draft.endDate && draft.endDate < schedule.startDate) problems.schedule = 'It ends before it starts';
		this.problems = problems;
		if (Object.keys(problems).length) return false;

		const id = editor.id ?? newId('g', new Set(data.goals.map((g) => g.id)));
		const before = data.goals.find((g) => g.id === id);
		const times = draft.mode === 'times' ? { ...draft.times } : null;
		const goal = {
			id, name, color: draft.color, priority: draft.priority,
			about: cleanBlock(draft.about, MAX_ABOUT), links: [...draft.links], input: draft.input,
			unit: draft.input === 'number' ? draft.unit.replace(/\s+/g, ' ').trim().slice(0, MAX_UNIT) : '',
			decimals: draft.input === 'number' ? draft.decimals : 0, meal: draft.meal,
			private: draft.private, cover: draft.private ? draft.cover.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE) : '',
			startDate: schedule.startDate, pattern: schedule.pattern, monthDay: times ? null : schedule.monthDay ?? null,
			endDate: draft.endDate, times, archived: before?.archived ?? false,
		};
		this.#data.change((d) => {
			const index = d.goals.findIndex((g) => g.id === id);
			if (index === -1) d.goals.push(goal);
			else d.goals[index] = goal;
		});
		this.#data.planToday(this.today);
		this.#toast.show(editor.id ? 'Saved' : `Added “${shownName(goal)}”`, { duration: 'short' });
		this.closeEditor();
		return true;
	}

	/** Asks whether to delete goal `id`. */
	askDelete(id) {
		this.deleting = id;
	}

	/**
	 * Deletes the goal being asked about. Days it was done on keep it (they happened, and
	 * its name stays readable there: see DayController); Undo brings it back as it was.
	 */
	confirmDelete() {
		const id = this.deleting;
		this.deleting = null;
		const data = this.#data.data;
		const index = data?.goals.findIndex((g) => g.id === id) ?? -1;
		if (index === -1) return;
		const goal = structuredClone(data.goals[index]);
		// Its entry today (ticked, skipped, a value…): Undo puts back just that, not what else happened since.
		const entry = structuredClone(data.days[this.today]?.goals.find((e) => e.id === id) ?? null);
		this.#data.change((d) => {
			d.goals[index] = { ...d.goals[index], archived: true };
		});
		this.#data.planToday(this.today);
		this.closeEditor();
		const day = this.today;
		this.#toast.show(`Deleted “${shownName(goal)}”`, {
			action: {
				label: 'Undo',
				onTap: () => {
					this.#data.change((d) => {
						const at = d.goals.findIndex((g) => g.id === id);
						if (at !== -1) d.goals[at] = goal;
						const today = d.days[day];
						if (entry && day === this.today && today) today.goals = [...today.goals.filter((e) => e.id !== id), entry];
					});
					this.#data.planToday(this.today);
				},
			},
		});
	}

	cancelDelete() {
		this.deleting = null;
	}

	/** The schedule the draft's marks make; monthly, on its day of the month (see edit()). */
	#scheduleOf(draft) {
		const schedule = scheduleOf(draft.marks, draft.monthly);
		if (draft.monthly && !schedule.problem && draft.monthDay) schedule.monthDay = draft.monthDay;
		return schedule;
	}
}

