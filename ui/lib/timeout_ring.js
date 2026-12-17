
/**
 * Timeout ring (ported from the old Troha): turns an element's own border into a
 * countdown. The border becomes a faint track, and a line along it empties as time
 * runs out, starting from the top centre.
 *
 * Any element can have one (toasts, the lock button, the Screen button, the page
 * buttons). It measures the element's real size, border and corner radius, so it
 * fits any shape: square, pill or round. Its colour comes from --timeout-color in
 * style/theme.css (.has-timeout-ring, .timeout-ring, .timeout-fill); this only draws
 * the shape and sets custom properties:
 *   --ring-border  the host's border width (the ring sits on it)
 *   --ring-left    how much is left, 0–1 (set on the path itself, so it redraws)
 *   --ring-ms      a countdown running by itself (run): how long it takes
 *
 * In markup: {@attach fromAction(timeoutRing, () => fraction)}  (1 = full, 0 = empty,
 * null = none), or {@attach fromAction(timeoutRun, () => ms)} to count down by itself.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const REFILL_JUMP = 0.1; // more than a step's worth up at once: filled up again, not filling

class TimeoutRing {
	#host;
	#svg = document.createElementNS(SVG_NS, 'svg');
	#path = document.createElementNS(SVG_NS, 'path');
	#resize;
	#left = null; // the fraction shown now

	/** @param {Element} host The element whose border becomes the countdown. */
	constructor(host) {
		this.#host = host;
		this.#svg.setAttribute('class', 'timeout-ring');
		this.#svg.setAttribute('aria-hidden', 'true');
		this.#svg.setAttribute('hidden', '');
		this.#path.setAttribute('class', 'timeout-fill');
		this.#path.setAttribute('pathLength', '1');
		this.#svg.append(this.#path);
		host.classList.add('has-timeout-ring');
		host.append(this.#svg);
		this.#resize = new ResizeObserver(() => this.#fit());
		this.#resize.observe(host);
		this.#fit();
	}

	/**
	 * How much is left: 1 = full, 0 = empty; null hides it.
	 * @param {number|null} fraction
	 */
	setTimeLeft(fraction) {
		this.#path.classList.remove('running');
		this.#svg.toggleAttribute('hidden', fraction === null);
		this.#host.classList.toggle('timing', fraction !== null);
		if (fraction === null) {
			this.#left = null;
			return;
		}
		const left = Math.min(1, Math.max(0, fraction));
		// It glides from one step to the next (steps come once a second: a steady, smooth
		// line, emptying or filling); a jump back up (a touch) is quick.
		this.#path.classList.toggle('refill', this.#left !== null && left - this.#left > REFILL_JUMP);
		this.#left = left;
		this.#path.style.setProperty('--ring-left', String(1 - left));
	}

	/** Counts down by itself, from full to empty, over `ms`. */
	run(ms) {
		this.setTimeLeft(1);
		this.#path.style.setProperty('--ring-ms', `${Math.max(0, Math.round(ms))}ms`);
		void this.#path.getBoundingClientRect(); // start it afresh
		this.#path.classList.add('running');
	}

	destroy() {
		this.#resize.disconnect();
		this.#svg.remove();
		this.#host.classList.remove('has-timeout-ring', 'timing');
	}

	/** Draws the line exactly on the border: a rounded rectangle starting at the top centre. */
	#fit() {
		const host = /** @type {HTMLElement} */ (this.#host);
		const width = host.offsetWidth;
		const height = host.offsetHeight;
		if (!width || !height) return;
		const style = getComputedStyle(host);
		const border = parseFloat(style.borderTopWidth) || 1;
		const half = border / 2;
		const corner = style.borderTopLeftRadius;
		const cornerPx = corner.endsWith('%') ? (parseFloat(corner) / 100) * width : parseFloat(corner) || 0;
		const radius = Math.max(0, Math.min(cornerPx, width / 2, height / 2) - half);
		const [left, top, right, bottom] = [half, half, width - half, height - half];

		this.#svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
		this.#svg.style.setProperty('--ring-border', `${border}px`);
		this.#path.setAttribute('stroke-width', String(border));
		this.#path.setAttribute('d', [
			`M${width / 2} ${top}`,
			`H${right - radius}`, `A${radius} ${radius} 0 0 1 ${right} ${top + radius}`,
			`V${bottom - radius}`, `A${radius} ${radius} 0 0 1 ${right - radius} ${bottom}`,
			`H${left + radius}`, `A${radius} ${radius} 0 0 1 ${left} ${bottom - radius}`,
			`V${top + radius}`, `A${radius} ${radius} 0 0 1 ${left + radius} ${top}`,
			'Z',
		].join(' '));
	}
}

/** The action: its border shows `fraction` left (1 = full, 0 = empty, null = none). */
export function timeoutRing(host, fraction) {
	const ring = new TimeoutRing(host);
	ring.setTimeLeft(fraction ?? null);
	return {
		update: (next) => ring.setTimeLeft(next ?? null),
		destroy: () => ring.destroy(),
	};
}

/** The action: its border counts down by itself over `ms` (null: no ring). */
export function timeoutRun(host, ms) {
	const ring = new TimeoutRing(host);
	const start = (time) => (time === null || time === undefined ? ring.setTimeLeft(null) : ring.run(time));
	start(ms);
	return {
		update: start,
		destroy: () => ring.destroy(),
	};
}
