
<!--
	Key: an on-screen key (keypads, the keyboard). It types the moment it's touched,
	once per touch (see lib/taps.js), and never takes the focus away from the field
	being typed into.

	Props:
		key        what it types, e.g. '7', 'back' (passed to onPress)
		label      what it shows (or an icon)
		icon
		size       'pad' (keypads, default), 'round' (a keypad's, as a circle: the PIN pad) or 'board' (the keyboard)
		width      on the keyboard: null, 'wide', 'space' or 'done'
		tone       'surface' (default: keys on a panel, like the keyboard), 'plain' (keys on a card) or 'primary'
		selected   lit (e.g. Shift on)
		disabled
		ariaLabel
		onPress    gets `key`
		onRelease  let go (e.g. stops a held backspace)
-->

<script>
	import { fromAction } from 'svelte/attachments';
	import { press } from '../../lib/taps.js';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';

	let {
		key, label = null, icon = null, size = 'pad', width = null, tone = 'surface', selected = false, disabled = false,
		ariaLabel = null, onPress, onRelease,
	} = $props();
</script>

<!-- tabindex -1: a key never takes the focus from the field it types into (it still answers Enter and Space). -->
<Rectangle as="button" type="button" class="key" {tone} {disabled}
	tabindex="-1" data-size={size} data-width={width} data-wordy={(label?.length ?? 0) > 1 || undefined} data-selected={selected || undefined} aria-label={ariaLabel ?? label}
	{@attach fromAction(press, () => ({ key, onPress, onRelease }))}>
	{#if icon}<Icon name={icon} size="m" />{:else}{label}{/if}
</Rectangle>
