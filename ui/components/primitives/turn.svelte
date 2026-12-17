
<!--
	Turn: an SVG group turned round the middle of its drawing by `degrees`, gliding
	there (the clock dial's hands).

	Props:
		degrees
		quick    glides fast (e.g. while dragging)
		class    the classes of the component built on it
-->

<script>
	let { degrees = 0, quick = false, class: className = '', children } = $props();
</script>

<g class="turn {className}" data-quick={quick || undefined} style:--turn={degrees}>
	{@render children?.()}
</g>
