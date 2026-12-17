
<!--
	PIN: the profile picked on the picker, asking for its PIN. Back goes to the picker;
	"Forgot PIN?" to the recovery key.

	Props:
		name       the profile's name
		picture    its picture (an icon)
		unlocking  the UnlockController (text, busy, pinLength; unlock)
		onBack
		onForgot
-->

<script>
	import Icon from '../components/primitives/icon.svelte';
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';
	import PinPad from '../components/widgets/pin_pad.svelte';

	let { name, picture = 'account', unlocking, onBack, onForgot } = $props();
	let pad = $state();

	async function unlock(pin) {
		const result = await unlocking.unlock(pin);
		if (result === 'nice-try') pad?.reject('wobble');
		else if (result !== 'ok') pad?.reject('shake');
	}
</script>

<Stack fill pad="page" align="center" justify="center">
	<Rectangle as="section" tone="surface" shape="card" pad="large" width="s" entrance="swing">
		<Stack gap="m" align="stretch" rise>
			<Stack direction="row" gap="s" align="center" justify="center">
				<Icon name={picture} size="l" />
				<Text as="h1" variant="title" lines={1}>Hi, {name}</Text>
			</Stack>
			<Text as="p" variant="note" ink="error" align="center" role="alert">{unlocking.text || ' '}</Text>
			<PinPad bind:this={pad} length={unlocking.pinLength} busy={unlocking.busy} onSubmit={unlock} onEscape={onBack}
				actions={[{ label: 'Back', onTap: onBack }, { label: 'Forgot PIN?', onTap: onForgot }]} />
		</Stack>
	</Rectangle>
</Stack>
