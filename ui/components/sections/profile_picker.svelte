
<!--
	Profile picker: who's this? A tile for each profile set up on this Troha (its picture
	over its name, up to two lines: picking one asks for its PIN), in at most two rows of
	at most four (three a row in an upright window; tiles shrink in a narrow one, so all of
	them always show), and adding one.

	Props:
		profiles   [{ id, name, picture }] (picture: its icon)
		busy       a profile on its way (the page is about to start afresh)
		onChoose   gets the id picked
		onAdd      "Add a profile" (null: Troha takes no more; it says so)
-->

<script>
	import Button from '../controls/button.svelte';
	import Grid from '../primitives/grid.svelte';
	import Icon from '../primitives/icon.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	const PER_ROW = 4; // at most: up to 8 profiles make two rows, which fit any window

	let { profiles, busy = false, onChoose, onAdd } = $props();

	// As many in a row as there are, up to PER_ROW; two rows share them evenly (5: 3 and 2).
	const columns = $derived(profiles.length <= PER_ROW ? Math.max(1, profiles.length) : Math.ceil(profiles.length / 2));
</script>

<Stack gap="l" align="stretch" rise>
	<Text as="h1" variant="title" align="center">Who's this?</Text>
	<Grid class="profile-grid" {columns} gap="m" role="group" aria-label="Profiles">
		{#each profiles as profile, index (profile.id)}
			<Rectangle as="button" type="button" class="profile-tile" tone="plain" shape="large" pad="medium" interactive order={index}
				disabled={busy} aria-label={profile.name} onclick={() => onChoose?.(profile.id)}>
				<Stack align="center" gap="s">
					<Icon name={profile.picture} size="xl" />
					<Text class="profile-name" variant="body" weight="medium" align="center" lines={2}>{profile.name}</Text>
				</Stack>
			</Rectangle>
		{/each}
	</Grid>
	<Stack direction="row" justify="center">
		{#if onAdd}
			<Button icon="add" label="Add a profile" disabled={busy} onTap={() => onAdd()} />
		{:else}
			<Text as="p" variant="note" ink="soft" align="center">That's as many profiles as Troha takes.</Text>
		{/if}
	</Stack>
</Stack>
