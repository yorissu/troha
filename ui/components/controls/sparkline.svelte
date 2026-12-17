
<!--
	Sparkline: a small line of recent values (shares, 0 to 1), oldest on the left, for
	a sense of how something has been going. Nothing is drawn with fewer than two.

	Props:
		values  [0–1]
		under   a second line, e.g. Troha's own share of it ([0–1], as many), drawn under it; or []
		filled  the area under each line is shaded too
		warn    in the warning colour
-->

<script>
	let { values = [], under = [], filled = false, warn = false } = $props();

	const line = (list) => (list.length < 2 ? ''
		: list.map((v, i) => `${i ? 'L' : 'M'}${((i / (list.length - 1)) * 100).toFixed(2)} ${(30 - Math.min(1, Math.max(0, v)) * 30).toFixed(2)}`).join(''));
	const area = (list) => (list.length < 2 ? '' : `${line(list)}L100 30L0 30Z`);
	const path = $derived(line(values));
	const underPath = $derived(line(under));
</script>

<svg class="sparkline" data-warn={warn || undefined} viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
	{#if filled && path}<path class="sparkline-area" d={area(values)} />{/if}
	{#if filled && underPath}<path class="sparkline-area sparkline-under" d={area(under)} />{/if}
	{#if underPath}<path class="sparkline-under" d={underPath} />{/if}
	{#if path}<path d={path} />{/if}
</svg>
