
<!--
	Label: the soft words above a field.

	Props:
		text  the words (or pass children)
		for   the id of the field it names
-->

<script>
	import Text from '../primitives/text.svelte';

	let { text = null, for: target = null, children } = $props();
</script>

<Text as="label" variant="label" ink="soft" for={target}>
	{#if text}{text}{/if}
	{@render children?.()}
</Text>
