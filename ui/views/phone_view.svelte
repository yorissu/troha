
<!--
	The phone page: what a phone shows after scanning one of Troha's QR codes (the
	hub's forms; see controllers/phone_page_controller.svelte.js). A bar on top (Back to
	the menu, the form's title), then the form, or what happened to it.

	Props:
		page  the PhonePageController
-->

<script>
	import Text from '../components/primitives/text.svelte';
	import PhoneFrame from '../components/sections/phone_frame.svelte';
	import PhoneGoal from '../components/sections/phone_goal.svelte';
	import PhoneList from '../components/sections/phone_list.svelte';
	import PhoneMenu from '../components/sections/phone_menu.svelte';
	import PhonePin from '../components/sections/phone_pin.svelte';
	import PhoneSent from '../components/sections/phone_sent.svelte';
	import PhoneTextForm from '../components/sections/phone_text_form.svelte';

	let { page } = $props();

	const form = $derived(page.state === 'form' ? page.form : null);
	const title = $derived(form?.title ?? 'Troha');
	const problem = $derived(page.message?.tone === 'error' ? page.message : null);
	const NOTES = {
		loading: 'Opening…',
		none: 'Scan a QR code on Troha to open this here. This page keeps nothing: opened again, it shows nothing.',
		offline: "Can't reach Troha. Is this phone on the same Wi-Fi?",
	};

	/** A goal's value, sent: null if Troha saved it, else what's wrong. */
	async function sendValue(text) {
		const reply = await page.send({ do: 'value', goal: form.goal, value: text });
		if (!reply) return "Can't reach Troha.";
		return reply.ok ? null : reply.message ?? "Troha couldn't save that.";
	}
</script>

<PhoneFrame {title} color={form?.type === 'goal' ? form.color : null}
	saved={page.message?.tone === 'ok' && page.state === 'form' ? page.message.text : null}
	onBack={page.back ? () => page.goBack() : null}>
	{#if form?.type === 'menu'}
		<PhoneMenu {form} busy={page.busy} onTick={(goal, done) => page.send({ do: 'tick', goal, done })}
			onOpen={(goal) => page.send({ do: 'goal', goal })} onShopping={() => page.send({ do: 'shopping', days: 3 })} />
	{:else if form?.type === 'goal'}
		<PhoneGoal {form} busy={page.busy} onTick={(done) => page.send({ do: 'tick', goal: form.goal, done, from: 'goal' })}
			onValue={sendValue} onOtherMeal={() => page.send({ do: 'other-meal', goal: form.goal })}
			onSkip={(skipped) => page.send({ do: 'skip', goal: form.goal, skipped })} />
	{:else if form?.type === 'pin'}
		<PhonePin {form} {problem} busy={page.busy} onSend={(pin) => page.send({ do: 'pin', pin, then: form.then })} />
	{:else if form?.type === 'text'}
		<PhoneTextForm {form} {problem} busy={page.busy} onSend={(value) => page.send({ value })} />
	{:else if form?.type === 'list'}
		<PhoneList {form} busy={page.busy} onDays={(days) => page.send({ do: 'shopping', days })} />
	{:else if page.state === 'sent'}
		<PhoneSent text={page.message?.text ?? 'Sent to Troha.'} />
	{:else if page.state === 'gone'}
		<Text as="p" variant="body" align="center">{page.message?.text ?? 'This code has run out. Scan a new one on Troha.'}</Text>
	{:else}
		<Text as="p" variant="body" ink="soft" align="center">{NOTES[page.state] ?? ''}</Text>
	{/if}
	{#if problem && form && form.type !== 'text' && form.type !== 'pin' && !problem.field}<Text as="p" variant="body" ink="error" aria-live="polite">{problem.text}</Text>{/if}
</PhoneFrame>
