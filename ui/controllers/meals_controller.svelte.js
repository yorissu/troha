/**
 * Meals: the Meals page (every meal, by group: Breakfast, Lunch, Dinner, Dessert) and
 * the meal editor. Specific on purpose: a meal says exactly what goes in it and how
 * (ingredients with their amounts, steps), so there's nothing to work out on the day.
 *
 * A meal goal (controllers/goals_controller) gets one of its group's meals
 * each day it's planned (lib/planner.js); today's is picked again after a change here
 * (unless chosen, or its goal is done). Deleting a meal archives it: past days keep it.
 */

import { cleanUrl, MAX_LINE, MAX_LINES, MAX_TITLE, MEAL_GROUPS, newId } from '../lib/schema.js';

const GROUP_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', dessert: 'Dessert' };

export class MealsController {
	/** The group on show on the Meals page. */
	group = $state(MEAL_GROUPS[0]);
	/** The meal on show (its recipe, in the page), or null. */
	shown = $state(null);
	/** The editor: { id (null: new), draft, part: null | 'details' | 'ingredients' | 'steps' }, or null when closed. */
	editor = $state(null);
	problems = $state({});
	deleting = $state(null);

	#data;
	#clock;
	#toast;

	/**
	 * @param {object} options
	 * @param {import('./data_controller.svelte.js').DataController} options.data
	 * @param {import('./clock_controller.svelte.js').ClockController} options.clock
	 * @param {import('./toast_controller.svelte.js').ToastController} options.toast
	 */
	constructor({ data, clock, toast }) {
		this.#data = data;
		this.#clock = clock;
		this.#toast = toast;
	}

	/** The groups, with how many meals each has: [{ value, label, count }]. */
	get groups() {
		const meals = this.#live();
		return MEAL_GROUPS.map((group) => ({ value: group, label: GROUP_NAMES[group], count: meals.filter((meal) => meal.groups.includes(group)).length }));
	}

	/** The group's meals, by name. */
	get list() {
		return this.#live().filter((meal) => meal.groups.includes(this.group)).sort((a, b) => a.name.localeCompare(b.name));
	}

	/** The meal on show, or null. */
	get meal() {
		return this.#live().find((meal) => meal.id === this.shown) ?? null;
	}

	/** A meal by id, archived ones too (a past day's), or null. */
	byId(id) {
		return this.#data.data?.meals.find((meal) => meal.id === id) ?? null;
	}

	#live() {
		return (this.#data.data?.meals ?? []).filter((meal) => !meal.archived);
	}

	setGroup(group) {
		if (MEAL_GROUPS.includes(group)) {
			this.group = group;
			this.shown = null;
		}
	}

	show(id) {
		this.shown = id;
	}

	back() {
		this.shown = null;
	}

	// ---------- The editor ----------

	startNew() {
		this.problems = {};
		this.editor = {
			id: null, part: null,
			draft: { name: '', groups: [this.group], kcal: '', protein: '', minutes: '', keeps: '', ingredients: [], steps: [], tip: '', source: '' },
		};
	}

	edit(id) {
		const meal = this.byId(id);
		if (!meal) return;
		this.problems = {};
		const text = (value) => (value === null ? '' : String(value));
		this.editor = {
			id, part: null,
			draft: {
				name: meal.name, groups: [...meal.groups], kcal: text(meal.kcal), protein: text(meal.protein), minutes: text(meal.minutes),
				keeps: meal.keeps, ingredients: [...meal.ingredients], steps: [...meal.steps], tip: meal.tip, source: meal.sources[0]?.url ?? '',
			},
		};
	}

	/** The details (numbers, keeps, tip, source), ingredients or steps, edited in the editor's place (null: the form). */
	editPart(part) {
		if (this.editor) this.editor.part = ['details', 'ingredients', 'steps'].includes(part) ? part : null;
	}

	/** A line typed into the part being edited. @returns true if it went in. */
	addLine(text) {
		const editor = this.editor;
		if (!this.#lines(editor)) return false;
		const line = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LINE);
		if (!line) return false;
		if (editor.draft[editor.part].length >= MAX_LINES) {
			this.problems = { ...this.problems, line: `${MAX_LINES} at most` };
			return false;
		}
		editor.draft[editor.part] = [...editor.draft[editor.part], line];
		return true;
	}

	removeLine(index) {
		const editor = this.editor;
		if (this.#lines(editor)) editor.draft[editor.part] = editor.draft[editor.part].filter((_, i) => i !== index);
	}

	/** A line moved up one (index > 0). */
	raiseLine(index) {
		const editor = this.editor;
		if (!this.#lines(editor) || index < 1) return;
		const lines = [...editor.draft[editor.part]];
		[lines[index - 1], lines[index]] = [lines[index], lines[index - 1]];
		editor.draft[editor.part] = lines;
	}

	#lines(editor) {
		return editor?.part === 'ingredients' || editor?.part === 'steps';
	}

	closeEditor() {
		this.editor = null;
		this.problems = {};
		this.deleting = null;
	}

	saveEditor() {
		const editor = this.editor;
		const data = this.#data.data;
		if (!editor || !data) return false;
		const { draft } = editor;
		const problems = {};
		const name = draft.name.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE);
		if (!name) problems.name = 'Give it a name';
		if (!draft.groups.length) problems.groups = 'Pick its meal';
		const number = (key, max) => {
			const text = String(draft[key]).trim().replace(',', '.');
			if (!text) return null;
			const value = Number(text);
			if (!Number.isFinite(value) || value < 0 || value > max) {
				problems[key] = 'Not a number';
				return null;
			}
			return Math.round(value);
		};
		const kcal = number('kcal', 10000);
		const protein = number('protein', 1000);
		const minutes = number('minutes', 24 * 60);
		const url = String(draft.source).trim();
		if (url && !cleanUrl(url)) problems.source = 'Not a web address';
		this.problems = problems;
		if (Object.keys(problems).length) return false;

		const id = editor.id ?? newId('m', new Set(data.meals.map((m) => m.id)));
		const before = data.meals.find((m) => m.id === id);
		// The field is its first source (cleared: that one goes); any others it has stay as they are.
		const first = url ? { name: before?.sources.find((s) => s.url === cleanUrl(url))?.name ?? '', url: cleanUrl(url) } : null;
		const others = (before?.sources ?? []).slice(1).filter((source) => source.url !== first?.url);
		const sources = [...(first ? [first] : []), ...others];
		const meal = {
			id, name, groups: MEAL_GROUPS.filter((group) => draft.groups.includes(group)), kcal, protein, minutes,
			keeps: draft.keeps.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE), ingredients: [...draft.ingredients], steps: [...draft.steps],
			tip: draft.tip.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE), sources, archived: false,
		};
		this.#data.change((d) => {
			const index = d.meals.findIndex((m) => m.id === id);
			if (index === -1) d.meals.push(meal);
			else d.meals[index] = meal;
		});
		this.#data.planToday(this.#clock.today); // a new meal may be today's pick now
		this.#toast.show(editor.id ? 'Saved' : `Added “${name}”`, { duration: 'short' });
		this.closeEditor();
		return true;
	}

	askDelete(id) {
		this.deleting = id;
	}

	confirmDelete() {
		const id = this.deleting;
		this.deleting = null;
		const meal = this.byId(id);
		if (!meal) return;
		const day = this.#clock.today;
		// Today's goals that chose it (it makes way for another): Undo chooses it again.
		const chose = (this.#data.data.days[day]?.goals ?? []).filter((e) => e.meal === id && e.chosen && !e.done).map((e) => e.id);
		const flip = (archived) => {
			this.#data.change((d) => {
				d.meals = d.meals.map((m) => (m.id === id ? { ...m, archived } : m));
				if (archived || day !== this.#clock.today) return;
				for (const entry of d.days[day]?.goals ?? []) if (chose.includes(entry.id) && !entry.done) Object.assign(entry, { meal: id, chosen: true });
			});
			this.#data.planToday(this.#clock.today);
		};
		flip(true);
		if (this.shown === id) this.shown = null;
		this.closeEditor();
		this.#toast.show(`Deleted “${meal.name}”`, { action: { label: 'Undo', onTap: () => flip(false) } });
	}

	cancelDelete() {
		this.deleting = null;
	}

	get today() {
		return this.#clock.today;
	}
}
