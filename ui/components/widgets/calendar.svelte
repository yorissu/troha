
<!--
	Calendar: a month of days (Monday first) to pick one, with arrows for other months
	(and the month's name to tap, to jump to any month and year). It's not a pop-up of
	its own: whatever needs a date shows it in place (a pop-up never opens another).

	Props:
		value     the picked day ("YYYY-MM-DD"); its month shows first (else today's)
		today     today's day key (from the clock controller, so it follows the day changing)
		locale
		onPick    gets the day key
-->

<script>
	import { calendarDays, firstOfMonth, formatDate, fromKey, shiftMonth, toKey, weekdayNames } from '../../lib/dates.js';
	import Button from '../controls/button.svelte';
	import MonthBar from '../composites/month_bar.svelte';
	import MonthJump from '../composites/month_jump.svelte';
	import Grid from '../primitives/grid.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { value = null, today, locale = undefined, onPick } = $props();

	let jumping = $state(false); // the month's title tapped: any month and year, in the days' place
	// svelte-ignore state_referenced_locally (the month it opens on; the arrows take over)
	let month = $state(firstOfMonth(fromKey(value ?? today)));

	const days = $derived(calendarDays(month, 6)); // always 6 weeks, so it doesn't change size
	const names = $derived(weekdayNames(locale, 'narrow'));
</script>

<Stack gap="s">
	{#if jumping}
		<MonthJump {month} {today} {locale} onPick={(picked) => { month = picked; jumping = false; }}
			onBack={() => (jumping = false)} />
	{:else}
		<MonthBar title={formatDate(month, locale, 'monthYear')} onShift={(step) => (month = shiftMonth(month, step))}
			onTitle={() => (jumping = true)} />
		<Grid columns={7} gap="xs">
			{#each names as name, i (i)}<Text variant="label" ink="soft" align="center">{name}</Text>{/each}
			{#each days as day (day.getTime())}
				{@const key = toKey(day)}
				<Button class="day" size="small" wide label={String(day.getDate())} selected={key === value}
					data-outside={day.getMonth() !== month.getMonth() || undefined}
					data-today={key === today || undefined} ariaLabel={formatDate(day, locale, 'full')}
					onTap={() => onPick?.(key)} />
			{/each}
		</Grid>
	{/if}
</Stack>
