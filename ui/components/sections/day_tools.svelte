
<!--
	Day tools: which day Today shows, beside its title: back a day, the day, on a day
	(never past today), and back to today. Past days can still be changed.

	Props:
		label       e.g. "Today", "Yesterday", "Mon, Dec 7"
		isToday
		canGoEarlier
		onEarlier, onLater, onToday
-->

<script>
	import Button from '../controls/button.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { label, isToday, canGoEarlier, onEarlier, onLater, onToday } = $props();
</script>

<Stack class="day-tools" direction="row" gap="s" align="center">
	<Button icon="chevron_left" square size="large" ariaLabel="The day before" disabled={!canGoEarlier} onTap={() => onEarlier?.()} />
	<Text class="day-tools-label" variant="heading" align="center" lines={1}>{label}</Text>
	<Button icon="chevron_right" square size="large" ariaLabel="The day after" disabled={isToday} onTap={() => onLater?.()} />
	{#if !isToday}<Button icon="today" label="Back to today" size="large" onTap={() => onToday?.()} />{/if}
</Stack>
