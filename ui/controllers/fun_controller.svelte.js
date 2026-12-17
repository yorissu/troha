
/**
 * Easter eggs: small animations, now and then, on the board. While one plays, the screen
 * takes no taps or keys (sections/fun_layer.svelte), so nothing of Troha's own is touched
 * by mistake; it's back the moment it ends. None plays for those who asked their system
 * for less motion.
 *
 *   swing     the big day number in the sidebar, tapped: it swings from its top, and settles
 *   wave      a big word tapped (the weekday, the month, the year, the clock, a page's
 *             title): its letters rise and settle, one after another
 *   hop       everything done today: the cards hop, one after another (with the confetti)
 *   visit     every minute or two, the profile's picture comes by (whether or not someone's
 *             using the screen). It never holds the screen: taps and keys go through to
 *             Troha, and the first one shoos it (it fades away: shoo). Its routes (never the
 *             same twice in a row):
 *               stroll  peeks up at one side, looks round, trots across, stops halfway
 *                       to jump, and trots off the other side
 *               corner  peeks out from behind a card, looks round, ducks, pops up at the
 *                       card's corner and hugs it, hops for joy, and sinks back behind
 *               romp    runs in, chases its tail, dashes ahead, hops twice, turns and
 *                       runs back a bit, looks round, and dashes off
 *               drop    falls in from the top, bounces, sits dazed, shakes its head,
 *                       and rolls away
 *               peek    leans in from the side, peers, hops in, waves, startles, and
 *                       slips out (and peeks once more)
 */

/** How long each plays: keep in step with the --duration-fun-… values in style/theme.css. */
const LENGTHS = { swing: 1700, wave: 1700, hop: 1700 };
/** The visitor's routes, and how long each takes (--duration-visit-…). */
const ROUTES = { stroll: 9000, corner: 8000, romp: 9000, drop: 7000, peek: 6500 };
/** The visitor, shooed: how long it takes to fade away (--duration-visit-leave). */
const LEAVE_MS = 600;
/** The visitor's first visit, after Troha starts (a random wait between these)… */
const FIRST_VISIT_MS = [15 * 1000, 30 * 1000];
/** …and the wait before each next one. */
const VISIT_GAP_MS = [45 * 1000, 2 * 60 * 1000];

export class FunController {
	/** What's playing (it holds the screen): { id (a new one each time), kind, target (what was tapped: 'day', 'month', 'clock', 'title'…) }, or null. */
	playing = $state(null);
	/**
	 * The visitor on screen (it never holds it): { id, picture, route, from ('left' or 'right'),
	 * at (where it drops or peeks: 0…1), spot (the card it hides behind: { x, y, width }, or
	 * null), leaving (shooed: fading away) }, or null.
	 */
	visitor = $state(null);
	/** Whether the visitor comes by itself (not while a test drives the app: it would come mid-test). */
	visits = $state(!globalThis.navigator?.webdriver);

	#canVisit;
	#picture;
	#random;
	#calm;
	#timers = [];
	#nextVisit;
	#lastId = 0;
	#hideout;
	#lastRoute = null;

	/**
	 * @param {object} options
	 * @param {{ onTick: (listener: () => void) => () => void }} [options.idle]  ticks every second
	 * @param {() => boolean} [options.canVisit]  whether the visitor may come now (the board on screen, the screen not off)
	 * @param {() => string} [options.picture]  the profile's picture (an icon's name)
	 * @param {(random: () => number) => ({ x: number, y: number, width: number } | null)} [options.hideout]
	 *        a card on screen the visitor can hide behind (its place, in pixels), or null
	 * @param {() => number} [options.random]
	 * @param {() => boolean} [options.calm]  less motion wanted: nothing plays
	 */
	constructor({ idle = null, canVisit = () => false, picture = () => 'account', hideout = () => null, random = Math.random, calm = reducedMotion } = {}) {
		this.#hideout = hideout;
		this.#canVisit = canVisit;
		this.#picture = picture;
		this.#random = random;
		this.#calm = calm;
		this.#nextVisit = this.#visitGap(FIRST_VISIT_MS);
		idle?.onTick(() => this.#tick());
	}

	/** Whether something plays that holds the screen (it takes no taps meanwhile; never the visitor). */
	get busy() {
		return this.playing !== null;
	}

	/** What's playing on `target` ('day', 'month', 'title'…): its kind, or null. */
	playingOn(target) {
		return this.playing?.target === target ? this.playing.kind : null;
	}

	/** A big word tapped: the day number swings, other words wave. */
	tapWord(target) {
		this.#play(target === 'day' ? 'swing' : 'wave', target);
	}

	/** Everything done today: the cards hop. */
	celebrate() {
		this.#play('hop', 'today');
	}

	/**
	 * The visitor, now (it comes by itself too: see #tick), on `route` or one picked at random
	 * (not the last one; behind a card only when there's one on screen).
	 */
	visit(route = null) {
		if (this.playing || this.visitor || this.#calm()) return false;
		const spot = route === null || route === 'corner' ? this.#hideout(this.#random) : null;
		if (route === null) {
			const routes = Object.keys(ROUTES).filter((name) => name !== this.#lastRoute && (name !== 'corner' || spot));
			route = routes[Math.floor(this.#random() * routes.length)];
		}
		if (route === 'corner' && !spot) route = 'stroll';
		this.#lastRoute = route;
		const from = this.#random() < 0.5 ? 'left' : 'right';
		// Where it falls in (drop) or peeks from (peek): a share of the screen's width or height.
		const at = 0.25 + this.#random() * 0.45;
		const id = (this.#lastId += 1);
		this.visitor = { id, picture: this.#picture(), route, from, at, spot: route === 'corner' ? spot : null, leaving: false };
		this.#later(ROUTES[route], () => {
			if (this.visitor?.id === id) this.visitor = null;
		});
		return true;
	}

	/** A touch or a key, anywhere: the visitor (if it's here) fades away; the touch goes on to Troha. */
	shoo() {
		const visitor = this.visitor;
		if (!visitor || visitor.leaving) return;
		this.visitor = { ...visitor, leaving: true };
		this.#later(LEAVE_MS, () => {
			if (this.visitor?.id === visitor.id) this.visitor = null;
		});
	}

	/** Stops whatever plays (leaving the board: a profile closing, a page put away). */
	stop() {
		for (const timer of this.#timers) clearTimeout(timer);
		this.#timers = [];
		this.playing = null;
		this.visitor = null;
	}

	#play(kind, target) {
		if (this.playing || this.#calm()) return false;
		const id = (this.#lastId += 1);
		this.playing = { id, kind, target };
		this.#later(LENGTHS[kind], () => {
			if (this.playing?.id === id) this.stop();
		});
		return true;
	}

	#later(ms, run) {
		this.#timers.push(setTimeout(run, ms));
	}

	#visitGap([least, most] = VISIT_GAP_MS) {
		return performance.now() + least + this.#random() * (most - least);
	}

	/** Every second: the visitor, if it's time. */
	#tick() {
		if (!this.visits || this.playing || this.visitor) return;
		if (performance.now() < this.#nextVisit || !this.#canVisit()) return;
		this.#nextVisit = this.#visitGap();
		this.visit();
	}
}

/** Whether the system asks for less motion. */
function reducedMotion() {
	return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
