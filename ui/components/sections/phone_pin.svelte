
<!--
	Phone PIN: a private goal, asked for on the phone (opened, ticked…): the profile's
	PIN, typed with the phone's own keyboard (hidden as it's typed, never remembered).
	Sent as soon as it's whole.

	Props:
		form      { title (its cover name), length (the PIN's digits) }
		problem   { text } from Troha (a wrong PIN, a wait), or null
		busy      on its way
		onSend    gets the PIN
-->

<script>
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { form, problem = null, busy = false, onSend } = $props();

	let pin = $state('');

	function send() {
		if (busy || !pin) return;
		const typed = pin;
		pin = ''; // gone from the field at once, right or wrong
		onSend?.(typed);
	}
</script>

<Stack as="form" gap="l" onsubmit={(event) => { event.preventDefault(); send(); }}>
	<Text as="p" variant="body">Your PIN to open it</Text>
	<TextInput keyboard="numeric" type="password" bind:value={pin} maxLength={form.length ?? 8} plain ariaLabel="PIN" autofocus
		invalid={Boolean(problem)} onInput={(typed) => { pin = typed.replace(/\D/g, ''); if (form.length && pin.length === form.length) send(); }} />
	{#if problem}<Text as="p" variant="body" ink="error" aria-live="polite">{problem.text}</Text>{/if}
	<Button type="submit" label={busy ? 'Checking…' : 'Open'} tone="primary" size="large" wide disabled={busy} />
</Stack>
