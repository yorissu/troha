
<!--
	Goal editor: a pop-up to make or change a goal, in rows across its width (wrapping
	only in an upright window, which has the height for it): what it is (name, priority,
	colour, private, and the name it goes by where it isn't opened: lib/schema.js
	shownName; its place is kept while it's off, so nothing moves); when it lands (and
	"N times a…"); then a button each for the value it takes (nothing, a number with its
	unit and decimals, or text: always optional on the day), its meal group (Troha picks a
	meal of it each day), its instructions and its links, each set in the pop-up's place.
	Delete on the left of the buttons.

	Shown in the pop-up's place (a pop-up never opens another, and never needs a
	scrollbar): the colour wheel; "When", either days marked on a calendar (the pattern
	between the first and last marks repeats until the end day; or, Monthly, the one day
	tapped is its day of every month: lib/schedule.js) or "N times a week/month" (Troha
	picks the days: lib/planner.js) from the day tapped; the instructions; the links.
	"Delete?" is asked in place of the buttons.

	Props:
		goals        the GoalsController (editor, problems, deleting, draftSchedule; saveEditor, closeEditor,
		             setMode, setTimes, markDay, clearMarks, setMonthly, setEnd, setInput, setDecimals, setMeal,
		             addLink, removeLink, askDelete, confirmDelete, cancelDelete)
		today        today's day key
		locale
-->

<script>
	import { formatDate, fromKey } from '../../lib/dates.js';
	import { COLORS, MAX_ABOUT, MAX_DECIMALS, MAX_TIMES, MAX_TITLE, MAX_UNIT, MAX_URL, MEAL_GROUPS, PRIVATE_NAME } from '../../lib/schema.js';
	import Button from '../controls/button.svelte';
	import TextArea from '../controls/text_area.svelte';
	import TextInput from '../controls/text_input.svelte';
	import ChoiceRow from '../composites/choice_row.svelte';
	import ColorButton from '../composites/color_button.svelte';
	import CycleButton from '../composites/cycle_button.svelte';
	import Field from '../composites/field.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stepper from '../composites/stepper.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';
	import ColorChoice from '../widgets/color_choice.svelte';
	import LineList from '../widgets/line_list.svelte';
	import ScheduleCalendar from '../widgets/schedule_calendar.svelte';

	let { goals, today, locale = undefined } = $props();

	// What shows in the pop-up's place: 'schedule' (the calendar), 'color' (the wheel), 'about', 'links', or null (the form).
	let picking = $state(null);
	let pickingEnd = $state(false); // on the calendar: taps set the end day

	const editor = $derived(goals.editor);
	const draft = $derived(editor?.draft);
	const deleting = $derived(Boolean(editor?.id) && goals.deleting === editor.id);
	const schedule = $derived(goals.draftSchedule);
	const PRIORITIES = [
		{ value: 'low', label: 'Low', icon: 'priority_low' },
		{ value: 'medium', label: 'Medium', icon: 'priority_medium' },
		{ value: 'high', label: 'High', icon: 'priority_high' },
	];
	const MODES = [{ value: 'days', label: 'On days I mark' }, { value: 'times', label: 'Times a week or month' }];
	const PERIODS = [{ value: 'week', label: 'A week' }, { value: 'month', label: 'A month' }];
	const INPUTS = [{ value: 'none', label: 'Nothing' }, { value: 'number', label: 'A number' }, { value: 'text', label: 'Text' }];
	const MEALS = [{ value: 'none', label: 'None' }, ...MEAL_GROUPS.map((group) => ({ value: group, label: group[0].toUpperCase() + group.slice(1) }))];
	const PARTS = { color: 'Colour', schedule: 'When', about: 'Instructions', links: 'Links', value: 'Value', meal: 'Meal' };
	const valueText = $derived(!draft || draft.input === 'none' ? 'None' : draft.input === 'text' ? 'Text' : draft.unit.trim() ? `Number, ${draft.unit.trim()}` : 'Number');
	const mealText = $derived(draft?.meal ? draft.meal[0].toUpperCase() + draft.meal.slice(1) : 'None');
	const title = $derived(picking ? PARTS[picking] : editor?.id ? 'Change goal' : 'New goal');
	// Its first line, cut short: the row of buttons stays one row.
	const aboutText = $derived.by(() => {
		const first = draft?.about.trim().split('\n')[0] ?? '';
		return !first ? 'None' : first.length > 10 ? `${first.slice(0, 9).trimEnd()}…` : first;
	});
	const linksText = $derived(draft ? (draft.links.length ? `${draft.links.length} ${draft.links.length === 1 ? 'link' : 'links'}` : 'None') : '');
	const scheduleText = $derived.by(() => {
		if (!schedule || schedule.problem) return 'Nothing marked';
		const from = schedule.startDate === today ? '' : ` · from ${dateText(schedule.startDate)}`;
		return `${schedule.text}${from}${schedule.endDate ? ` to ${dateText(schedule.endDate)}` : ''}`;
	});
	const timesText = (count) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`);

	// A different goal (or none): back to the form.
	$effect.pre(() => {
		void editor;
		picking = null;
		pickingEnd = false;
	});

	/** Back to the form (from whatever is in its place). */
	function back() {
		picking = null;
		pickingEnd = false;
	}

	/** A day tapped on the calendar: marks it, or sets the end day. */
	function tapDay(day) {
		if (!pickingEnd) {
			goals.markDay(day);
			return;
		}
		goals.setEnd(day);
		pickingEnd = false;
	}

	const dateText = (key) => formatDate(fromKey(key), locale, 'date');
</script>

<Sheet open={Boolean(editor)} {title} width={picking ? 'l' : 'fill'} place="top" onClose={() => (picking ? back() : goals.closeEditor())}
	onDismiss={() => goals.closeEditor()}>
	{#if draft && picking === 'color'}
		<ColorChoice colors={COLORS} value={draft.color} onPick={(color) => { draft.color = color; picking = null; }}
			onCancel={() => (picking = null)} />
	{:else if draft && picking === 'value'}
		<Field label="It takes">
			<ChoiceRow options={INPUTS} value={draft.input} label="It takes" onChange={(input) => goals.setInput(input)} />
		</Field>
		{#if draft.input === 'number'}
			<Stack direction="row" gap="l" align="end">
				<div class="goal-unit">
					<Field label="Unit" for="goal-unit">
						<TextInput id="goal-unit" bind:value={draft.unit} maxLength={MAX_UNIT} plain placeholder="kg, €" />
					</Field>
				</div>
				<Field label="Decimals">
					<Stepper value={draft.decimals} min={0} max={MAX_DECIMALS} label="Decimals" onChange={(value) => goals.setDecimals(value)} />
				</Field>
			</Stack>
		{/if}
		<Stack direction="row" gap="s" justify="end">
			<Button label="Done" tone="primary" onTap={() => (picking = null)} />
		</Stack>
	{:else if draft && picking === 'meal'}
		<ChoiceRow options={MEALS} value={draft.meal ?? 'none'} label="Meal" onChange={(meal) => { goals.setMeal(meal); picking = null; }} />
		<Stack direction="row" gap="s" justify="end">
			<Button label="Done" tone="primary" onTap={() => (picking = null)} />
		</Stack>
	{:else if draft && picking === 'about'}
		<TextArea bind:value={draft.about} maxLength={MAX_ABOUT} ariaLabel="Instructions" placeholder="e.g. 20 minutes, easy pace. Stretch after." />
		<Stack direction="row" gap="s" justify="end">
			<Button label="Done" tone="primary" onTap={() => (picking = null)} />
		</Stack>
	{:else if draft && picking === 'links'}
		<LineList lines={draft.links} noun={['link', 'links']} placeholder="e.g. https://bank.example/pay" plain maxLength={MAX_URL}
			problem={goals.problems.link ?? null} onAdd={(text) => goals.addLink(text)} onRemove={(i) => goals.removeLink(i)}
			onDone={() => (picking = null)} />
	{:else if draft && picking}
		{#if goals.problems.schedule}<Text as="p" variant="note" ink="error" role="alert">{goals.problems.schedule}</Text>{/if}
		<ScheduleCalendar marks={draft.mode === 'times' ? { [draft.startDate]: true } : draft.marks}
			schedule={draft.mode === 'times' || schedule?.problem ? null : schedule} {pickingEnd} {today} {locale} onTap={tapDay} />
		<Stack direction="row" gap="s" align="center" justify="between" wrap>
			<Stack direction="row" gap="s" align="center">
				{#if draft.mode === 'days'}
					<Button label="Clear" onTap={() => goals.clearMarks()} />
					<Button label="Monthly" selected={draft.monthly} ariaLabel={draft.monthly ? 'Monthly (on)' : 'Monthly (off)'}
						onTap={() => goals.setMonthly(!draft.monthly)} />
				{/if}
				<Button icon="calendar" label={draft.endDate ? `Until ${dateText(draft.endDate)}` : 'No end date'} selected={pickingEnd}
					ariaLabel={draft.endDate ? `Repeats until ${dateText(draft.endDate)}` : 'Repeats with no end date'} onTap={() => (pickingEnd = !pickingEnd)} />
				{#if draft.endDate}<Button label="No end date" onTap={() => { goals.setEnd(null); pickingEnd = false; }} />{/if}
			</Stack>
			<Button label="Done" tone="primary" onTap={back} />
		</Stack>
	{:else if draft}
		<!-- What it is: its name, and how it shows (Shown as keeps its place, so turning Private on moves nothing). -->
		<Stack direction="row" gap="l" align="end" wrap>
			<Stack class="goal-editor-name" grow>
				<!-- No name: the field turns red and shakes, and its placeholder says so (nothing else moves). -->
				<Field label="Name" for="goal-title">
					<TextInput id="goal-title" bind:value={draft.name} maxLength={MAX_TITLE} invalid={Boolean(goals.problems.name)}
						placeholder={goals.problems.name ?? 'e.g. Eat breakfast'} onEnter={() => goals.saveEditor()} />
				</Field>
			</Stack>
			<Field label="Priority">
				<CycleButton name="Priority" options={PRIORITIES} value={draft.priority} round tone="primary"
					onChange={(value) => (draft.priority = value)} />
			</Field>
			<Field label="Colour">
				<ColorButton value={draft.color} onTap={() => (picking = 'color')} />
			</Field>
			<Field label="Private">
				<Button icon={draft.private ? 'lock' : 'lock_open'} label={draft.private ? 'On' : 'Off'} size="small" selected={draft.private}
					pressed={draft.private} ariaLabel={draft.private ? 'Private (on)' : 'Private (off)'} onTap={() => (draft.private = !draft.private)} />
			</Field>
			<div class="goal-cover" data-off={draft.private ? undefined : true} inert={!draft.private}>
				<Field label="Shown as" for="goal-cover">
					<TextInput id="goal-cover" bind:value={draft.cover} maxLength={MAX_TITLE} plain placeholder={PRIVATE_NAME} />
				</Field>
			</div>
		</Stack>
		<!-- When. -->
		<Stack direction="row" gap="l" align="end" wrap>
			<Field label="It lands">
				<ChoiceRow options={MODES} value={draft.mode} label="It lands" onChange={(mode) => goals.setMode(mode)} />
			</Field>
			<Field label="When" error={goals.problems.schedule}>
				<Stack direction="row">
					<Button icon="calendar" tone="primary" size="small" label={scheduleText} ariaLabel="When: {scheduleText}"
						onTap={() => (picking = 'schedule')} />
				</Stack>
			</Field>
		</Stack>
		{#if draft.mode === 'times'}
			<Stack direction="row" gap="l" align="center" wrap>
				<Stepper value={draft.times.count} min={1} max={draft.times.period === 'month' ? MAX_TIMES : 7} label="How many times"
					text={timesText(draft.times.count)} onChange={(count) => goals.setTimes({ count })} />
				<ChoiceRow options={PERIODS} value={draft.times.period} label="In" onChange={(period) => goals.setTimes({ period })} />
				<Button label="Again every {draft.times.period}" size="small" selected={draft.times.repeat} pressed={draft.times.repeat}
					onTap={() => goals.setTimes({ repeat: !draft.times.repeat })} />
			</Stack>
		{/if}
		<!-- What it takes, and what helps doing it: each set in the pop-up's place. -->
		<Stack direction="row" gap="l" align="end" wrap>
			<Field label="Value">
				<Button icon="chart" tone={draft.input !== 'none' ? 'primary' : 'plain'} size="small" label={valueText}
					ariaLabel="Value: {valueText}" onTap={() => (picking = 'value')} />
			</Field>
			<Field label="Meal">
				<Button icon="meal" tone={draft.meal ? 'primary' : 'plain'} size="small" label={mealText}
					ariaLabel="Meal: {mealText}" onTap={() => (picking = 'meal')} />
			</Field>
			<Field label="Instructions">
				<Button icon="file" tone={draft.about.trim() ? 'primary' : 'plain'} size="small" label={aboutText}
					ariaLabel="Instructions: {aboutText}" onTap={() => (picking = 'about')} />
			</Field>
			<Field label="Links">
				<Button icon="qr" tone={draft.links.length ? 'primary' : 'plain'} size="small" label={linksText}
					ariaLabel="Links: {linksText}" onTap={() => (picking = 'links')} />
			</Field>
		</Stack>
		{#if deleting}
			<Stack direction="row" gap="s" align="center" justify="end" wrap role="alert">
				<Text variant="body">Delete this goal? The days it was on stay as they were.</Text>
				<Button label="Keep it" onTap={() => goals.cancelDelete()} />
				<Button label="Delete" tone="danger" onTap={() => goals.confirmDelete()} />
			</Stack>
		{:else}
			<Stack direction="row" gap="s" justify="between" wrap>
				{#if editor.id}<Button label="Delete" tone="danger" onTap={() => goals.askDelete(editor.id)} />{:else}<span></span>{/if}
				<Stack direction="row" gap="s">
					<Button label="Cancel" onTap={() => goals.closeEditor()} />
					<Button label={editor.id ? 'Save' : 'Add'} tone="primary" onTap={() => goals.saveEditor()} />
				</Stack>
			</Stack>
		{/if}
	{/if}
</Sheet>
