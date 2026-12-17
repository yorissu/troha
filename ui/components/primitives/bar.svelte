
<!--
	Bar: how far along something is (e.g. today's goals done), as a filled track.

	Props:
		fraction  0 to 1
		label     what it measures, spoken (e.g. "3 of 5 done")
-->

<script>
	let { fraction = 0, label = null } = $props();

	const clamped = $derived(Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0)));
</script>

<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(clamped * 100)}
	aria-label={label}>
	<div class="bar-fill" style:--fraction={clamped}></div>
</div>
