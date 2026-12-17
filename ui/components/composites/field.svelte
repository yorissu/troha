
<!--
	Field: a label over a control, with a note under it (a hint, or what's wrong).

	Props:
		label  the words above
		for    the control's id
		note   a hint under it (soft)
		error  what's wrong (shown instead of the note, in the error colour)
-->

<script>
	import Label from '../controls/label.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { label, for: target = null, note = null, error = null, children } = $props();
</script>

<Stack gap="xs">
	<Label text={label} for={target} />
	{@render children?.()}
	{#if error}
		<Text as="p" variant="label" ink="error" role="alert">{error}</Text>
	{:else if note}
		<Text as="p" variant="label" ink="soft">{note}</Text>
	{/if}
</Stack>
