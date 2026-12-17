
<!--
	Stepper: − value +, for small whole numbers (e.g. "every 2 weeks"). The buttons
	rest at the ends of the range.

	Props:
		value, min, max
		text      how the value is shown (default: the number)
		label     spoken name, e.g. 'Weeks'
		onChange
-->

<script>
	import Button from '../controls/button.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { value, min = -Infinity, max = Infinity, text = null, label = null, onChange } = $props();

	const set = (next) => onChange?.(Math.min(max, Math.max(min, next)));
</script>

<Stack direction="row" gap="s" align="center" role="group" aria-label={label}>
	<Button icon="minus" square size="small" ariaLabel="Less" disabled={value <= min} onTap={() => set(value - 1)} />
	<Text class="stepper-value" variant="heading" numeric aria-live="polite">{text ?? value}</Text>
	<Button icon="add" square size="small" ariaLabel="More" disabled={value >= max} onTap={() => set(value + 1)} />
</Stack>
