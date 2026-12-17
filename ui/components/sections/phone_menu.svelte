
<!--
	Phone menu: today on a phone (scanned from the sidebar's Phone button on Troha). How
	far along today is, then today's goals as cards in their colours: the card opens the
	goal (as its pop-up on Troha: instructions, links, the meal, values to enter); the
	round button beside it ticks it off, or not. Then the shopping list.

	Props:
		form       { date, progress: { done, total, text }, goals: [{ id, title, color, done, detail }], shopping }
		busy       an answer is on its way (taps wait)
		onTick     gets (goal id, done)
		onOpen     gets a goal's id
		onShopping the shopping list (offered when a goal is a meal: form.shopping)
-->

<script>
	import Button from '../controls/button.svelte';
	import Bar from '../primitives/bar.svelte';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { form, busy = false, onTick, onOpen, onShopping } = $props();
</script>

<Stack gap="xs">
	<Text as="p" variant="note" ink="soft">{form.date}</Text>
	<Text as="p" variant="heading">{form.progress.text}</Text>
	{#if form.progress.total}<Bar fraction={form.progress.done / form.progress.total} label={form.progress.text} />{/if}
</Stack>
{#if form.goals.length}
	<Stack as="ul" class="phone-list" gap="s" aria-label="Today's goals">
		{#each form.goals as goal, index (goal.id)}
			<Rectangle as="li" class="phone-goal" tone={goal.color} shape="large" order={index} entrance="rise" data-done={goal.done || undefined}>
				<Rectangle as="button" type="button" class="phone-goal-open" shape="none" interactive disabled={busy} aria-label="{goal.title}: open"
					onclick={() => onOpen?.(goal.id)}>
					<Stack gap="none" grow>
						<Text variant="body" weight="medium" lines={2} sensitive>{goal.title}</Text>
						{#if goal.detail}<Text variant="label" ink="soft" lines={1} sensitive>{goal.detail}</Text>{/if}
					</Stack>
					<Icon name="chevron_right" />
				</Rectangle>
				<Rectangle as="button" type="button" class="phone-goal-tick" shape="none" interactive disabled={busy} aria-pressed={goal.done}
					aria-label={goal.done ? `${goal.title}: done (tap to undo)` : `Mark ${goal.title} done`} onclick={() => onTick?.(goal.id, !goal.done)}>
					<Rectangle class="phone-check" tone={goal.done ? goal.color : null} shape="round" outlined>
						{#if goal.done}<Icon name="check" />{/if}
					</Rectangle>
				</Rectangle>
			</Rectangle>
		{/each}
	</Stack>
{/if}
{#if form.shopping}
	<Button icon="meal" label="Shopping list" size="large" wide disabled={busy} onTap={() => onShopping?.()} />
{/if}
