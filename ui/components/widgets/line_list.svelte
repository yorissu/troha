
<!--
	Line list: lines to add to, reorder and remove (a goal's links, a meal's
	ingredients or steps). A field and Add on top; under it a page of lines, each with
	a raise and a remove button, and arrows to the other pages, so it never grows past
	the pop-up (a pop-up never scrolls). Not a pop-up of its own: an editor shows it in
	place of its form.

	Props:
		lines        the list
		noun         what a line is: ['link', 'links'], ['ingredient', 'ingredients']…
		placeholder  in the field
		numbered     lines are numbered (steps)
		plain        typed without a capital at the start (web addresses)
		maxLength    the most characters a line takes
		problem      what's wrong with what was typed, or null
		onAdd        gets the text typed; returns true if it went in (the field then empties)
		onRaise      gets a line's place: it moves up one (null: lines can't be reordered)
		onRemove     gets a line's place
		onDone
-->

<script>
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import Grid from '../primitives/grid.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	const PER_PAGE = 5;

	let {
		lines, noun, placeholder = '', numbered = false, plain = false, maxLength = null, problem = null,
		onAdd, onRaise = null, onRemove, onDone,
	} = $props();

	let text = $state('');
	let page = $state(0);

	const pages = $derived(Math.max(1, Math.ceil(lines.length / PER_PAGE)));
	const current = $derived(Math.min(page, pages - 1)); // the last page may have gone (lines removed)
	const first = $derived(current * PER_PAGE);
	const shown = $derived(lines.slice(first, first + PER_PAGE));
	const count = $derived(`${lines.length} ${lines.length === 1 ? noun[0] : noun[1]}`);

	function add() {
		if (!onAdd?.(text)) return;
		text = '';
		page = Math.ceil(lines.length / PER_PAGE) - 1; // the page the new one is on
	}
</script>

<Stack gap="m">
	<Stack direction="row" gap="s" align="center">
		<Stack grow>
			<TextInput bind:value={text} {maxLength} {plain} invalid={Boolean(problem)} {placeholder} ariaLabel="New {noun[0]}" onEnter={add} />
		</Stack>
		<Button icon="add" label="Add" tone="primary" onTap={add} />
	</Stack>
	<!-- Its own line, always there (so nothing moves): the field's text would hide a placeholder. -->
	<Text as="p" variant="note" ink="error" lines={1} role="alert">{problem ?? ' '}</Text>
	<Grid class="line-rows" columns={1} rows={PER_PAGE} gap="xs">
		{#each shown as line, i (first + i)}
			<Stack class="line-row" direction="row" gap="s" align="center">
				<Stack grow><Text variant="body" lines={1}>{numbered ? `${first + i + 1}. ${line}` : line}</Text></Stack>
				{#if onRaise}
					<Button icon="chevron_down" class="line-raise" square size="small" tone="quiet" ariaLabel="Move up: {line}" disabled={first + i === 0}
						onTap={() => onRaise(first + i)} />
				{/if}
				<Button icon="trash" square size="small" tone="quiet" ariaLabel="Remove {line}" onTap={() => onRemove?.(first + i)} />
			</Stack>
		{:else}
			<Text variant="body" ink="soft">No {noun[1]} yet.</Text>
		{/each}
	</Grid>
	<Stack direction="row" gap="s" align="center" justify="between">
		<Stack direction="row" gap="s" align="center">
			<Button icon="chevron_left" square size="small" ariaLabel="Previous {noun[1]}" disabled={current <= 0} onTap={() => (page = current - 1)} />
			<Button icon="chevron_right" square size="small" ariaLabel="Next {noun[1]}" disabled={current >= pages - 1} onTap={() => (page = current + 1)} />
			<Text variant="label" ink="soft">{lines.length > PER_PAGE ? `${first + 1}–${first + shown.length} of ${lines.length}` : count}</Text>
		</Stack>
		<Button label="Done" tone="primary" onTap={() => onDone?.()} />
	</Stack>
</Stack>
