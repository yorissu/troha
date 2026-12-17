
<!--
	Text: words in one of the type styles. Sensitive text (titles, values) is censored
	while Troha is locked: a blank bar is drawn instead, and the words never reach the page.

	Props:
		as         the element: 'span' (default), 'p', 'h1', 'h2', 'label'…
		variant    'day', 'clock', 'huge', 'display', 'title', 'heading', 'body' (default), 'note', 'label', 'code'
		ink        null (the surrounding tone's ink), 'soft', 'faint' or 'error'
		weight     null (the variant's own) or 'medium'
		align      null, 'center' or 'end'
		lines      null (wraps), 1 (one line, cut with …) or 2 (at most two lines)
		numeric    digits all the same width (values that change, side by side)
		sensitive  censored while locked (see lib/censor.js)
		selectable the words can be selected and copied (off by default: e.g. on for a recovery key)
		class      the classes of the component built on it (never from a view)
-->

<script>
	import { useCensor } from '../../lib/censor.js';

	let {
		as = 'span', variant = 'body', ink = null, weight = null, align = null, lines = null, numeric = false, sensitive = false, selectable = false,
		class: className = '', children, ...rest
	} = $props();

	const isCensored = useCensor();
	const censored = $derived(sensitive && isCensored());
</script>

<svelte:element this={as} class="text {className}" class:censored data-variant={variant} data-ink={ink}
	data-weight={weight} data-align={align} data-lines={lines} data-numeric={numeric || undefined} data-selectable={(selectable && !censored) || undefined}
	aria-hidden={censored || undefined} {...rest}>
	{#if censored}&nbsp;{:else}{@render children?.()}{/if}
</svelte:element>
