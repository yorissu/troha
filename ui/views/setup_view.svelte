
<!--
	Setting up: welcome, choose a PIN, repeat it, write down the recovery key.

	Props:
		setup   the SetupController
		people  the PeopleController (the profile's name and picture for the picker; Back for someone added)
-->

<script>
	import Button from '../components/controls/button.svelte';
	import TextInput from '../components/controls/text_input.svelte';
	import Field from '../components/composites/field.svelte';
	import PictureChoice from '../components/composites/picture_choice.svelte';
	import { PICTURES } from '../lib/pictures.js';
	import PinPad from '../components/widgets/pin_pad.svelte';
	import Rectangle from '../components/primitives/rectangle.svelte';
	import Stack from '../components/primitives/stack.svelte';
	import Text from '../components/primitives/text.svelte';

	let { setup, people } = $props();
	let name = $state('');
	// svelte-ignore state_referenced_locally (the one it starts with; tapping takes over)
	let picture = $state(people.ownPicture ?? PICTURES[0].id);
	let pad = $state();

	function choose(pin) {
		if (setup.choose(pin) === 'ok') pad.clear();
		else pad.reject();
	}

	/** The name and picture kept (the name not taken): on to the PIN. */
	function begin() {
		people.update({ name, icon: picture }).then((kept) => kept && setup.begin());
	}

	async function repeat(pin) {
		if ((await setup.repeat(pin)) !== 'ok') pad?.reject();
	}
</script>

<Stack fill pad="page" align="center" justify="center">
	<Rectangle as="section" tone="surface" shape="card" pad="large" width={{ welcome: 'l', choose: 's', repeat: 's', recovery: 'l' }[setup.step]} entrance="swing">
		{#key setup.step}
			<Stack gap="m" align="stretch" rise>
				{#if setup.step === 'welcome'}
					<Text as="h1" variant="display" align="center">Welcome to Troha</Text>
					<Field label="Your name" for="person-name" note="It's on the profile picker, so anyone can see it." error={people.nameProblem}>
						<TextInput id="person-name" bind:value={name} maxLength={24} placeholder={people.currentName} invalid={Boolean(people.nameProblem)}
							onInput={() => people.clearNameProblem()} />
					</Field>
					<Field label="Your picture">
						<PictureChoice pictures={PICTURES} value={picture} onChange={(id) => (picture = id)} />
					</Field>
					<!-- Side by side, so it all fits on the screen (it never scrolls). -->
					<Stack direction="row" justify="end" gap="m">
						{#if people.canGoBack}
							<Button size="large" label="Back" disabled={people.switching} onTap={() => people.goBack()} />
						{/if}
						<Button tone="primary" size="large" label="Set up" onTap={begin} />
					</Stack>
				{:else if setup.step === 'recovery'}
					<Text as="h2" variant="title" align="center">Your recovery key</Text>
					<Rectangle tone="plain" shape="medium" pad="medium">
						<Text as="p" variant="code" align="center" selectable>{setup.recoveryKey}</Text>
					</Rectangle>
					<Button tone="primary" size="large" label="I've written it down" onTap={() => setup.finish()} />
				{:else}
					<Text as="h2" variant="title" align="center">{setup.step === 'choose' ? 'Choose a PIN' : 'Repeat your PIN'}</Text>
					<Text as="p" variant="note" ink="error" align="center" role="alert">{setup.note ?? '\u00a0'}</Text>
					{#if setup.step === 'choose'}
						<PinPad bind:this={pad} busy={setup.busy} onSubmit={choose} onShort={() => setup.tooShort()} />
					{:else}
						<PinPad bind:this={pad} busy={setup.busy} length={setup.firstLength} onSubmit={repeat}
							actions={[{ label: 'Back', onTap: () => setup.back() }]} onEscape={() => setup.back()} />
					{/if}
				{/if}
			</Stack>
		{/key}
	</Rectangle>
</Stack>
