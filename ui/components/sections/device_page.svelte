
<!--
	Device: how the device Troha runs on is doing, as cards of different sizes on the
	page grid. On top, two wide ones, CPU and Memory: a ring split three ways (Troha,
	everything else, free) beside its legend, and under them the last few minutes as a
	little chart across the card (Troha's own line under the total). Under them, smaller ones: Disk (split
	the same way), Temperature (a gauge) and the System's facts.

	Props:
		device  the DeviceController (cards, facts)
-->

<script>
	import { onMount } from 'svelte';
	import Gauge from '../controls/gauge.svelte';
	import Sparkline from '../controls/sparkline.svelte';
	import SplitRing from '../controls/split_ring.svelte';
	import Cell from '../primitives/cell.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	const WIDE = ['cpu', 'memory'];

	let { device } = $props();

	onMount(() => device.watch()); // read only while it's on screen

	const wide = $derived(device.cards.filter((card) => WIDE.includes(card.id)));
	const small = $derived(device.cards.filter((card) => !WIDE.includes(card.id)));
	// The small row is shared three ways (with the System card); with one fewer, two ways.
	const smallSpan = $derived(small.length + 1 >= 3 ? 4 : 6);
</script>

{#snippet legend(card)}
	<Stack class="device-legend" gap="xs">
		{#each card.legend as row (row.part)}
			<Stack direction="row" gap="s" align="center">
				<span class="legend-swatch" data-part={row.part} data-warn={(card.warn && row.part === 'other') || undefined}></span>
				<Stack grow><Text variant="label" ink="soft" lines={1}>{row.label}</Text></Stack>
				<Text variant="label" numeric>{row.value}</Text>
			</Stack>
		{/each}
	</Stack>
{/snippet}

{#if device.cards.length}
	{#each wide as card, index (card.id)}
		<Cell span={6} rows={4}>
			<Rectangle as="section" class="device-card" tone="surface" shape="card" pad="large" order={index} entrance="rise"
				aria-label={card.title}>
				<Stack gap="m" fill>
					<Stack direction="row" gap="m" align="center">
						<SplitRing troha={card.split.troha} other={card.split.other} value={card.value} label={card.title} warn={card.warn} />
						<Stack gap="s" grow>
							<Text as="h2" variant="heading">{card.title}</Text>
							{@render legend(card)}
						</Stack>
					</Stack>
					{#if card.history.length > 1}<Sparkline values={card.history} under={card.under} filled warn={card.warn} />{/if}
				</Stack>
			</Rectangle>
		</Cell>
	{/each}
	{#each small as card, index (card.id)}
		<Cell span={smallSpan} rows={5}>
			<Rectangle as="section" class="device-card" tone="surface" shape="card" pad="large" order={wide.length + index} entrance="rise"
				aria-label={card.title}>
				<Stack gap="s" align="center" fill>
					<Text as="h2" variant="heading">{card.title}</Text>
					{#if card.split}
						<SplitRing size="m" troha={card.split.troha} other={card.split.other} value={card.value} label={card.title} warn={card.warn} />
						{@render legend(card)}
					{:else}
						<Gauge fraction={card.fraction} value={card.value} label={card.title} warn={card.warn} />
						<Text variant="label" ink={card.warn ? 'error' : 'soft'} align="center">{card.detail}</Text>
						{#if card.history.length > 1}<Sparkline values={card.history} warn={card.warn} />{/if}
					{/if}
				</Stack>
			</Rectangle>
		</Cell>
	{/each}
	<Cell span={smallSpan} rows={5}>
		<Rectangle as="section" class="device-card" tone="surface" shape="card" pad="large" order={device.cards.length} entrance="rise">
			<Stack gap="m">
				<Text as="h2" variant="heading">System</Text>
				{#each device.facts as fact (fact.label)}
					<Stack gap="none">
						<Text variant="label" ink="soft">{fact.label}</Text>
						<Text variant="note" lines={2} selectable>{fact.value}</Text>
					</Stack>
				{/each}
			</Stack>
		</Rectangle>
	</Cell>
{:else}
	<Cell><Text as="p" variant="body" ink="soft">The device isn't saying how it is.</Text></Cell>
{/if}
