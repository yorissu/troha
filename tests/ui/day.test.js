import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { DayController } from '../../ui/controllers/day_controller.svelte.js';
import { PrivacyController } from '../../ui/controllers/privacy_controller.svelte.js';
import { cleanData } from '../../ui/lib/schema.js';

const TODAY = '2026-12-08';
const YESTERDAY = '2026-12-07';
/** The cards move this long after the last tick (everything finished: LAST), and slide for MOVE (controllers/day_controller). */
const SETTLE = 1500;
const LAST = 500;
const MOVE = 500;

/** A day controller over a small profile: a plain goal, a private one, a breakfast one (two breakfasts to pick from). */
function setUp({ onCelebrate } = {}) {
	const entry = (id, more = {}) => ({ id, done: false, skipped: false, meal: null, chosen: false, value: null, ...more });
	const data = {
		data: cleanData({
			version: 3,
			goals: [{ id: 'weigh', name: 'Weigh yourself' }, { id: 'clinic', name: 'Call the clinic', private: true, cover: 'Evening' },
				{ id: 'cook', name: 'Make breakfast', meal: 'breakfast' }],
			meals: [{ id: 'oats', name: 'Oats', groups: ['breakfast'] }, { id: 'eggs', name: 'Eggs', groups: ['breakfast'] }],
			days: {
				[YESTERDAY]: { goals: [entry('cook', { meal: 'oats', done: true })] },
				[TODAY]: { goals: [entry('weigh'), entry('clinic'), entry('cook', { meal: 'oats' })] },
			},
		}),
		change(edit) {
			edit(this.data);
			this.data = { ...this.data };
		},
	};
	const shown = [];
	const toast = { show: (message, options) => shown.push({ message, action: options?.action }) };
	const vault = { pinLength: 4, waitSeconds: 0, async checkPin(pin) { return pin === '2468' ? 'ok' : 'wrong'; } };
	const privacy = new PrivacyController({ vault });
	const day = new DayController({ data, clock: { today: TODAY }, toast, privacy, onCelebrate });
	const entryOf = (id, key = TODAY) => data.data.days[key].goals.find((goal) => goal.id === id);
	return { day, data, privacy, shown, entryOf };
}

test('a tick says what it did, with Undo putting it back', () => {
	const { day, shown, entryOf } = setUp();
	day.tap('weigh');
	assert.equal(entryOf('weigh').done, true);
	assert.equal(shown.at(-1).message, 'Done: Weigh yourself');
	shown.at(-1).action.onTap();
	assert.equal(entryOf('weigh').done, false, 'undone');
});

test("a private goal: ticking or opening it waits for the PIN; its name never shows on the cards or in a message", async () => {
	const { day, privacy, shown, entryOf } = setUp();
	assert.equal(day.cards.find((card) => card.id === 'clinic').name, 'Evening');
	day.tap('clinic');
	assert.equal(entryOf('clinic').done, false, 'not before the PIN');
	assert.equal(privacy.asking.title, 'Evening');
	await privacy.enter('2468');
	assert.equal(entryOf('clinic').done, true);
	assert.equal(shown.at(-1).message, 'Done: Evening', 'its cover name, even in the message');
	privacy.idle(10 * 60 * 1000); // walked away from
	day.open('clinic');
	assert.equal(day.opened, null, 'opening it waits for the PIN again');
	await privacy.enter('2468');
	assert.equal(day.opened, 'clinic');
	assert.equal(day.sheet.name, 'Call the clinic', 'opened: itself');
});

test("skipped: not done, not counted; tapped after all, it's done", () => {
	const { day, shown, entryOf } = setUp();
	assert.deepEqual(day.progress, { done: 0, total: 3 });
	day.open('weigh');
	day.toggleSkipOpened();
	assert.equal(entryOf('weigh').skipped, true);
	assert.deepEqual(day.progress, { done: 0, total: 2 }, "a skipped goal doesn't count today");
	assert.equal(day.cards.find((card) => card.id === 'weigh').skipped, true);
	assert.equal(shown.at(-1).message, 'Skipped: Weigh yourself');
	day.tap('weigh');
	assert.deepEqual([entryOf('weigh').done, entryOf('weigh').skipped], [true, false]);
	assert.deepEqual(day.progress, { done: 1, total: 3 });
});

test('"Something else" is for today\'s meal, done or not; never a past day\'s', () => {
	const { day, entryOf } = setUp();
	day.open('cook');
	assert.equal(day.sheet.others, true);
	day.otherMeal();
	assert.equal(entryOf('cook').meal, 'eggs');
	day.earlier();
	assert.equal(day.day, YESTERDAY);
	day.open('cook');
	assert.equal(day.sheet.others, false, "yesterday's meal is what was had");
	day.otherMeal();
	assert.equal(entryOf('cook', YESTERDAY).meal, 'oats');
});

test('"Something else" tapped again and again shows every meal of the group, never one another goal has that day', () => {
	const { day, data, entryOf } = setUp();
	const cooks = Array.from({ length: 8 }, (_, i) => `cook${i}`);
	data.change((d) => {
		d.meals.push(...['toast', 'pancakes', 'yogurt'].map((id) => ({ ...d.meals[0], id, name: id })));
		d.goals.push(...cooks.map((id) => ({ ...d.goals[2], id })));
		d.days[TODAY].goals = [{ id: 'cook', done: false, skipped: false, meal: 'yogurt', chosen: false, value: null },
			...cooks.map((id) => ({ id, done: false, skipped: false, meal: 'oats', chosen: false, value: null }))];
	});
	for (const id of cooks) {
		data.change(() => (entryOf(id).meal = 'oats')); // (the one before it may have taken it)
		const others = cooks.filter((other) => other !== id);
		data.change(() => others.forEach((other) => (entryOf(other).meal = null)));
		day.open(id);
		const seen = new Set(['oats']);
		for (let tap = 0; tap < 3; tap += 1) {
			day.otherMeal();
			seen.add(entryOf(id).meal);
		}
		assert.deepEqual([...seen].sort(), ['eggs', 'oats', 'pancakes', 'toast'], `${id}: all but the one another goal has`);
	}
	data.change((d) => (d.meals = d.meals.filter((meal) => ['oats', 'yogurt'].includes(meal.id))));
	data.change(() => (entryOf('cook0').meal = 'oats'));
	day.open('cook0');
	assert.equal(day.sheet.others, false, "the only other breakfast is another goal's: nothing to offer");
});

test("the shopping list: a private goal's meal counts, by its cover name, without saying which meal it is", () => {
	const { day, data } = setUp();
	data.change((d) => {
		d.goals.push({ ...d.goals[1], id: 'diet', name: 'Clinic diet', cover: '', meal: 'breakfast' });
		d.days[TODAY].goals.push({ id: 'diet', done: false, skipped: false, meal: 'eggs', chosen: false, value: null });
		d.meals.find((meal) => meal.id === 'eggs').ingredients = ['2 eggs'];
	});
	const list = day.shoppingForm(1);
	assert.deepEqual(list.meals.map((meal) => [meal.title, meal.recipe]), [['Make breakfast', 'Oats'], ['Private', 'Private']]);
	assert.deepEqual(list.items, [{ text: '2 eggs', count: 1 }], 'what to buy for it is there');
	assert.ok(!/clinic|eggs"/i.test(JSON.stringify(list.meals)));
});

test("what's left to do stays on top: a goal done goes to the end, after those done before; unticked, to the very top", () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { day, data, privacy } = setUp();
		privacy.free = true;
		data.change((d) => d.days[TODAY].goals.push({ id: 'walk', done: false, skipped: false, meal: null, chosen: false, value: null }));
		data.change((d) => d.goals.push({ id: 'walk', name: 'Walk' }));
		const order = () => day.cards.map((card) => card.id).join();
		assert.equal(order(), 'weigh,clinic,cook,walk', 'as planned');
		assert.deepEqual(day.cards.map((card) => card.place), [0, 1, 2, 3]);

		day.tap('weigh');
		assert.equal(order(), 'weigh,clinic,cook,walk', 'not at once: the tick shows first (and a few in a row move together)');
		day.tap('cook');
		mock.timers.tick(SETTLE - 1);
		assert.equal(order(), 'weigh,clinic,cook,walk');
		mock.timers.tick(1);
		assert.equal(order(), 'clinic,walk,weigh,cook', 'both at the end, in the order they were done');
		assert.equal(day.moving, true, 'sliding: taps wait');
		mock.timers.tick(MOVE);
		assert.equal(day.moving, false);

		day.tap('clinic');
		mock.timers.tick(SETTLE);
		assert.equal(order(), 'walk,weigh,cook,clinic', 'the latest done: last');
		mock.timers.tick(MOVE);

		day.tap('cook');
		mock.timers.tick(SETTLE);
		assert.equal(order(), 'cook,walk,weigh,clinic', 'unticked: the very top');
		mock.timers.tick(MOVE);

		const moves = day.moves;
		day.tap('walk');
		day.tap('walk');
		mock.timers.tick(SETTLE);
		assert.equal(order(), 'cook,walk,weigh,clinic', 'ticked and unticked again: stays where it was');
		assert.equal([day.moves, day.moving].join(), [moves, false].join(), 'nothing moved');

		day.open('walk');
		day.toggleSkipOpened();
		mock.timers.tick(SETTLE);
		assert.equal(order(), 'cook,weigh,clinic,walk', 'skipped: finished too, at the end');
		mock.timers.tick(MOVE);
	} finally {
		mock.timers.reset();
	}
});

test('Undo moves a card back; the last goal done: the cards move, then the celebration', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const celebrated = [];
		const { day, data, privacy, shown } = setUp({ onCelebrate: () => celebrated.push(day.cheer.id) });
		privacy.free = true;
		const order = () => day.cards.map((card) => card.id).join();
		day.tap('weigh');
		mock.timers.tick(SETTLE + MOVE);
		assert.equal(order(), 'clinic,cook,weigh');
		shown.at(-1).action.onTap(); // Undo
		mock.timers.tick(SETTLE);
		assert.equal(order(), 'weigh,clinic,cook', 'undone: back to the top');
		mock.timers.tick(MOVE);

		day.tap('clinic');
		mock.timers.tick(SETTLE + MOVE);
		day.tap('weigh');
		day.tap('cook');
		mock.timers.tick(LAST);
		assert.equal(order(), 'clinic,weigh,cook', 'everything done: they move once its wiggle has played');
		assert.deepEqual([day.cheer, celebrated.length], [null, 0], 'not while they move');
		mock.timers.tick(MOVE);
		assert.equal(celebrated.length, 1, 'once they are in place');
		assert.ok(data.data.days[TODAY].goals.every((goal) => goal.done));
	} finally {
		mock.timers.reset();
	}
});

test('a past day: its cards keep the same order rules; another day starts afresh', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { day, privacy } = setUp();
		privacy.free = true;
		day.earlier();
		assert.equal(day.day, YESTERDAY);
		assert.deepEqual(day.cards.map((card) => card.id), ['cook'], 'done that day');
		day.tap('cook');
		mock.timers.tick(SETTLE + MOVE);
		day.toToday();
		assert.equal(day.cards.map((card) => card.id).join(), 'weigh,clinic,cook', "today: as planned, nothing of yesterday's order");
	} finally {
		mock.timers.reset();
	}
});
