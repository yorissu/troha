
<!--
	Layer: covers the content area, over everything else (it's moved to the top of the
	app, wherever it's written). The base of pop-ups. The on-screen keyboard is never
	covered.

	Props:
		place       'center' (default) or 'top'
		dim         dims what's underneath
		onBackdrop  a tap on the layer itself, beside what's in it
		onEscape    Escape pressed while it's the top layer
		onDismiss   it must close for good (locking, going home: lib/layers.js closeAll); else onEscape
		label       what it is, for screen readers (a pop-up's title)
-->

<script>
	import { onMount } from 'svelte';
	import { pushLayer } from '../../lib/layers.js';
	import { portal } from '../../lib/portal.js';

	let { place = 'center', dim = false, onBackdrop, onEscape, onDismiss, label = null, children } = $props();

	let element = $state();
	let pressedOnBackdrop = false;

	onMount(() => pushLayer({ element, modal: dim, onEscape: () => onEscape?.(), onDismiss: () => (onDismiss ?? onEscape)?.() }));

	// A tap beside the pop-up: down and up both on the layer itself (a drag that starts
	// in a text field and ends outside isn't a tap outside).
	function down(event) {
		pressedOnBackdrop = event.target === element;
	}

	function up(event) {
		if (pressedOnBackdrop && event.target === element) onBackdrop?.();
		pressedOnBackdrop = false;
	}
</script>

<div bind:this={element} use:portal class="layer" data-place={place} data-dim={dim || undefined}
	role={dim ? 'dialog' : 'status'} aria-modal={dim || undefined} aria-label={label}
	onpointerdown={down} onpointerup={up}>
	{@render children?.()}
</div>
