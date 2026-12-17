
<!--
	Schedule calendar: a month of days (Monday first) to mark when a goal lands (the
	month's name can be tapped, to jump to any month and year). Each
	tap on a day steps it: unmarked → lands (filled) → doesn't (crossed) → unmarked. The
	earliest and latest marks are the pattern's ends (lib/schedule.js); after the last
	mark the pattern repeats, and the days it lands on by repeating are lit faintly, up
	to the end day (days after it are faded). With `pickingEnd`, a tap sets the end day
	instead. Not a pop-up of its own: the goal editor shows it in place.

	Props:
		marks       { [day]: true (lands) | false (doesn't) }
		schedule    { startDate, pattern, endDate } the marks make (to show the repeats), or null
		pickingEnd  taps set the end day (days before the pattern's start can't be picked)
		today       today's day key
		locale
		onTap       gets the day key
-->

<script>
	import { calendarDays, firstOfMonth, formatDate, fromKey, shiftMonth, toKey, weekdayNames } from '../../lib/dates.js';
	import { landsOn } from '../../lib/schedule.js';
	import Button from '../controls/button.svelte';
	import MonthBar from '../composites/month_bar.svelte';
	import MonthJump from '../composites/month_jump.svelte';
	import Grid from '../primitives/grid.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { marks, schedule = null, pickingEnd = false, today, locale = undefined, onTap } = $props();

	let jumping = $state(false); // the month's title tapped: any month and year, in the days' place
	// svelte-ignore state_referenced_locally (the month it opens on: the pattern's start, else today's; the arrows take over)
	let month = $state(firstOfMonth(fromKey(schedule?.startDate ?? today)));

	const days = $derived(calendarDays(month, 6)); // always 6 weeks, so it doesn't change size
	const names = $derived(weekdayNames(locale, 'narrow'));
	const lastMark = $derived(Object.keys(marks).sort().at(-1) ?? null);

	/** How a day shows: 'on' / 'off' (marked), 'repeat' (lands by the pattern repeating), or null. */
	function shown(key) {
		if (key in marks) return marks[key] ? 'on' : 'off';
		if (schedule && key > lastMark && landsOn(schedule, key)) return 'repeat';
		return null;
	}

	function spoken(key, day) {
		const what = { on: 'lands', off: "doesn't land", repeat: 'lands (repeating)' }[shown(key)] ?? 'not marked';
		const end = schedule?.endDate === key ? ', the last day' : '';
		return `${formatDate(day, locale, 'full')}: ${what}${end}`;
	}
</script>

<Stack gap="s">
	{#if jumping}
		<MonthJump {month} {today} {locale} onPick={(picked) => { month = picked; jumping = false; }} onBack={() => (jumping = false)} />
	{:else}
		<MonthBar title={formatDate(month, locale, 'monthYear')} onShift={(step) => (month = shiftMonth(month, step))}
			onTitle={() => (jumping = true)} />
		<Grid columns={7} gap="xs">
			{#each names as name, i (i)}<Text variant="label" ink="soft" align="center">{name}</Text>{/each}
			{#each days as day (day.getTime())}
				{@const key = toKey(day)}
				<Button class="day schedule-day" size="small" wide label={String(day.getDate())}
					data-mark={shown(key) ?? undefined}
					data-end={schedule?.endDate === key || undefined}
					data-ended={(schedule?.endDate && key > schedule.endDate) || undefined}
					data-outside={day.getMonth() !== month.getMonth() || undefined}
					data-today={key === today || undefined}
					disabled={pickingEnd && schedule !== null && key < schedule.startDate}
					ariaLabel={spoken(key, day)} onTap={() => onTap?.(key)} />
			{/each}
		</Grid>
	{/if}
</Stack>
