
<!--
	Meal recipe: a meal, whole: what it takes (kcal, protein, time, how long it keeps),
	the ingredients beside the steps (two fixed shares, so neither squeezes the other;
	one under the other in a narrow page), its tip, and what it's based on.

	Props:
		meal       { name, kcal, protein, minutes, keeps, ingredients, steps, tip, sources: [{ name, url }] }
		firstStep  the number of its first step (a part of a long recipe: 9, 17…; default 1)
-->

<script>
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { meal, firstStep = 1 } = $props();

	const about = $derived([
		meal.kcal !== null && `${meal.kcal} kcal`, meal.protein !== null && `${meal.protein} g protein`,
		meal.minutes !== null && `${meal.minutes} min`, meal.keeps,
	].filter(Boolean).join(' · '));
	const sources = $derived(meal.sources.map((source) => source.name || source.url).filter(Boolean));
</script>

<Stack gap="m">
	{#if about}<Text as="p" variant="note" ink="soft">{about}</Text>{/if}
	<Stack class="recipe-columns" direction="row" gap="xl" align="start">
		<Stack gap="xs">
			<Text as="h3" variant="label" ink="soft">Ingredients</Text>
			{#each meal.ingredients as line, i (i)}<Text as="p" variant="body">• {line}</Text>{:else}<Text as="p" variant="note" ink="soft">None written down.</Text>{/each}
		</Stack>
		<Stack gap="xs">
			<Text as="h3" variant="label" ink="soft">Steps</Text>
			{#each meal.steps as line, i (i)}<Text as="p" variant="body">{firstStep + i}. {line}</Text>{:else}<Text as="p" variant="note" ink="soft">None written down.</Text>{/each}
			{#if meal.tip}<Text as="p" variant="note" ink="soft">{meal.tip}</Text>{/if}
		</Stack>
	</Stack>
	{#if sources.length}<Text as="p" variant="label" ink="soft">Based on {sources.join(' and ')}</Text>{/if}
</Stack>
