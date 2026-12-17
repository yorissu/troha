
// Times of day and their ranges (ui/lib/time_ranges.js).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitInside, rangeLength, sleepLimit, within } from '../../ui/lib/time_ranges.js';

const night = { from: '20:00', until: '07:00' };

test('ranges wrap past midnight', () => {
	assert.ok(within('23:30', night));
	assert.ok(within('07:00', night));
	assert.ok(!within('12:00', night));
});

test('the sleep time is pulled inside the night', () => {
	assert.deepEqual(fitInside(night, { from: '22:00', until: '06:00' }), { from: '22:00', until: '06:00' });
	assert.deepEqual(fitInside(night, { from: '18:00', until: '06:00' }), { from: '20:00', until: '06:00' });
	assert.deepEqual(fitInside(night, { from: '22:00', until: '09:00' }), { from: '22:00', until: '07:00' });
	assert.deepEqual(fitInside({ from: '21:00', until: '23:00' }, { from: '22:30', until: '22:00' }), { from: '22:30', until: '23:00' });
});

test('each end of the sleep time can only move within the night, not past the other end', () => {
	const sleep = { from: '22:00', until: '06:00' };
	assert.deepEqual(sleepLimit(night, sleep, 'from'), { from: '20:00', until: '06:00' });
	assert.deepEqual(sleepLimit(night, sleep, 'until'), { from: '22:00', until: '07:00' });
});

test('a range\'s length', () => {
	assert.equal(rangeLength(night), '11 h');
	assert.equal(rangeLength({ from: '22:30', until: '07:00' }), '8 h 30 min');
});
