
<!--
	Toasts (as the old Troha's): at the bottom centre, in a column, so a new one never
	lands on top of one still leaving. Each is outlined on the page's colour, and its
	outline counts down to when it goes (lib/timeout_ring.js), so it's clear how long it
	(and its action) will stay. Taps go through it, except on its action. It pops in,
	and hops away when it goes.

	Props:
		items     [{ id, message, tone ('panel' or 'danger'), action: { label } or null,
		          durationMs (null: stays), leaving }]
		onAction  its action was tapped (gets the toast's id)
-->

<script>
	import { fromAction } from 'svelte/attachments';
	import { timeoutRun } from '../../lib/timeout_ring.js';
	import Button from '../controls/button.svelte';

	let { items = [], onAction } = $props();
</script>

<div class="toasts">
	{#each items as item (item.id)}
		<div class="toast" role="status" aria-live="polite" data-tone={item.tone} data-action={item.action ? true : undefined}
			data-leaving={item.leaving || undefined} {@attach fromAction(timeoutRun, () => (item.leaving ? null : item.durationMs))}>
			<span class="toast-message">{item.message}</span>
			{#if item.action}
				<Button class="toast-action" label={item.action.label} tone="primary" size="small" onTap={() => onAction?.(item.id)} />
			{/if}
		</div>
	{/each}
</div>
