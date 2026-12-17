
/**
 * When a goal is due. A goal's schedule is a pattern of days marked on a calendar:
 *   { startDate: "2026-12-07", pattern: "1001000", endDate: "2027-06-30" }
 * The pattern runs from startDate (the earliest day marked), one character a day ("1":
 * the goal lands on that day, "0": it doesn't), up to the last day marked; then it
 * repeats, over and over, until endDate (included; null: for good). So Mondays and
 * Thursdays is "1001000" from a Monday; every other day is "10"; every 2nd week's Monday
 * is "10000000000000".
 *
 * On the calendar (the goal editor), each day is unmarked, marked "lands" or marked
 * "doesn't": the earliest and latest marks (of either kind) set the pattern's ends, and
 * the unmarked days between them count as "doesn't".
 *
 * Or monthly: { startDate, pattern: "1", monthDay: 20, endDate } lands on that day of
 * every month from startDate (a month without it, e.g. the 31st in April: its last day).
 */

import { addDaysToKey, daysBetween, fromKey, isoWeekday } from './dates.js';

/** The longest pattern: a year and a bit (53 weeks). */
export const MAX_PATTERN = 371;
const MAX_WEEKS_SPELLED = 3; // weeks taking turns are spelled out, each in turn, up to this many

/** True if the schedule (startDate, pattern or monthDay, endDate) lands on `day` (a day key), archived or not. */
export function landsOn({ startDate, pattern, monthDay = null, endDate }, day) {
	if (day < startDate) return false;
	if (endDate && day > endDate) return false;
	if (monthDay) return Number(day.slice(8)) === Math.min(monthDay, daysInMonth(day));
	const offset = daysBetween(fromKey(startDate), fromKey(day));
	return pattern[offset % pattern.length] === '1';
}

/**
 * The calendar's marks for a schedule: { [day]: true (lands) | false (doesn't) }, one
 * pattern's worth from its start, every day of it marked: what's saved, shown as it is
 * (scheduleOf(marksOf(goal)) gives the same schedule back).
 */
export function marksOf({ startDate, pattern, monthDay = null }) {
	if (monthDay) {
		// The first day it lands on (its start may be before it: "from today, on the 20th").
		let day = startDate;
		while (!landsOn({ startDate, pattern, monthDay }, day)) day = addDaysToKey(day, 1);
		return { [day]: true };
	}
	const marks = {};
	for (let i = 0; i < pattern.length; i += 1) {
		marks[addDaysToKey(startDate, i)] = pattern[i] === '1';
	}
	return marks;
}

/**
 * The schedule the calendar's marks make: { startDate, pattern }, or with `monthly`
 * { startDate, pattern: "1", monthDay } (the earliest day marked "lands" sets it), or
 * a reason it can't be one: { problem }.
 */
export function scheduleOf(marks, monthly = false) {
	if (monthly) {
		const first = Object.keys(marks).sort().find((day) => marks[day]);
		if (!first) return { problem: 'Mark the day of the month it lands on' };
		return { startDate: first, pattern: '1', monthDay: Number(first.slice(8)) };
	}
	const days = Object.keys(marks).sort();
	if (!days.some((day) => marks[day])) return { problem: 'Mark at least one day it lands on' };
	const startDate = days[0];
	const length = daysBetween(fromKey(startDate), fromKey(days.at(-1))) + 1;
	if (length > MAX_PATTERN) return { problem: `A pattern can be at most ${MAX_PATTERN / 7} weeks long` };
	let pattern = '';
	for (let i = 0; i < length; i += 1) pattern += marks[addDaysToKey(startDate, i)] ? '1' : '0';
	return { startDate, pattern };
}

/**
 * An older Troha's schedule (weekdays, every N weeks, from startDate: weeks counted from
 * startDate's week) as a pattern. Exactly the same days: N weeks from startDate, with
 * the weekdays lit in the weeks that count.
 */
export function patternFromWeekdays(days, everyWeeks, startDate) {
	const start = fromKey(startDate);
	const mondayOffset = isoWeekday(start) - 1; // days since the Monday of startDate's week
	let pattern = '';
	for (let i = 0; i < 7 * everyWeeks; i += 1) {
		const week = Math.floor((mondayOffset + i) / 7);
		const weekday = ((mondayOffset + i) % 7) + 1;
		pattern += week % everyWeeks === 0 && days.includes(weekday) ? '1' : '0';
	}
	return pattern;
}

/**
 * Short words for a schedule, e.g. "Mon, Thu", "Mon, Thu · every 2 weeks", "Mon, Wed,
 * Fri / Tue, Thu" (weeks taking turns), "Every other day", "3 days in every 10".
 * @param {{startDate: string, pattern: string}} goal
 * @param {string[]} dayNames short weekday names, Monday first
 */
export function describeSchedule({ startDate, pattern, monthDay = null }, dayNames) {
	if (monthDay) return `Monthly on the ${ordinal(monthDay)}`;
	const on = [...pattern].filter((c) => c === '1').length;
	if (pattern.length === 1 || on === pattern.length) return 'Every day';
	if (pattern === '10' || pattern === '01') return 'Every other day';
	if (pattern.length % 7 === 0) {
		const weeks = pattern.length / 7;
		const weekdaysOf = (week) => {
			const set = new Set();
			for (let i = week * 7; i < week * 7 + 7; i += 1) {
				if (pattern[i] === '1') set.add(isoWeekday(fromKey(addDaysToKey(startDate, i))));
			}
			return [...set].sort((a, b) => a - b);
		};
		const lit = [...Array(weeks).keys()].map(weekdaysOf);
		const busy = lit.filter((days) => days.length);
		const same = busy.every((days) => days.join() === busy[0].join());
		if (same && (busy.length === 1 || busy.length === weeks)) {
			const days = busy[0];
			const text = days.join('') === '12345' ? 'Weekdays' : days.join('') === '67' ? 'Weekends'
				: days.map((day) => dayNames[day - 1]).join(', ');
			const every = busy.length === weeks ? 1 : weeks;
			return every > 1 ? `${text} · every ${every} weeks` : text;
		}
		// Weeks taking turns (a few, Monday to Sunday): each week's days, e.g. "Mon, Wed, Fri / Tue, Thu".
		if (weeks <= MAX_WEEKS_SPELLED && busy.length === weeks && isoWeekday(fromKey(startDate)) === 1) {
			return lit.map((days) => days.map((day) => dayNames[day - 1]).join(', ')).join(' / ');
		}
	}
	return `${on} ${on === 1 ? 'day' : 'days'} in every ${pattern.length}`;
}

/** How many days `day`'s month has. */
function daysInMonth(day) {
	return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0).getDate();
}

/** "3 times a week", "Twice a month", "Once, the week it starts" (without repeat: only its first period). */
export function describeTimes({ count, period, repeat }) {
	const times = count === 1 ? 'Once' : count === 2 ? 'Twice' : `${count} times`;
	return repeat ? `${times} a ${period}` : `${times}, the ${period} it starts`;
}

/** 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd". */
function ordinal(n) {
	const tens = n % 100;
	const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] ?? 'th';
	return `${n}${suffix}`;
}

/**
 * A goal's coming week, for its card's week strip: for each weekday, Monday first,
 * whether it lands that day the next time it comes, from today (today included) or,
 * one that hasn't started yet, from its first day. A weekly schedule shows its
 * weekdays; any other, the next seven days; days after it ends don't count.
 * @returns {boolean[]} 7 of them
 */
export function comingWeek(goal, today) {
	const from = goal.startDate > today ? goal.startDate : today;
	const weekday = isoWeekday(fromKey(from)); // 1 (Monday) to 7
	return [...Array(7).keys()].map((i) => landsOn(goal, addDaysToKey(from, (i + 1 - weekday + 7) % 7)));
}
