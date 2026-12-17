
<!--
	Goals: every goal, to change it, as the old Troha's "Your habits": in a grid of
	tiles, each with its name (up to two lines), what it has (instructions, links, a meal,
	a value; a number goal: its latest value and where it's heading), small tags for anything
	out of the ordinary (3 times a week, starts later, high priority…), and its week at
	the bottom: a bar per weekday, filled if it lands the next time that day comes (a
	times goal: the days Troha picked this week), with the day's initial under it. The
	page header's + adds one.

	Props:
		goals       [{ id, name, schedule, color, week (7 booleans, Monday first), has (words), last, trend, tags }]
		            (controllers/goals_controller)
		dayLetters  weekday initials, Monday first
		locale
		onEdit      gets the goal's id
-->

<script>
	import { formatNumber } from '../../lib/numbers.js';
	import Cell from '../primitives/cell.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { goals, dayLetters, locale = undefined, onEdit } = $props();

	const number = (value, item) => `${formatNumber(value, locale, item.decimals)}${item.unit ? ` ${item.unit}` : ''}`;
	const trendText = (trend) => {
		if (Math.abs(trend.perWeek) < 10 ** -Math.max(1, trend.decimals)) return 'steady';
		return `${trend.perWeek > 0 ? '+' : '−'}${number(Math.abs(trend.perWeek), trend)} a week`;
	};
	const lineOf = (goal) => (goal.last
		? `Last: ${number(goal.last.value, goal.last)}${goal.trend ? ` · ${trendText(goal.trend)}` : ''}`
		: goal.has.join(' · '));
</script>

{#if goals.length}
	{#each goals as goal, index (goal.id)}
		<Cell span={4} rows={3}>
			<Rectangle as="button" type="button" class="goal-tile" interactive tone={goal.color} shape="large" order={index}
				aria-label={[`Change ${goal.name}`, goal.schedule, ...goal.tags].filter(Boolean).join(', ')} onclick={() => onEdit?.(goal.id)}>
				<Text class="goal-tile-title" lines={2} sensitive>{goal.name}</Text>
				{#if lineOf(goal)}
					<Text class="goal-tile-has" ink="soft" lines={1} numeric={Boolean(goal.last)} sensitive>{lineOf(goal)}</Text>
				{/if}
				{#if goal.tags.length}
					<Stack class="tile-tags" direction="row" gap="xs">
						{#each goal.tags as tag (tag)}<span class="goal-tag">{tag}</span>{/each}
					</Stack>
				{/if}
				<span class="week-strip" aria-hidden="true">
					{#each dayLetters as letter, i (i)}
						<span class="week-day" data-on={goal.week[i] || undefined}><span class="week-bar"></span>{letter}</span>
					{/each}
				</span>
			</Rectangle>
		</Cell>
	{/each}
{:else}
	<Cell><Text as="p" variant="body" ink="soft">No goals yet.</Text></Cell>
{/if}
