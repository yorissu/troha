
<!--
	Goal value: what a goal takes (a number with its unit, or text), typed in a
	field and saved with its button; always optional. A value already there shows in
	the field; emptied and saved, it's cleared.

	Props:
		kind     'number' or 'text'
		value    the value there now (number, text or null)
		unit     a number's unit (e.g. '€')
		label    spoken name (the goal's)
		keyboard 'troha' (the on-screen one: the board) or the phone's own: 'decimal', 'text'
		busy     a save is on its way (the phone's)
		onSave   gets the text typed; returns (or resolves to) null if it went in, else what's wrong
-->

<script>
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { kind, value = null, unit = '', label, keyboard = 'troha', busy = false, onSave } = $props();

	let text = $state('');
	let problem = $state(null);
	let shownFor = $state(undefined);

	// The field shows what's saved (when it changes from elsewhere: another day, the phone).
	$effect.pre(() => {
		if (value !== shownFor) {
			shownFor = value;
			text = value === null ? '' : String(value);
			problem = null;
		}
	});

	const changed = $derived(text.trim() !== (value === null ? '' : String(value)));

	async function save() {
		if (busy || !changed) return;
		problem = (await onSave?.(text)) ?? null;
	}
</script>

<Stack gap="xs">
	<Stack direction="row" gap="s" align="center">
		<Stack grow>
			<TextInput bind:value={text} invalid={Boolean(problem)} plain={kind === 'number'} ariaLabel={label}
				placeholder="Optional" maxLength={kind === 'number' ? 20 : 500} onEnter={save} {keyboard} />
		</Stack>
		{#if unit}<Text variant="heading" ink="soft">{unit}</Text>{/if}
		<Button icon="check" label="Save" tone={changed ? 'primary' : 'plain'} disabled={!changed || busy} onTap={save} />
	</Stack>
	{#if problem}<Text as="p" variant="note" ink="error" role="alert">{problem}</Text>{/if}
</Stack>
