
<!--
	Toggle button: a button that's on or off (lit while on).

	Props:
		label
		on        true while on
		onChange  gets the new state
-->

<script>
	import Button from '../controls/button.svelte';

	let { label, on = false, onChange } = $props();
</script>

<Button {label} selected={on} pressed={on} onTap={() => onChange?.(!on)} />
