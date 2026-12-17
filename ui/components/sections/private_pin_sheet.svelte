
<!--
	Private PIN sheet: a private goal asked for (ticked, opened, its editor): the
	profile's PIN first, in a pop-up of its own (under its cover name). Right: it's done,
	and private goals are free for a while (controllers/privacy_controller).

	Props:
		privacy  the PrivacyController (asking, text, busy, pinLength; enter, cancel)
-->

<script>
	import Sheet from '../composites/sheet.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';
	import PinPad from '../widgets/pin_pad.svelte';

	let { privacy } = $props();

	let pad = $state();
	// The name stays while the pop-up closes (it fades out with it).
	let title = $state('');
	$effect.pre(() => {
		if (privacy.asking) title = privacy.asking.title;
	});

	async function enter(pin) {
		const result = await privacy.enter(pin);
		if (result === 'nice-try') pad?.reject('wobble');
		else if (result !== 'ok') pad?.reject('shake');
	}
</script>

<Sheet open={Boolean(privacy.asking)} {title} width="s" onClose={() => privacy.cancel()}>
	{#if privacy.asking}
		<Stack gap="m" align="center">
			<Text as="p" variant="note" ink={privacy.text && privacy.text !== 'Checking…' ? 'error' : 'soft'} align="center" role="alert">
				{privacy.text || 'Your PIN to open it'}
			</Text>
			<PinPad bind:this={pad} length={privacy.pinLength} busy={privacy.busy} onSubmit={enter}
				actions={[{ label: 'Cancel', onTap: () => privacy.cancel() }]} />
		</Stack>
	{/if}
</Sheet>
