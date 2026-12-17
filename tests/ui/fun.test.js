
// Easter eggs (controllers/fun_controller): what plays, for how long, and when the visitor comes.

import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { FunController } from '../../ui/controllers/fun_controller.svelte.js';

/** A controller with a fake second ticker (tick() runs its listeners). */
function setUp({ calm = false, canVisit = () => true, hideout = () => null } = {}) {
	const ticks = [];
	const idle = { onTick: (listener) => ticks.push(listener) };
	let seed = 1;
	const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	const fun = new FunController({ idle, canVisit, picture: () => 'pic_fox', hideout, random, calm: () => calm });
	return { fun, idle, tick: () => ticks.forEach((listener) => listener()) };
}

test('a big word tapped plays (the day number swings, others wave); the screen takes no taps till it ends', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { fun } = setUp();
		fun.tapWord('day');
		assert.deepEqual([fun.playingOn('day'), fun.playingOn('month'), fun.busy], ['swing', null, true]);
		fun.tapWord('month');
		assert.equal(fun.playingOn('month'), null, 'one at a time');
		mock.timers.tick(1700);
		assert.equal(fun.busy, false, 'back to normal');
		fun.tapWord('month');
		assert.equal(fun.playingOn('month'), 'wave');
		mock.timers.tick(1700);
		assert.equal(fun.playing, null);
	} finally {
		mock.timers.reset();
	}
});

test("a page's title tapped: its letters wave, as the other big words'", () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { fun } = setUp();
		fun.tapWord('title');
		assert.deepEqual([fun.playingOn('title'), fun.busy], ['wave', true]);
		mock.timers.tick(1700);
		assert.equal(fun.busy, false);
	} finally {
		mock.timers.reset();
	}
});

test('the visitor: soon after Troha starts, then every minute or two, touched or not, when it may come', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		let allowed = false;
		const { fun, tick } = setUp({ canVisit: () => allowed });
		const realNow = performance.now.bind(performance);
		let later = 0;
		performance.now = () => realNow() + later;
		try {
			later = 10 * 1000;
			allowed = true;
			tick();
			assert.equal(fun.visitor, null, 'not straight away');
			later = 31 * 1000;
			allowed = false;
			tick();
			assert.equal(fun.visitor, null, 'not while it may not (not on the board, the screen off)');
			allowed = true;
			tick();
			assert.deepEqual([fun.visitor?.picture, fun.busy], ['pic_fox', false], "within half a minute, the profile's picture runs across, holding nothing");
			mock.timers.tick(9000);
			assert.equal(fun.visitor, null, 'gone, whichever way it went');
			later += 40 * 1000;
			tick();
			assert.equal(fun.visitor, null, 'not again so soon');
			later += 2 * 60 * 1000;
			tick();
			assert.ok(fun.visitor, 'within two minutes, again');
			fun.stop();
			fun.visits = false;
			later += 5 * 60 * 1000;
			tick();
			assert.equal(fun.visitor, null, 'visits off');
		} finally {
			performance.now = realNow;
		}
	} finally {
		mock.timers.reset();
	}
});

test('the visitor: a different route each time, behind a card only when there is one', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const card = { x: 300, y: 400, width: 320 };
		let spot = null;
		const { fun } = setUp({ hideout: () => spot });
		const routes = [];
		for (let i = 0; i < 40; i += 1) {
			fun.visit();
			routes.push(fun.visitor.route);
			assert.equal(fun.visitor.spot, null, 'no card on screen: never behind one');
			mock.timers.tick(9000);
		}
		assert.ok(routes.every((route, i) => i === 0 || route !== routes[i - 1]), `never the same twice running (${routes})`);
		assert.deepEqual(new Set(routes), new Set(['stroll', 'romp', 'drop', 'peek']));

		spot = card;
		const seen = new Set();
		for (let i = 0; i < 40; i += 1) {
			fun.visit();
			seen.add(fun.visitor.route);
			if (fun.visitor.route === 'corner') assert.deepEqual(fun.visitor.spot, card);
			else assert.equal(fun.visitor.spot, null);
			assert.ok(fun.visitor.at >= 0.25 && fun.visitor.at <= 0.7);
			mock.timers.tick(9000);
		}
		assert.ok(seen.has('corner'), 'a card on screen: sometimes behind it');

		fun.visit('drop');
		assert.equal(fun.visitor.route, 'drop', 'a route asked for');
		mock.timers.tick(6900);
		assert.ok(fun.visitor);
		mock.timers.tick(200);
		assert.equal(fun.visitor, null, 'as long as its route takes');
		spot = null;
		fun.visit('corner');
		assert.equal(fun.visitor.route, 'stroll', 'behind a card, with none: a stroll instead');
	} finally {
		mock.timers.reset();
	}
});

test('the visitor never holds the screen: a touch shoos it (it fades), and taps still play', () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	try {
		const { fun } = setUp();
		fun.visit('romp');
		assert.equal(fun.busy, false, 'taps go through');
		fun.tapWord('day');
		assert.equal(fun.playingOn('day'), 'swing', 'a big word tapped meanwhile still plays');
		fun.shoo();
		assert.deepEqual([fun.visitor?.route, fun.visitor?.leaving], ['romp', true], 'fading away');
		mock.timers.tick(600);
		assert.equal(fun.visitor, null, 'gone');
		fun.shoo();
		assert.equal(fun.visitor, null);
	} finally {
		mock.timers.reset();
	}
});

test('less motion asked for: nothing plays, and nothing holds the screen', () => {
	const { fun } = setUp({ calm: true });
	fun.tapWord('day');
	fun.tapWord('title');
	fun.celebrate();
	assert.equal(fun.visit(), false);
	assert.equal(fun.busy, false);
});
