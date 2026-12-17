
<!--
	Goal card: a goal on Today, in its colour. Tap: done (its fill goes, an outline and a
	check draw in) or not done again. Joined to its right side, as one card, its open
	button: the goal in its pop-up (what helps doing it, and its value). The whole of it rises in, squishes and wiggles together.

	Props:
		name
		detail    under the name: the meal picked, or the value entered
		color     a palette colour
		done
		skipped   skipped that day: faded, its fill gone, "Skipped" under its name
		index     its place, for the staggered rise-in (and hop)
		hop       it hops (everything done: an easter egg)
		onTap
		onOpen    the open button tapped (null: none)
-->

<script>
	import Button from '../controls/button.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Text from '../primitives/text.svelte';

	let { name, detail = '', color, done = false, skipped = false, index = 0, hop = false, onTap, onOpen = null } = $props();

	// Which wiggle plays: only after a tap, once (not when the card first appears done,
	// nor when it changes by itself later: at midnight, or done from its page).
	let tapped = $state(false);
</script>

<Rectangle class="goal-card-cell" shape="large" order={index}
	data-wiggle={tapped ? (done ? 'done' : 'undone') : undefined} data-hop={hop || undefined}
	onanimationend={(event) => { if (event.animationName.startsWith('wiggle')) tapped = false; }}>
	<Rectangle as="button" type="button" class="goal-card" interactive tone={color} shape="large"
		data-buttons={onOpen ? 1 : undefined} data-done={done || undefined} data-skipped={skipped || undefined} aria-pressed={done}
		aria-label={skipped ? `${name} (skipped)` : name}
		onclick={() => { tapped = true; onTap?.(); }}>
		<Text class="goal-card-title" lines={1} sensitive>{name}</Text>
		<Text class="goal-card-schedule" ink="soft" lines={1} sensitive>{skipped ? 'Skipped' : detail}</Text>
		<svg class="goal-card-check icon" data-size="m" viewBox="0 0 24 24" aria-hidden="true"><use href="/assets/icons/icons.svg#check" /></svg>
	</Rectangle>
	{#if onOpen}
		<div class="goal-card-buttons">
			<Button class="goal-card-task" icon="chevron_right" tone={color} ariaLabel="{name}: open" onTap={() => onOpen()} />
		</div>
	{/if}
</Rectangle>
