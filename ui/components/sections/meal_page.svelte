
<!--
	Meal page: one meal, whole, in the page (it may run long: pages scroll): back to the
	list, its name, Change, and its recipe.

	Props:
		meal      the meal (lib/schema.js)
		onBack
		onChange  opens the meal editor
-->

<script>
	import Button from '../controls/button.svelte';
	import MealRecipe from '../composites/meal_recipe.svelte';
	import SectionCard from '../composites/section_card.svelte';
	import Cell from '../primitives/cell.svelte';
	import Stack from '../primitives/stack.svelte';

	let { meal, onBack, onChange } = $props();
</script>

<Cell>
	<Stack direction="row" gap="m" align="center" justify="between">
		<Button icon="chevron_left" label="Back" onTap={() => onBack?.()} />
		<Button icon="settings" label="Change" onTap={() => onChange?.()} />
	</Stack>
</Cell>
<Cell>
	<SectionCard title={meal.name}>
		<MealRecipe {meal} />
	</SectionCard>
</Cell>
