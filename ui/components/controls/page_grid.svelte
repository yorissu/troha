
<!--
	Page grid: the invisible grid every page is laid out on, built on a Rectangle: columns
	and rows of a fixed size (style/theme.css: --grid-col, --grid-row, --grid-gap), as many
	columns as the page has room for (counted here, as it's resized: --grid-columns), and
	as many rows as its cells need (the body scrolls when they don't fit). Cells
	(primitives/cell.svelte) take whole columns and rows, so everything on every page is
	the same few sizes and fits together like blocks; gaps fill from later cells that fit.

	Props:
		part  'head' (the page's title and buttons: it keeps the columns, not the row height)
		      or 'body' (its cells: the default)
-->

<script>
	import Rectangle from '../primitives/rectangle.svelte';

	let { part = 'body', children, ...rest } = $props();

	/** How many of the grid's columns fit its width. */
	function countColumns(grid) {
		let shown = null;
		const count = () => {
			const style = getComputedStyle(grid);
			const column = parseFloat(style.gridTemplateColumns);
			const gap = parseFloat(style.columnGap) || 0;
			const width = grid.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
			if (!(column > 0) || !(width > 0)) return;
			const columns = String(Math.max(1, Math.floor((width + gap + 0.5) / (column + gap))));
			if (columns === shown) return;
			shown = columns;
			grid.style.setProperty('--grid-columns', columns);
		};
		count();
		// Counted a frame later: the new count resizes the cells, which mustn't happen inside the observer's own call.
		let frame = 0;
		const observer = new ResizeObserver(() => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(count);
		});
		observer.observe(grid);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	}
</script>

<Rectangle class="page-grid" shape="none" data-part={part} {@attach countColumns} {...rest}>
	{@render children?.()}
</Rectangle>
