
/**
 * Svelte action: moves an element to the top of the app (the end of the stage), so a
 * pop-up is drawn over everything, wherever it's written. (Anything on the way up
 * that moves or clips, like a card swinging in, would otherwise carry it along.)
 * @param {HTMLElement} node
 */
export function portal(node) {
	const home = document.querySelector('.stage-layers') ?? document.body;
	home.appendChild(node);
	return {
		destroy() {
			node.remove();
		},
	};
}
