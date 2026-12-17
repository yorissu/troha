
<!--
	Button: a Rectangle you can press, with a label and/or an icon. A long label is cut
	with "…" rather than pushing things around (the whole label is its tooltip).

	Props:
		label     the words on it (or pass children)
		icon      an icon name (see primitives/icon.svelte)
		tone      'plain' (default), 'primary', 'danger', 'quiet' (no fill), 'clear' (an underlined link), or a palette colour
		size      'small', 'medium' (default) or 'large': each a fixed geometry (style/theme.css, --button-*)
		square    as wide as it's tall (icon buttons)
		wide      as wide as its parent
		selected  chosen (a pill in a choice row)
		pressed   true/false for a toggle (spoken as pressed or not); null: not a toggle
		disabled
		ring      its outline as a timeout ring (lib/timeout_ring.js): 1 full to 0 empty, null hidden;
		          undefined (default): none
		ariaLabel the spoken name, for a button with only an icon
		onTap     pressed; gets the element (pop-ups grow out of it)
		class     the classes of the component built on it (never from a view)
		…rest     anything else goes on the element
-->

<script>
	import { fromAction } from 'svelte/attachments';
	import { timeoutRing } from '../../lib/timeout_ring.js';
	import Rectangle from '../primitives/rectangle.svelte';
	import Icon from '../primitives/icon.svelte';

	let {
		label = null, icon = null, tone = 'plain', size = 'medium', square = false, wide = false, selected = false,
		pressed = null, disabled = false, ring = undefined, ariaLabel = null, onTap, class: className = '', children, ...rest
	} = $props();

	let element = $state();

	// Its height, widths, corners, text and icon sizes all come from its size (style/theme.css: --button-*).
	const iconSize = $derived(size === 'small' ? 's' : size === 'large' ? 'l' : 'm');
	// Whether it has a ring at all: the ring is attached once (and only updated as `ring`
	// changes), so it glides between its steps instead of being drawn afresh each second.
	const hasRing = $derived(ring !== undefined);
</script>

<Rectangle as="button" type="button" class="button {className}" interactive {tone} {disabled}
	data-size={size} data-square={square || undefined} data-wide={wide || undefined} data-selected={selected || undefined}
	aria-pressed={pressed ?? undefined} aria-label={ariaLabel} title={label ?? ariaLabel} bind:element
	onclick={() => onTap?.(element)} {@attach hasRing ? fromAction(timeoutRing, () => ring) : null} {...rest}>
	{#if icon}<Icon name={icon} size={iconSize} />{/if}
	{#if label}<span class="button-label">{label}</span>{/if}
	{@render children?.()}
</Rectangle>
