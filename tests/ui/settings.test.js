import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SettingsController } from '../../ui/controllers/settings_controller.svelte.js';

function setUp() {
	const vault = {
		state: 'unlocked', pinLength: 4,
		async checkPin(pin) { return pin === '2468' ? 'ok' : pin === '0000' ? 'nice-try' : 'wrong'; },
		async changePin(current, next) { this.changed = [current, next]; return 'ok'; },
		async newRecoveryKey(pin) { return pin === '2468' ? { key: 'ABCD-EFGH' } : { problem: 'wrong' }; },
	};
	const settings = new SettingsController({ data: { data: null, change: () => false }, vault, theme: {}, toast: { show() {} }, screen: null });
	return { settings, vault };
}

test('changing the PIN: the current one is checked at once, then the new one twice', async () => {
	const { settings, vault } = setUp();
	settings.startPinChange();
	assert.equal(await settings.enterPin('1111'), 'wrong');
	assert.equal(settings.pin.step, 'current');
	assert.equal(await settings.enterPin('0000'), 'nice-try');
	assert.equal(settings.pin.note, 'Nice try 😏');
	assert.equal(await settings.enterPin('2468'), 'ok');
	assert.equal(await settings.enterPin('0000'), 'too-easy');
	assert.equal(await settings.enterPin('5813'), 'ok');
	assert.equal(await settings.enterPin('5814'), 'mismatch');
	assert.equal(settings.pin.step, 'new');
	await settings.enterPin('5813');
	assert.equal(await settings.enterPin('5813'), 'ok');
	assert.deepEqual(vault.changed, ['2468', '5813']);
	assert.equal(settings.pin, null);
});

test('a new recovery key shows once, and never once the profile has locked', async () => {
	const { settings, vault } = setUp();
	settings.makeRecoveryKey();
	assert.equal(await settings.enterPin('2468'), 'ok');
	assert.equal(settings.recoveryKey, 'ABCD-EFGH');
	settings.reset();
	settings.makeRecoveryKey();
	const asked = settings.enterPin('2468');
	vault.state = 'locked';
	settings.reset();
	await asked;
	assert.equal(settings.recoveryKey, null);
});

test("a PIN pad closed while its PIN is being checked doesn't come back with the answer", async () => {
	const { settings, vault } = setUp();
	vault.changePin = async () => 'error';
	settings.startPinChange();
	await settings.enterPin('2468');
	await settings.enterPin('5813');
	const changing = settings.enterPin('5813');
	settings.cancelPinChange();
	assert.equal(await changing, 'busy');
	assert.equal(settings.pin, null, 'the PIN change: closed');
	settings.makeRecoveryKey();
	const making = settings.enterPin('1111');
	settings.cancelPinChange();
	assert.equal(await making, 'busy');
	assert.equal(settings.pin, null, 'the recovery key: closed');
});

test('the night time changed while locked: nothing happens (nothing to change)', () => {
	const { settings } = setUp();
	settings.setRange('nightTime', { from: '21:00', until: '06:00' }); // data is null: no error
});
