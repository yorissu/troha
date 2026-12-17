
<!--
	Colour picker: the palette's swatches in a row (wrapping when there's no room).

	Props:
		colors    the palette colours, e.g. ['sky', 'mint', …]
		value     the chosen one
		onChange
-->

<script>
	import Swatch from '../controls/swatch.svelte';
	import Stack from '../primitives/stack.svelte';

	let { colors, value, onChange } = $props();
</script>

<Stack class="color-picker" direction="row" gap="m" align="center" role="group" aria-label="Colour">
	{#each colors as color (color)}
		<Swatch {color} selected={color === value} ariaLabel={color} onTap={() => color !== value && onChange?.(color)} />
	{/each}
</Stack>
