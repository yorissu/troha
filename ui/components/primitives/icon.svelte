
<!--
	Icon: one of the drawings in public/assets/icons/icons.svg, in the text colour.

	Props:
		name   the drawing's id, e.g. 'check', 'lock'
		size   's', 'm' (default), 'l' or 'xl' (a profile's picture on the picker)
-->

<script>
	let { name, size = 'm' } = $props();
</script>

<svg class="icon" data-size={size} viewBox="0 0 24 24" aria-hidden="true"><use href="/assets/icons/icons.svg#{name}" /></svg>
