
<!--
	Swatch: a round button in one of the palette's colours (choosing a goal's colour).

	Props:
		color     a palette colour, e.g. 'mint'
		selected  the chosen one (it grows, with a ring round it)
		ariaLabel its spoken name (e.g. "Mint")
		onTap
-->

<script>
	import Rectangle from '../primitives/rectangle.svelte';

	let { color, selected = false, ariaLabel = null, onTap } = $props();
</script>

<Rectangle as="button" type="button" class="swatch" tone={color} shape="round" data-selected={selected || undefined}
	aria-label={ariaLabel ?? color} aria-pressed={selected} onclick={() => onTap?.(color)} />
