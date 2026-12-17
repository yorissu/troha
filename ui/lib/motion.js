
/**
 * Playing the shared animations from code (their look is in style/theme.css, section 3).
 */

/**
 * Plays `name` (e.g. 'shake', 'wobble') on `element` from the start, even if it's playing.
 * @param {Element | undefined} element
 * @param {string} name
 * @param {string[]} [others] Other animations to stop first.
 */
export function replay(element, name, others = []) {
	if (!element) return;
	element.classList.remove(name, ...others);
	void element.getBoundingClientRect(); // so the browser sees the class go, and starts afresh
	element.classList.add(name);
	element.addEventListener('animationend', () => element.classList.remove(name), { once: true });
}

/**
 * Cards sliding to new places when their order changes (style/theme.css: [data-slide]).
 * Each card's element is tracked by its key ({@attach slides.track(key)}); before the
 * order changes, `measure()`; after, `play()`: each card that moved starts where it was
 * and slides to its new place. (Its offset, in pixels, is a custom property: the theme moves it.)
 */
export class Slides {
	#elements = new Map();
	#before = new Map();

	/** An attachment that tracks the element as `key`'s. */
	track(key) {
		return (element) => {
			this.#elements.set(key, element);
			return () => {
				if (this.#elements.get(key) === element) this.#elements.delete(key);
			};
		};
	}

	/** Where every card is now (just before their order changes). */
	measure() {
		this.#before = new Map([...this.#elements].map(([key, element]) => [key, element.getBoundingClientRect()]));
	}

	/** Each card that moved since `measure()`: from where it was, to where it is. */
	play() {
		const moved = [];
		for (const [key, element] of this.#elements) {
			const was = this.#before.get(key);
			if (!was) continue;
			const now = element.getBoundingClientRect();
			const x = was.left - now.left;
			const y = was.top - now.top;
			if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
			element.style.setProperty('--slide-x', String(x));
			element.style.setProperty('--slide-y', String(y));
			element.dataset.slide = 'from';
			moved.push(element);
		}
		this.#before = new Map();
		if (!moved.length) return;
		void moved[0].getBoundingClientRect(); // so they start from there
		for (const element of moved) {
			element.dataset.slide = 'to';
			const done = (event) => {
				if (event.target !== element || event.propertyName !== 'transform') return;
				element.removeEventListener('transitionend', done);
				delete element.dataset.slide;
			};
			element.addEventListener('transitionend', done);
		}
	}
}

/**
 * A card on the page on show that the visitor can hide behind (controllers/fun_controller,
 * its 'corner' route): a card (not a row across the page), wide enough, all in sight, with
 * room above it to hop (anything of the visitor below its top edge is hidden: it may be short). Its
 * place in pixels ({ x, y: its top edge, width }), one of those picked at random, or null.
 * @param {() => number} [random]
 */
export function hideout(random = Math.random) {
	const root = document.documentElement;
	const size = parseFloat(getComputedStyle(root).getPropertyValue('--visitor-size')) * parseFloat(getComputedStyle(root).fontSize);
	const body = document.querySelector('.board-page .page-body')?.getBoundingClientRect();
	if (!body || !size) return null;
	const cards = [...document.querySelectorAll('.board-page .page-body .cell:not([data-span="all"])')]
		.map((cell) => cell.getBoundingClientRect())
		.filter((card) => card.width >= size * 2.2 && card.top >= size * 1.8
			&& card.left >= body.left && card.right <= body.right && card.top >= body.top && card.bottom <= body.bottom
			&& card.right <= innerWidth && card.bottom <= innerHeight);
	if (cards.length === 0) return null;
	const card = cards[Math.floor(random() * cards.length)];
	return { x: Math.round(card.left), y: Math.round(card.top), width: Math.round(card.width) };
}

/**
 * An attachment giving the visitor its place (sections/fun_layer): where it drops or peeks
 * (--visitor-at: 0…1) and the card it hides behind (--spot-x, --spot-y, --spot-width, in pixels).
 * @param {{ at: number, spot: { x: number, y: number, width: number } | null }} visit
 */
export function visitorPlace(visit) {
	return (element) => {
		element.style.setProperty('--visitor-at', String(visit.at));
		if (!visit.spot) return;
		element.style.setProperty('--spot-x', String(visit.spot.x));
		element.style.setProperty('--spot-y', String(visit.spot.y));
		element.style.setProperty('--spot-width', String(visit.spot.width));
	};
}
