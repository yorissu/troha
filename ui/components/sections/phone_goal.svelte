
<!--
	Phone goal: a goal of today on the phone, as its pop-up on Troha shows it. Ticking it
	off (one big button) or skipping it, then cards: its instructions and links (to open right here: the
	phone is what they're for); the meal Troha picked with "Something else" and the whole
	recipe (ingredients to tick off as they're got); its value, if it takes one (always
	optional), typed with the phone's own keyboard.

	Props:
		form         { goal, title, color, done, skipped, about, links, input, unit, value, group, others,
		             meal: { name, kcal, protein, minutes, keeps, ingredients, steps, tip, sources } | null }
		busy         an answer is on its way
		onTick       gets done (true/false)
		onSkip       gets skipped (true/false)
		onValue      gets the text typed; resolves to null if saved, else what's wrong
		onOtherMeal
-->

<script>
	import Button from '../controls/button.svelte';
	import GoalValue from '../composites/goal_value.svelte';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { form, busy = false, onTick, onSkip, onValue, onOtherMeal } = $props();

	let got = $state([]); // the ingredients ticked off (here only, until the page is hidden)
	const has = (i) => got.includes(i);
	const toggle = (i) => (got = has(i) ? got.filter((n) => n !== i) : [...got, i]);
	// Another meal: its own ingredients, none ticked off yet.
	$effect.pre(() => {
		void form.meal?.name;
		got = [];
	});
	// Web addresses only (Troha cleans them already; a link here is never anything else, e.g. javascript:).
	const links = $derived(form.links.filter((url) => /^https?:\/\//i.test(url)));
	const nothing = $derived(!form.about && !links.length && !form.meal && !form.group && form.input === 'none');

	/** "bank.example" and the rest of the address, for a link's button. */
	const parts = (url) => {
		try {
			const parsed = new URL(url);
			return { host: parsed.host, rest: `${parsed.pathname}${parsed.search}`.replace(/^\/$/, '') };
		} catch {
			return { host: url, rest: '' };
		}
	};
	const about = (meal) => [
		meal.kcal !== null && `${meal.kcal} kcal`, meal.protein !== null && `${meal.protein} g protein`,
		meal.minutes !== null && `${meal.minutes} min`, meal.keeps,
	].filter(Boolean).join(' · ');
</script>

<Button icon="check" size="large" wide label={form.done ? 'Done' : 'Mark it done'} tone={form.done ? form.color : 'primary'} pressed={form.done}
	ariaLabel={form.done ? `${form.title}: done (tap to undo)` : `Mark ${form.title} done`} disabled={busy} onTap={() => onTick?.(!form.done)} />
<Button icon="skip" wide label={form.skipped ? 'Skipped today' : 'Skip today'} selected={form.skipped} pressed={form.skipped}
	ariaLabel={form.skipped ? `${form.title}: skipped (tap to undo)` : `Skip ${form.title} today`} disabled={busy} onTap={() => onSkip?.(!form.skipped)} />

{#if form.about || links.length}
	<Rectangle as="section" class="phone-card" tone="surface" shape="card" order={0} entrance="rise" aria-label="How to do it">
		<Stack gap="m">
			{#if form.about}<Text as="p" variant="body" class="goal-about" sensitive>{form.about}</Text>{/if}
			{#if links.length}
				{#if form.private}
					<Text as="p" variant="note" ink="soft">A link opens in this browser, which keeps it in its history. A private tab keeps nothing.</Text>
				{/if}
				<Stack gap="s">
					{#each links as url (url)}
						<Rectangle as="a" class="phone-link" tone="plain" shape="medium" interactive href={url} target="_blank" rel="noreferrer noopener">
							<Icon name="link" />
							<Stack gap="none" grow>
								<Text variant="body" weight="medium" lines={1}>{parts(url).host}</Text>
								{#if parts(url).rest}<Text variant="label" ink="soft" lines={1}>{parts(url).rest}</Text>{/if}
							</Stack>
							<Icon name="chevron_right" />
						</Rectangle>
					{/each}
				</Stack>
			{/if}
		</Stack>
	</Rectangle>
{/if}

{#if form.meal}
	<Rectangle as="section" class="phone-card" tone="surface" shape="card" order={1} entrance="rise" aria-label="The meal">
		<Stack gap="m">
			<Stack gap="s">
				<Text as="h2" variant="heading" sensitive>{form.meal.name}</Text>
				{#if about(form.meal)}<Text as="p" variant="note" ink="soft">{about(form.meal)}</Text>{/if}
				{#if form.others}<Button icon="meal" label="Something else" disabled={busy} onTap={() => onOtherMeal?.()} />{/if}
			</Stack>
			<Stack gap="xs">
				<Text as="h3" variant="label" ink="soft">Ingredients</Text>
				<Stack as="ul" class="phone-list" gap="none">
					{#each form.meal.ingredients as line, i (i)}
						<li>
							<Rectangle as="button" type="button" class="phone-ingredient" shape="medium" interactive data-done={has(i) || undefined}
								aria-pressed={has(i)} onclick={() => toggle(i)}>
								<Rectangle class="phone-check" tone={has(i) ? 'primary' : null} shape="round" outlined>
									{#if has(i)}<Icon name="check" size="s" />{/if}
								</Rectangle>
								<Text variant="body">{line}</Text>
							</Rectangle>
						</li>
					{/each}
				</Stack>
			</Stack>
			<Stack gap="xs">
				<Text as="h3" variant="label" ink="soft">Steps</Text>
				<Stack as="ol" class="phone-list" gap="s">
					{#each form.meal.steps as line, i (i)}<li><Text variant="body">{i + 1}. {line}</Text></li>{/each}
				</Stack>
				{#if form.meal.tip}<Text as="p" variant="note" ink="soft">{form.meal.tip}</Text>{/if}
				{#if form.meal.sources.length}
					<Text as="p" variant="label" ink="soft">Based on {form.meal.sources.map((source) => source.name).filter(Boolean).join(' and ')}</Text>
				{/if}
			</Stack>
		</Stack>
	</Rectangle>
{:else if form.group}
	<Text as="p" variant="note" ink="soft">No {form.group} meals to pick from: add some on Troha's Meals page.</Text>
{/if}

{#if form.input !== 'none'}
	<Rectangle as="section" class="phone-card" tone="surface" shape="card" order={2} entrance="rise" aria-label="Its value">
		<GoalValue kind={form.input} value={form.value} unit={form.unit} label={form.title}
			keyboard={form.input === 'number' ? 'decimal' : 'text'} {busy} onSave={(text) => onValue?.(text)} />
	</Rectangle>
{/if}

{#if nothing}
	<Text as="p" variant="body" ink="soft">Nothing more to it: just tick it off when it's done.</Text>
{/if}
