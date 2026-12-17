
<!--
	The whole app: the content (the view the AppController says is on screen), the
	layer pop-ups are drawn in, the on-screen keyboard and toasts.
-->

<script>
	import { onMount } from 'svelte';
	import { provideCensor } from './lib/censor.js';
	import Keyboard from './components/composites/keyboard.svelte';
	import Shade from './components/primitives/shade.svelte';
	import Toast from './components/composites/toast.svelte';
	import { AppController } from './controllers/app_controller.svelte.js';
	import BoardView from './views/board_view.svelte';
	import GalleryView from './views/gallery_view.svelte';
	import PinView from './views/pin_view.svelte';
	import ProblemView from './views/problem_view.svelte';
	import ProfilesView from './views/profiles_view.svelte';
	import RecoveryView from './views/recovery_view.svelte';
	import SetupView from './views/setup_view.svelte';

	const app = new AppController();
	// Development and test builds only: the end-to-end test seeds data through it.
	if (import.meta.env.DEV || import.meta.env.VITE_GALLERY === '1') window.__troha = app;
	provideCensor(() => app.vault.censored);
	onMount(() => app.start());
</script>

<div class="stage">
	<div class="stage-layers"></div>
	<main class="stage-content" data-view={app.view}>
		{#if app.view === 'profiles'}
			<ProfilesView now={app.clock.now} profiles={app.people.profiles} busy={app.people.switching}
				onChoose={(id) => app.choose(id)} onAdd={app.people.canAdd ? () => app.people.add() : null} />
		{:else if app.view === 'pin'}
			<PinView name={app.people.currentName} picture={app.people.currentPicture} unlocking={app.unlocking} onBack={() => app.toProfiles()} onForgot={() => app.showForgot()} />
		{:else if app.view === 'setup'}
			<SetupView setup={app.setup} people={app.people} />
		{:else if app.view === 'board'}
			<BoardView board={app.board} clock={app.clock} day={app.day} device={app.device} goals={app.goals}
				meals={app.meals} settings={app.settings} hub={app.hub} people={app.people} privacy={app.privacy} fun={app.fun} />
		{:else if app.view === 'forgot'}
			<RecoveryView recovery={app.forgot} title="Forgot your PIN?" />
		{:else if app.view === 'recovery'}
			<RecoveryView recovery={app.recovery} title="This device can't open your data" />
		{:else if app.view === 'problem'}
			<ProblemView problem={app.vault.problem} />
		{:else if app.view === 'gallery'}
			<GalleryView gallery={app.gallery} today={app.clock.today} />
		{/if}
	</main>
	<Keyboard keyboard={app.keyboard} />
	<Shade level={app.screen.shade} onWake={() => app.screen.wake()} />
	<Toast items={app.toast.items} onAction={(id) => app.toast.tapAction(id)} />
</div>
