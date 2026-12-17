
<!--
	Phone sent: a form for one answer went through to Troha: a big tick, and what Troha
	said.

	Props:
		text   what Troha said (e.g. "Saved: Weigh yourself is done.")
-->

<script>
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { text } = $props();
</script>

<Stack class="phone-sent" gap="m" align="center">
	<Rectangle class="phone-check phone-check-big" tone="mint" shape="round"><Icon name="check" size="l" /></Rectangle>
	<Text as="p" variant="heading" align="center">{text}</Text>
	<Text as="p" variant="note" ink="soft" align="center">You can close this page.</Text>
</Stack>
