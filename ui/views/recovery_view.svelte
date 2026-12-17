
<!--
	Opening the data file with the recovery key, then choosing a new PIN.

	Props:
		recovery  a RecoveryController
		title     what it's for, e.g. 'Forgot your PIN?'
-->

<script>
	import Button from '../components/controls/button.svelte';
	import TextInput from '../components/controls/text_input.svelte';
	import PinPad from '../components/widgets/pin_pad.svelte';
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';

	let { recovery, title } = $props();
	let pad = $state();

	function choose(pin) {
		if (recovery.choose(pin) === 'ok') pad.clear();
		else pad.reject();
	}

	async function repeat(pin) {
		if ((await recovery.repeat(pin)) !== 'ok') pad?.reject();
	}
</script>

<Stack fill pad="page" align="center" justify="center">
	<Rectangle as="section" lifts tone="surface" shape="card" pad="large" width={recovery.step === 'key' ? 'l' : 's'} entrance="swing">
		{#key recovery.step}
			<Stack gap="m" align="stretch" rise>
				<Text as="h2" variant="title" align="center">{recovery.step === 'key' ? title : recovery.step === 'choose' ? 'Choose a new PIN' : 'Repeat your PIN'}</Text>
				<Text as="p" variant="note" ink="error" align="center" role="alert">{recovery.note ?? '\u00a0'}</Text>
				{#if recovery.step === 'key'}
					<TextInput variant="code" bind:value={recovery.key} invalid={recovery.invalidKey}
						placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" ariaLabel="Recovery key"
						onEnter={() => recovery.submitKey()} />
					<Stack direction="row" justify="center" gap="s">
						{#if recovery.canCancel}<Button label="Cancel" onTap={() => recovery.cancel()} />{/if}
						<Button tone="primary" label="Next" onTap={() => recovery.submitKey()} />
					</Stack>
				{:else if recovery.step === 'choose'}
					<PinPad bind:this={pad} busy={recovery.busy} onSubmit={choose} onShort={() => recovery.tooShort()}
						actions={[{ label: 'Back', onTap: () => recovery.back() }]} onEscape={() => recovery.back()} />
				{:else}
					<PinPad bind:this={pad} busy={recovery.busy} length={recovery.firstLength} onSubmit={repeat}
						actions={[{ label: 'Back', onTap: () => recovery.back() }]} onEscape={() => recovery.back()} />
				{/if}
			</Stack>
		{/key}
	</Rectangle>
</Stack>
