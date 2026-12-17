import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FREE_MS, PrivacyController } from '../../ui/controllers/privacy_controller.svelte.js';

/** A vault that knows one PIN, and counts the tries. */
function fakeVault(right = '2468') {
	return { pinLength: 4, waitSeconds: 0, tries: 0, async checkPin(pin) { this.tries += 1; return pin === right ? 'ok' : 'wrong'; } };
}

test('a private goal waits for the PIN; then private goals are free until untouched for a while', async () => {
	const privacy = new PrivacyController({ vault: fakeVault() });
	const done = [];
	privacy.guard(false, 'Weigh yourself', () => done.push('plain'));
	assert.deepEqual(done, ['plain'], 'not private: at once');
	privacy.guard(true, 'Evening', () => done.push('private'));
	assert.equal(privacy.asking.title, 'Evening');
	assert.deepEqual(done, ['plain'], 'private: not yet');
	assert.equal(await privacy.enter('1111'), 'wrong');
	assert.equal(privacy.text, 'Wrong PIN');
	assert.deepEqual(done, ['plain']);
	assert.equal(await privacy.enter('2468'), 'ok');
	assert.deepEqual(done, ['plain', 'private'], 'done once the PIN is right');
	assert.equal(privacy.asking, null);
	privacy.guard(true, 'Evening', () => done.push('again'));
	assert.deepEqual(done.at(-1), 'again', 'free now');
	privacy.idle(FREE_MS - 1);
	assert.ok(privacy.free);
	privacy.idle(FREE_MS);
	assert.ok(!privacy.free, 'untouched long enough: the PIN again');
});

test("a phone's pass: only after the right PIN, good while it's used, gone when untouched or locked", async () => {
	let now = 0;
	const privacy = new PrivacyController({ vault: fakeVault(), now: () => now });
	assert.equal((await privacy.passFor('1111')).problem, 'wrong');
	assert.equal((await privacy.passFor(42)).problem, 'wrong', 'not even text');
	const { pass } = await privacy.passFor('2468');
	assert.ok(typeof pass === 'string' && pass.length >= 32);
	assert.ok(!privacy.free, "the phone's PIN doesn't free the wall");
	assert.ok(privacy.passes(pass) && !privacy.passes('made up') && !privacy.passes(undefined));
	now += FREE_MS - 1;
	assert.ok(privacy.passes(pass), 'used: good for a while more');
	now += FREE_MS;
	assert.ok(!privacy.passes(pass), 'unused too long');
	const second = (await privacy.passFor('2468')).pass;
	privacy.reset();
	assert.ok(!privacy.passes(second), 'locked: no pass works');
});
