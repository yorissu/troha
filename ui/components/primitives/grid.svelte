
<!--
	Grid: equal columns, filled row by row.

	Props:
		columns  how many (default 3), or
		fit      's' or 'l': as many columns as fit, each at least that wide
		         (the grid reflows as its room changes)
		rows     fills its height with this many equal rows (cards shrink to fit), or null
		         (default): rows as tall as what's in them
		gap      'none', 'xs', 's', 'm' (default), 'l', 'xl'
		class    the classes of the component built on it (never from a view)
-->

<script>
	let { columns = 3, rows = null, fit = null, gap = 'm', class: className = '', element = $bindable(), children, ...rest } = $props();
</script>

<div bind:this={element} class="grid {className}" data-gap={gap} data-fit={fit} data-rows={rows ? true : undefined} style:--columns={columns} style:--rows={rows} {...rest}>
	{@render children?.()}
</div>
