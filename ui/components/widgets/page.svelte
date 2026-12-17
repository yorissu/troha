
<!--
	Page: the frame of every page of the board, in two parts on the same grid (fixed-size
	columns: controls/page_grid.svelte): the head (the title, exit, +, a button for each page), which stays put,
	and the body (the page's own cells, from its section), which scrolls up and down
	when they don't fit. Never sideways. Both keep the scrollbar's room, so their
	edges line up whether the body scrolls or not.

	Props:
		title, pages, page, exitLabel, homeLeft, addLabel, onPage, onExit, onAdd, titlePlaying, onTitle
		           as page_header.svelte's
		tools      the page's own controls (Today's day and its arrows), on a row under the title in
		           the head, so they stay put while the body scrolls; null: none
		children   the page's cells
-->

<script>
	import PageGrid from '../controls/page_grid.svelte';
	import PageHeader from '../composites/page_header.svelte';
	import Cell from '../primitives/cell.svelte';
	import Scroll from '../primitives/scroll.svelte';
	import Stack from '../primitives/stack.svelte';

	let {
		title, pages, page, exitLabel = undefined, homeLeft = null, addLabel = null, titlePlaying = null, onPage, onExit, onAdd, onTitle = null,
		tools = null, children,
	} = $props();
</script>

<Stack as="section" class="page" gap="none" aria-label={title}>
	<Scroll class="page-head">
		<PageGrid part="head">
			<Cell as="header">
				<PageHeader {title} {pages} {page} {exitLabel} {homeLeft} {addLabel} {titlePlaying} {onPage} {onExit} {onAdd} {onTitle} />
			</Cell>
			{#if tools}<Cell>{@render tools()}</Cell>{/if}
		</PageGrid>
	</Scroll>
	<Scroll class="page-body" grow>
		<PageGrid part="body">
			{@render children?.()}
		</PageGrid>
	</Scroll>
</Stack>
