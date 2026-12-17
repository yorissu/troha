
/**
 * Times of day and ranges of them ("HH:MM", wrapping past midnight, e.g. 22:00–07:00),
 * as the night and the sleep time use them. The sleep time always lies inside the
 * night (the screen goes off within the dim hours); picking keeps it so.
 */

import { minutesAfter, minutesOf, pad } from './dates.js';

/** True if `time` lies within `range` (both ends included), going forward from its start. */
export function within(time, range) {
	const start = minutesOf(range.from);
	return minutesAfter(start, minutesOf(time)) <= minutesAfter(start, minutesOf(range.until));
}

/** `sleep` moved inside `night`: an end outside it becomes the night's own end. */
export function fitInside(night, sleep) {
	const from = within(sleep.from, night) ? sleep.from : night.from;
	let until = within(sleep.until, night) ? sleep.until : night.until;
	const start = minutesOf(night.from);
	if (minutesAfter(start, minutesOf(from)) > minutesAfter(start, minutesOf(until))) until = night.until; // ends before it starts
	return { from, until };
}

/** The times a sleep time's end may be picked from: inside the night, and not past its other end. */
export function sleepLimit(night, sleep, end) {
	return end === 'from' ? { from: night.from, until: sleep.until } : { from: sleep.from, until: night.until };
}

/** How long a range lasts, e.g. "9 h 30 min". */
export function rangeLength(range) {
	const minutes = minutesAfter(minutesOf(range.from), minutesOf(range.until));
	const hours = Math.floor(minutes / 60);
	return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

/** "HH:MM" of hours and minutes. */
export function timeText(hour, minute) {
	return `${pad(hour)}:${pad(minute)}`;
}
