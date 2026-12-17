
<!--
	Time range picker: a pop-up for a stretch of the day (e.g. the night, 20:00–07:00,
	wrapping past midnight). Its two ends are buttons over one clock dial: tap an end,
	then pick its time on the dial. With a `limit`, the whole range stays inside it
	(e.g. the sleep time inside the night), and neither end can pass the other.

	Props:
		open
		title       e.g. 'Night'
		value       { from, until } ("HH:MM")
		limit       { from, until } the range must lie in, or null
		onPick      gets { from, until }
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

	let { open = false, title, value, limit = null, onPick, onClose } = $props();

	let editing = $state('from');
	let ends = $state({ from: { hour: 20, minute: 0 }, until: { hour: 7, minute: 0 } });

	const parse = (time) => {
		const [hour, minute] = (/^\d{2}:\d{2}$/.test(time) ? time : '00:00').split(':').map(Number);
		return { hour, minute };
	};

	$effect.pre(() => {
		if (!open) return;
		editing = 'from';
		ends = { from: parse(value?.from), until: parse(value?.until) };
	});

	const from = $derived(timeText(ends.from.hour, ends.from.minute));
	const until = $derived(timeText(ends.until.hour, ends.until.minute));
	// Where the end being picked may go: inside the limit, and not past the other end.
	const dialLimit = $derived(limit ? (editing === 'from' ? { from: limit.from, until } : { from, until: limit.until }) : null);
	const same = $derived(from === until);
</script>

<Sheet {open} {title} width="m" {onClose}>
	<Stack direction="row" justify="center" align="center" gap="m">
		<Button size="large" label={from} selected={editing === 'from'} ariaLabel="From {from}" onTap={() => (editing = 'from')} />
		<Text variant="title" ink="soft">–</Text>
		<Button size="large" label={until} selected={editing === 'until'} ariaLabel="Until {until}" onTap={() => (editing = 'until')} />
	</Stack>
	<Text as="p" variant="label" ink="error" align="center" role="alert">{same ? 'It has to start and end at different times' : '\u00a0'}</Text>
	{#key editing}
		<ClockDial bind:hour={ends[editing].hour} bind:minute={ends[editing].minute} limit={dialLimit} minuteStep={MINUTE_STEP} />
	{/key}
	<Stack direction="row" justify="end" gap="s">
		<Button label="Cancel" onTap={() => onClose?.()} />
		<Button label="Set" tone="primary" disabled={same} onTap={() => onPick?.({ from, until })} />
	</Stack>
</Sheet>
