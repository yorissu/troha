
<!--
	Phone list: a shopping list for the meals coming up (today, 3 or 7 days), taken
	along on a phone: what's to buy (a line needed more than once says how often; tick
	them off as they go in the basket: on this phone only), and the meals it's for.

	Props:
		form       { days, choices: [1, 3, 7], items: [{ text, count }], meals: [{ day, label, title, recipe }] }
		busy       another list on its way
		onDays     gets how many days (another list)
-->

<script>
	import ChoiceRow from '../composites/choice_row.svelte';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { form, busy = false, onDays } = $props();

	let got = $state([]); // the lines ticked off
	const toggle = (text) => (got = got.includes(text) ? got.filter((t) => t !== text) : [...got, text]);
	const options = $derived(form.choices.map((days) => ({ value: days, label: days === 1 ? 'Today' : `${days} days` })));
</script>

<Stack gap="l">
	<ChoiceRow {options} value={form.days} label="For how many days" onChange={(days) => !busy && onDays?.(days)} />
	{#if form.items.length}
		<Stack as="ul" class="phone-list" gap="xs" aria-label="To buy">
			{#each form.items as item (item.text)}
				<li>
					<Rectangle as="button" type="button" class="phone-ingredient" tone={null} shape="medium" interactive data-done={got.includes(item.text) || undefined}
						aria-pressed={got.includes(item.text)} onclick={() => toggle(item.text)}>
						<Rectangle class="phone-check" tone={got.includes(item.text) ? 'primary' : null} shape="round" outlined>
							{#if got.includes(item.text)}<Icon name="check" size="s" />{/if}
						</Rectangle>
						<Text variant="body">{item.text}{item.count > 1 ? ` (×${item.count})` : ''}</Text>
					</Rectangle>
				</li>
			{/each}
		</Stack>
		<Stack gap="xs">
			<Text as="h2" variant="label" ink="soft">For</Text>
			{#each form.meals as meal, i (i)}
				<Text as="p" variant="note" ink="soft">{meal.label}, {meal.title}: {meal.recipe}</Text>
			{/each}
		</Stack>
	{:else}
		<Text as="p" variant="body" ink="soft">No meals {form.days === 1 ? 'today' : 'in these days'}.</Text>
	{/if}
</Stack>
