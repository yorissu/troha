
<!--
	Shade: over the whole window, above everything: dims it (night), or blacks it out
	(the screen "off"). While black it catches the first tap, which only wakes it.

	Props:
		level   null (none), 'dim' or 'blank'
		onWake  the black shade was tapped
-->

<script>
	let { level = null, onWake } = $props();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (any key wakes it too: see the screen controller) -->
<div class="shade" data-level={level} aria-hidden="true"
	onpointerdown={(event) => { if (level === 'blank') { event.preventDefault(); event.stopPropagation(); onWake?.(); } }}></div>
