
<!--
	Sidebar, as the old Troha had it: today's date, today's progress, the clock, and
	under it the Theme, Brightness and Screen buttons (round cycle buttons, spread
	across the panel), and the Phone button (there, not beside the date: the weekday
	keeps the panel's whole width, so a long one never breaks in two). The page's buttons are in its header, the device's state on its
	own page. (In a narrow window it's a bar along the top: see style/theme.css.)

	Props:
		now        the time (from the clock controller)
		locale
		progress   { done, total }
		settings   the SettingsController (theme, brightness, screen, screenLeft; setTheme…), or null
		           before there's a data file
		onPhone    the Phone button (last in the row: today on a phone, through a QR code), or null: none
		           (phone forms are off)
		playingOn  what plays on a big word now ('day', 'weekday', 'month', 'year', 'clock'): an easter
		           egg's kind, or null
		onWord     a big word tapped (gets its name)
-->

<script>
	import { clockText, formatDate } from '../../lib/dates.js';
	import Button from '../controls/button.svelte';
	import ToyWord from '../controls/toy_word.svelte';
	import CycleButton from '../composites/cycle_button.svelte';
	import Bar from '../primitives/bar.svelte';
	import Stack from '../primitives/stack.svelte';
	import Text from '../primitives/text.svelte';

	let { now, locale = undefined, progress, settings = null, onPhone = null, playingOn = () => null, onWord = null } = $props();

	const THEMES = [
		{ value: 'light', icon: 'sun', label: 'Light' },
		{ value: 'dark', icon: 'moon', label: 'Dark' },
		{ value: 'auto', icon: 'auto', label: 'Dark at night' },
	];
	const BRIGHTNESS = [
		{ value: 'bright', icon: 'bulb_bright', label: 'Bright' },
		{ value: 'dim', icon: 'bulb_dim', label: 'Dim' },
		{ value: 'auto', icon: 'bulb_auto', label: 'Dim at night' },
	];
	const SCREEN = [
		{ value: 'never', icon: 'screen_on', label: 'Always on' },
		{ value: 'idle', icon: 'screen_sleep', label: 'Off when idle' },
		{ value: 'auto', icon: 'screen_auto', label: 'Off at sleep time' },
	];

	const progressText = $derived(progress.total ? `${progress.done} of ${progress.total} done` : 'Nothing planned today');
	const cycles = $derived(settings ? [
		{ name: 'Theme', options: THEMES, value: settings.theme, set: (value) => settings.setTheme(value) },
		{ name: 'Brightness', options: BRIGHTNESS, value: settings.brightness, set: (value) => settings.setBrightness(value) },
		{ name: 'Screen', options: SCREEN, value: settings.screen, set: (value) => settings.setScreen(value), ring: settings.screenLeft },
	] : []);
</script>

<aside class="sidebar" aria-label="Today">
	<Stack class="sidebar-top" direction="row" align="start" gap="s">
		<Stack class="sidebar-date" gap="none">
			<ToyWord variant="title" ink="soft" text={formatDate(now, locale, 'weekday')} playing={playingOn('weekday')} onTap={() => onWord?.('weekday')} />
			<ToyWord variant="day" aria-hidden="true" text={String(now.getDate())} playing={playingOn('day')} onTap={() => onWord?.('day')} />
			<ToyWord variant="title" text={formatDate(now, locale, 'month')} playing={playingOn('month')} onTap={() => onWord?.('month')} />
			<ToyWord variant="heading" ink="soft" text={String(now.getFullYear())} playing={playingOn('year')} onTap={() => onWord?.('year')} />
		</Stack>
	</Stack>
	<Stack class="sidebar-bottom" gap="none">
		<Stack class="sidebar-progress" gap="none">
			<Text variant="heading" ink="soft" aria-live="polite">{progressText}</Text>
			<Bar fraction={progress.total ? progress.done / progress.total : 0} label={progressText} />
		</Stack>
		<ToyWord variant="clock" text={clockText(now)} playing={playingOn('clock')} onTap={() => onWord?.('clock')} />
		{#if cycles.length || onPhone}
			<Stack class="sidebar-buttons" direction="row" justify="between" gap="none">
				{#each cycles as cycle (cycle.name)}
					<CycleButton name={cycle.name} options={cycle.options} value={cycle.value} round ring={cycle.ring} onChange={cycle.set} />
				{/each}
				{#if onPhone}<Button class="cycle-button round" icon="phone" square ariaLabel="On your phone" onTap={() => onPhone()} />{/if}
			</Stack>
		{/if}
	</Stack>
</aside>
