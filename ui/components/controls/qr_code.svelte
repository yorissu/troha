
<!--
	QR code: a web address (a goal's link) as a QR code to scan with a phone,
	dark blue on white whatever the theme (phones read that best), drawn in smooth
	strokes (lib/qr.js), with the quiet margin round it that scanners need.

	Props:
		text   what it encodes (the address)
		label  spoken name (e.g. "QR code for Pay the bills")
-->

<script>
	import { qrPath } from '../../lib/qr.js';
	import Text from '../primitives/text.svelte';

	const QUIET = 4; // modules of margin all round (the standard's minimum)

	let { text, label = 'QR code' } = $props();

	const code = $derived(qrPath(text));
	const extent = $derived((code?.size ?? 0) + QUIET * 2);
</script>

{#if code}
	<svg class="qr-code" viewBox="{-QUIET} {-QUIET} {extent} {extent}" role="img" aria-label={label} shape-rendering="geometricPrecision">
		<rect class="qr-paper" x={-QUIET} y={-QUIET} width={extent} height={extent} />
		<path class="qr-ink" d={code.d} />
	</svg>
{:else}
	<Text as="p" variant="body" ink="error" align="center">This address is too long for a QR code</Text>
{/if}
