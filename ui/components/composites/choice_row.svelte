
<!--
	Choice row: pills to pick one choice (or several), wrapping onto more lines when
	they don't fit.

	Props:
		options   [{ value, label, icon? }]
		value     the chosen value (one), or
		values    the chosen values (several: with `multiple`)
		multiple  several may be chosen
		invalid   outlined in the error colour (e.g. nothing chosen yet)
		size      'small' (default) or 'medium'
		label     spoken name of the group
		onChange  gets the new value (or values, in the options' order)
		children  more buttons at the end of the same row (e.g. "Every day")
-->

<script>
	import Button from '../controls/button.svelte';
	import Stack from '../primitives/stack.svelte';

	let {
		options, value = null, values = [], multiple = false, invalid = false, size = 'small', label = null, onChange, children,
	} = $props();

	const chosen = (option) => (multiple ? values.includes(option.value) : option.value === value);

	function tap(option) {
		if (!multiple) {
			if (option.value !== value) onChange?.(option.value);
			return;
		}
		const next = chosen(option) ? values.filter((v) => v !== option.value) : [...values, option.value];
		onChange?.(options.map((o) => o.value).filter((v) => next.includes(v)));
	}
</script>

<Stack class="choice-row" direction="row" wrap gap="s" role="group" aria-label={label}
	data-invalid={invalid || undefined}>
	{#each options as option (option.value)}
		<Button label={option.label} icon={option.icon} {size} selected={chosen(option)} pressed={chosen(option)}
			onTap={() => tap(option)} />
	{/each}
	{@render children?.()}
</Stack>
