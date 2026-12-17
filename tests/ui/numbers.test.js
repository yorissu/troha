
// The keypad number entry (ui/lib/numbers.js): what each key does, and the odd things people type.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryOf, formatNumber, readValue, showEntry, typeKey, value } from '../../ui/lib/numbers.js';

const typeAll = (keys, rules = { decimals: 2 }, start = '') =>
	keys.reduce((text, key) => typeKey(text, key, rules), start);

test('digits, a decimal point and its decimals', () => {
	assert.equal(typeAll(['7', '2', '.', '4']), '72.4');
	assert.equal(typeAll(['7', '.', '2', '5', '9']), '7.25'); // a third decimal doesn't fit
	assert.equal(typeAll(['.', '5']), '0.5');                  // a point first starts with 0
	assert.equal(typeAll(['1', '.', '.', '2']), '1.2');        // a second point is ignored
});

test('no leading zeros, and no point for whole numbers', () => {
	assert.equal(typeAll(['0', '0', '7']), '7');
	assert.equal(typeAll(['0', '.', '0', '5']), '0.05');
	assert.equal(typeAll(['1', '.', '5'], { decimals: 0 }), '15');
});

test('no sign key, but a negative value (entered on a phone) is edited as it is', () => {
	assert.equal(typeAll(['5', '±']), '5');
	assert.equal(typeAll(['3'], undefined, '-0'), '-3');
	assert.equal(typeAll(['.', '5'], undefined, '-2'), '-2.5');
});

test('a value typed on a phone: a comma or a point, its decimals, a sign if it may have one', () => {
	assert.deepEqual(readValue(' 72,5 ', { decimals: 1, signed: true }), { value: 72.5 });
	assert.deepEqual(readValue('−0.7', { decimals: 1, signed: true }), { value: -0.7 });
	assert.deepEqual(readValue('-0', { decimals: 0, signed: true }), { value: 0 });
	assert.ok(readValue('-3', { decimals: 0, signed: false }).problem);
	assert.ok(readValue('1.25', { decimals: 1, signed: true }).problem);
	assert.ok(readValue('12a', { decimals: 1, signed: true }).problem);
	assert.ok(readValue('', { decimals: 1, signed: true }).problem);
});

test('backspace, down to nothing (never a lone minus)', () => {
	assert.equal(typeAll(['back'], undefined, '72.4'), '72.');
	assert.equal(typeAll(['back'], undefined, '-5'), '');
	assert.equal(typeAll(['back', 'back'], undefined, ''), '');
});

test('too many digits is a slip of the finger', () => {
	assert.equal(typeAll(Array(20).fill('9')).length, 12);
});

test('value: finished entries only', () => {
	assert.equal(value('72.4'), 72.4);
	assert.equal(value('72.'), 72);
	assert.equal(value('-0.5'), -0.5);
	assert.equal(value(''), null);
	assert.equal(value('-'), null);
});

test('entryOf: a stored value back into an entry', () => {
	assert.equal(entryOf(74.2, 1), '74.2');
	assert.equal(entryOf(74, 2), '74');
	assert.equal(entryOf(0.1 + 0.2, 2), '0.3'); // floating-point noise doesn't show
	assert.equal(entryOf(null, 1), '');
	assert.equal(entryOf(Number.NaN, 1), '');
});

test('shown in the reader\'s own way', () => {
	assert.equal(showEntry('-72.5', 'lt-LT'), '−72,5');
	assert.equal(formatNumber(1234.5, 'en-US', 1), '1,234.5');
});
