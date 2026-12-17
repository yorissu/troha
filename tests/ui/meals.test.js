import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MealsController } from '../../ui/controllers/meals_controller.svelte.js';
import { planDay } from '../../ui/lib/planner.js';
import { cleanData } from '../../ui/lib/schema.js';

const TODAY = '2026-12-08';

function setUp() {
	const data = {
		data: cleanData({
			version: 3,
			goals: [{ id: 'lunch', name: 'Lunch', meal: 'lunch' }, { id: 'supper', name: 'Supper', meal: 'lunch' }],
			meals: ['a', 'b', 'c'].map((id) => ({ id, name: `Meal ${id}`, groups: ['lunch'] })),
			days: {},
		}),
		change(edit) {
			edit(this.data);
			this.data = { ...this.data };
		},
		planToday(day) {
			this.change((d) => (d.days[day] = planDay(d, day, day, d.days[day] ?? null)));
		},
	};
	data.planToday(TODAY);
	const shown = [];
	const meals = new MealsController({ data, clock: { today: TODAY }, toast: { show: (message, options) => shown.push({ message, action: options?.action }) } });
	const entry = (id) => data.data.days[TODAY].goals.find((e) => e.id === id);
	return { meals, data, shown, entry };
}

test("Undo of a meal's delete chooses it again where it was chosen; a meal eaten stays through the delete", () => {
	const { meals, data, shown, entry } = setUp();
	const picked = entry('lunch').meal;
	data.change(() => Object.assign(entry('lunch'), { chosen: true }));
	meals.askDelete(picked);
	meals.confirmDelete();
	assert.notEqual(entry('lunch').meal, picked, 'deleted: another one');
	shown.at(-1).action.onTap();
	assert.deepEqual([entry('lunch').meal, entry('lunch').chosen], [picked, true], 'chosen again');
	assert.notEqual(entry('supper').meal, picked, 'and nothing else that day has it');

	const eaten = entry('supper').meal;
	data.change(() => Object.assign(entry('supper'), { done: true }));
	meals.askDelete(eaten);
	meals.confirmDelete();
	assert.equal(entry('supper').meal, eaten, 'it was eaten: it stays');
});
