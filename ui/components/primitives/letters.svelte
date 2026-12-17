
<!--
	Letters: a word's letters, each on its own (numbered with --i), so they can move one
	after another (style/theme.css: .letter). Screen readers get the word whole.

	Props:
		text
-->

<script>
	let { text } = $props();

	const letters = $derived([...String(text)]);
</script>

<span class="letters"><span class="letters-word">{text}</span>{#each letters as letter, i (i)}<span class="letter" style:--i={i} aria-hidden="true">{letter}</span>{/each}</span>
