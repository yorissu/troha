
<!--
	Page header: the page's title, and a row of icon buttons: exit (leaves the profile), + (adds what
	the page is about), then one for each page of the board (the one on screen
	has its outline drawn round as a ring). In a narrow window the buttons wrap under the title.

	Props:
		title
		pages      [{ value, icon, label }]
		page       the page on screen
		exitLabel  what exit is called (e.g. "Exit Ana's profile")
		homeLeft   how close going back to Today by itself is (0 to 1): Today's ring fills and the
		           page on screen's drains, in step; null: not going (on Today)
		addLabel   what + adds (e.g. 'Add a goal'); null: nothing here (+ stays, greyed out,
		           so the buttons never move)
		onPage     gets the page tapped
		onExit     exit tapped (saves, locks, back to the profile picker)
		onAdd
		titlePlaying  what plays on the title now (an easter egg: 'wave'), or null
		onTitle       the title tapped
-->

<script>
	import Button from '../controls/button.svelte';
	import ToyWord from '../controls/toy_word.svelte';
	import Stack from '../primitives/stack.svelte';

	let { title, pages, page, exitLabel = 'Exit the profile', homeLeft = null, addLabel = null, titlePlaying = null, onPage, onExit, onAdd, onTitle = null } = $props();

	const HOME = 'today';
	// The page on screen has its button's ring drawn (quickly). While the board is about to
	// go back to Today by itself, the two hand over in step: the page's ring drains exactly
	// as fast as Today's fills (both move on the idle timer's one-second ticks, with the
	// same glide), so at any moment the two add up to one whole ring. A touch puts both
	// back at once (the quick glide).
	const handingOver = $derived(homeLeft !== null && homeLeft > 0);
	const ringOf = (value) => {
		if (value === page) return handingOver ? 1 - homeLeft : 1;
		return value === HOME ? (homeLeft ?? 0) : 0;
	};
	const filling = (value) => handingOver && (value === page || value === HOME);
</script>

<Stack direction="row" align="center" justify="between" gap="m" wrap>
	<ToyWord as="h1" variant="display" lines={1} text={title} playing={titlePlaying} onTap={() => onTitle?.()} />
	<Stack as="nav" direction="row" align="center" gap="s" wrap aria-label="Pages">
		<Button icon="account" square size="large" ariaLabel={exitLabel} onTap={onExit} />
		<Button icon="add" square size="large" ariaLabel={addLabel ?? 'Add'} disabled={!addLabel} onTap={onAdd} />
		{#each pages as item (item.value)}
			<Button class={filling(item.value) ? 'page-button filling' : 'page-button'} icon={item.icon} square size="large"
				ariaLabel={item.label} ring={ringOf(item.value)}
				aria-current={item.value === page ? 'page' : undefined} onTap={() => onPage?.(item.value)} />
		{/each}
	</Stack>
</Stack>
