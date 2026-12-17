
<!--
	Gauge: a ring that fills up to a share (CPU busy, memory used…), with the value in
	its middle. In the warning colour when `warn`.

	Props:
		fraction  0 to 1
		value     the words in the middle, e.g. "42%"
		label     what it measures, spoken
		warn
-->

<script>
	let { fraction = 0, value = '', label = null, warn = false } = $props();

	const share = $derived(Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0)));
</script>

<svg class="gauge" data-warn={warn || undefined} viewBox="0 0 100 100" role="img" aria-label="{label}: {value}">
	<circle class="gauge-track" cx="50" cy="50" r="42" pathLength="100" />
	<circle class="gauge-fill" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="{share * 100} 100" />
	<text class="gauge-value" x="50" y="50">{value}</text>
</svg>
