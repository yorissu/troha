
<!--
	Confetti (as the old Troha's): pieces in the goals' colours shoot up from the
	bottom of the screen and fall back down, over everything but never in the way of
	a tap. Each burst's pieces get random numbers (where, how high, drift, spin, how
	long); style/theme.css (.confetti, @keyframes confetti-fly) draws their flight.

	Props:
		burst  { id, colors } (a new id sets one off), or null
-->

<script>
	import { untrack } from 'svelte';

	const COUNT = 80;
	const LONGEST_S = 3.6; // a piece's flight and delay, at most: gone by then whatever happens

	let { burst = null } = $props();

	let pieces = $state([]);
	let next = 0;
	// The burst there already when it's drawn (e.g. the board coming back) isn't set off again.
	let lastBurst = untrack(() => burst?.id ?? null);

	$effect(() => {
		if (!burst || burst.id === lastBurst) return;
		lastBurst = burst.id;
		// Reduced motion: no confetti at all (and none left behind, never landing).
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const colors = burst.colors?.length ? burst.colors : ['sky'];
		const fresh = [...Array(COUNT).keys()].map((i) => ({
			key: next++,
			color: colors[i % colors.length],
			round: i % 3 === 0,
			x: (0.25 + Math.random() * 0.72).toFixed(3),        // across the screen (a share of its width)
			rise: (0.5 + Math.random() * 0.45).toFixed(3),      // how high (a share of its height)
			drift: ((Math.random() - 0.5) * 0.3).toFixed(3),    // sideways, by the fall (a share of its width)
			spin: ((Math.random() - 0.5) * 3).toFixed(3),       // turns
			time: (2 + Math.random() * 1.2).toFixed(3),         // seconds
			delay: (Math.random() * 0.3).toFixed(3),            // seconds
		}));
		untrack(() => (pieces = [...pieces, ...fresh]));
		// If a piece's animation never ends (hidden, paused), it goes anyway.
		const keys = new Set(fresh.map((piece) => piece.key));
		setTimeout(() => (pieces = pieces.filter((piece) => !keys.has(piece.key))), (LONGEST_S + 1) * 1000);
	});

	const land = (key) => (pieces = pieces.filter((piece) => piece.key !== key));
</script>

<div class="confetti" aria-hidden="true">
	{#each pieces as piece (piece.key)}
		<span class="confetti-piece" data-tone={piece.color} data-round={piece.round || undefined}
			style:--x={piece.x} style:--rise={piece.rise} style:--drift={piece.drift} style:--spin={piece.spin}
			style:--time={piece.time} style:--delay={piece.delay} onanimationend={() => land(piece.key)}></span>
	{/each}
</div>
