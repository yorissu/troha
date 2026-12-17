
<!--
	Goal sheet: a goal of the day in a pop-up (its open button on Today), over the cards.
	Its name (and the day, if it isn't today) on top; then what helps doing it: the
	instructions, its links as QR codes (scan one to do it on a phone), the meal Troha
	picked (its recipe, and "Something else" for another), and its value, if it takes one
	(always optional); ticking it off or skipping it at the bottom, beside Close.
	Left untouched, a private goal's pop-up closes by itself (AppController).

	Pop-ups never scroll: long instructions are cut short ("Read all" shows them whole, in
	the pop-up's place), QR codes are shown one at a time (arrows either side, going round,
	and which one it is under it), and a long recipe in parts.

	Props:
		sheet        the DayController's sheet (null: closed)
		dayLabel     "Today", "Yesterday"…
		onClose
		onToggle     ticks it, or unticks it
		onSkip       skips it that day, or not any more
		onLinks      gets +1 or -1 (the next or earlier QR code)
		onRecipe     gets +1 or -1 (the next or earlier part of the recipe)
		onRead       gets true (the instructions whole) or false (back)
		onEnter      gets the text typed; returns null if saved, else what's wrong
		onOtherMeal
-->

<script>
	import Button from '../controls/button.svelte';
	import QrCode from '../controls/qr_code.svelte';
	import GoalValue from '../composites/goal_value.svelte';
	import MealRecipe from '../composites/meal_recipe.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { sheet, dayLabel, onClose, onToggle, onSkip, onLinks, onRecipe, onRead, onEnter, onOtherMeal } = $props();

	// What's shown stays while the pop-up closes (it fades out with it).
	let last = $state(null);
	$effect.pre(() => {
		if (sheet) last = sheet;
	});
	const goal = $derived(sheet ?? last);
</script>

<Sheet open={Boolean(sheet)} title={goal ? (dayLabel === 'Today' ? goal.name : `${goal.name} · ${dayLabel}`) : ''}
	width={goal?.shownLinks.length || goal?.recipe ? 'xl' : 'l'} place="top" onClose={() => onClose?.()}>
	{#if goal}
		{#if goal.reading}
			<Stack class="goal-sheet-body" gap="m">
				<Text as="p" variant="body" class="goal-about" sensitive>{goal.about}</Text>
				<Stack direction="row"><Button icon="chevron_left" label="Back" onTap={() => onRead?.(false)} /></Stack>
			</Stack>
		{:else}
			<Stack class="goal-sheet-body" direction="row" gap="xl" align="start">
				<Stack gap="m" grow>
					{#if goal.about}
						<Text as="p" variant="body" class="goal-about" sensitive>{goal.shortAbout}</Text>
						{#if goal.short}<Stack direction="row"><Button label="Read all" onTap={() => onRead?.(true)} /></Stack>{/if}
					{/if}
					{#if goal.recipe}
						<Stack direction="row" gap="m" align="center" justify="between" wrap>
							<Text as="h3" variant="heading" sensitive>{goal.meal.name}</Text>
							{#if goal.others}<Button icon="meal" label="Something else" onTap={() => onOtherMeal?.()} />{/if}
						</Stack>
						<MealRecipe meal={goal.recipe.meal} firstStep={goal.recipe.firstStep} />
						{#if goal.recipe.parts > 1}
							<Stack direction="row" gap="s" align="center">
								<Button icon="chevron_left" square ariaLabel="The recipe: earlier" disabled={goal.recipe.part === 0} onTap={() => onRecipe?.(-1)} />
								<Text variant="note" ink="soft">Part {goal.recipe.part + 1} of {goal.recipe.parts}</Text>
								<Button icon="chevron_right" square ariaLabel="The recipe: more" disabled={goal.recipe.part === goal.recipe.parts - 1}
									onTap={() => onRecipe?.(1)} />
							</Stack>
						{/if}
					{:else if goal.group}
						<Text as="p" variant="note" ink="soft">No {goal.group} meals to pick from: add some on the Meals page.</Text>
					{/if}
					{#if goal.input !== 'none'}
						<GoalValue kind={goal.input} value={goal.value} unit={goal.unit} label={goal.name} onSave={(text) => onEnter?.(text)} />
					{/if}

				</Stack>
				{#if goal.shownLinks.length}
					<Stack class="goal-links" gap="s" align="center">
						<Stack direction="row" gap="m" align="center">
							{#if goal.linkPages}<Button icon="chevron_left" square ariaLabel="The QR code before" onTap={() => onLinks?.(-1)} />{/if}
							{#each goal.shownLinks as link (link.url)}
								<Stack class="goal-link"><QrCode text={link.url} label={link.label} /></Stack>
							{/each}
							{#if goal.linkPages}<Button icon="chevron_right" square ariaLabel="The next QR code" onTap={() => onLinks?.(1)} />{/if}
						</Stack>
						{#if goal.linkPages}
							<Text variant="note" ink="soft" numeric aria-live="polite">{goal.linkPages.at} of {goal.linkPages.count}</Text>
						{/if}
					</Stack>
				{/if}
			</Stack>
		{/if}
		<Stack direction="row" gap="s" justify="between">
			<Stack direction="row" gap="s">
				<Button icon="check" label={goal.done ? 'Done' : 'Mark it done'} tone={goal.done ? goal.color : 'primary'} pressed={goal.done}
					ariaLabel={goal.done ? `${goal.name}: done (tap to undo)` : `Mark ${goal.name} done`} onTap={() => onToggle?.()} />
				<Button icon="skip" label={goal.skipped ? 'Skipped' : 'Skip'} selected={goal.skipped} pressed={goal.skipped}
					ariaLabel={goal.skipped ? `${goal.name}: skipped (tap to undo)` : `Skip ${goal.name}`} onTap={() => onSkip?.()} />
			</Stack>
			<Button label="Close" onTap={() => onClose?.()} />
		</Stack>
	{/if}
</Sheet>
