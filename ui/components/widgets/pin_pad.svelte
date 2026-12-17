
<!--
	PIN pad: dots for the digits typed so far, over a keypad (a physical keyboard
	works too), and a row of the step's own buttons under it (Cancel, Back, Forgot
	PIN?…). It only collects a PIN; what it's for is up to whoever uses it.

	Every PIN pad looks the same, whatever the step: the keypad's bottom row is always
	⌫, 0 and ✓, and the buttons are always in the row under it (always there, empty or
	not), so going from one step to the next nothing moves or changes size.

	When `length` is known (unlocking, or repeating a PIN), the PIN is handed over as
	soon as that many digits are typed. Otherwise (choosing a PIN), ✓ (or Enter) hands
	it over, once there are as many digits as a PIN takes at least (lib/pin_rules.js).

	Props:
		length     digits that complete it (null: any number a PIN may have, handed over with ✓)
		busy       keys rest (checking, or waiting after wrong tries); the buttons still work
		actions    the buttons under it: [{ label, onTap, tone? }] (tone: 'plain', the default, or another)
		onSubmit   gets the PIN (complete, or ✓ with enough digits)
		onShort    ✓ with too few digits
		onEscape   Escape (a physical keyboard) where no pop-up takes it, e.g. Back on a page

	Exposed:
		reject(kind)   clears what's typed and plays 'shake' (wrong) or 'wobble' (nice try)
		clear()
-->

<script>
	import { replay } from '../../lib/motion.js';
	import { pinRules } from '../../lib/pin_rules.js';
	import Button from '../controls/button.svelte';
	import Keypad from '../composites/keypad.svelte';
	import Dot from '../primitives/dot.svelte';
	import Stack from '../primitives/stack.svelte';

	const { minLength, maxLength } = pinRules;

	let { length = null, busy = false, actions = [], onSubmit, onShort, onEscape } = $props();

	let entry = $state('');
	let fresh = $state(false);
	let dots = $state();

	const dotCount = $derived(Math.max(length ?? minLength, entry.length));

	export function reject(kind = 'shake') {
		entry = '';
		replay(dots, kind, ['shake', 'wobble']);
	}

	export function clear() {
		entry = '';
	}

	function press(key) {
		if (key === 'ok' || key === 'enter') submit();
		else if (key === 'escape') onEscape?.();
		else if (key === 'back') backspace();
		else if (/^[0-9]$/.test(key)) type(key);
	}

	function type(digit) {
		if (busy || entry.length >= maxLength) return;
		entry += digit;
		fresh = true;
		if (length !== null && entry.length === length) onSubmit?.(entry);
	}

	function backspace() {
		if (busy) return;
		entry = entry.slice(0, -1);
		fresh = false;
	}

	function submit() {
		if (busy) return;
		if (entry.length < (length ?? minLength)) onShort?.();
		else onSubmit?.(entry);
	}
</script>

<Stack gap="none" align="center">
	<Stack class="pin-dots" direction="row" justify="center" align="center" gap="s" bind:element={dots}
		role="img" aria-label="{entry.length} digits typed">
		{#each { length: dotCount }, i (i)}
			<Dot filled={i < entry.length} fresh={fresh && i === entry.length - 1} />
		{/each}
	</Stack>
	<Keypad round disabled={busy} keep={['escape']} onPress={press}
		left={{ key: 'back', icon: 'backspace', ariaLabel: 'Delete' }}
		right={{ key: 'ok', icon: 'check', tone: 'primary', ariaLabel: 'OK' }} />
	<Stack class="pin-actions" direction="row" justify="center" align="center" gap="s">
		{#each actions as action (action.label)}
			<Button tone={action.tone ?? 'plain'} label={action.label} onTap={action.onTap} />
		{/each}
	</Stack>
</Stack>
