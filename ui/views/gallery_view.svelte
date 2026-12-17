
<!--
	The component gallery: every component in its states, light and dark, for checking
	the look in one place (open #gallery in a development build).

	Props:
		gallery  the GalleryController
		today    today's day key
-->

<script>
	import { provideCensor } from '../lib/censor.js';
	import Button from '../components/controls/button.svelte';
	import Label from '../components/controls/label.svelte';
	import TextInput from '../components/controls/text_input.svelte';
	import ChoiceRow from '../components/composites/choice_row.svelte';
	import ColorPicker from '../components/composites/color_picker.svelte';
	import CycleButton from '../components/composites/cycle_button.svelte';
	import Field from '../components/composites/field.svelte';
	import Sheet from '../components/composites/sheet.svelte';
	import Stepper from '../components/composites/stepper.svelte';
	import ToggleButton from '../components/composites/toggle_button.svelte';
	import Dot from '../components/primitives/dot.svelte';
	import Grid from '../components/primitives/grid.svelte';
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';
	import ConfirmSheet from '../components/widgets/confirm_sheet.svelte';
	import Calendar from '../components/widgets/calendar.svelte';
	import NumberEntry from '../components/widgets/number_entry.svelte';
	import PinPad from '../components/widgets/pin_pad.svelte';
	import TimePicker from '../components/widgets/time_picker.svelte';

	let { gallery, today } = $props();

	provideCensor(() => gallery.censored);

	const TONES = ['plain', 'primary', 'surface', 'panel', 'danger', 'clear'];
	const PALETTE = ['sky', 'pistachio', 'peach', 'lilac', 'butter', 'mint', 'blush', 'periwinkle'];
	const THEMES = [
		{ value: 'light', icon: 'sun', label: 'Light' },
		{ value: 'dark', icon: 'moon', label: 'Dark' },
		{ value: 'auto', icon: 'auto', label: 'Auto' },
	];
	const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({ value: i + 1, label }));

	let pad = $state();

	function pin(entry) {
		const result = gallery.tryPin(entry);
		if (result === 'nice-try') pad.reject('wobble');
		else if (result === 'wrong') pad.reject('shake');
		else pad.clear();
	}
</script>

{#snippet section(title, body)}
	<Rectangle as="section" tone="surface" shape="card" pad="large" width="fill">
		<Stack gap="m">
			<Text as="h2" variant="title">{title}</Text>
			{@render body()}
		</Stack>
	</Rectangle>
{/snippet}

{#snippet type()}
	<Text variant="display">Display</Text>
	<Text variant="title">Title</Text>
	<Text variant="heading">Heading</Text>
	<Text variant="body">Body text, the usual size</Text>
	<Text variant="note" ink="soft">A soft note under something</Text>
	<Text variant="label" ink="error">An error label</Text>
	<Text variant="code" selectable>ABCD-EFGH-2345 (selectable)</Text>
	<Text variant="body" lines={1}>A very long line that doesn't fit gets cut with an ellipsis instead of wrapping onto more lines</Text>
	<Stack direction="row" gap="s" align="center">
		<Text variant="label" ink="soft">Sensitive:</Text>
		<Text variant="heading" sensitive>74.2 kg</Text>
	</Stack>
{/snippet}
{#snippet buttons()}
	<Stack direction="row" gap="s" wrap>
		{#each TONES as tone (tone)}<Button {tone} label={tone} />{/each}
	</Stack>
	<Stack direction="row" gap="s" wrap align="center">
		<Button size="small" label="Small" />
		<Button label="Medium" icon="check" />
		<Button size="large" tone="primary" label="Large" />
		<Button icon="settings" square ariaLabel="Settings" />
		<Button label="Disabled" disabled />
	</Stack>
	<Button wide label="A wide button whose label is far too long to fit on one line, so it's cut" />
{/snippet}
{#snippet tones()}
	<Grid fit="s" gap="s">
		{#each PALETTE as color (color)}
			<Rectangle tone={color} shape="large" pad="medium">
				<Stack gap="none">
					<Text variant="heading" lines={1}>{color}</Text>
					<Text variant="label" ink="soft">soft text</Text>
				</Stack>
			</Rectangle>
		{/each}
	</Grid>
{/snippet}
{#snippet choices()}
	<Field label="Repeats">
		<ChoiceRow options={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]}
			value={gallery.choice} onChange={(value) => (gallery.choice = value)} />
	</Field>
	<Field label="On these days" error={gallery.days.length ? null : 'Pick at least one day'}>
		<ChoiceRow multiple options={WEEKDAYS} values={gallery.days} invalid={!gallery.days.length}
			onChange={(values) => (gallery.days = values)} />
	</Field>
	<Field label="Every" note="1 is every week">
		<Stepper value={gallery.weeks} min={1} max={4} label="Weeks"
			text={gallery.weeks === 1 ? 'week' : `${gallery.weeks} weeks`} onChange={(value) => (gallery.weeks = value)} />
	</Field>
	<Field label="Colour">
		<ColorPicker colors={PALETTE} value={gallery.color} onChange={(value) => (gallery.color = value)} />
	</Field>
{/snippet}
{#snippet typing()}
	<Field label="Name" for="gallery-name" note="Up to 60 characters">
		<TextInput id="gallery-name" bind:value={gallery.text} maxLength={60} placeholder="e.g. Weigh yourself" />
	</Field>
	<Field label="Recovery key" for="gallery-code" error={gallery.code && gallery.code.length < 4 ? 'Too short' : null}>
		<TextInput id="gallery-code" variant="code" bind:value={gallery.code} invalid={Boolean(gallery.code) && gallery.code.length < 4}
			placeholder="XXXX-XXXX" />
	</Field>
	<Stack direction="row" gap="s" align="center">
		<Label text="Dots:" />
		<Dot filled /><Dot filled tone="mint" /><Dot /><Dot size="s" filled tone="peach" /><Dot size="s" />
	</Stack>
{/snippet}
{#snippet popups()}
	<Stack direction="row" gap="s" wrap>
		<Button label="Sheet" onTap={() => (gallery.sheetOpen = true)} />
		<Button label="Delete…" tone="danger" onTap={() => (gallery.confirmOpen = true)} />
		<Button icon="calendar" label={gallery.date ?? 'Pick a date'} onTap={() => (gallery.dateOpen = true)} />
		<Button icon="clock" label={gallery.time} onTap={() => (gallery.timeOpen = true)} />
		<Button label="{gallery.weight} kg" onTap={() => (gallery.numberOpen = true)} />
		<Button label="Toast" onTap={() => gallery.toastShort()} />
		<Button label="Problem toast" onTap={() => gallery.toastProblem()} />
	</Stack>
{/snippet}
{#snippet pinpad()}
	<Text as="p" variant="note" ink="soft" align="center">{gallery.pinNote}</Text>
	<PinPad bind:this={pad} length={4} onSubmit={pin} actions={[{ label: 'Clear', onTap: () => pad.clear() }]} />
{/snippet}

<Stack gap="l" pad="page">
	<Stack direction="row" align="center" justify="between" gap="m" wrap>
		<Text as="h1" variant="display">Components</Text>
		<Stack direction="row" align="center" gap="s">
			<CycleButton name="Theme" options={THEMES} value={gallery.theme} onChange={(value) => gallery.setTheme(value)} />
			<ToggleButton label="Censored" on={gallery.censored} onChange={(on) => (gallery.censored = on)} />
		</Stack>
	</Stack>

	<Grid fit="l" gap="l">
		{@render section('Type', type)}
		{@render section('Buttons', buttons)}
		{@render section('Palette', tones)}
		{@render section('Choosing', choices)}
		{@render section('Typing', typing)}
		{@render section('Pop-ups', popups)}
		{@render section('PIN pad', pinpad)}
	</Grid>
</Stack>

<Sheet open={gallery.sheetOpen} title="A sheet with a long title that wraps onto a second line" width="m"
	onClose={() => (gallery.sheetOpen = false)}>
	<Text as="p" variant="note" ink="soft">It closes with Done, Escape, or a tap beside it.</Text>
	<Field label="A field in a sheet" for="gallery-sheet-text">
		<TextInput id="gallery-sheet-text" bind:value={gallery.text} placeholder="Typing here brings up the keyboard on a touchscreen" />
	</Field>
	<Stack direction="row" justify="end" gap="s">
		<Button label="Done" tone="primary" onTap={() => (gallery.sheetOpen = false)} />
	</Stack>
</Sheet>
<ConfirmSheet open={gallery.confirmOpen} title="Delete “Weigh yourself”?" message="The days it was on stay as they were."
	confirmLabel="Delete" busy={gallery.confirmBusy} onConfirm={() => gallery.confirm()} onCancel={() => (gallery.confirmOpen = false)} />
<Sheet open={gallery.dateOpen} title="Starts on" onClose={() => (gallery.dateOpen = false)}>
	<Calendar value={gallery.date} {today} onPick={(day) => gallery.pickDate(day)} />
</Sheet>
<TimePicker open={gallery.timeOpen} title="Night starts at" value={gallery.time} onPick={(time) => gallery.pickTime(time)}
	onClose={() => (gallery.timeOpen = false)} />
<Sheet open={gallery.numberOpen} title="Weight" onClose={() => (gallery.numberOpen = false)}>
	<NumberEntry value={gallery.weight} unit="kg" decimals={1} min={20} max={300} onSave={(value) => gallery.saveWeight(value)}
		onCancel={() => (gallery.numberOpen = false)} />
</Sheet>
