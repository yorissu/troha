
<!--
	Sheet: a pop-up card over the dimmed content: a title, and what's in it (as the old
	Troha's: no close button; what's in it has its own Cancel or Done). It closes with
	those, Escape, or a tap beside it (unless `modal`: then only by what's in it). Tab stays inside it while it's open, and
	focus goes back where it was once it closes.

	Props:
		open      shown while true
		title
		width     's' (default), 'm', 'l', 'xl' or 'fill' (never wider than the window)
		modal     only what's in it can close it (e.g. "Delete?" while deleting)
		place     'center' (default) or 'top' (sheets with text fields: closer to them, away from the keyboard)
		onClose   asked to close
		onDismiss must close for good, even modal or part way through (locking, going home);
		          else onClose
-->

<script>
	import { fromAction } from 'svelte/attachments';
	import { trapFocus } from '../../lib/focus.js';
	import Layer from '../primitives/layer.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { open = false, title, width = 's', modal = false, place = 'center', onClose, onDismiss, children } = $props();

	const close = () => !modal && onClose?.();
	const dismiss = () => (onDismiss ?? onClose)?.();
</script>

{#if open}
	<Layer dim {place} label={title} onBackdrop={close} onEscape={close} onDismiss={dismiss}>
		<Rectangle as="section" class="sheet" tone="surface" shape="card" {width} entrance="swing"
			{@attach fromAction(trapFocus)}>
			<Stack gap="m" rise>
				<Text as="h2" variant="title" lines={2}>{title}</Text>
				{@render children?.()}
			</Stack>
		</Rectangle>
	</Layer>
{/if}
