
<!--
	Fun layer: while an easter egg plays, or the cards slide to new places, a clear cover
	over the whole screen takes every tap and key, so nothing of Troha's own is touched by
	mistake; it goes the moment they end (controllers/fun_controller). Apart from it, the
	visitor: the profile's picture, on one of its routes (a stroll, a card's corner, a romp,
	a drop, a peek), its way the screen or the card it hides behind (lib/motion.js
	visitorPlace). It never holds the screen: every tap and key goes through it, and the
	first one shoos it (it fades away).

	Props:
		busy     the screen takes no taps
		playing  what plays (controllers/fun_controller: { kind, target }), or null
		visitor  the visitor (controllers/fun_controller: { picture, route, from, at, spot, leaving }), or null
		onShoo   a touch or a key, while the visitor's here
-->

<script>
	import { visitorPlace } from '../../lib/motion.js';
	import { portal } from '../../lib/portal.js';
	import Icon from '../primitives/icon.svelte';

	let { busy = false, visitor = null, onShoo } = $props();

	/** Keys wait too (none reaches a page or a pop-up meanwhile); and a key shoos the visitor. */
	function holdKey(event) {
		if (visitor) onShoo?.();
		if (!busy) return;
		event.preventDefault();
		event.stopImmediatePropagation();
	}
</script>

<svelte:window onkeydowncapture={holdKey} onpointerdowncapture={() => visitor && onShoo?.()} />

{#if busy}
	<div use:portal class="fun-layer" aria-hidden="true"></div>
{/if}
{#if visitor}
	{#key visitor.id}
		<div use:portal class="visitor-layer" aria-hidden="true">
			<div class="visitor-way" data-route={visitor.route} data-from={visitor.from} data-leaving={visitor.leaving || undefined} {@attach visitorPlace(visitor)}>
				<div class="visitor">
					<div class="visitor-body"><span class="visitor-face"><Icon name={visitor.picture} size="xl" /></span></div>
				</div>
			</div>
		</div>
	{/key}
{/if}
