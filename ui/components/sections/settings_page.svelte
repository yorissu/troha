
<!--
	Settings, as the old Troha had them: outlined sections, one under another. The
	night and sleep times (side by side), the PIN and recovery key, Phone (Troha's
	QR codes opening forms on a phone on this network), and Your profile (its name and
	picture on the profile picker). (Theme,
	Brightness and Screen are the round buttons in the sidebar.) With their pop-ups
	(changing the PIN, a new recovery key, a time).

	Props:
		settings  the SettingsController
		people    the PeopleController
-->

<script>
	import Button from '../controls/button.svelte';
	import TextInput from '../controls/text_input.svelte';
	import Field from '../composites/field.svelte';
	import PictureChoice from '../composites/picture_choice.svelte';
	import { PICTURES } from '../../lib/pictures.js';
	import ChoiceRow from '../composites/choice_row.svelte';
	import SectionCard from '../composites/section_card.svelte';
	import Sheet from '../composites/sheet.svelte';
	import Cell from '../primitives/cell.svelte';
	import Rectangle from '../primitives/rectangle.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';
	import PinPad from '../widgets/pin_pad.svelte';
	import TimeRangePicker from '../widgets/time_range_picker.svelte';

	let { settings, people } = $props();
	// svelte-ignore state_referenced_locally (the name it starts from; typing takes over, Keep saves it)
	let name = $state(people.ownName ?? '');
	const named = $derived(name.trim().replace(/\s+/g, ' ') === (people.ownName ?? ''));
	const keepName = async () => !named && (await people.update({ name })) && (name = people.ownName ?? '');
	let pad = $state();
	let picking = $state(null); // 'nightTime' or 'sleepTime' while its picker is open

	const RANGE_TITLES = { nightTime: 'Night', sleepTime: 'Sleep' };
	const PHONE = [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }];
	const PIN_TITLES = { current: 'Your current PIN', new: 'A new PIN', repeat: 'The new PIN again' };
	const titleOf = (pin) => (pin?.for === 'recovery' ? 'Confirm your PIN' : PIN_TITLES[pin?.step] ?? '');

	async function pin(entry) {
		const result = await settings.enterPin(entry);
		if (result === 'ok') pad?.clear();
		else pad?.reject('shake');
	}
</script>

<Cell>
	<SectionCard title="Night and sleep" order={0}>
		<Stack direction="row" gap="xl" collapse>
			{#each ['nightTime', 'sleepTime'] as range (range)}
				<Stack gap="s" grow>
					<Text as="h3" variant="heading" ink="soft">{RANGE_TITLES[range]}</Text>
					<Stack direction="row" align="center" gap="s">
						<Button icon="clock" tone="primary" label="{settings.times[range].from} – {settings.times[range].until}"
							ariaLabel="{RANGE_TITLES[range]}: {settings.times[range].from} to {settings.times[range].until}"
							onTap={() => (picking = range)} />
					</Stack>
				</Stack>
			{/each}
		</Stack>
	</SectionCard>
</Cell>
<Cell>
	<SectionCard title="PIN and recovery key" order={1}>
		<Stack direction="row" gap="s" wrap>
			<Button label="Change the PIN" onTap={() => settings.startPinChange()} />
			<Button label="New recovery key" disabled={settings.busy} onTap={() => settings.makeRecoveryKey()} />
		</Stack>
	</SectionCard>
</Cell>
<Cell>
	<SectionCard title="Phone" order={2}>
		<Stack direction="row" gap="xl" align="center" wrap>
			<ChoiceRow options={PHONE} value={settings.phone} label="Phone forms" onChange={(value) => settings.setPhone(value)} />
			<Stack gap="none" grow>
				<Text as="p" variant="body">Troha's QR codes open forms on a phone on this Wi-Fi: tick goals, enter values, type text, take a recipe along.</Text>
				{#if settings.phoneStatus?.address}
					<Text as="p" variant="note" ink="soft" selectable>Phones reach it at {settings.phoneStatus.address}</Text>
				{:else if settings.phoneStatus?.problem}
					<Text as="p" variant="note" ink="error">{settings.phoneStatus.problem}</Text>
				{/if}
			</Stack>
		</Stack>
	</SectionCard>
</Cell>

<Cell>
	<SectionCard title="Your profile" order={3}>
		<Stack direction="row" gap="xl" align="start" wrap>
			<Field label="Your name" for="person-name" note="It's on the profile picker, so anyone can see it." error={people.nameProblem}>
				<Stack direction="row" gap="s" align="center">
					<TextInput id="person-name" bind:value={name} maxLength={24} placeholder={people.currentName} onEnter={keepName}
						invalid={Boolean(people.nameProblem)} onInput={() => people.clearNameProblem()} />
					<Button label="Keep" disabled={named} onTap={keepName} />
				</Stack>
			</Field>
			<Stack grow>
				<Field label="Your picture">
					<PictureChoice pictures={PICTURES} value={people.ownPicture} onChange={(icon) => people.update({ icon })} />
				</Field>
			</Stack>
		</Stack>
	</SectionCard>
</Cell>

<Sheet open={settings.pin !== null} title={titleOf(settings.pin)} onClose={() => settings.cancelPinChange()}>
	{#if settings.pin}
		<Text as="p" variant="note" ink="error" align="center" role="alert">{settings.pin.note ?? '\u00a0'}</Text>
		{#key settings.pin.step}
			<!-- The same pad on every step (only the title, and whether ✓ or the last digit hands it over, change). -->
			<PinPad bind:this={pad} busy={settings.busy} length={settings.pinLength} onSubmit={pin} onShort={() => settings.pinTooShort()}
				actions={[
					...(settings.pin.step === 'repeat' ? [{ label: 'Back', onTap: () => settings.backPin() }] : []),
					{ label: 'Cancel', onTap: () => settings.cancelPinChange() },
				]} />
		{/key}
	{/if}
</Sheet>

<Sheet open={settings.recoveryKey !== null} title="Your new recovery key" width="l" modal onDismiss={() => settings.closeRecoveryKey()}>
	<Rectangle tone="plain" shape="medium" pad="medium">
		<Text as="p" variant="code" align="center" selectable sensitive>{settings.recoveryKey}</Text>
	</Rectangle>
	<Button tone="primary" size="large" label="I've written it down" onTap={() => settings.closeRecoveryKey()} />
</Sheet>

<TimeRangePicker open={picking !== null} title={RANGE_TITLES[picking] ?? ''} value={picking ? settings.times[picking] : null}
	limit={picking === 'sleepTime' ? settings.times.nightTime : null}
	onPick={(range) => { settings.setRange(picking, range); picking = null; }} onClose={() => (picking = null)} />
