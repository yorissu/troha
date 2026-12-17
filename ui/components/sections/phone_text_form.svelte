
<!--
	Phone text form: a text field on Troha (the one its on-screen keyboard was typing
	into), typed with the phone's own keyboard. What's sent takes the field's place.

	Props:
		form      { title (the field's name), value (what's in it now), maxLength }
		problem   { text } from Troha, or null
		busy      on its way
		onSend    gets the text
-->

<script>
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { form, problem = null, busy = false, onSend } = $props();

	// svelte-ignore state_referenced_locally
	let text = $state(form.value ?? '');
</script>

<Stack as="form" gap="l" onsubmit={(event) => { event.preventDefault(); onSend?.(text); }}>
	<TextInput keyboard="text" bind:value={text} maxLength={form.maxLength} ariaLabel={form.title} autofocus />
	{#if form.maxLength}<Text as="p" variant="label" ink="soft" align="end">{text.length} / {form.maxLength}</Text>{/if}
	{#if problem}<Text as="p" variant="body" ink="error" aria-live="polite">{problem.text}</Text>{/if}
	<Button type="submit" label={busy ? "Sending…" : "Send to Troha"} tone="primary" size="large" wide disabled={busy} />
</Stack>
