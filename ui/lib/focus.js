
/**
 * Keeping keyboard focus where it makes sense: inside a pop-up while it's open, and
 * back where it was once it closes.
 */

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Svelte action for a pop-up: focus moves into it (so keys go to it, not to what
 * opened it underneath), Tab and Shift+Tab stay inside it, and when it goes, focus
 * goes back to what had it before.
 * @param {HTMLElement} node
 */
export function trapFocus(node) {
	const before = document.activeElement;
	if (!node.contains(document.activeElement)) {
		node.setAttribute('tabindex', '-1');
		node.focus({ preventScroll: true });
	}
	const keydown = (event) => {
		if (event.key !== 'Tab') return;
		const items = [...node.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent !== null);
		if (!items.length) return;
		const first = items[0];
		const last = items.at(-1);
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	};
	node.addEventListener('keydown', keydown);
	return {
		destroy() {
			node.removeEventListener('keydown', keydown);
			if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
		},
	};
}
