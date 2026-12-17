
<!--
	Stack: things in a row or a column, with a gap between them.

	Props:
		as         the element: 'div' (default), 'section', 'ul'…
		direction  'column' (default) or 'row'
		gap        'none', 'xs', 's', 'm' (default), 'l', 'xl'
		align      across the stack: 'start', 'center', 'end', 'stretch'; null: stretch
		justify    along the stack: 'start', 'center', 'end', 'between'; null: start
		wrap       a row wraps onto more lines
		collapse   a row turns into a column when there isn't room for it side by side
		grow       takes the room its parent stack leaves
		fill       at least as big as its parent (it grows, and its parent scrolls, if what's in it needs more)
		pad        'none' (default) or 'page': room round its edge (a whole page)
		rise       its contents rise in, one after another
		class      the classes of the component built on it (never from a view)
-->

<script>
	let {
		as = 'div', direction = 'column', gap = 'm', align = null, justify = null, wrap = false, collapse = false, grow = false,
		fill = false, pad = 'none', rise = false, class: className = '', element = $bindable(), children, ...rest
	} = $props();
</script>

<svelte:element this={as} bind:this={element} class="stack {className}" data-direction={direction} data-gap={gap}
	data-align={align} data-justify={justify} data-wrap={wrap || undefined} data-collapse={collapse || undefined} data-grow={grow || undefined}
	data-fill={fill || undefined} data-pad={pad} data-rise={rise || undefined} {...rest}>
	{@render children?.()}
</svelte:element>
