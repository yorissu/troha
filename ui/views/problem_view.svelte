
<!--
	The data file can't be read. It's left exactly as it is (nothing is overwritten),
	so it can be looked at or restored from a backup.

	Props:
		problem  { reason, detail }
-->

<script>
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';

	let { problem } = $props();
</script>

<Stack fill pad="page" align="center" justify="center">
	<Rectangle as="section" tone="surface" shape="card" pad="large" width="m" entrance="swing">
		<Stack gap="m" rise>
			<Text as="h2" variant="title">Troha can't open its data file</Text>
			<Text as="p" variant="note" ink="soft">
				It hasn't been changed. Daily copies are kept in the "backups" folder next to it: put the newest one
				back as troha.vault to go back to that day.
			</Text>
			<Text as="p" variant="label" ink="error">{problem?.detail ?? problem?.reason}</Text>
		</Stack>
	</Rectangle>
</Stack>
