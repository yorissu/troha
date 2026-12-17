
<!--
	Month bar: ‹ September 2026 ›, to step through months. With `onTitle`, the month's
	name is a button too (to jump to any month and year).

	Props:
		title    the month's name, written out by the owner
		onShift  gets -1 or +1
		onTitle  the title tapped; null: it's only words
-->

<script>
	import Button from '../controls/button.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { title, onShift, onTitle = null } = $props();
</script>

<Stack direction="row" align="center" justify="between" gap="s">
	<Button icon="chevron_left" square size="small" ariaLabel="Previous month" onTap={() => onShift?.(-1)} />
	{#if onTitle}
		<Button class="month-title" tone="quiet" label={title} icon="chevron_down" ariaLabel="Choose month and year: {title}" onTap={() => onTitle()} />
	{:else}
		<Text variant="heading" align="center" aria-live="polite">{title}</Text>
	{/if}
	<Button icon="chevron_right" square size="small" ariaLabel="Next month" onTap={() => onShift?.(1)} />
</Stack>
