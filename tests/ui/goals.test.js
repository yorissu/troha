import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GoalsController } from '../../ui/controllers/goals_controller.svelte.js';
import { PrivacyController } from '../../ui/controllers/privacy_controller.svelte.js';
import { cleanData } from '../../ui/lib/schema.js';

function setUp() {
	const data = {
		data: cleanData({ version: 3, goals: [{ id: 'weigh', name: 'Weigh yourself' }, { id: 'clinic', name: 'Call the clinic', private: true, cover: 'Evening' }], meals: [], days: {} }),
		change(edit) {
			edit(this.data);
			this.data = { ...this.data };
		},
		planToday() {},
	};
	const shown = []; // { message, action }
	const vault = { pinLength: 4, waitSeconds: 0, async checkPin(pin) { return pin === '2468' ? 'ok' : 'wrong'; } };
	const privacy = new PrivacyController({ vault });
	const goals = new GoalsController({
		data, clock: { today: '2026-12-08' }, toast: { show: (message, options) => shown.push({ message, action: options?.action }) },
		dayNames: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], privacy,
	});
	return { goals, privacy, data, shown };
}

test("a private goal's tile shows its cover name and nothing it has; its editor (to change or delete it) waits for the PIN", async () => {
	const { goals, privacy } = setUp();
	const tile = goals.all.find((goal) => goal.id === 'clinic');
	assert.equal(tile.name, 'Evening');
	assert.ok(!/call|clinic/i.test(JSON.stringify({ ...tile, id: null })), 'nothing of it but its cover name');
	goals.edit('clinic');
	assert.equal(goals.editor, null, 'not before the PIN');
	await privacy.enter('1111');
	assert.equal(goals.editor, null, 'nor after a wrong one');
	await privacy.enter('2468');
	assert.equal(goals.editor?.draft.name, 'Call the clinic');
	goals.closeEditor();
	goals.edit('weigh');
	assert.equal(goals.editor?.draft.name, 'Weigh yourself', 'not private: at once');
});

test('a deleted goal comes back with Undo, its message by its cover name', () => {
	const { goals, data, privacy, shown } = setUp();
	privacy.free = true; // the PIN typed lately
	goals.edit('clinic');
	goals.askDelete('clinic');
	goals.confirmDelete();
	assert.equal(data.data.goals.find((goal) => goal.id === 'clinic').archived, true);
	assert.equal(goals.editor, null);
	assert.equal(shown.at(-1).message, 'Deleted “Evening”');
	shown.at(-1).action.onTap();
	assert.equal(data.data.goals.find((goal) => goal.id === 'clinic').archived, false, 'back as it was');
});

test("Undo of a delete brings back the goal's own tick, and keeps what was ticked since", () => {
	const { goals, data, shown } = setUp();
	const entry = (id, done) => ({ id, done, skipped: false, meal: null, chosen: false, value: null });
	data.change((d) => (d.days['2026-12-08'] = { goals: [entry('weigh', true), entry('clinic', false)] }));
	goals.edit('weigh');
	goals.askDelete('weigh');
	goals.confirmDelete();
	data.change((d) => (d.days['2026-12-08'].goals = [entry('clinic', true)])); // ticked meanwhile (and planned without the deleted one)
	shown.at(-1).action.onTap();
	const today = Object.fromEntries(data.data.days['2026-12-08'].goals.map((e) => [e.id, e.done]));
	assert.deepEqual(today, { clinic: true, weigh: true });
});

test("a private goal's tile shows its cover name, when it lands and its tags, but nothing it has, nor its values", () => {
	const { goals, data } = setUp();
	const entry = (done) => ({ goals: [{ id: 'clinic', done, skipped: false, meal: null, chosen: false, value: 7 }] });
	data.change((d) => {
		Object.assign(d.goals[1], { priority: 'high', times: { count: 2, period: 'week', repeat: true }, startDate: '2026-12-20', endDate: '2027-01-31',
			input: 'number', unit: 'kg', about: 'Ask about the results', links: ['https://clinic.example'] });
		Object.assign(d.days, { '2026-12-06': entry(true), '2026-12-07': entry(true), '2026-12-08': entry(true) });
	});
	const tile = goals.all.find((goal) => goal.id === 'clinic');
	assert.deepEqual([tile.name, tile.private, tile.schedule, tile.week.length], ['Evening', true, 'Twice a week', 7]);
	assert.ok(tile.tags.includes('high priority') && tile.tags.some((tag) => tag.startsWith('starts')), 'its tags');
	assert.deepEqual([tile.has, tile.last, tile.trend], [['Private'], null, null], 'nothing it has, no values');
	assert.ok(!/call|clinic|results|kg/i.test(JSON.stringify({ ...tile, id: null })), 'nothing of it but its cover name');
});
