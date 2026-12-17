
<!--
	Rectangle: the base of everything with a fill (buttons, cards, inputs…). How it
	looks is in style/theme.css (".rectangle"); here it only says which tone, shape and
	padding it has.

	Props:
		as           the element: 'div' (default), 'button', 'input', 'section'…
		tone         'plain', 'primary', 'surface', 'panel', 'page', 'danger', 'quiet', 'clear', or a palette
		             colour ('sky', 'mint'…); null: none (transparent)
		shape        corners: 'none', 'medium', 'large' (default), 'card', 'section', 'round'
		pad          null (default: whatever the component built on it says), 'none', 'medium', 'large', 'section'
		width        's', 'm', 'l', 'xl' (card widths) or 'fill'; null: as wide as its content
		outlined     an outline in the tone's edge colour
		invalid      an outline in the error colour
		entrance     'swing' (swings in) or 'rise' (rises in) when it appears
		order        its place in a list (things in a list rise in one after another)
		interactive  squishes when pressed (buttons)
		lifts        slides up, whole, out of the on-screen keyboard's way while a field in it is typed in
		disabled     faded, and takes no taps
		class        the classes of the component built on it (never from a view)
		element      the element (bindable)
		…rest        anything else goes on the element (onclick, aria-label, type, value…)
-->

<script>
	let {
		as = 'div', tone = null, shape = 'large', pad = null, width = null, outlined = false, invalid = false,
		entrance = null, order = null, interactive = false, lifts = false, disabled = false, class: className = '', element = $bindable(),
		children, ...rest
	} = $props();
</script>

<svelte:element this={as} bind:this={element} class="rectangle {className}" class:interactive
	style:--i={order}
	data-tone={tone} data-shape={shape} data-pad={pad} data-width={width} data-entrance={entrance}
	data-outlined={outlined || undefined} data-invalid={invalid || undefined} data-lifts={lifts || undefined}
	data-disabled={(disabled && as !== 'button') || undefined} disabled={(as === 'button' && disabled) || undefined}
	{...rest}>
	{@render children?.()}
</svelte:element>
