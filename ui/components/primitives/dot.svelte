
<!--
	Dot: a small round mark (a PIN digit typed).

	Props:
		size    's' or 'm' (default)
		tone    a palette colour or tone; null: the text colour
		filled  solid (else only its ring)
		fresh   pops in (it was just filled)
-->

<script>
	let { size = 'm', tone = null, filled = false, fresh = false } = $props();
</script>

<span class="dot" data-size={size} data-tone={tone} data-filled={filled || undefined} data-fresh={fresh || undefined}></span>
