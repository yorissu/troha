// The app's phone forms (ui/controllers/app_controller.svelte.js #phoneForms), as a phone uses them.

import assert from 'node:assert/strict';
import { test } from 'node:test';

// What the app reads of the page as it's built (no page in Node).
globalThis.location = { hash: '' };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { HubController } = await import('../../ui/controllers/hub_controller.svelte.js');
const { AppController } = await import('../../ui/controllers/app_controller.svelte.js');
const { cleanData } = await import('../../ui/lib/schema.js');

const TODAY = '2026-12-08';

/** The app over a small profile, and the phone's menu link: { submit(answer) }. */
function setUp() {
	const handle = HubController.prototype.handle;
	const handlers = {};
	HubController.prototype.handle = function (kind, handler) {
		handlers[kind] = handler;
		return handle.call(this, kind, handler);
	};
	const app = new AppController();
	HubController.prototype.handle = handle;
	app.clock.today = TODAY;
	app.vault.checkPin = async (pin) => (pin === '2468' ? 'ok' : 'wrong');
	app.vault.save = async () => {};
	const entry = (id, value = null) => ({ id, done: false, skipped: false, meal: null, chosen: false, value });
	app.data.data = cleanData({
		version: 3,
		goals: [{ id: 'weight', name: 'Weigh in at the clinic', private: true, cover: 'Morning', input: 'number', unit: 'kg', decimals: 1 }],
		meals: [],
		days: { [TODAY]: { goals: [entry('weight', 80)] } },
	});
	const menu = { submit: (answer) => handlers.menu.submit({}, answer) };
	return { app, menu, valueOf: (id) => app.data.data.days[TODAY].goals.find((e) => e.id === id).value };
}

test("a private goal's value sent once its pass has run out: the PIN, then the value typed is kept (not cleared)", async () => {
	const { menu, valueOf } = setUp();
	const asked = await menu.submit({ do: 'value', goal: 'weight', value: '79.4' }); // no pass (or an old one)
	assert.equal(asked.form.type, 'pin');
	assert.equal(asked.form.title, 'Morning', 'by its cover name');
	assert.equal(valueOf('weight'), 80, 'nothing done before the PIN');
	const done = await menu.submit({ do: 'pin', pin: '2468', then: asked.form.then });
	assert.ok(done.ok && done.pass, 'a pass for what comes next');
	assert.equal(valueOf('weight'), 79.4);
	assert.equal(done.form.title, 'Weigh in at the clinic', 'opened: itself');
});

test('a wrong PIN on the phone does nothing', async () => {
	const { menu, valueOf } = setUp();
	const asked = await menu.submit({ do: 'value', goal: 'weight', value: '79.4' });
	const wrong = await menu.submit({ do: 'pin', pin: '1111', then: asked.form.then });
	assert.deepEqual([wrong.ok, wrong.field], [false, 'pin']);
	assert.equal(valueOf('weight'), 80);
});
