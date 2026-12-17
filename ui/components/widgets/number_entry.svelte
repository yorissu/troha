
<!--
	Number entry: typing a value on a keypad (a reading: a weight, an amount
	spent…). What's typed is shown big, with its unit; the range is said under it, and
	checked when it's saved. A physical keyboard works too (digits, . or ,, Backspace,
	Enter, Escape).

	Props:
		value      the value to start from (null: empty)
		unit       e.g. 'kg', '€' (shown after the value)
		decimals   how many decimals may be typed (0: whole numbers only)
		min, max   the range (null: none)
		locale     for the decimal separator
		onSave     gets the number
		onCancel

	Exposed:
		reject(message)   shakes, with a message (e.g. the owner found it can't be saved)
-->

<script>
	import { replay } from '../../lib/motion.js';
	import { decimalSeparator, entryOf, formatNumber, showEntry, typeKey, value as valueOf } from '../../lib/numbers.js';
	import Button from '../controls/button.svelte';
	import Keypad from '../composites/keypad.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { value = null, unit = '', decimals = 0, min = null, max = null, locale = undefined, onSave, onCancel } = $props();

	// svelte-ignore state_referenced_locally (the value it starts from; typing takes over)
	let entry = $state(entryOf(value, decimals));
	let problem = $state(null);
	let display = $state();

	const number = $derived(valueOf(entry));
	const range = $derived(
		min !== null && max !== null ? `${formatNumber(min, locale, decimals)} to ${formatNumber(max, locale, decimals)}`
			: min !== null ? `at least ${formatNumber(min, locale, decimals)}`
			: max !== null ? `at most ${formatNumber(max, locale, decimals)}` : null,
	);

	export function reject(message) {
		problem = message;
		replay(display, 'shake');
	}

	function press(key) {
		if (key === 'enter') save();
		else if (key === 'escape') onCancel?.();
		else {
			entry = typeKey(entry, key, { decimals });
			problem = null;
		}
	}

	function save() {
		if (number === null) {
			reject('Type a value first');
			return;
		}
		if ((min !== null && number < min) || (max !== null && number > max)) {
			reject(`That's outside the range: ${range}`);
			return;
		}
		onSave?.(Object.is(number, -0) ? 0 : number);
	}
</script>

<Stack gap="m">
	<Stack class="entry-display" direction="row" justify="center" align="center" gap="s" bind:element={display}>
		<Text variant="huge" numeric ink={entry ? null : 'faint'} aria-live="polite">{entry ? showEntry(entry, locale) : '0'}</Text>
		{#if unit}<Text variant="title" ink="soft">{unit}</Text>{/if}
	</Stack>
	<Text as="p" variant="label" ink={problem ? 'error' : 'soft'} align="center">{problem ?? range ?? '\u00a0'}</Text>
	<Keypad onPress={press}
		left={decimals > 0 ? { key: '.', label: decimalSeparator(locale), ariaLabel: 'Decimal point' } : null}
		right={{ key: 'back', icon: 'backspace', ariaLabel: 'Delete' }} />
	<Stack direction="row" gap="s" justify="end">
		<Button label="Cancel" onTap={() => onCancel?.()} />
		<Button label="Save" tone="primary" disabled={number === null} onTap={save} />
	</Stack>
</Stack>
