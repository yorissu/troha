
<!--
	Profiles: where Troha opens, and where leaving a profile comes back to. The time and
	date over the profile picker.

	Props:
		now        the time (from the clock controller)
		profiles, busy, onChoose, onAdd   as profile_picker.svelte's
-->

<script>
	import { clockText, formatDate } from '../lib/dates.js';
	import ProfilePicker from '../components/sections/profile_picker.svelte';
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';

	let { now, profiles, busy = false, onChoose, onAdd } = $props();
</script>

<Stack fill pad="page" align="center" justify="center" gap="xl">
	<Stack align="center" gap="none">
		<Text variant="clock">{clockText(now)}</Text>
		<Text variant="title" ink="soft">{formatDate(now, undefined, 'full')}</Text>
	</Stack>
	<Rectangle as="section" tone="surface" shape="card" pad="large" width="xl" entrance="swing">
		<ProfilePicker {profiles} {busy} {onChoose} {onAdd} />
	</Rectangle>
</Stack>
