
<!--
	Picture choice: a profile's picture, picked from Troha's icons (lib/pictures.js): a
	square button for each, wrapping onto more lines.

	Props:
		pictures  [{ id, label }]
		value     the picture chosen (its id), or null
		onChange  gets the id tapped
-->

<script>
	import Button from '../controls/button.svelte';
	import Stack from '../primitives/stack.svelte';

	let { pictures, value = null, onChange } = $props();
</script>

<Stack direction="row" gap="xs" wrap role="group" aria-label="Picture">
	{#each pictures as picture (picture.id)}
		<Button icon={picture.id} square selected={picture.id === value} pressed={picture.id === value} ariaLabel={picture.label}
			onTap={() => onChange?.(picture.id)} />
	{/each}
</Stack>
