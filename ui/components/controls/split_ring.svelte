
<!--
	Split ring: a ring in three parts, clockwise from the top: Troha's share, then
	everything else's, then what's free (the bare track). With the total in its middle.
	Everything else goes the warning colour when `warn`.

	Props:
		troha  Troha's share, 0 to 1
		other  everything else's, 0 to 1
		value  the words in the middle, e.g. "42%"
		label  what it measures, spoken (with the shares)
		size   'l' (default) or 'm'
		warn
-->

<script>
	let { troha = 0, other = 0, value = '', label = null, size = 'l', warn = false } = $props();

	const clamp = (x) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
	const mine = $derived(clamp(troha) * 100);
	const rest = $derived(Math.min(100 - mine, clamp(other) * 100));
	const spoken = $derived(`${label}: ${value} (Troha ${Math.round(mine)}%, everything else ${Math.round(rest)}%, free ${Math.round(100 - mine - rest)}%)`);
</script>

<svg class="split-ring" data-size={size} data-warn={warn || undefined} viewBox="0 0 100 100" role="img" aria-label={spoken}>
	<circle class="split-ring-track" cx="50" cy="50" r="42" pathLength="100" />
	<circle class="split-ring-part" data-part="other" cx="50" cy="50" r="42" pathLength="100"
		stroke-dasharray="{rest} 100" stroke-dashoffset={-mine} />
	<circle class="split-ring-part" data-part="troha" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="{mine} 100" />
	<text class="split-ring-value" x="50" y="50">{value}</text>
</svg>
