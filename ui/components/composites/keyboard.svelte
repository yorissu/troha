
<!--
	On-screen keyboard (US QWERTY, with 123 and symbols layers): slides up over
	everything, across the whole width, while a text field is typed into. Its state and
	typing are in controllers/keyboard_controller.svelte.js; this only draws it.

	With the Phone key (the hub running), the keys make way for a QR code: the field is
	typed on the phone instead (its Keyboard key brings the keys back).

	Props:
		keyboard  the KeyboardController ({ open, rows, shift, capsLock, phone, press(key), release() })
-->

<script>
	import Key from '../controls/key.svelte';
	import QrCode from '../controls/qr_code.svelte';
	import Text from '../primitives/text.svelte';
	import Stack from '../primitives/stack.svelte';

	let { keyboard } = $props();

	const LABELS = { '{numbers}': '123', '{letters}': 'abc', '{symbols}': '#+=', '{space}': 'space', '{return}': 'return', '{done}': 'Done' };
	const WIDTHS = { '{space}': 'space', '{done}': 'done' };
	const ICONS = { '{back}': 'backspace', '{phone}': 'phone' };
	const SPOKEN = { '{phone}': 'Type it on your phone', '{return}': 'new line' };

	const special = (key) => /^\{\w+\}$/.test(key); // '{shift}', '{back}'… (a lone '{' is a symbol to type)
	const icon = (key) => (key === '{shift}' ? (keyboard.capsLock ? 'caps_lock' : 'shift') : ICONS[key] ?? null);
	const label = (key) => (special(key) ? LABELS[key] ?? null : keyboard.shift ? key.toLocaleUpperCase() : key);
</script>

{#if keyboard.open && keyboard.phone}
	<Stack class="keyboard keyboard-phone" direction="row" gap="l" align="center" justify="center" role="group" aria-label="Type it on your phone"
		onpointerdown={(event) => event.preventDefault()}>
		<QrCode text={keyboard.phone.url} label="QR code to type it on your phone" />
		<Stack gap="m">
			<Text as="p" variant="title">Type it on your phone</Text>
			<Text as="p" variant="body" ink="soft">Scan the code with your phone's camera. What you send there takes this field's place.</Text>
			<Stack direction="row" gap="s">
				<Key key={'{phone}'} size="board" label="Keyboard" icon="keyboard" width="wide" tone="plain" ariaLabel="Back to the keyboard"
					onPress={(pressed) => keyboard.press(pressed)} onRelease={() => keyboard.release()} />
				<Key key={'{done}'} size="board" label="Done" width="done" tone="primary" ariaLabel="done"
					onPress={(pressed) => keyboard.press(pressed)} onRelease={() => keyboard.release()} />
			</Stack>
		</Stack>
	</Stack>
{:else if keyboard.open}
	<!-- Pressing anywhere on it keeps the focus (and the caret) in the field. -->
	<Stack class="keyboard" gap="s" role="group" aria-label="On-screen keyboard"
		onpointerdown={(event) => event.preventDefault()}>
		{#each keyboard.rows as row, r (`${keyboard.layout}${r}`)}
			<Stack direction="row" justify="center" gap="s">
				{#each row as key (key)}
					<Key {key} size="board" label={label(key)} icon={icon(key)}
						width={WIDTHS[key] ?? (special(key) ? 'wide' : null)}
						tone={key === '{done}' ? 'primary' : special(key) ? 'plain' : 'surface'}
						selected={key === '{shift}' && keyboard.shift} ariaLabel={special(key) ? SPOKEN[key] ?? key.slice(1, -1) : null}
						onPress={(pressed) => keyboard.press(pressed)} onRelease={() => keyboard.release()} />
				{/each}
			</Stack>
		{/each}
	</Stack>
{/if}
