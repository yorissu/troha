
// Dates (ui/lib/dates.js), around the awkward days: month ends, leap years, the clocks changing.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDaysToKey, calendarDays, daysBetween, fromKey, isInTimeRange, mondayKeyOf, toKey } from '../../ui/lib/dates.js';

test('day keys go round months and leap years', () => {
	assert.equal(addDaysToKey('2028-02-28', 1), '2028-02-29');
	assert.equal(addDaysToKey('2027-02-28', 1), '2027-03-01');
	assert.equal(addDaysToKey('2026-12-31', 1), '2027-01-01');
	assert.equal(toKey(fromKey('2026-03-29')), '2026-03-29');
});

test('day and week counts ignore the clocks changing', () => {
	process.env.TZ = 'Europe/Vilnius';
	assert.equal(daysBetween(fromKey('2026-03-28'), fromKey('2026-03-30')), 2); // spring forward in between
	assert.equal(daysBetween(fromKey('2026-10-24'), fromKey('2026-10-26')), 2); // fall back in between
	assert.equal(mondayKeyOf('2026-03-29'), '2026-03-23'); // the Sunday the clocks go forward
	assert.equal(mondayKeyOf('2026-10-25'), '2026-10-19'); // the Sunday they go back
});

test('a calendar month starts on the Monday of its first week', () => {
	const days = calendarDays(fromKey('2026-12-15'), 6);
	assert.equal(days.length, 42);
	assert.equal(toKey(days[0]), '2026-11-30');
	assert.equal(days[0].getDay(), 1);
});

test('time ranges wrap past midnight', () => {
	assert.ok(isInTimeRange(new Date(2026, 0, 1, 6, 59), '22:00', '07:00'));
	assert.ok(!isInTimeRange(new Date(2026, 0, 1, 7, 0), '22:00', '07:00'));
	assert.ok(!isInTimeRange(new Date(2026, 0, 1, 7, 0), '07:00', '07:00')); // equal times: never
});
