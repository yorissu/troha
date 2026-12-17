
<!--
	Cycle button: a square button that steps through a few choices (e.g. Light, Dark,
	Auto), showing the current one's icon, which spins in on each change.

	Props:
		name     spoken name, e.g. 'Theme'
		options  [{ value, icon, label }]
		value    the current choice
		ring     its outline counts down (1 to 0; e.g. Screen: until the screen goes off), null: not now;
		         left out: never (no ring at all)
		round    a round button in the panel's colours (the sidebar's, as the old Troha had)
		tone     'plain' (default) or 'primary' (filled: the editor's Priority)
		onChange gets the next choice
-->

<script>
	import Button from '../controls/button.svelte';
	import Icon from '../primitives/icon.svelte';

	let { name, options, value, round = false, ring = undefined, tone = 'plain', onChange } = $props();

	const index = $derived(Math.max(0, options.findIndex((option) => option.value === value)));
	const current = $derived(options[index]);
</script>

<Button class={round ? 'cycle-button round' : 'cycle-button'} square {ring} {tone} ariaLabel="{name}: {current.label}"
	onTap={() => onChange?.(options[(index + 1) % options.length].value)}>
	{#key current.value}<Icon name={current.icon} />{/key}
</Button>
