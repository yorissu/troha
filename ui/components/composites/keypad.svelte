
<!--
	Keypad: digits 1–9 in a 3×3 grid, then a bottom row of [left, 0, right]. The keys
	type the moment they're touched (see controls/key.svelte); a physical keyboard's
	digits work too, while this keypad is on screen and nothing else has the focus.

	Props:
		left, right  the bottom row's other keys: { key, label?, icon?, tone?, ariaLabel? }, or null for none
		round        every key a circle (the PIN pad)
		disabled     keys rest (e.g. while a PIN is checked); `keep` keys still work
		keep         keys that work even when disabled, e.g. ['escape']
		onPress      gets the key: '0'–'9', or left's/right's key; a physical keyboard's too
		             (digits, Backspace -> 'back', '.' and ',' -> '.', Enter -> 'enter', Escape ->
		             'escape'), unless another pop-up is over it
-->

<script>
	import { onMount } from 'svelte';
	import { hearsKeys } from '../../lib/layers.js';
	import Key from '../controls/key.svelte';
	import Grid from '../primitives/grid.svelte';

	const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

	let { left = null, right = null, round = false, disabled = false, keep = [], onPress } = $props();

	const size = $derived(round ? 'round' : 'pad');

	let grid = $state();

	const off = (key) => disabled && !keep.includes(key);

	onMount(() => {
		const onKey = (event) => {
			if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
			if (!hearsKeys(grid)) return; // another pop-up is over this one
			if (event.target instanceof HTMLInputElement) return; // typing in a field
			const key = /^[0-9]$/.test(event.key) ? event.key
				: event.key === 'Backspace' ? 'back'
				: event.key === '.' || event.key === ',' ? '.'
				: event.key === 'Enter' ? 'enter'
				: event.key === 'Escape' ? 'escape'
				: null;
			if (key === null || off(key)) return;
			event.preventDefault();
			onPress?.(key);
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	});
</script>

<Grid class={round ? 'keypad-round' : ''} columns={3} gap="s" bind:element={grid}>
	{#each DIGITS as digit (digit)}
		<Key key={digit} label={digit} {size} tone="plain" disabled={off(digit)} {onPress} />
	{/each}
	{#if left}
		<Key key={left.key} label={left.label} {size} icon={left.icon} tone={left.tone ?? 'plain'} ariaLabel={left.ariaLabel}
			disabled={off(left.key)} {onPress} />
	{:else}<span></span>{/if}
	<Key key="0" label="0" {size} tone="plain" disabled={off('0')} {onPress} />
	{#if right}
		<Key key={right.key} label={right.label} {size} icon={right.icon} tone={right.tone ?? 'plain'} ariaLabel={right.ariaLabel}
			disabled={off(right.key)} {onPress} />
	{:else}<span></span>{/if}
</Grid>
