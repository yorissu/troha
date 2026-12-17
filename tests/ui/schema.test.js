
// The data's shape (ui/lib/schema.js, schedule.js): what's read is never trusted.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanBlock, cleanData, cleanUrl, isDay, shownName } from '../../ui/lib/schema.js';
import { describeSchedule, landsOn, marksOf, patternFromWeekdays, scheduleOf } from '../../ui/lib/schedule.js';
import { addDaysToKey, daysBetween, fromKey, isoWeekday, mondayKeyOf } from '../../ui/lib/dates.js';

test('nothing at all becomes an empty, usable profile', () => {
	const data = cleanData(undefined);
	assert.deepEqual([data.goals, data.meals, data.days], [[], [], {}]);
	assert.equal(data.settings.theme, 'auto');
	assert.equal(data.version, 3);
	assert.ok(!('activities' in data));
});

test('broken goals are dropped or mended', () => {
	const data = cleanData({
		version: 3,
		goals: [
			{ id: 'g1', name: 'Morning', color: 'mint', days: [1], startDate: '2026-11-30' },
			{ id: 'g1', color: 'red' },              // a second g1: dropped
			{ id: 'bad id!' },                       // dropped
			{ id: 'g2', color: 'red', days: [9, 'x'], everyWeeks: 99, startDate: '2026-02-31', endDate: '1999-01-01', times: { count: 9, period: 'week' } },
		],
	});
	assert.deepEqual(data.goals.map((goal) => goal.id), ['g1', 'g2']);
	const g2 = data.goals[1];
	assert.deepEqual([g2.color, g2.pattern, g2.startDate, g2.endDate, g2.times, g2.name], ['sky', '1', '2000-01-03', null, null, '']);
});

test('times goals: a count the period holds, repeating unless told not to', () => {
	const times = (value) => cleanData({ goals: [{ id: 'g', times: value }] }).goals[0].times;
	assert.deepEqual(times({ count: 3, period: 'week' }), { count: 3, period: 'week', repeat: true });
	assert.deepEqual(times({ count: 20, period: 'month', repeat: false }), { count: 20, period: 'month', repeat: false });
	assert.equal(times({ count: 8, period: 'week' }), null);
	assert.equal(times({ count: 0, period: 'month' }), null);
	assert.equal(times({ count: 2, period: 'year' }), null);
});

test('goals: a value with its own rules, links that are web addresses, a meal group', () => {
	const [a, b] = cleanData({ goals: [
		{ id: 'a', name: '  Pay\n heating ', input: 'text', unit: '€', decimals: 2, links: ['https://bank.example', 'ftp://no', 'https://bank.example'], meal: 'brunch' },
		{ id: 'b', input: 'number', unit: 'kg', decimals: 9, about: 'line one\n\n\n\nline two  ', meal: 'lunch' },
	] }).goals;
	assert.deepEqual([a.name, a.input, a.unit, a.decimals, a.links, a.meal], ['Pay heating', 'text', '', 0, ['https://bank.example'], null]);
	assert.deepEqual([b.input, b.unit, b.decimals, b.about, b.meal], ['number', 'kg', 0, 'line one\n\nline two', 'lunch']);
	assert.equal(cleanBlock(42, 10), '');
});

test('meals: groups (an older "meals" list too), numbers or nothing, lines tidied', () => {
	const [meal] = cleanData({ meals: [{ id: 'm', name: 'Oats', meals: ['breakfast', 'nope'], kcal: -5, protein: 20, ingredients: ['  50 g oats ', '', 7], sources: [{ name: 'X', url: 'javascript:1' }] }] }).meals;
	assert.deepEqual([meal.groups, meal.kcal, meal.protein, meal.ingredients, meal.sources], [['breakfast'], null, 20, ['50 g oats'], [{ name: 'X', url: '' }]]);
	assert.deepEqual(cleanData({ meals: [{ id: 'n' }] }).meals[0].groups, ['breakfast'], 'none given: breakfast');
});

test('days keep what was planned and entered, only for goals and meals there are', () => {
	const data = cleanData({
		version: 3,
		goals: [{ id: 'g' }, { id: 'h' }], meals: [{ id: 'm', groups: ['lunch'] }],
		days: {
			'2026-12-07': { goals: [
				{ id: 'g', done: true, skipped: false, meal: 'm', chosen: true, value: 61.5 },
				{ id: 'h', meal: 'gone', chosen: true, value: '  a note ' },
				{ id: 'gone', done: true },
			] },
			'2026-02-31': { goals: [] },
		},
	});
	assert.deepEqual(Object.keys(data.days), ['2026-12-07']);
	assert.deepEqual(data.days['2026-12-07'].goals, [
		{ id: 'g', done: true, skipped: false, meal: 'm', chosen: true, value: 61.5 }, { id: 'h', done: false, skipped: false, meal: null, chosen: false, value: 'a note' }]);
});

test('an older file (goals holding activities) becomes goals: one each, its days following', () => {
	const data = cleanData({
		version: 2,
		activities: [
			{ id: 'weigh', name: 'Weigh yourself', input: 'number', unit: 'kg', decimals: 1 },
			{ id: 'cook', name: 'Make breakfast', meal: 'breakfast', about: 'Eat slowly.' },
			{ id: 'jog', name: 'Jog', links: ['https://run.example'] },
			{ id: 'old', name: 'Gone', archived: true },
		],
		goals: [
			{ id: 'morning', name: 'Morning', color: 'mint', priority: 'high', pattern: '10', startDate: '2026-12-01', activities: ['weigh', 'cook', 'old'] },
			{ id: 'run', name: 'Run', activities: ['jog'] },
			{ id: 'plain', name: 'Just this' },
		],
		meals: [{ id: 'oats', groups: ['breakfast'] }],
		days: { '2026-12-07': { goals: [
			{ id: 'morning', done: true, activities: [{ id: 'weigh', value: 74.2 }, { id: 'cook', meal: 'oats', chosen: true }] },
			{ id: 'run', done: false, activities: [{ id: 'jog' }] },
			{ id: 'plain', done: true, activities: [] },
		] } },
	});
	assert.deepEqual(data.goals.map((g) => [g.id, g.name]), [
		['morning', 'Weigh yourself'], ['morning-cook', 'Make breakfast'], ['run', 'Run'], ['plain', 'Just this'],
	]);
	const [weigh, cook, run, plain] = data.goals;
	assert.deepEqual([weigh.input, weigh.unit, weigh.decimals, weigh.color, weigh.priority, weigh.pattern], ['number', 'kg', 1, 'mint', 'high', '10']);
	assert.deepEqual([cook.meal, cook.about, cook.color, cook.pattern, cook.startDate], ['breakfast', 'Eat slowly.', 'mint', '10', '2026-12-01']);
	assert.deepEqual([run.links, plain.input, plain.links], [['https://run.example'], 'none', []]);
	assert.deepEqual(data.days['2026-12-07'].goals, [
		{ id: 'morning', done: true, skipped: false, meal: null, chosen: false, value: 74.2 },
		{ id: 'morning-cook', done: true, skipped: false, meal: 'oats', chosen: true, value: null },
		{ id: 'run', done: false, skipped: false, meal: null, chosen: false, value: null },
		{ id: 'plain', done: true, skipped: false, meal: null, chosen: false, value: null },
	]);
	// A day with no record of the activities: the goal stays on it, ticked as it was.
	const bare = cleanData({ version: 2, activities: [{ id: 'jog', name: 'Jog' }], goals: [{ id: 'run', activities: ['jog'] }],
		days: { '2026-12-07': { goals: [{ id: 'run', done: true, activities: [] }] } } });
	assert.deepEqual(bare.days['2026-12-07'].goals, [{ id: 'run', done: true, skipped: false, meal: null, chosen: false, value: null }]);
	// Converted once: read again, it stays as it is.
	assert.deepEqual(cleanData(structuredClone(data)), data);
});

test('a private goal goes by its cover name (or "Private") wherever it is not opened', () => {
	const [open, plain, covered, stray] = cleanData({ version: 3, goals: [
		{ id: 'a', name: 'Walk' },
		{ id: 'b', name: 'Something personal', private: true },
		{ id: 'c', name: 'Something personal', private: true, cover: '  Evening  ' },
		{ id: 'd', name: 'Walk', private: 'yes', cover: 'Hidden' }, // not true: not private, and no cover kept
	] }).goals;
	assert.deepEqual([open, plain, covered, stray].map(shownName), ['Walk', 'Private', 'Evening', 'Walk']);
	assert.deepEqual([covered.private, covered.cover, stray.private, stray.cover], [true, 'Evening', false, '']);
	assert.equal(shownName(undefined), 'Untitled');
});

test('isDay knows real days', () => {
	assert.ok(isDay('2028-02-29'));
	assert.ok(!isDay('2027-02-29'));
	assert.ok(!isDay('2026-1-1'));
});

test("schedules: an older file's weekdays + every N weeks become a pattern landing on the same days", () => {
	const goal = cleanData({ goals: [{ id: 'g', days: [1, 4], everyWeeks: 2, startDate: '2026-11-30', endDate: '2026-12-31' }] }).goals[0];
	assert.equal(goal.pattern, '10010000000000');
	assert.ok(landsOn(goal, '2026-11-30'));   // Monday, week 0
	assert.ok(!landsOn(goal, '2026-12-01'));  // Tuesday
	assert.ok(!landsOn(goal, '2026-12-07'));  // Monday, week 1
	assert.ok(landsOn(goal, '2026-12-14'));   // Monday, week 2
	assert.ok(!landsOn(goal, '2026-11-23'));  // before it starts
	assert.ok(!landsOn(goal, '2027-01-11'));  // after it ends
	assert.equal(describeSchedule(goal, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']), 'Mon, Thu · every 2 weeks');
});

test('schedules: the conversion matches the old rule exactly, from any start weekday', () => {
	const weeksBetween = (a, b) => daysBetween(fromKey(mondayKeyOf(a)), fromKey(mondayKeyOf(b))) / 7;
	const oldRule = (days, every, start, day) => day >= start && days.includes(isoWeekday(fromKey(day)))
		&& weeksBetween(start, day) % every === 0;
	for (const start of ['2026-12-02', '2026-12-06', '2026-12-07']) { // a Wednesday, a Sunday, a Monday
		for (const [days, every] of [[[1, 4], 2], [[6, 7], 3], [[2], 1], [[1, 2, 3, 4, 5], 4]]) {
			const goal = { startDate: start, pattern: patternFromWeekdays(days, every, start), endDate: null };
			for (let i = 0; i < 120; i += 1) {
				const day = addDaysToKey(start, i);
				assert.equal(landsOn(goal, day), oldRule(days, every, start, day), `${days}/${every} from ${start}, on ${day}`);
			}
		}
	}
});

test('schedules: marks on a calendar make a repeating pattern', () => {
	const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	// Monday and Thursday land; the Sunday after is marked "doesn't": a week's pattern.
	const weekly = scheduleOf({ '2026-12-07': true, '2026-12-10': true, '2026-12-13': false });
	assert.deepEqual(weekly, { startDate: '2026-12-07', pattern: '1001000' });
	const goal = { ...weekly, endDate: '2027-01-31' };
	assert.ok(landsOn(goal, '2026-12-14') && landsOn(goal, '2026-12-17') && !landsOn(goal, '2026-12-15'));
	assert.ok(landsOn(goal, '2027-01-28') && !landsOn(goal, '2027-02-01')); // until the end day
	assert.ok(!landsOn(goal, '2026-12-03')); // nothing before the first mark
	assert.equal(describeSchedule(goal, names), 'Mon, Thu');
	assert.deepEqual(marksOf(goal), { // as saved: every day of the pattern, the days it doesn't land crossed
		'2026-12-07': true, '2026-12-08': false, '2026-12-09': false, '2026-12-10': true,
		'2026-12-11': false, '2026-12-12': false, '2026-12-13': false,
	});
	assert.deepEqual(scheduleOf(marksOf(goal)), weekly); // and back
	// Two marked days in a row, then one off: two days on, one off.
	const odd = scheduleOf({ '2026-12-07': true, '2026-12-08': true, '2026-12-09': false });
	assert.equal(odd.pattern, '110');
	assert.equal(describeSchedule(odd, names), '2 days in every 3');
	assert.equal(describeSchedule(scheduleOf({ '2026-12-07': true, '2026-12-08': false }), names), 'Every other day');
	assert.equal(describeSchedule(scheduleOf({ '2026-12-07': true }), names), 'Every day');
	assert.ok(scheduleOf({}).problem);
	assert.ok(scheduleOf({ '2026-12-07': false }).problem); // nothing lands
	assert.ok(scheduleOf({ '2026-01-01': true, '2027-06-01': false }).problem); // longer than a year
});


test('web addresses: http(s) only', () => {
	assert.equal(cleanUrl(' https://bank.example/pay?x=1 '), 'https://bank.example/pay?x=1');
	assert.equal(cleanUrl('http://example.com'), 'http://example.com');
	assert.equal(cleanUrl('javascript:alert(1)'), ''); // only web pages
	assert.equal(cleanUrl('file:///etc/passwd'), '');
	assert.equal(cleanUrl('not an address'), '');
	assert.equal(cleanUrl(42), '');
});

test('monthly schedules: a day of every month, its last day when the month is shorter', () => {
	const rent = { startDate: '2026-12-05', pattern: '1', monthDay: 20, endDate: null };
	assert.equal(landsOn(rent, '2026-12-20'), true);
	assert.equal(landsOn(rent, '2026-12-21'), false);
	assert.equal(landsOn(rent, '2027-02-20'), true);
	assert.equal(landsOn(rent, '2026-11-20'), false); // before it starts
	const late = { startDate: '2027-01-31', pattern: '1', monthDay: 31, endDate: '2027-12-31' };
	assert.equal(landsOn(late, '2027-02-28'), true);  // February has no 31st: its last day
	assert.equal(landsOn(late, '2027-04-30'), true);
	assert.equal(landsOn(late, '2027-04-29'), false);
	assert.equal(landsOn(late, '2028-01-31'), false); // after its end
	assert.equal(describeSchedule(rent, []), 'Monthly on the 20th');
	assert.equal(describeSchedule({ ...rent, monthDay: 1 }, []), 'Monthly on the 1st');
	assert.equal(describeSchedule({ ...rent, monthDay: 22 }, []), 'Monthly on the 22nd');
	assert.equal(describeSchedule({ ...rent, monthDay: 11 }, []), 'Monthly on the 11th');
	assert.deepEqual(marksOf(rent), { '2026-12-20': true }); // the first day it lands (not its start)
	assert.deepEqual(scheduleOf({ '2027-01-31': true, '2027-01-02': false }, true), { startDate: '2027-01-31', pattern: '1', monthDay: 31 });
	assert.ok(scheduleOf({ '2027-01-02': false }, true).problem);
	const outer = cleanData({ goals: [{ id: 'g', startDate: '2026-12-05', pattern: '1', monthDay: 20 }, { id: 'h', monthDay: 40 }] });
	assert.deepEqual(outer.goals.map((g) => g.monthDay), [20, null]);
});

test('weeks taking turns are spelled out', () => {
	const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	const workout = { startDate: '2026-12-07', pattern: '1010100' + '0101000' }; // from a Monday
	assert.equal(describeSchedule(workout, names), 'Mon, Wed, Fri / Tue, Thu');
	assert.equal(describeSchedule({ startDate: '2026-12-07', pattern: '1010100' + '0000000' }, names), 'Mon, Wed, Fri · every 2 weeks');
	assert.equal(describeSchedule({ startDate: '2026-12-09', pattern: '1010100' + '0101000' }, names), '5 days in every 14'); // not from a Monday
});

test("a goal card's week strip: each weekday's next time, today included (not this calendar week's past days)", async () => {
	const { comingWeek } = await import('../../ui/lib/schedule.js');
	const sunday = '2026-12-06';
	// Every day, made yesterday: every weekday lands (this week's Mon–Fri, before it started, don't matter).
	assert.deepEqual(comingWeek({ startDate: '2026-12-05', pattern: '1' }, sunday), [true, true, true, true, true, true, true]);
	// Breakfast, every day but Friday (a week's pattern from a Saturday: Sat Sun Mon Tue Wed Thu, not Fri).
	assert.deepEqual(comingWeek({ startDate: '2026-12-05', pattern: '1111110' }, sunday), [true, true, true, true, false, true, true]);
	// Every other day from today (Sunday): Sun, Tue, Thu, Sat of the coming days.
	assert.deepEqual(comingWeek({ startDate: sunday, pattern: '10' }, sunday), [false, true, false, true, false, true, true]);
	// Starts on Wednesday, or in a fortnight: its first week from then.
	assert.deepEqual(comingWeek({ startDate: '2026-12-09', pattern: '1' }, sunday), [true, true, true, true, true, true, true]);
	assert.deepEqual(comingWeek({ startDate: '2026-12-21', pattern: '1010100' }, sunday), [true, false, true, false, true, false, false]); // Mon, Wed, Fri
	// Ends on Tuesday: only Sunday (today), Monday and Tuesday are left.
	assert.deepEqual(comingWeek({ startDate: '2026-12-01', pattern: '1', endDate: '2026-12-08' }, sunday), [true, true, false, false, false, false, true]);
});

test('a goal skipped on a day stays skipped; one done never is', () => {
	const data = cleanData({
		version: 3, goals: [{ id: 'g' }, { id: 'h' }], meals: [],
		days: { '2026-12-07': { goals: [{ id: 'g', skipped: true }, { id: 'h', done: true, skipped: true }] } },
	});
	assert.deepEqual(data.days['2026-12-07'].goals.map((goal) => [goal.id, goal.done, goal.skipped]), [['g', false, true], ['h', true, false]]);
});
