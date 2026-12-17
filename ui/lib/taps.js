
/**
 * Taps made reliable: one touch is one tap, and a tap is never lost. Touchscreens
 * can be messy:
 *   - some send a copy of every touch as a mouse press (and so a second click);
 *   - a bouncy panel can report one tap several times;
 *   - a button that squishes when pressed can shrink out from under a finger near
 *     its edge, so the tap lands on whatever is underneath.
 *
 * guardTaps(document) looks after every button on the page (main.js sets it up
 * first, so extra clicks reach nobody). `press` is for on-screen keys, which type the
 * moment they're touched.
 */

const MOUSE_AFTER_TOUCH_MS = 600; // a mouse press this soon after a touch is a copy of it
const KEY_BOUNCE_MS = 90;         // the same key again this soon is the panel bouncing
const CLICK_BOUNCE_MS = 120;      // the same button clicked again this soon is too
const SQUISHING = '.rectangle.interactive';

let lastTouchAt = -Infinity;

function noteTouch(event, now) {
	if (event.pointerType === 'touch') lastTouchAt = now;
}

function isMouseCopy(event, now) {
	return event.pointerType === 'mouse' && now - lastTouchAt < MOUSE_AFTER_TOUCH_MS;
}

/** True when called for the same thing again within `ms` of the last call that wasn't a bounce. */
function bounceCheck(ms) {
	let last = { thing: null, at: -Infinity };
	return (thing, now) => {
		if (thing === last.thing && now - last.at < ms) return true;
		last = { thing, at: now };
		return false;
	};
}

/**
 * Drops extra clicks (the mouse copy of a touch, and the same button clicked again
 * within a moment), and keeps taps at the edge of a squishing button.
 * @param {Document | HTMLElement} root
 */
export function guardTaps(root) {
	const isBounce = bounceCheck(CLICK_BOUNCE_MS);
	let pressed = null; // { element, rect } of the last press on a squishing element

	root.addEventListener('pointerdown', (event) => {
		noteTouch(event, performance.now());
		const element = event.isPrimary ? event.target.closest?.(SQUISHING) : null;
		pressed = element ? { element, rect: element.getBoundingClientRect() } : null; // its full size, before it shrinks
	}, true);
	root.addEventListener('pointercancel', () => { pressed = null; }, true); // e.g. it became a scroll

	root.addEventListener('click', (event) => {
		if (!event.isTrusted) return; // clicks made in code (below) pass
		const now = performance.now();
		const target = event.target.closest?.('button, [role="button"]') ?? event.target;
		if (isMouseCopy(event, now) || isBounce(target, now)) {
			event.stopImmediatePropagation();
			event.preventDefault();
			return;
		}
		if (!pressed) return;
		const { element, rect } = pressed;
		pressed = null;
		if (element.contains(event.target) || !element.isConnected || element.disabled) return;
		const { clientX: x, clientY: y } = event;
		if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return; // slid off on purpose
		event.stopImmediatePropagation(); // not a tap on what's underneath
		event.preventDefault();
		element.click();
	}, true);
}

/**
 * Svelte action for an on-screen key: calls `onPress` the moment a finger (or the
 * mouse) goes down on it, once per press (mouse copies and bounces are dropped), and
 * `onRelease` when it lets go. Enter or Space on a focused key press it too.
 * @param {HTMLElement} node
 * @param {{key: string, onPress: (key: string) => void, onRelease?: () => void}} options
 */
export function press(node, options) {
	let current = options;
	const isBounce = bounceCheck(KEY_BOUNCE_MS);
	const down = (event) => {
		if (!event.isPrimary || event.button !== 0 || node.disabled) return;
		event.preventDefault(); // keeps the focus (and the caret) where it is
		const now = performance.now();
		noteTouch(event, now);
		if (isMouseCopy(event, now) || isBounce(current.key, now)) return;
		current.onPress(current.key);
	};
	const up = () => current.onRelease?.();
	const keydown = (event) => {
		if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
			event.preventDefault();
			current.onPress(current.key);
		}
	};
	node.addEventListener('pointerdown', down);
	node.addEventListener('pointerup', up);
	node.addEventListener('pointerleave', up);
	node.addEventListener('pointercancel', up);
	node.addEventListener('keydown', keydown);
	return {
		update(next) { current = next; },
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointerleave', up);
			node.removeEventListener('pointercancel', up);
			node.removeEventListener('keydown', keydown);
		},
	};
}
