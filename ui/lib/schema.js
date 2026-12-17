/**
 * The shape of a profile's data, and cleanData(): whatever is read from the data file
 * is made to fit it (anything missing, malformed or impossible is dropped or set to a
 * safe default), so the rest of the UI never has to doubt it. The file may come from
 * an older or newer Troha, or have been loaded from a hand-written profile.
 *
 * All of it is sealed under the PIN (core/src/vault.rs): there's no other layer.
 *
 *   {
 *     version,
 *     settings:   { theme, brightness, screen, phone, nightTime: {from, until}, sleepTime: {from, until} },
 *     goals:      [{ id, name, color, priority, about, links: [urls], input, unit, decimals, meal,
 *                    private, cover, startDate, pattern, monthDay, endDate, times, archived }]
 *                 what to get done: ticked done (or not) each day it lands, and what helps doing it:
 *                 about (instructions, several lines), links (shown as QR codes), a meal (a meal group:
 *                 Troha picks one of it each day), and a value to note down (input 'number' with its
 *                 unit and decimals, or 'text'; 'none': nothing), always optional. When: a pattern of
 *                 days (lib/schedule.js), or times: { count, period: 'week' | 'month', repeat } ("3
 *                 times a week": Troha picks the days, lib/planner.js; repeat: every period from
 *                 startDate, else only the first one). Private: its name and what it has show only
 *                 once it's opened (its pop-up, editor, phone page); anywhere else it's its cover
 *                 name ("Private" if none): see shownName
 *     meals:      [{ id, name, groups: [MEAL_GROUPS], kcal, protein, minutes, keeps, ingredients: [lines],
 *                    steps: [lines], tip, sources: [{ name, url }], archived }]
 *     days:       { "YYYY-MM-DD": { goals: [{ id, done, skipped, meal (meal id or null), chosen, value }] } }
 *                 what the day was planned as (lib/planner.js), and what was done and entered (chosen:
 *                 the meal was picked with "Something else"; skipped: not done, not missed either). Today's is built again from the rest
 *                 whenever anything changes, keeping what happened; past days stay as they were, and
 *                 can still be changed
 *   }
 *
 * Version 2 had activities apart from goals (a goal held several): a goal is now one
 * thing. Such a file is turned into this shape as it's read (mergeActivities): a goal
 * with one activity takes it in; one with several becomes a goal for each (each with the
 * goal's schedule, colour and priority), and its days follow.
 */

import { MAX_PATTERN, patternFromWeekdays } from './schedule.js';

const SCHEMA_VERSION = 3;
export const COLORS = ['sky', 'pistachio', 'peach', 'lilac', 'butter', 'mint', 'blush', 'periwinkle'];
export const PRIORITIES = ['low', 'medium', 'high'];
export const INPUTS = ['none', 'number', 'text'];
export const MEAL_GROUPS = ['breakfast', 'lunch', 'dinner', 'dessert'];
export const PERIODS = ['week', 'month'];
export const MAX_TITLE = 60;
export const MAX_UNIT = 12;
export const MAX_ABOUT = 2000;
export const MAX_LINE = 200;     // an ingredient or a step
export const MAX_LINES = 40;     // ingredients or steps
export const MAX_TEXT_VALUE = 500;
export const MAX_URL = 2000;     // bytes (UTF-8): a QR code holds 2331 at its error correction
export const MAX_LINKS = 50;
export const MAX_DECIMALS = 4;
export const MAX_TIMES = 31;
const MAX_EVERY_WEEKS = 52; // an older file's "every N weeks" (a 52-week pattern fits MAX_PATTERN)
const FALLBACK_START = '2000-01-03'; // a Monday long ago: "has always been on"

const SETTING_CHOICES = {
	theme: [['light', 'dark', 'auto'], 'auto'],
	brightness: [['bright', 'dim', 'auto'], 'auto'],
	screen: [['never', 'idle', 'auto'], 'auto'],
	phone: [['on', 'off'], 'on'], // the hub: forms on a phone, opened from Troha's QR codes
};
const TIME_RANGES = { nightTime: { from: '20:00', until: '07:00' }, sleepTime: { from: '22:00', until: '07:00' } };

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PATTERN = /^[01]+$/;

// ---------- Checks ----------

const isId = (value) => typeof value === 'string' && ID.test(value);
const isTime = (value) => typeof value === 'string' && TIME.test(value);
const isInt = (value) => Number.isInteger(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const list = (value) => (Array.isArray(value) ? value : []);
const oneOf = (value, choices, fallback) => (choices.includes(value) ? value : fallback);

/** True for a real day written "YYYY-MM-DD" (not 31 February). */
export function isDay(value) {
	if (typeof value !== 'string' || !DAY.test(value)) return false;
	const [y, m, d] = value.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Text trimmed to `max` characters (and to one line); '' for anything that isn't text. */
function cleanText(value, max) {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** A web address (http or https), trimmed; '' for anything else. */
export function cleanUrl(value) {
	if (typeof value !== 'string') return '';
	const url = value.trim();
	if (new TextEncoder().encode(url).length > MAX_URL || /\s/.test(url)) return '';
	try {
		const parsed = new URL(url);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : '';
	} catch {
		return '';
	}
}

/** The ids in `raw`, without repeats, in order (only those in `known`, if given). */
function ids(raw, known = null) {
	return [...new Set(list(raw).filter((id) => isId(id) && (!known || known.has(id))))];
}

/** A new id, unlike any in `taken`. */
export function newId(prefix, taken = new Set()) {
	for (;;) {
		const id = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
		if (!taken.has(id)) return id;
	}
}

/** Text of several lines (each tidied, at most `max` characters in all); '' for anything that isn't text. */
export function cleanBlock(value, max) {
	if (typeof value !== 'string') return '';
	return value.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

/** Lines of text (each one line, at most MAX_LINE), the empty ones dropped. */
function cleanLines(value) {
	return list(value).map((line) => cleanText(line, MAX_LINE)).filter(Boolean).slice(0, MAX_LINES);
}

const numberOrNull = (value, min, max) => (isNumber(value) && value >= min && value <= max ? value : null);

// ---------- The data ----------

export function cleanData(raw) {
	const data = mergeActivities(object(raw));
	const meals = uniqueById(list(data.meals).map(cleanMeal));
	const goals = uniqueById(list(data.goals).map(cleanGoal));
	const goalIds = new Set(goals.map((goal) => goal.id));
	return {
		version: SCHEMA_VERSION,
		settings: cleanSettings(data.settings),
		goals,
		meals,
		days: cleanDays(data.days, goalIds, new Set(meals.map((meal) => meal.id))),
	};
}

/**
 * A version 2 file (goals holding activities) in this shape: a goal with one activity
 * takes it in (its instructions, links, meal, value); one with several becomes a goal
 * for each, named for it, with the goal's schedule, colour and priority (the first keeps
 * the goal's id); one with none stays as it is. Days follow: each activity's record
 * becomes its goal's, done as the goal was. Anything else is left for the cleaning.
 */
function mergeActivities(data) {
	if (!Array.isArray(data.activities) || (isInt(data.version) && data.version >= 3)) return data;
	const activities = new Map(data.activities.filter((a) => isId(a?.id) && a.archived !== true).map((a) => [a.id, a]));
	const taken = new Set(list(data.goals).map((goal) => goal?.id));
	const split = new Map(); // goal id -> [[activity id, new goal id]]
	const goals = list(data.goals).flatMap((raw) => {
		const goal = object(raw);
		const own = ids(goal.activities).filter((id) => activities.has(id));
		const content = (a) => ({ about: a.about, links: a.links, input: a.input, unit: a.unit, decimals: a.decimals, meal: a.meal });
		if (own.length <= 1) {
			split.set(goal.id, own.map((id) => [id, goal.id]));
			return [{ ...goal, ...(own.length ? content(activities.get(own[0])) : {}), activities: undefined }];
		}
		const made = own.map((id, i) => {
			if (i === 0) return [id, goal.id];
			let newIdText = `${goal.id}-${id}`.slice(0, 40);
			for (let n = 2; taken.has(newIdText); n += 1) newIdText = `${goal.id}-${id}`.slice(0, 36) + `-${n}`;
			taken.add(newIdText);
			return [id, newIdText];
		});
		split.set(goal.id, made);
		return made.map(([activityId, id]) => ({
			...goal, id, name: activities.get(activityId).name || goal.name, ...content(activities.get(activityId)), activities: undefined,
		}));
	});
	const days = {};
	for (const [key, value] of Object.entries(object(data.days))) {
		days[key] = {
			goals: list(object(value).goals).flatMap((raw) => {
				const entry = object(raw);
				const made = split.get(entry.id);
				if (!made) return [entry];
				if (!made.length) return [{ id: entry.id, done: entry.done }];
				const items = new Map(list(entry.activities).map((item) => [object(item).id, object(item)]));
				// The goal itself (its first part) stays on the day, as it was ticked, whatever its record.
				return made.filter(([activityId, id]) => items.has(activityId) || id === entry.id).map(([activityId, id]) => {
					const item = items.get(activityId) ?? {};
					return { id, done: entry.done, meal: item.meal, chosen: item.chosen, value: item.value };
				});
			}),
		};
	}
	return { ...data, goals, days, activities: undefined };
}

function cleanSettings(raw) {
	const settings = object(raw);
	const result = {};
	for (const [key, [choices, fallback]] of Object.entries(SETTING_CHOICES)) result[key] = oneOf(settings[key], choices, fallback);
	for (const [key, fallback] of Object.entries(TIME_RANGES)) {
		const range = object(settings[key]);
		result[key] = isTime(range.from) && isTime(range.until) ? { from: range.from, until: range.until } : { ...fallback };
	}
	return result;
}

function cleanGoal(raw) {
	const goal = object(raw);
	if (!isId(goal.id)) return null;
	const start = isDay(goal.startDate) ? goal.startDate : FALLBACK_START;
	const input = oneOf(goal.input, INPUTS, 'none');
	return {
		id: goal.id,
		name: cleanText(goal.name ?? goal.title, MAX_TITLE),
		color: oneOf(goal.color, COLORS, COLORS[0]),
		priority: oneOf(goal.priority, PRIORITIES, 'medium'),
		about: cleanBlock(goal.about, MAX_ABOUT),
		links: [...new Set(list(goal.links).map(cleanUrl).filter(Boolean))].slice(0, MAX_LINKS),
		input,
		unit: input === 'number' ? cleanText(goal.unit, MAX_UNIT) : '',
		decimals: input === 'number' && isInt(goal.decimals) && goal.decimals >= 0 && goal.decimals <= MAX_DECIMALS ? goal.decimals : 0,
		meal: oneOf(goal.meal, MEAL_GROUPS, null),
		private: goal.private === true,
		cover: goal.private === true ? cleanText(goal.cover, MAX_TITLE) : '',
		startDate: start,
		pattern: cleanPattern(goal, start),
		monthDay: Number.isInteger(goal.monthDay) && goal.monthDay >= 1 && goal.monthDay <= 31 ? goal.monthDay : null, // monthly
		endDate: isDay(goal.endDate) && goal.endDate >= start ? goal.endDate : null,
		times: cleanTimes(goal.times),
		archived: goal.archived === true,
	};
}

/**
 * The name a goal goes by where it isn't opened (a card, a tile, a list, a message): a
 * private goal's cover name, or "Private"; else its own.
 */
export function shownName(goal) {
	if (!goal) return 'Untitled';
	return goal.private ? goal.cover || PRIVATE_NAME : goal.name || 'Untitled';
}
export const PRIVATE_NAME = 'Private';

/** "N times a period": { count, period, repeat }, or null (the pattern says when). */
function cleanTimes(raw) {
	if (!raw || typeof raw !== 'object') return null;
	const most = raw.period === 'month' ? MAX_TIMES : 7;
	if (!isInt(raw.count) || raw.count < 1 || raw.count > most || !PERIODS.includes(raw.period)) return null;
	return { count: raw.count, period: raw.period, repeat: raw.repeat !== false };
}

/**
 * A goal's pattern: "1" and "0", landing at least once (never "never due"); an older
 * file's weekdays + every N weeks are turned into one; nothing usable: every day.
 */
function cleanPattern(goal, start) {
	if (typeof goal.pattern === 'string' && PATTERN.test(goal.pattern) && goal.pattern.length <= MAX_PATTERN && goal.pattern.includes('1')) {
		return goal.pattern;
	}
	const days = [...new Set(list(goal.days).filter((day) => isInt(day) && day >= 1 && day <= 7))];
	if (!days.length) return '1';
	const every = isInt(goal.everyWeeks) && goal.everyWeeks >= 1 && goal.everyWeeks <= MAX_EVERY_WEEKS ? goal.everyWeeks : 1;
	if (days.length === 7 && every === 1) return '1';
	return patternFromWeekdays(days, every, start);
}

function cleanMeal(raw) {
	const meal = object(raw);
	if (!isId(meal.id)) return null;
	const groups = [...new Set(list(meal.groups ?? meal.meals).filter((group) => MEAL_GROUPS.includes(group)))];
	return {
		id: meal.id,
		name: cleanText(meal.name, MAX_TITLE),
		groups: groups.length ? groups : [MEAL_GROUPS[0]],
		kcal: numberOrNull(meal.kcal, 0, 10000),
		protein: numberOrNull(meal.protein, 0, 1000),
		minutes: numberOrNull(meal.minutes, 0, 24 * 60),
		keeps: cleanText(meal.keeps, MAX_LINE),
		ingredients: cleanLines(meal.ingredients),
		steps: cleanLines(meal.steps),
		tip: cleanText(meal.tip, MAX_LINE),
		sources: list(meal.sources).map((source) => ({ name: cleanText(object(source).name, MAX_TITLE * 2), url: cleanUrl(object(source).url) }))
			.filter((source) => source.name || source.url).slice(0, 10),
		archived: meal.archived === true,
	};
}

/** A planned day: its goals (known ones, once each), each with the meal picked for it and what was entered. */
function cleanDay(raw, goalIds = null, mealIds = null) {
	const day = object(raw);
	const goals = uniqueById(list(day.goals).map((entry) => {
		const goal = object(entry);
		if (!isId(goal.id) || (goalIds && !goalIds.has(goal.id))) return null;
		const meal = isId(goal.meal) && (!mealIds || mealIds.has(goal.meal)) ? goal.meal : null;
		return {
			id: goal.id,
			done: goal.done === true,
			// Skipped (ill, closed…): not done, not missed either.
			skipped: goal.done !== true && goal.skipped === true,
			meal,
			chosen: meal !== null && goal.chosen === true,
			value: isNumber(goal.value) ? goal.value
				: typeof goal.value === 'string' && goal.value.trim() ? cleanBlock(goal.value, MAX_TEXT_VALUE) : null,
		};
	}));
	return { goals };
}

function cleanDays(raw, goalIds, mealIds) {
	const days = {};
	for (const [key, value] of Object.entries(object(raw))) {
		if (isDay(key)) days[key] = cleanDay(value, goalIds, mealIds);
	}
	return days;
}

function uniqueById(items) {
	const seen = new Set();
	return items.filter((item) => item && !seen.has(item.id) && seen.add(item.id));
}
