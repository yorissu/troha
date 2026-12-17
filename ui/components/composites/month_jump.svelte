
<!--
	Month jump: to go to any month of any year at once (a calendar's month title
	tapped): the year with arrows, the years round it to jump straight to, and the
	twelve months. Picking a month goes there. It takes the calendar's place (a pop-up
	never opens another), at about the same size.

	Props:
		month     the month on show (a Date, its first day)
		today     today's day key (its month is outlined; "This month" goes there)
		locale
		onPick    gets the month picked (a Date, its first day)
		onBack    back to the days, as they were
-->

<script>
	import { fromKey, monthNames } from '../../lib/dates.js';
	import Button from '../controls/button.svelte';
	import Grid from '../primitives/grid.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	const AROUND = 2; // years shown either side of the one on show

	let { month, today, locale = undefined, onPick, onBack } = $props();

	// svelte-ignore state_referenced_locally (it starts on the month's year; the arrows take over)
	let year = $state(month.getFullYear());

	const names = $derived(monthNames(locale, 'short'));
	const fullNames = $derived(monthNames(locale, 'long'));
	const now = $derived(fromKey(today));
	const years = $derived(Array.from({ length: AROUND * 2 + 1 }, (_, i) => year - AROUND + i));
</script>

<Stack class="month-jump" gap="s">
	<Stack direction="row" align="center" justify="between" gap="s">
		<Button icon="chevron_left" square size="small" ariaLabel="Previous year" onTap={() => (year -= 1)} />
		<Text variant="heading" align="center" numeric aria-live="polite">{year}</Text>
		<Button icon="chevron_right" square size="small" ariaLabel="Next year" onTap={() => (year += 1)} />
	</Stack>
	<Grid columns={years.length} gap="xs">
		{#each years as y (y)}
			<Button size="small" wide label={String(y)} selected={y === year}
				data-today={y === now.getFullYear() || undefined} onTap={() => (year = y)} />
		{/each}
	</Grid>
	<Grid columns={4} gap="xs">
		{#each names as name, m (m)}
			<Button class="month-choice" wide label={name} ariaLabel="{fullNames[m]} {year}"
				selected={year === month.getFullYear() && m === month.getMonth()}
				data-today={(year === now.getFullYear() && m === now.getMonth()) || undefined}
				onTap={() => onPick?.(new Date(year, m, 1))} />
		{/each}
	</Grid>
	<Stack direction="row" gap="s" justify="between">
		<Button label="This month" onTap={() => onPick?.(new Date(now.getFullYear(), now.getMonth(), 1))} />
		<Button label="Back to the days" onTap={() => onBack?.()} />
	</Stack>
</Stack>
