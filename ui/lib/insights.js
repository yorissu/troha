/**
 * Insights: what the records say, in a few plain numbers.
 *
 *   streakOf    a goal's days in a row (the days it landed and was done)
 *   goalDaily   a goal's number values, a day each
 *   trendOf     where a goal's values are heading: the straight line through them
 *   relations   goals whose values rise and fall together (the same day, or one the
 *               day after the other: calories one day, weight the next)
 *
 * Only facts about the records: two values moving together needn't mean one moves the
 * other, and the words on screen say so.
 */

import { addDaysToKey, daysBetween, fromKey } from './dates.js';

/** A trend needs values on this many days at least… */
const MIN_TREND_DAYS = 4;
/** …spread over a week at least. */
const MIN_TREND_SPAN = 7;
/** Two goals are compared over this many shared days at least. */
const MIN_PAIR_DAYS = 14;
/** How closely they must go together (|r|, 0 to 1) to be told. */
const PAIR_THRESHOLD = 0.5;
/** A streak looks back this far at most. */
const STREAK_DAYS = 3 * 366;

/** A goal's number values, a day each: Map(day -> value), in day order. */
export function goalDaily(goalId, days) {
	const daily = new Map();
	for (const day of Object.keys(days).sort()) {
		const entry = days[day].goals.find((goal) => goal.id === goalId);
		if (typeof entry?.value === 'number') daily.set(day, entry.value);
	}
	return daily;
}

/**
 * A goal's streak: how many of the days it landed it was done in a row, back from
 * today (today counts once done; not done yet, it doesn't break it: the day isn't
 * over). Days with no record (Troha wasn't running) are passed over.
 * @param {string} goalId
 * @param {Record<string, {goals: {id: string, done: boolean}[]}>} days  the day records (lib/schema.js)
 * @returns {{ count: number, atRisk: boolean }} atRisk: a streak of 2 or more, and today not done yet
 */
export function streakOf(goalId, days, today) {
	let count = 0;
	let atRisk = false;
	const oldest = Object.keys(days).reduce((min, key) => (key < min ? key : min), today);
	for (let back = 0; back < STREAK_DAYS; back += 1) {
		const day = addDaysToKey(today, -back);
		if (day < oldest) break; // nothing older
		const record = days[day];
		const entry = record?.goals.find((goal) => goal.id === goalId);
		if (!entry || entry.skipped) continue; // skipped: neither kept nor broken
		if (entry.done) count += 1;
		else if (back === 0) atRisk = true;
		else break;
	}
	return { count, atRisk: atRisk && count >= 2 };
}

/**
 * Where a goal's values are heading over the last `window` days (today included): the
 * least-squares line through its daily values. Null without enough of them (values on
 * MIN_TREND_DAYS days, over MIN_TREND_SPAN days).
 * @param {Map<string, number>} daily
 * @returns {{ change: number, perWeek: number, span: number } | null}
 *   change: the line's rise from the first of those days to the last; span: days between them
 */
export function trendOf(daily, today, window = 28) {
	const first = addDaysToKey(today, -(window - 1));
	const points = [...daily].filter(([day, value]) => day >= first && day <= today && value !== null)
		.map(([day, value]) => [daysBetween(fromKey(first), fromKey(day)), value])
		.sort((a, b) => a[0] - b[0]);
	if (points.length < MIN_TREND_DAYS) return null;
	const span = points.at(-1)[0] - points[0][0];
	if (span < MIN_TREND_SPAN) return null;
	const n = points.length;
	const meanX = points.reduce((sum, [x]) => sum + x, 0) / n;
	const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n;
	let sxy = 0;
	let sxx = 0;
	for (const [x, y] of points) {
		sxy += (x - meanX) * (y - meanY);
		sxx += (x - meanX) ** 2;
	}
	const slope = sxy / sxx; // per day
	return { change: slope * span, perWeek: slope * 7, span };
}

/** Pearson's r of paired numbers, or null (too few, or one side never changes). */
export function correlation(pairs) {
	const n = pairs.length;
	if (n < 3) return null;
	const meanA = pairs.reduce((sum, [a]) => sum + a, 0) / n;
	const meanB = pairs.reduce((sum, [, b]) => sum + b, 0) / n;
	let sab = 0;
	let saa = 0;
	let sbb = 0;
	for (const [a, b] of pairs) {
		sab += (a - meanA) * (b - meanB);
		saa += (a - meanA) ** 2;
		sbb += (b - meanB) ** 2;
	}
	if (!saa || !sbb) return null;
	return sab / Math.sqrt(saa * sbb);
}

/**
 * Goals whose values go together (not shown anywhere yet: for a weekly look back): for each pair, their daily values on the days both have
 * one (and, the other way, one goal's day with the other's next day), when there are
 * MIN_PAIR_DAYS such days or more and they go together closely enough (|r| at least
 * PAIR_THRESHOLD). The closest first.
 * @param {Map<string, Map<string, number>>} daily  goal id -> its daily values
 * @returns {Array<{ a: string, b: string, lag: 0|1, r: number, days: number }>}
 *   lag 1: a's day with b's next day (a first, b after)
 */
export function relations(daily) {
	const ids = [...daily.keys()];
	const found = [];
	for (let i = 0; i < ids.length; i += 1) {
		for (let j = 0; j < ids.length; j += 1) {
			if (i === j) continue;
			for (const lag of i < j ? [0, 1] : [1]) { // the same day once per pair; the day after both ways
				const pairs = [];
				for (const [day, value] of daily.get(ids[i])) {
					const other = daily.get(ids[j]).get(lag ? addDaysToKey(day, 1) : day);
					if (value !== null && other !== undefined && other !== null) pairs.push([value, other]);
				}
				if (pairs.length < MIN_PAIR_DAYS) continue;
				const r = correlation(pairs);
				if (r !== null && Math.abs(r) >= PAIR_THRESHOLD) found.push({ a: ids[i], b: ids[j], lag, r, days: pairs.length });
			}
		}
	}
	// One finding per pair of goals: the closest of its ways.
	const best = new Map();
	for (const item of found) {
		const key = [item.a, item.b].sort().join('|');
		if (!best.has(key) || Math.abs(item.r) > Math.abs(best.get(key).r)) best.set(key, item);
	}
	return [...best.values()].sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
}
