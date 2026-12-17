
<!--
	Meals: a group's meals (Breakfast, Lunch, Dinner, Dessert: the pills on top, with
	how many each has), as tiles: the name, and what it takes. Tap one: its recipe, in
	the page. The page header's + adds one (to the group on show).

	Props:
		groups   [{ value, label, count }]
		group    the group on show
		meals    its meals: [{ id, name, kcal, protein, minutes }]
		onGroup  gets a group
		onShow   gets a meal's id
-->

<script>
	import ChoiceRow from '../composites/choice_row.svelte';
	import Cell from '../primitives/cell.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Text from '../primitives/text.svelte';

	let { groups, group, meals, onGroup, onShow } = $props();

	const options = $derived(groups.map((g) => ({ value: g.value, label: `${g.label} · ${g.count}` })));
	const about = (meal) => [meal.kcal !== null && `${meal.kcal} kcal`, meal.protein !== null && `${meal.protein} g protein`, meal.minutes !== null && `${meal.minutes} min`]
		.filter(Boolean).join(' · ');
</script>

<Cell>
	<ChoiceRow {options} value={group} size="medium" label="Meal" onChange={(value) => onGroup?.(value)} />
</Cell>
{#each meals as meal, index (meal.id)}
	<Cell span={4} rows={2}>
		<Rectangle as="button" type="button" class="meal-tile" interactive tone="surface" shape="large" order={index}
			aria-label={[meal.name, about(meal)].filter(Boolean).join(', ')} onclick={() => onShow?.(meal.id)}>
			<Text class="meal-tile-name" lines={2} sensitive>{meal.name}</Text>
			<Text variant="note" ink="soft" lines={1}>{about(meal) || ' '}</Text>
		</Rectangle>
	</Cell>
{:else}
	<Cell><Text as="p" variant="body" ink="soft">No meals here yet.</Text></Cell>
{/each}
