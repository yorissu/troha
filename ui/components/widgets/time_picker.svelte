
<!--
	Time picker: a pop-up with the clock dial (controls/clock_dial.svelte), the time in
	big digits, and Cancel / Set.

	Props:
		open
		title       e.g. 'Remind at'
		value       "HH:MM"
		onPick      gets "HH:MM"
		onClose
-->

<script>
	import { timeText } from '../../lib/time_ranges.js';
	import Button from '../controls/button.svelte';
	import ClockDial from '../controls/clock_dial.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	const MINUTE_STEP = 5;

	let { open = false, title, value = '00:00', onPick, onClose } = $props();

	let hour = $state(0);
	let minute = $state(0);

	$effect.pre(() => {
		if (!open) return;
		[hour, minute] = (/^\d{2}:\d{2}$/.test(value) ? value : '00:00').split(':').map(Number);
	});
</script>

<Sheet {open} {title} width="m" {onClose}>
	<Text variant="display" align="center" numeric aria-live="polite">{timeText(hour, minute)}</Text>
	<ClockDial bind:hour bind:minute minuteStep={MINUTE_STEP} />
	<Stack direction="row" justify="end" gap="s">
		<Button label="Cancel" onTap={() => onClose?.()} />
		<Button label="Set" tone="primary" onTap={() => onPick?.(timeText(hour, minute))} />
	</Stack>
</Sheet>
