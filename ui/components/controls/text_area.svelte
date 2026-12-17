
<!--
	Text area: a Rectangle to type several lines in (a goal's instructions). Troha's
	own keyboard comes up for it, with a Return key; a physical keyboard types too. Its
	height is fixed, and it never shows a scrollbar (only pages' bodies have one): the
	lines past its height move up out of sight as you type, as on a phone.

	Props:
		value        what's typed (bindable)
		placeholder
		maxLength    the most characters it takes (null: no limit)
		ariaLabel
-->

<script>
	import Rectangle from '../primitives/rectangle.svelte';

	let { value = $bindable(''), placeholder = '', maxLength = null, ariaLabel = null, ...rest } = $props();
</script>

<Rectangle as="textarea" class="text-area" tone="plain" shape="medium" {value} {placeholder}
	maxlength={maxLength ?? undefined} aria-label={ariaLabel} inputmode="none" spellcheck="false" autocomplete="off"
	autocapitalize="sentences" oninput={(event) => (value = event.currentTarget.value)} {...rest} />
