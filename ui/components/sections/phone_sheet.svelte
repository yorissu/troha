
<!--
	Phone sheet: the sidebar's Phone button. A QR code to scan with a phone on the same
	Wi-Fi: it opens today on the phone (tick goals, enter values, take a recipe along),
	for a quarter of an hour, while Troha stays unlocked. It closes itself once the phone
	has opened it.

	Props:
		link      { url } (url: null when phone forms can't be used now), or null: closed
		problem   why phones can't reach Troha (e.g. the port is taken), or null
		onClose
-->

<script>
	import Button from '../controls/button.svelte';
	import QrCode from '../controls/qr_code.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { link, problem = null, onClose } = $props();
</script>

<Sheet open={Boolean(link)} title="On your phone" width="l" onClose={onClose}>
	{#if link}
		{#if link.url}
			<Stack class="phone-sheet" direction="row" gap="xl" align="center" collapse>
				<QrCode text={link.url} label="QR code to open today on your phone" />
				<Stack gap="m">
					<Text as="p" variant="body">Scan it with your phone's camera.</Text>
					<Text as="p" variant="note" ink="soft">Your phone must be on this Wi-Fi. It works for 15 minutes, while Troha is unlocked.</Text>
				</Stack>
			</Stack>
		{:else}
			<Text as="p" variant="body" align="center">{problem ?? "Phones can't reach Troha right now."}</Text>
		{/if}
		<Stack direction="row" justify="end">
			<Button label="Close" onTap={() => onClose?.()} />
		</Stack>
	{/if}
</Sheet>
