import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIN_REMARKS, waitWords } from '../../ui/lib/pin_words.js';

test('the wait after too many PINs: seconds, then minutes and seconds', () => {
	assert.equal(waitWords(45), 'Too many tries. Try again in 45s');
	assert.equal(waitWords(60), 'Too many tries. Try again in 1:00');
	assert.equal(waitWords(185), 'Too many tries. Try again in 3:05');
	assert.equal(PIN_REMARKS.wrong, 'Wrong PIN');
});
