
<!--
	Meal editor: a pop-up to make or change a meal: its name and which meals it's for
	(Breakfast, Lunch, Dinner, Dessert); then its details (kcal, protein, minutes, how
	long it keeps, a tip, its source), ingredients and steps, each edited in the
	pop-up's place (a pop-up never opens another, and never needs a scrollbar).
	Specific on purpose: amounts in the ingredients, so nothing's left to work out.
	Delete on the left of the buttons; "Delete?" asked in their place.

	Props:
		meals  the MealsController (editor, problems, deleting; editPart, addLine, removeLine, raiseLine,
		       saveEditor, closeEditor, askDelete, confirmDelete, cancelDelete)
-->

<script>
	import { MAX_LINE, MAX_TITLE, MAX_URL, MEAL_GROUPS } from '../../lib/schema.js';
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import ChoiceRow from '../composites/choice_row.svelte';
	import Field from '../composites/field.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';
	import LineList from '../widgets/line_list.svelte';

	let { meals } = $props();

	const editor = $derived(meals.editor);
	const draft = $derived(editor?.draft);
	const part = $derived(editor?.part ?? null);
	const deleting = $derived(Boolean(editor?.id) && meals.deleting === editor.id);
	const GROUPS = MEAL_GROUPS.map((group) => ({ value: group, label: group[0].toUpperCase() + group.slice(1) }));
	const title = $derived(part === 'details' ? 'Details' : part === 'ingredients' ? 'Ingredients' : part === 'steps' ? 'Steps'
		: editor?.id ? 'Change meal' : 'New meal');
	const count = (lines, noun) => (lines.length ? `${lines.length} ${lines.length === 1 ? noun[0] : noun[1]}` : 'None');
	const detailsWrong = $derived(['kcal', 'protein', 'minutes', 'source'].some((key) => meals.problems[key]));
	const detailsText = $derived.by(() => {
		if (!draft) return '';
		const words = [String(draft.kcal).trim() && `${String(draft.kcal).trim()} kcal`, String(draft.minutes).trim() && `${String(draft.minutes).trim()} min`].filter(Boolean);
		return words.length ? words.join(' · ') : draft.keeps.trim() || draft.tip.trim() || String(draft.source).trim() ? 'Some' : 'None';
	});
</script>

<Sheet open={Boolean(editor)} {title} width="l" place="top" onClose={() => (part ? meals.editPart(null) : meals.closeEditor())}
	onDismiss={() => meals.closeEditor()}>
	{#if draft && part === 'ingredients'}
		<LineList lines={draft.ingredients} noun={['ingredient', 'ingredients']} placeholder="e.g. 150 g low-fat curd" maxLength={MAX_LINE}
			problem={meals.problems.line ?? null} onAdd={(text) => meals.addLine(text)} onRaise={(i) => meals.raiseLine(i)}
			onRemove={(i) => meals.removeLine(i)} onDone={() => meals.editPart(null)} />
	{:else if draft && part === 'steps'}
		<LineList lines={draft.steps} noun={['step', 'steps']} numbered placeholder="e.g. Bake at 180 °C for 20 minutes." maxLength={MAX_LINE}
			problem={meals.problems.line ?? null} onAdd={(text) => meals.addLine(text)} onRaise={(i) => meals.raiseLine(i)}
			onRemove={(i) => meals.removeLine(i)} onDone={() => meals.editPart(null)} />
	{:else if draft && part === 'details'}
		<Stack direction="row" gap="m" align="start">
			<Field label="kcal" for="meal-kcal" error={meals.problems.kcal}>
				<TextInput id="meal-kcal" bind:value={draft.kcal} maxLength={6} plain invalid={Boolean(meals.problems.kcal)} placeholder="Optional" />
			</Field>
			<Field label="Protein (g)" for="meal-protein" error={meals.problems.protein}>
				<TextInput id="meal-protein" bind:value={draft.protein} maxLength={5} plain invalid={Boolean(meals.problems.protein)} placeholder="Optional" />
			</Field>
			<Field label="Minutes" for="meal-minutes" error={meals.problems.minutes}>
				<TextInput id="meal-minutes" bind:value={draft.minutes} maxLength={5} plain invalid={Boolean(meals.problems.minutes)} placeholder="Optional" />
			</Field>
		</Stack>
		<Stack direction="row" gap="m" align="start">
			<Field label="Keeps" for="meal-keeps">
				<TextInput id="meal-keeps" bind:value={draft.keeps} maxLength={MAX_LINE} placeholder="e.g. Fridge: 3 days" />
			</Field>
			<Field label="Tip" for="meal-tip">
				<TextInput id="meal-tip" bind:value={draft.tip} maxLength={MAX_LINE} placeholder="Optional" />
			</Field>
		</Stack>
		<Field label="Source" for="meal-source" error={meals.problems.source}>
			<TextInput id="meal-source" bind:value={draft.source} maxLength={MAX_URL} plain invalid={Boolean(meals.problems.source)}
				placeholder="A web address (optional)" />
		</Field>
		<Stack direction="row" gap="s" justify="end">
			<Button label="Done" tone="primary" onTap={() => meals.editPart(null)} />
		</Stack>
	{:else if draft}
		<Field label="Name" for="meal-name">
			<TextInput id="meal-name" bind:value={draft.name} maxLength={MAX_TITLE} invalid={Boolean(meals.problems.name)}
				placeholder={meals.problems.name ?? 'e.g. Egg muffins (3)'} onEnter={() => meals.saveEditor()} />
		</Field>
		<Field label="For" error={meals.problems.groups}>
			<ChoiceRow multiple options={GROUPS} values={draft.groups} invalid={Boolean(meals.problems.groups)} label="For"
				onChange={(values) => (draft.groups = values)} />
		</Field>
		<Stack direction="row" gap="xl" wrap>
			<Field label="Details" error={detailsWrong ? 'Something there needs fixing' : null}>
				<Button icon="settings" tone={detailsWrong ? 'danger' : detailsText !== 'None' ? 'primary' : 'plain'} size="small" label={detailsText}
					ariaLabel="Details: {detailsText}" onTap={() => meals.editPart('details')} />
			</Field>
			<Field label="Ingredients">
				<Button icon="meal" tone={draft.ingredients.length ? 'primary' : 'plain'} size="small" label={count(draft.ingredients, ['ingredient', 'ingredients'])}
					onTap={() => meals.editPart('ingredients')} />
			</Field>
			<Field label="Steps">
				<Button icon="file" tone={draft.steps.length ? 'primary' : 'plain'} size="small" label={count(draft.steps, ['step', 'steps'])}
					onTap={() => meals.editPart('steps')} />
			</Field>
		</Stack>
		{#if deleting}
			<Stack direction="row" gap="s" align="center" justify="end" wrap role="alert">
				<Text variant="body">Delete this meal? Days it was planned on keep it.</Text>
				<Button label="Keep it" onTap={() => meals.cancelDelete()} />
				<Button label="Delete" tone="danger" onTap={() => meals.confirmDelete()} />
			</Stack>
		{:else}
			<Stack direction="row" gap="s" justify="between" wrap>
				{#if editor.id}<Button label="Delete" tone="danger" onTap={() => meals.askDelete(editor.id)} />{:else}<span></span>{/if}
				<Stack direction="row" gap="s">
					<Button label="Cancel" onTap={() => meals.closeEditor()} />
					<Button label={editor.id ? 'Save' : 'Add'} tone="primary" onTap={() => meals.saveEditor()} />
				</Stack>
			</Stack>
		{/if}
	{/if}
</Sheet>
