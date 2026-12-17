
<!--
	Phone frame: the phone page around its form. A bar that stays on top as the page
	scrolls (Back to the menu, when there's one to go back to, and the form's title), what
	Troha said last (saved…), then the form. Phone-wide; the page scrolls (the board never
	does).

	Props:
		title
		color     the form's colour (a goal's), or null
		saved     what Troha said went through (e.g. "Saved"), or null
		onBack    Back (to the menu), or null: none
		children  the form
-->

<script>
	import Button from '../controls/button.svelte';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { title, color = null, saved = null, onBack = null, children } = $props();
</script>

<Stack class="phone-page" gap="none">
	<Rectangle as="header" class="phone-bar" tone={color ?? 'page'} shape="none">
		{#if onBack}
			<Button icon="chevron_left" square ariaLabel="Back" tone="quiet" onTap={() => onBack()} />
		{/if}
		<Stack gap="none" grow>
			<Text variant="label" ink="soft">Troha</Text>
			<Text as="h1" variant="heading" lines={1} sensitive>{title}</Text>
		</Stack>
	</Rectangle>
	<Stack as="main" class="phone-body" gap="l">
		{#if saved}
			<Rectangle class="phone-note" tone="mint" shape="medium" role="status">
				<Icon name="check" size="s" /><Text variant="body">{saved}</Text>
			</Rectangle>
		{/if}
		{@render children?.()}
	</Stack>
</Stack>
