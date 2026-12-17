import assert from 'node:assert/strict';
import test from 'node:test';
import { addDaysToKey } from '../../ui/lib/dates.js';
import { correlation, goalDaily, relations, streakOf, trendOf } from '../../ui/lib/insights.js';

const TODAY = '2026-12-07';
const day = (back) => addDaysToKey(TODAY, -back);

const dayOf = (goals) => ({ goals: goals.map(([id, done, value = null]) => ({ id, done, meal: null, chosen: false, value })) });

test("a goal's streak: done days in a row, today not breaking it until it's over", () => {
	const days = {
		[day(5)]: dayOf([['g', false]]),
		[day(4)]: dayOf([['g', true]]),
		[day(3)]: dayOf([]),                     // it didn't land: passed over
		// day(2): no record (Troha was off): passed over
		[day(1)]: dayOf([['g', true]]),
		[TODAY]: dayOf([['g', false]]),
	};
	assert.deepEqual(streakOf('g', days, TODAY), { count: 2, atRisk: true });
	days[TODAY].goals[0].done = true;
	assert.deepEqual(streakOf('g', days, TODAY), { count: 3, atRisk: false });
	assert.deepEqual(streakOf('other', days, TODAY), { count: 0, atRisk: false });
	assert.deepEqual(streakOf('g', {}, TODAY), { count: 0, atRisk: false });
});

test("a goal's trend: the line through its values, once there are enough", () => {
	const days = {};
	for (let back = 20; back >= 0; back -= 2) days[day(back)] = dayOf([['w', true, 80 - (20 - back) * 0.1]]); // −0.1 a day
	const daily = goalDaily('w', days);
	const trend = trendOf(daily, TODAY);
	assert.ok(Math.abs(trend.perWeek + 0.7) < 1e-9 && Math.abs(trend.change + 2) < 1e-9 && trend.span === 20);
	assert.equal(trendOf(new Map([...daily].slice(-3)), TODAY), null, 'three values: not enough');
	assert.equal(trendOf(new Map([...daily].slice(-4)), TODAY), null, 'six days apart: too short');
});

test("a goal's values: one a day, numbers only", () => {
	const days = {
		[TODAY]: dayOf([['w', true, 71], ['n', false, 'a note']]),
		[day(1)]: dayOf([['w', true, null]]),
	};
	assert.deepEqual([...goalDaily('w', days)], [[TODAY, 71]]);
	assert.equal(goalDaily('n', days).size, 0);
});

test('metrics that go together: the same day, or one the day after the other', () => {
	assert.equal(correlation([[1, 2], [2, 4], [3, 6]]), 1);
	assert.equal(correlation([[1, 5], [2, 5], [3, 5]]), null, 'one never changes');
	const calories = new Map();
	const weight = new Map();
	const steps = new Map();
	for (let back = 30; back >= 0; back -= 1) {
		const kcal = 1800 + ((back * 7919) % 600); // ups and downs
		calories.set(day(back), kcal);
		weight.set(day(back - 1), 80 + kcal / 1000); // the next day's weight follows
		steps.set(day(back), 5000 + ((back * 104729) % 3000)); // unrelated
	}
	const found = relations(new Map([['kcal', calories], ['kg', weight], ['steps', steps]]));
	assert.equal(found.length, 1);
	assert.deepEqual({ ...found[0], r: Math.round(found[0].r * 100) / 100 }, { a: 'kcal', b: 'kg', lag: 1, r: 1, days: 31 });
});

test("a day skipped neither keeps a streak nor breaks it", () => {
	const days = {
		[day(3)]: dayOf([['g', true]]),
		[day(2)]: { goals: [{ id: 'g', done: false, skipped: true, meal: null, chosen: false, value: null }] },
		[day(1)]: dayOf([['g', true]]),
		[TODAY]: { goals: [{ id: 'g', done: false, skipped: true, meal: null, chosen: false, value: null }] },
	};
	assert.deepEqual(streakOf('g', days, TODAY), { count: 2, atRisk: false });
});
