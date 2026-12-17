
<!--
	Colour button: shows a colour (a dot in it, and its name); tapping it opens the
	colour wheel (in its editor's place).

	Props:
		value   the colour's name
		onTap
-->

<script>
	import Button from '../controls/button.svelte';

	let { value, onTap } = $props();

	const name = $derived(value ? value.charAt(0).toUpperCase() + value.slice(1) : '');
</script>

<Button size="small" ariaLabel="Colour: {name}" {onTap}>
	<span class="color-dot" data-tone={value} aria-hidden="true"></span>
	<span class="button-label">{name}</span>
</Button>
