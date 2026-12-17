
<!--
	Confirm sheet: "Leave the profile?" with Cancel and the action. While the action runs
	(busy), it can't be closed or tapped twice.

	Props:
		open
		title, message
		confirmLabel   e.g. 'Delete'
		tone           the action's tone: 'danger' (default) or 'primary'
		busy
		onConfirm, onCancel
-->

<script>
	import Button from '../controls/button.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { open = false, title, message = null, confirmLabel, tone = 'danger', busy = false, onConfirm, onCancel } = $props();
</script>

<Sheet {open} {title} modal={busy} onClose={onCancel}>
	{#if message}<Text as="p" variant="note" ink="soft">{message}</Text>{/if}
	<Stack direction="row" justify="end" gap="s" collapse>
		<Button label="Cancel" disabled={busy} onTap={() => onCancel?.()} />
		<Button label={confirmLabel} {tone} disabled={busy} onTap={() => onConfirm?.()} />
	</Stack>
</Sheet>
