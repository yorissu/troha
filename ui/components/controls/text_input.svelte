
<!--
	Text input: a Rectangle you can type in. On the board, Troha's own on-screen keyboard
	comes up for it (controllers/keyboard_controller.svelte.js); the system's never does
	(inputmode="none"). A physical keyboard types too. On a phone (the phone pages), the
	phone's own keyboard does (`keyboard`).

	Props:
		value        what's typed (bindable)
		variant      'text' (default) or 'code' (spaced capitals, e.g. a recovery key)
		placeholder
		maxLength    the most characters it takes (null: no limit)
		plain        no capital letter at the start (codes, names of things)
		invalid      outlined in the error colour
		ariaLabel
		id           for a Label's `for`
		onInput      gets the text after each change (e.g. to clear what was wrong)
		onEnter      Enter pressed (Done on the on-screen keyboard only puts it away)
		keyboard     'troha' (default: Troha's own), or the system's: 'text' or 'decimal' (the phone pages)
-->

<script>
	import Rectangle from '../primitives/rectangle.svelte';

	let {
		value = $bindable(''), variant = 'text', placeholder = '', maxLength = null, plain = false, invalid = false,
		ariaLabel = null, id = null, onEnter, onInput = null, keyboard = 'troha', ...rest
	} = $props();
</script>

<Rectangle as="input" class="text-input" tone="plain" shape="medium" {invalid} {id}
	data-variant={variant} data-keyboard={plain || variant === 'code' ? 'plain' : null} {value} {placeholder}
	maxlength={maxLength ?? undefined} aria-label={ariaLabel} aria-invalid={invalid || undefined}
	inputmode={keyboard === 'troha' ? 'none' : keyboard} spellcheck="false" autocomplete="off" autocapitalize={plain ? 'off' : 'sentences'}
	oninput={(event) => { value = event.currentTarget.value; onInput?.(value); }}
	onkeydown={(event) => event.key === 'Enter' && !event.isComposing && onEnter?.()} {...rest} />
