
<!--
	Today: a card for each goal of the day, each a block of the page grid (4 columns by 1
	row: three across in a 16:9 window, as the old Troha's), packed in order; the page
	scrolls past what fits. Tap a card to tick it off; its open button shows the goal in
	its pop-up.

	Cards move (what's left to do first: controllers/day_controller), sliding to their new
	places; when everything's done they hop, one after another (an easter egg).

	Props:
		cards     [{ id, name, detail, color, done, skipped, place (its place in the plan) }]
		moves     a count: a new one, and the cards slide from where they were to their places
		hopping   the cards hop (everything done)
		planned   the day was planned (else: nothing was, that day)
		isToday
		onTap     gets the goal's id
		onOpen    gets the goal's id
		onGoals   "Make a goal" (nothing planned today): to the Goals page
-->

<script>
	import { untrack } from 'svelte';
	import { Slides } from '../../lib/motion.js';
	import Button from '../controls/button.svelte';
	import GoalCard from '../composites/goal_card.svelte';
	import Cell from '../primitives/cell.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { cards, moves = 0, hopping = false, planned = true, isToday = true, onTap, onOpen, onGoals } = $props();

	// The cards' elements stay in the plan's order; each is drawn where it shows (Cell's order),
	// so one changing places slides over, and never starts its rise-in over again.
	const inPlan = $derived([...cards].sort((a, b) => a.place - b.place));
	const shownAt = $derived(new Map(cards.map((card, shown) => [card.id, shown])));

	// Cards slide to their new places when the order changes (a new `moves`): lib/motion.js.
	const slides = new Slides();
	$effect.pre(() => {
		void moves;
		untrack(() => slides.measure());
	});
	$effect(() => {
		void moves;
		untrack(() => slides.play());
	});
</script>

{#if cards.length}
	{#each inPlan as card (card.id)}
		<Cell span={4} rows={1} order={shownAt.get(card.id)} {@attach slides.track(card.id)}>
			<!-- Numbered by their place in the plan (they rose in by it), but hop in the order they show. -->
			<GoalCard name={card.name} detail={card.detail} color={card.color} done={card.done} skipped={card.skipped}
				index={hopping ? shownAt.get(card.id) : card.place} hop={hopping}
				onTap={() => onTap?.(card.id)} onOpen={() => onOpen?.(card.id)} />
		</Cell>
	{/each}
{:else}
	<Cell>
		<Stack gap="m" align="start">
			<Text as="p" variant="body" ink="soft">
				{!planned ? 'Nothing was planned that day.' : isToday ? 'Nothing planned today.' : 'Nothing was planned that day.'}
			</Text>
			{#if isToday}<Button icon="add" label="Make a goal" tone="primary" onTap={onGoals} />{/if}
		</Stack>
	</Cell>
{/if}
