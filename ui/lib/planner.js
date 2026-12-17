/**
 * The planner: Troha building the day: which goals land, and a meal goal with the
 * meal Troha picked for it. Deterministic: the plan
 * is worked out from the goals and meals and what happened before, so the
 * same data always gives the same plan, and today's is simply built again whenever a
 * profile opens or something changes (keeping what happened today: planDay's `facts`).
 * Past days stay as they were (data.days): they happened.
 *
 *   A goal with a pattern (lib/schedule.js) lands on the days it marks.
 *   A goal with times ("3 times a week") lands on days Troha picks in its period (Monday
 *     to Sunday, or a calendar month): that many, spread out. A day that passes without
 *     the goal done is made up on the first free day left in the period, so the count
 *     still gets done. Without `repeat`, only the first period (the one its startDate is
 *     in) counts.
 *   A meal goal gets a meal of its group: never one already on the plan that day,
 *     and not one had lately (the last few days, as many as the group's meals allow);
 *     among the rest, at random. "Something else" is a choice, kept as one (`chosen`).
 *
 * Random, but repeatable: each choice is seeded by the day and what's chosen, so the
 * same data plans the same day the same way (and tests can rely on it).
 */

import { addDaysToKey, daysBetween, fromKey, mondayKeyOf } from './dates.js';
import { landsOn } from './schedule.js';

const RECENT_DAYS = 14; // meals had in the last this many days count as "lately"

// ---------- Randomness ----------

/** A random number source (0 ≤ x < 1) seeded by `seed` (text): the same seed, the same numbers. */
export function seededRandom(seed) {
	let h = 1779033703 ^ seed.length;
	for (let i = 0; i < seed.length; i += 1) {
		h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
		h = (h << 13) | (h >>> 19);
	}
	let state = h >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

// ---------- Periods ----------

/** The period `day` is in: { start, end } (a week: Monday to Sunday; a month: the 1st to its last day). */
export function periodOf(day, period) {
	if (period === 'month') {
		const start = `${day.slice(0, 8)}01`;
		const next = fromKey(start);
		next.setMonth(next.getMonth() + 1);
		next.setDate(0);
		return { start, end: addDaysToKey(start, next.getDate() - 1) };
	}
	const start = mondayKeyOf(day);
	return { start, end: addDaysToKey(start, 6) };
}

/** Whether a times goal counts in the period starting `start` (its dates; without repeat, only its first period). */
function periodCounts(goal, { start, end }) {
	if (end < goal.startDate || (goal.endDate && start > goal.endDate)) return false;
	return goal.times.repeat || periodOf(goal.startDate, goal.times.period).start === start;
}

/** The days of a period a times goal can land on, from `from` on (its own dates too). */
function openDays(goal, { start, end }, from) {
	const first = [start, goal.startDate, from].sort().at(-1);
	const last = goal.endDate && goal.endDate < end ? goal.endDate : end;
	const days = [];
	for (let day = first; day <= last; day = addDaysToKey(day, 1)) days.push(day);
	return days;
}

/**
 * `count` of `days`, spread out: the days are cut into `count` even stretches and one
 * picked at random in each (so never all bunched up, and never the same every period).
 */
export function spreadPick(days, count, random) {
	if (count >= days.length) return [...days];
	const picked = [];
	for (let i = 0; i < count; i += 1) {
		const from = Math.floor((i * days.length) / count);
		const to = Math.floor(((i + 1) * days.length) / count);
		picked.push(days[from + Math.floor(random() * (to - from))]);
	}
	return picked;
}

/**
 * The days a times goal lands on in the period `day` is in, seen from `today`. Worked
 * out afresh each time, the same way every time (nothing is kept but what happened):
 *   its days: `count` of the period's days, spread out, seeded by the goal and the period;
 *   before today: the days it was done on (they count toward `count`);
 *   from today on: as many as are still to do. Its own days first; a day that passed
 *     undone is made up on the first free days from today, as long as the period lasts.
 * @returns the period's days (sorted), or [] if the goal doesn't count in this period.
 */
export function timesDays(goal, day, days, today = day) {
	const period = periodOf(day, goal.times.period);
	if (!periodCounts(goal, period)) return [];
	const own = spreadPick(openDays(goal, period, period.start), goal.times.count, seededRandom(`${goal.id}/${period.start}`)).sort();
	const entryOn = (key) => days[key]?.goals.find((entry) => entry.id === goal.id);
	const done = openDays(goal, period, period.start).filter((key) => key < today && entryOn(key)?.done);
	// A day it was skipped on isn't one of its days: it goes to another one, if there's one left.
	const open = (key) => !entryOn(key)?.skipped;
	const ahead = openDays(goal, period, today).filter(open);
	const left = Math.max(0, goal.times.count - done.length);
	const coming = [...own.filter((key) => key >= today && open(key)), ...ahead.filter((key) => !own.includes(key))].slice(0, left);
	return [...done, ...coming].sort();
}

// ---------- Days ----------

/** Whether `goal` lands on `day` (archived ones never), seen from `today` (times goals: see timesDays). */
function landsToday(goal, day, data, today = day) {
	if (goal.archived) return false;
	if (!goal.times) return landsOn(goal, day);
	return timesDays(goal, day, data.days, today).includes(day);
}

/** The meals had (planned) on each of the RECENT_DAYS days before `day`: Map(meal id -> latest day). */
function recentMeals(days, day) {
	const recent = new Map();
	for (let back = RECENT_DAYS; back >= 1; back -= 1) {
		const key = addDaysToKey(day, -back);
		for (const goal of days[key]?.goals ?? []) if (goal.meal) recent.set(goal.meal, key);
	}
	return recent;
}

/**
 * A meal of `group`: not one in `taken` (on the plan already that day), not one had
 * lately if it can be helped (the most recent ones go first: as many as the group can
 * spare), else at random. Null if the group has none.
 */
function pickMeal(meals, group, recent, taken, random) {
	const candidates = meals.filter((meal) => !meal.archived && meal.groups.includes(group) && !taken.has(meal.id));
	if (!candidates.length) return null;
	// Never had lately first; then the longest ago.
	const lastHad = (meal) => recent.get(meal.id) ?? '';
	const oldest = candidates.map(lastHad).sort()[0];
	const fresh = candidates.filter((meal) => lastHad(meal) === oldest);
	return fresh[Math.floor(random() * fresh.length)].id;
}

/**
 * "Something else": the meal after `current` in the group's own order for `seed` (a
 * shuffle, the same every time), passing over those in `taken`. Tapped again and again,
 * it goes round every meal of the group. Null if there's no other.
 */
export function nextMeal(meals, group, current, taken, seed) {
	const order = meals.filter((meal) => !meal.archived && meal.groups.includes(group))
		.map((meal) => ({ id: meal.id, key: seededRandom(`${seed}/${meal.id}`)() }))
		.sort((a, b) => a.key - b.key || (a.id < b.id ? -1 : 1))
		.map((meal) => meal.id);
	const at = order.indexOf(current); // -1 (not of the group any more): from the first
	for (let step = 1; step <= order.length; step += 1) {
		const id = order[(at + step) % order.length];
		if (id !== current && !taken.has(id)) return id;
	}
	return null;
}

/**
 * The plan for `day`: { goals: [{ id, done, meal, chosen, value }] }, the goals that land
 * on it in their order, a meal goal with the meal picked for it, built afresh from the
 * goals and meals as they are and the days before it: the same data always plans the same
 * day the same way. `today`: when it's planned from (a day to come, planned ahead as a
 * look: see planAhead).
 *
 * `facts`: the day's record so far (today, planned before): what happened is kept: ticks,
 * values, skips, meals chosen with "Something else" and those of goals done (eaten); a goal
 * that no longer lands stays if it was done, skipped or has a value. Either way the goals
 * keep their order (one skipped or done doesn't jump to the end when the day is built again).
 */
export function planDay(data, day, today = day, facts = null) {
	const old = new Map((facts?.goals ?? []).map((goal) => [goal.id, goal]));
	const groupOf = new Map(data.goals.map((goal) => [goal.id, goal.meal]));
	const known = (id) => data.meals.some((meal) => meal.id === id);
	// Still there, and still of the goal's group (its group may have been changed since).
	const fits = (entry) => data.meals.some((meal) => meal.id === entry.meal && !meal.archived && meal.groups.includes(groupOf.get(entry.id)));
	// A meal stays if its goal is done (it was eaten: so it stays even if the meal is deleted
	// since, as on the days before), or it was chosen and it still fits.
	const keeps = (entry) => Boolean(entry?.meal && (entry.done ? known(entry.meal) : entry.chosen && fits(entry)));
	// Those are taken first: nothing else that day gets them.
	const taken = new Set([...old.values()].filter(keeps).map((entry) => entry.meal));
	const recent = recentMeals(data.days, day);
	const goals = data.goals.filter((goal) => landsToday(goal, day, data, today)).map((goal) => {
		const before = old.get(goal.id);
		let meal = null;
		let chosen = false;
		if (goal.meal && keeps(before)) {
			meal = before.meal;
			chosen = before.chosen;
		} else if (goal.meal) {
			meal = pickMeal(data.meals, goal.meal, recent, taken, seededRandom(`${day}/${goal.id}`));
			if (meal) taken.add(meal);
		}
		return { id: goal.id, done: before?.done ?? false, skipped: before?.skipped ?? false, meal, chosen, value: before?.value ?? null };
	});
	const happened = (goal) => goal.done || goal.skipped || goal.value !== null;
	for (const goal of old.values()) if (!goals.some((planned) => planned.id === goal.id) && happened(goal)) goals.push(goal);
	const order = new Map(data.goals.map((goal, i) => [goal.id, i]));
	const at = (entry) => order.get(entry.id) ?? data.goals.length; // a goal gone altogether: last
	return { goals: goals.sort((a, b) => at(a) - at(b)) };
}

/**
 * The days from `today` on, `count` of them, as they'd be planned (today's as it is):
 * [{ day, goals }], for a look ahead (the shopping list). Nothing in `data` changes.
 */
export function planAhead(data, today, count) {
	const days = { ...data.days };
	const copy = { ...data, days };
	return daysFrom(today, addDaysToKey(today, count - 1)).map((day) => {
		if (!days[day] || day > today) days[day] = planDay(copy, day, today);
		return { day, goals: days[day].goals };
	});
}

/** Days from `from` to `to`, both included. */
export function daysFrom(from, to) {
	const count = daysBetween(fromKey(from), fromKey(to));
	return [...Array(Math.max(0, count + 1)).keys()].map((i) => addDaysToKey(from, i));
}
