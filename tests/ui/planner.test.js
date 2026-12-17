import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDaysToKey } from '../../ui/lib/dates.js';
import { daysFrom, nextMeal, periodOf, planAhead, planDay, spreadPick, seededRandom, timesDays } from '../../ui/lib/planner.js';
import { cleanData } from '../../ui/lib/schema.js';

const MONDAY = '2026-12-07';

function data({ goals = [], meals = [], days = {} } = {}) {
	return cleanData({ version: 3, goals, meals, days });
}

test('periods: Monday to Sunday, or the calendar month', () => {
	assert.deepEqual(periodOf('2026-12-10', 'week'), { start: MONDAY, end: '2026-12-13' });
	assert.deepEqual(periodOf('2027-02-14', 'month'), { start: '2027-02-01', end: '2027-02-28' });
	assert.deepEqual(periodOf('2026-12-31', 'month'), { start: '2026-12-01', end: '2026-12-31' });
});

test('spreadPick picks that many, one from each stretch, never all bunched up', () => {
	const week = daysFrom(MONDAY, '2026-12-13');
	for (let seed = 0; seed < 50; seed += 1) {
		const picked = spreadPick(week, 3, seededRandom(String(seed)));
		assert.equal(new Set(picked).size, 3);
		assert.ok(picked[0] <= '2026-12-08' && picked[1] >= '2026-12-09' && picked[1] <= '2026-12-10' && picked[2] >= '2026-12-11');
	}
	assert.deepEqual(spreadPick(['a', 'b'], 5, Math.random), ['a', 'b'], 'more than there are days: every day');
});

test('a times goal lands on as many days as it says, different each week, the same however often it is worked out', () => {
	const d = data({ goals: [{ id: 'jog', name: 'Jog', startDate: '2026-11-30', times: { count: 3, period: 'week' } }] });
	const weeks = new Set();
	for (let week = 0; week < 6; week += 1) {
		const monday = addDaysToKey(MONDAY, 7 * week);
		const days = timesDays(d.goals[0], monday, d.days, monday);
		assert.equal(days.length, 3);
		weeks.add(days.map((day) => new Date(day).getUTCDay()).join());
	}
	assert.ok(weeks.size > 1, 'the weekdays change from week to week');
	assert.deepEqual(timesDays(d.goals[0], MONDAY, d.days), timesDays(structuredClone(d.goals[0]), MONDAY, {}), 'deterministic');
});

test('a times goal started mid-week lands on the days left; without repeat, only its first period', () => {
	const d = data({ goals: [{ id: 'clean', name: 'Deep clean', startDate: '2026-12-11', times: { count: 2, period: 'week', repeat: false } }] });
	const picked = timesDays(d.goals[0], '2026-12-11', d.days);
	assert.equal(picked.length, 2);
	assert.ok(picked.every((day) => day >= '2026-12-11' && day <= '2026-12-13'));
	assert.deepEqual(timesDays(d.goals[0], '2026-12-14', d.days), [], 'the next week: nothing');
});

test('a day missed is made up on the first free day left; days done count', () => {
	const d = data({ goals: [{ id: 'jog', name: 'Jog', startDate: '2026-11-30', times: { count: 3, period: 'week' } }] });
	const goal = d.goals[0];
	const own = timesDays(goal, MONDAY, d.days, MONDAY); // seen from Monday: its own three days
	assert.equal(own.length, 3);
	const later = addDaysToKey(own[0], 1);
	const seen = timesDays(goal, later, d.days, later); // its first day passed undone
	assert.equal(seen.length, 3);
	assert.ok(seen.every((day) => day >= later) && seen.includes(later), `made up from ${later} on (${seen})`);
	d.days[own[0]] = { goals: [{ id: 'jog', done: true, meal: null, chosen: false, value: null }] }; // done after all
	assert.deepEqual(timesDays(goal, later, d.days, later), own, 'done on its day: as it was');
	// Done three times by Wednesday: nothing more this week.
	for (const day of ['2026-12-07', '2026-12-08', '2026-12-09']) d.days[day] = { goals: [{ id: 'jog', done: true, meal: null, chosen: false, value: null }] };
	assert.deepEqual(timesDays(goal, '2026-12-10', d.days, '2026-12-10'), ['2026-12-07', '2026-12-08', '2026-12-09']);
});

test('a day is planned with its goals, and a meal for each meal goal', () => {
	const d = data({
		goals: [
			{ id: 'cook', name: 'Make breakfast', meal: 'breakfast' },
			{ id: 'weigh', name: 'Weigh yourself', input: 'number', unit: 'kg', decimals: 1 },
			{ id: 'sheets', name: 'Change the sheets', pattern: '0000001', startDate: MONDAY },
		],
		meals: [{ id: 'oats', name: 'Oats', groups: ['breakfast'] }, { id: 'eggs', name: 'Eggs', groups: ['breakfast'] }],
	});
	const plan = planDay(d, MONDAY);
	assert.deepEqual(plan.goals.map((goal) => goal.id), ['cook', 'weigh'], 'the sheets land on Sundays only');
	assert.ok(['oats', 'eggs'].includes(plan.goals[0].meal));
	assert.deepEqual([plan.goals[1].meal, plan.goals[1].value, plan.goals[1].done], [null, null, false]);
	// The next day: not the same breakfast again.
	d.days[MONDAY] = plan;
	assert.notEqual(planDay(d, '2026-12-08').goals[0].meal, plan.goals[0].meal);
});

test('meals: never twice on one day, and the longest-unhad first', () => {
	const d = data({
		goals: [{ id: 'lunch', name: 'Cook lunch', meal: 'lunch' }, { id: 'dinner', name: 'Cook dinner', meal: 'lunch' }],
		meals: ['a', 'b', 'c'].map((id) => ({ id, name: id, groups: ['lunch'] })),
	});
	const seen = [];
	for (let i = 0; i < 6; i += 1) {
		const day = addDaysToKey(MONDAY, i);
		d.days[day] = planDay(d, day);
		const meals = d.days[day].goals.map((goal) => goal.meal);
		assert.notEqual(meals[0], meals[1], 'two lunch goals on one day: different meals');
		seen.push(...meals);
	}
	assert.deepEqual([...new Set(seen)].sort(), ['a', 'b', 'c'], 'every meal gets its turn');
});

test("today is built again the same way, keeping what happened (ticks, values, meals chosen or eaten)", () => {
	const d = data({
		goals: [{ id: 'heat', name: 'Pay heating', input: 'number', unit: '€', decimals: 2 }, { id: 'eat', name: 'Lunch', meal: 'lunch' }],
		meals: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, groups: ['lunch'] })),
	});
	const first = planDay(d, MONDAY);
	assert.deepEqual(planDay(d, MONDAY, MONDAY, first), first, 'nothing changed: the same plan');
	Object.assign(first.goals[0], { done: true, value: 61.5 });
	const lunch = first.goals[1];
	const other = ['a', 'b', 'c', 'd'].find((id) => id !== lunch.meal);
	Object.assign(lunch, { meal: other, chosen: true });
	d.meals.push(cleanData({ meals: [{ id: 'e', name: 'e', groups: ['lunch'] }] }).meals[0]);
	const again = planDay(d, MONDAY, MONDAY, first);
	assert.deepEqual([again.goals[0].done, again.goals[0].value], [true, 61.5]);
	assert.deepEqual([again.goals[1].meal, again.goals[1].chosen], [other, true], 'a meal chosen stays chosen');
	d.goals.push(cleanData({ version: 3, goals: [{ id: 'new', name: 'New' }] }).goals[0]);
	d.goals = d.goals.filter((goal) => goal.id !== 'heat');
	assert.deepEqual(planDay(d, MONDAY, MONDAY, again).goals.map((goal) => goal.id), ['eat', 'new', 'heat'], 'a goal done stays on the day it was done');
	// A goal with only a value (not done) stays too; one with nothing happened goes.
	const valued = { goals: [{ id: 'gone1', done: false, meal: null, chosen: false, value: 3 }, { id: 'gone2', done: false, meal: null, chosen: false, value: null }] };
	assert.deepEqual(planDay(d, MONDAY, MONDAY, valued).goals.map((goal) => goal.id), ['eat', 'new', 'gone1']);
	// The meal of a goal done stays (it was eaten), even with new meals about.
	const eaten = planDay(d, MONDAY);
	eaten.goals[0].done = true;
	const meal = eaten.goals[0].meal;
	for (const id of ['f', 'g2', 'h']) d.meals.push(cleanData({ meals: [{ id, name: id, groups: ['lunch'] }] }).meals[0]);
	assert.equal(planDay(d, MONDAY, MONDAY, eaten).goals[0].meal, meal);
	// Deleted after: it was still eaten. A meal only chosen (not eaten yet) makes way.
	d.meals = d.meals.map((m) => (m.id === meal ? { ...m, archived: true } : m));
	assert.equal(planDay(d, MONDAY, MONDAY, eaten).goals[0].meal, meal, 'eaten, then deleted: still what was eaten');
	const chosen = { goals: [{ ...eaten.goals[0], done: false, chosen: true }] };
	assert.notEqual(planDay(d, MONDAY, MONDAY, chosen).goals[0].meal, meal, 'only chosen, then deleted: another');
});

test('planning ahead changes nothing, and agrees with the days as they come', () => {
	const d = data({
		goals: [{ id: 'lunch', name: 'Lunch', meal: 'lunch' }, { id: 'jog', name: 'Jog', startDate: MONDAY, times: { count: 2, period: 'week' } }],
		meals: ['a', 'b', 'c'].map((id) => ({ id, name: id, groups: ['lunch'] })),
	});
	d.days[MONDAY] = planDay(d, MONDAY);
	const before = JSON.stringify(d);
	const ahead = planAhead(d, MONDAY, 3);
	assert.equal(JSON.stringify(d), before);
	const tuesday = addDaysToKey(MONDAY, 1);
	d.days[tuesday] = planDay(d, tuesday);
	assert.deepEqual(ahead[1].goals, d.days[tuesday].goals);
});

test('a day skipped is not one of its days: a times goal goes to another day; the skip is kept when the day is built again', () => {
	const d = data({ goals: [{ id: 'jog', name: 'Jog', startDate: '2026-11-30', times: { count: 3, period: 'week' } }] });
	const goal = d.goals[0];
	const own = timesDays(goal, MONDAY, d.days, MONDAY);
	const first = own[0];
	d.days[first] = { goals: [{ id: 'jog', done: false, skipped: true, meal: null, chosen: false, value: null }] };
	const seen = timesDays(goal, first, d.days, first);
	assert.equal(seen.length, 3, 'still three times');
	assert.ok(!seen.includes(first), `not on the day skipped (${seen})`);
	const again = planDay(d, first, first, d.days[first]);
	assert.deepEqual(again.goals, [{ id: 'jog', done: false, skipped: true, meal: null, chosen: false, value: null }], 'kept, skipped, though it no longer lands');
});

test('whatever the history (ticks, skips, done more than asked), a day plans each goal once, the same way every time, and a times goal never lands more than it has left', () => {
	for (let round = 0; round < 150; round += 1) {
		const random = seededRandom(`history ${round}`);
		const pick = (list) => list[Math.floor(random() * list.length)];
		const today = addDaysToKey('2026-12-01', Math.floor(random() * 60));
		const goals = Array.from({ length: 1 + Math.floor(random() * 5) }, (_, i) => ({
			id: `g${i}`, name: `G${i}`, startDate: addDaysToKey(today, -Math.floor(random() * 40)), meal: random() < 0.3 ? 'breakfast' : null,
			...(random() < 0.6 ? { times: { count: 1 + Math.floor(random() * 6), period: pick(['week', 'month']), repeat: random() < 0.8 } } : { pattern: pick(['1', '10', '1101']) }),
		}));
		const days = {};
		for (let back = 40; back >= 1; back -= 1) {
			days[addDaysToKey(today, -back)] = { goals: goals.filter(() => random() < 0.4)
				.map((goal) => ({ id: goal.id, done: random() < 0.5, skipped: random() < 0.15, meal: null, chosen: false, value: null })) };
		}
		const d = data({ goals, meals: [{ id: 'a', name: 'A', groups: ['breakfast'] }, { id: 'b', name: 'B', groups: ['breakfast'] }], days });
		const plan = planDay(d, today, today, null);
		const ids = plan.goals.map((goal) => goal.id);
		assert.equal(new Set(ids).size, ids.length, `round ${round}: each goal once`);
		assert.deepEqual(planDay(d, today, today, null), plan, `round ${round}: the same every time`);
		for (const goal of d.goals.filter((g) => g.times)) {
			const days = timesDays(goal, today, d.days, today);
			const doneBefore = days.filter((day) => day < today).length;
			const period = periodOf(today, goal.times.period);
			assert.ok(days.filter((day) => day >= today).length <= Math.max(0, goal.times.count - doneBefore), `round ${round}: ${goal.id} lands no more than it has left`);
			assert.ok(days.every((day) => day >= period.start && day <= period.end), `round ${round}: inside its period`);
		}
	}
});

test('"Something else" goes round every meal of the group, passing over those on the day already', () => {
	const meals = data({ meals: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, groups: ['lunch'] })) }).meals;
	for (let goal = 0; goal < 40; goal += 1) {
		const seed = `2026-12-08/g${goal}`;
		const seen = new Set(['a']);
		let meal = 'a';
		for (let tap = 0; tap < 4; tap += 1) seen.add((meal = nextMeal(meals, 'lunch', meal, new Set(), seed)));
		assert.equal(seen.size, 5, `${seed}: every meal in five taps (${[...seen]})`);
		assert.equal(nextMeal(meals, 'lunch', meal, new Set(), seed), 'a', `${seed}: then round again`);
	}
	assert.ok(!['b', 'c'].includes(nextMeal(meals, 'lunch', 'a', new Set(['b', 'c']), 'x')), 'never one on the day already');
	assert.equal(nextMeal(meals, 'lunch', 'a', new Set(['b', 'c', 'd', 'e']), 'x'), null, 'none left');
	assert.ok(nextMeal(meals, 'lunch', 'gone', new Set(), 'x'), 'from a meal no longer there: the first of the order');
});

test("a meal chosen for a goal whose group changed since makes way for one of the new group; archived goals never land", () => {
	const d = data({
		goals: [{ id: 'cook', name: 'Cook', meal: 'dinner' }, { id: 'old', name: 'Old', archived: true }],
		meals: [{ id: 'oats', name: 'Oats', groups: ['breakfast'] }, { id: 'stew', name: 'Stew', groups: ['dinner'] }],
	});
	const facts = { goals: [{ id: 'cook', done: false, skipped: false, meal: 'oats', chosen: true, value: null }] }; // chosen when it was a breakfast
	assert.deepEqual(planDay(d, MONDAY, MONDAY, facts).goals.map((goal) => [goal.id, goal.meal, goal.chosen]), [['cook', 'stew', false]]);
	facts.goals[0].done = true; // eaten: it stays, whatever the group now
	assert.equal(planDay(d, MONDAY, MONDAY, facts).goals[0].meal, 'oats');
});

test('built again, a goal kept for what happened (skipped, done) stays in its place among the others', () => {
	const d = data({ goals: ['a', 'b', 'c'].map((id) => ({ id, name: id })) });
	const first = planDay(d, MONDAY);
	first.goals[0].skipped = true;
	d.goals[0] = { ...d.goals[0], pattern: '0000001', startDate: MONDAY }; // no longer lands today
	assert.deepEqual(planDay(d, MONDAY, MONDAY, first).goals.map((goal) => [goal.id, goal.skipped]), [['a', true], ['b', false], ['c', false]]);
});
