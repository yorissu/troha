
/**
 * Which layers are open, top last: Escape goes to the top one.
 *
 * A rule: a pop-up never opens from a pop-up. Two at once stack two dimmed layers,
 * leave it unclear which one a tap or Escape is for, and the one underneath can
 * change or close beneath the other. What a pop-up needs (a date, "Delete?") is done
 * inside it instead. If one ever opens while another is open, it's reported as an
 * error (the end-to-end test fails on any error), so it can't start by accident.
 */

const open = [];
let listening = false;

/**
 * Adds a layer to the top.
 * @param {{element: HTMLElement, modal?: boolean, onEscape?: () => void, onDismiss?: () => void}} layer
 *   modal: a pop-up (it dims what's under it)
 *   onEscape: Escape (may do less than closing, e.g. step back out of a picker inside it)
 *   onDismiss: closes it for good, whatever it shows (closeAll(): locking, going home)
 * @returns {() => void} Removes it again.
 */
export function pushLayer(layer) {
	if (layer.modal && open.some((other) => other.modal)) {
		console.error('A pop-up was opened from a pop-up. Do what it needs inside the first one instead (see lib/layers.js).');
	}
	open.push(layer);
	if (!listening) {
		document.addEventListener('keydown', escape);
		listening = true;
	}
	return () => {
		const index = open.indexOf(layer);
		if (index !== -1) open.splice(index, 1);
	};
}

/**
 * True if `node` should hear keys now: no pop-up is open, or it's inside the top one
 * (a keypad on the page underneath, or in a pop-up under another, stays quiet).
 */
export function hearsKeys(node) {
	return open.length === 0 || Boolean(node && open.at(-1).element?.contains(node));
}

/** True while any pop-up is open (e.g. keys meant for the page underneath are ignored). */
export function anyLayerOpen() {
	return open.length > 0;
}

/**
 * Closes every pop-up, top first: going back to Today after a while untouched, or
 * before asking to lock. Each closes for good (onDismiss), even one that Escape only
 * steps back in, or that only its own buttons close otherwise.
 */
export function closeAll() {
	for (const layer of [...open].reverse()) {
		if (layer.modal) (layer.onDismiss ?? layer.onEscape)?.();
	}
}

function escape(event) {
	if (event.key !== 'Escape' || !open.length) return;
	const top = open.at(-1);
	if (!top.onEscape) return;
	event.preventDefault();
	event.stopImmediatePropagation(); // Escape is the pop-up's, not also a keypad's inside it
	top.onEscape();
}
