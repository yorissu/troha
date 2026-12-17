
<!--
	Colour choice: the colour wheel (controls/color_wheel.svelte) with Cancel / Set, as
	the time picker has the clock dial. Not a pop-up of its own: an editor shows it in
	its pop-up's place (a pop-up never opens another).

	Props:
		colors  the palette's colour names
		value   the colour it starts on
		onPick  gets the colour chosen
		onCancel
-->

<script>
	import Button from '../controls/button.svelte';
	import ColorWheel from '../controls/color_wheel.svelte';
	import Stack from '../primitives/stack.svelte';

	let { colors, value, onPick, onCancel } = $props();

	// svelte-ignore state_referenced_locally (it starts on `value`; the wheel takes over)
	let chosen = $state(value);
</script>

<ColorWheel {colors} bind:value={chosen} />
<Stack direction="row" justify="end" gap="s">
	<Button label="Cancel" onTap={() => onCancel?.()} />
	<Button label="Set" tone="primary" onTap={() => onPick?.(chosen)} />
</Stack>
