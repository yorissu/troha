
<!--
	Toy word: a big word (the sidebar's date and clock, a page's title) that plays when
	tapped, an easter egg (controllers/fun_controller): its letters hop one after another
	('wave'), or it swings from its top and settles ('swing'). Otherwise it's just the word.

	Props:
		text
		as, variant, ink, lines   as Text's
		playing    what plays on it now: 'wave', 'swing', or null
		onTap
		…rest      anything else goes on the Text (aria-hidden…)
-->

<script>
	import Letters from '../primitives/letters.svelte';
	import Text from '../primitives/text.svelte';

	let { text, as = 'span', variant = 'body', ink = null, lines = null, playing = null, onTap, ...rest } = $props();
</script>

<Text {as} {variant} {ink} {lines} class="toy-word" data-play={playing ?? undefined} onclick={() => onTap?.()} {...rest}>
	{#if playing === 'wave'}<Letters {text} />{:else}{text}{/if}
</Text>
