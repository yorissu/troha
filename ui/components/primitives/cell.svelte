
<!--
	Cell: a place on the page grid (controls/page_grid.svelte). The grid's columns and rows
	are fixed in size (style/theme.css: --grid-col, --grid-row), so a cell is always a whole
	number of them: `span` columns and `rows` rows, the same size on every page, and cells
	pack together like blocks. A span wider than the page has columns takes them all.

	Props:
		span   how many columns (default 'all': the page's whole width)
		rows   how many rows; 'fit' (default): as many as what's in it needs (long text:
		       instructions, a recipe, a form), still a whole number of rows, so it stays on
		       the grid; what's in it fills the rows it takes
		as     the element: 'div' (default), 'section', 'header'…
		order  where it's drawn among the others (null: where it's written). Cards that change
		       places keep their elements where they are and change this: an element moved
		       in the page would start its animations over (a card rising in again, from
		       nothing, instead of sliding over: lib/motion.js Slides).
-->

<script>
	let { span = 'all', rows = 'fit', as = 'div', order = null, children, ...rest } = $props();

	const columns = $derived(span === 'all' ? null : Math.max(1, Math.round(span)));
	const fixedRows = $derived(rows === 'fit' ? null : Math.max(1, Math.round(rows)));

	/**
	 * Snaps the cell to the rows its contents need: their natural height (what's laid out
	 * in its first element, however tall the element is stretched), rounded up to whole rows.
	 */
	function fit(cell) {
		let shown = null;
		const measure = () => {
			const grid = cell.parentElement;
			const inside = cell.firstElementChild;
			if (!grid || !inside) return;
			const style = getComputedStyle(grid);
			const row = parseFloat(style.gridAutoRows);
			const gap = parseFloat(style.rowGap) || 0;
			if (!(row > 0)) return;
			const range = document.createRange();
			range.selectNodeContents(inside);
			const box = inside.getBoundingClientRect();
			const own = getComputedStyle(inside);
			const scale = inside.offsetHeight ? box.height / inside.offsetHeight : 1; // mid-entrance (scaled)
			const height = (range.getBoundingClientRect().bottom - box.top) / (scale || 1) + parseFloat(own.paddingBottom) + parseFloat(own.borderBottomWidth);
			const rows = String(Math.max(1, Math.ceil((height + gap) / (row + gap) - 0.01)));
			if (rows === shown) return;
			shown = rows;
			cell.style.setProperty('--rows', rows);
		};
		// Measured a frame later: snapping resizes the cell, which mustn't happen inside the observer's own call.
		let frame = 0;
		const later = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		};
		// Watched: the cell (its width), and what's in it at its natural height (the first
		// element's children: text reflowing, a font arriving, a part opening).
		const resized = new ResizeObserver(later);
		const watch = () => {
			resized.disconnect();
			resized.observe(cell);
			for (const child of cell.firstElementChild?.children ?? []) resized.observe(child);
		};
		const changed = new MutationObserver(() => {
			watch();
			later();
		});
		watch();
		measure();
		changed.observe(cell, { childList: true, subtree: true, characterData: true, attributes: true });
		cell.addEventListener('animationend', later);
		document.fonts?.addEventListener('loadingdone', later);
		return () => {
			cancelAnimationFrame(frame);
			resized.disconnect();
			changed.disconnect();
			cell.removeEventListener('animationend', later);
			document.fonts?.removeEventListener('loadingdone', later);
		};
	}
</script>

{#if fixedRows}
	<svelte:element this={as} class="cell" data-span={columns ? undefined : 'all'} style:--span={columns} style:--rows={fixedRows} style:--order={order} {...rest}>
		{@render children?.()}
	</svelte:element>
{:else}
	<svelte:element this={as} class="cell" data-span={columns ? undefined : 'all'} data-fit style:--span={columns} style:--order={order} {@attach fit} {...rest}>
		{@render children?.()}
	</svelte:element>
{/if}
