
<!--
	Section card: an outlined section with a title, as the old Troha's Settings had
	(the page's own colour inside, its outline in the edge colour). Sections on a page
	rise in one after another (`order`).

	Props:
		title
		order     its place on the page (for the rise-in)
		children  what's in it
-->

<script>
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { title, order = 0, children } = $props();
</script>

<Rectangle as="section" tone="page" shape="section" pad="section" outlined entrance="rise" {order}>
	<Stack gap="m">
		<Text as="h2" variant="title">{title}</Text>
		{@render children?.()}
	</Stack>
</Rectangle>
