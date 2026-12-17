
<!--
	The board: the sidebar, and one of its pages (Today, Goals, Meals, Device,
	Settings) under its header (exit, +, and the pages' buttons), with their pop-ups
	(a goal of the day, the editors).

	Props:
		board  { page, pages, current, setPage, exit, locale, dayNames, dayLetters, homeLeft }
		day    the DayController (Today: the day as planned, a goal opened)
		clock, device, goals, meals, settings, hub, people, privacy, fun   their controllers
		       (hub: forms on a phone, through QR codes; fun: easter eggs)
-->

<script>
	import BoardLayout from '../components/sections/board_layout.svelte';
	import DayTools from '../components/sections/day_tools.svelte';
	import DevicePage from '../components/sections/device_page.svelte';
	import FunLayer from '../components/sections/fun_layer.svelte';
	import GoalEditor from '../components/sections/goal_editor.svelte';
	import GoalList from '../components/sections/goal_list.svelte';
	import GoalSheet from '../components/sections/goal_sheet.svelte';
	import MealEditor from '../components/sections/meal_editor.svelte';
	import MealList from '../components/sections/meal_list.svelte';
	import MealPage from '../components/sections/meal_page.svelte';
	import PhoneSheet from '../components/sections/phone_sheet.svelte';
	import PrivatePinSheet from '../components/sections/private_pin_sheet.svelte';
	import SettingsPage from '../components/sections/settings_page.svelte';
	import Sidebar from '../components/sections/sidebar.svelte';
	import TodayGrid from '../components/sections/today_grid.svelte';
	import Confetti from '../components/primitives/confetti.svelte';
	import ConfirmSheet from '../components/widgets/confirm_sheet.svelte';
	import Page from '../components/widgets/page.svelte';

	let { board, clock, day, device, goals, meals, settings, hub, people, privacy, fun } = $props();

	const meal = $derived(board.page === 'meals' ? meals.meal : null);
	const cards = $derived(day.cards);

	function add() {
		if (board.page === 'goals') goals.startNew();
		else if (board.page === 'meals') meals.startNew();
	}
</script>

{#snippet sidebar()}
	<Sidebar now={clock.now} locale={board.locale} progress={day.progress} {settings} onPhone={hub.running ? () => hub.showMenu() : null}
		playingOn={(word) => fun.playingOn(word)} onWord={(word) => fun.tapWord(word)} />
{/snippet}

{#snippet dayTools()}
	<DayTools label={day.dayLabel} isToday={day.isToday} canGoEarlier={day.canGoEarlier}
		onEarlier={() => day.earlier()} onLater={() => day.later()} onToday={() => day.toToday()} />
{/snippet}

{#snippet page()}
	<Page title={board.current.label} pages={board.pages} page={board.page} exitLabel="Exit {people.currentName}'s profile" homeLeft={board.homeLeft}
		addLabel={board.current.add} titlePlaying={fun.playingOn('title')} onTitle={() => fun.tapWord('title')}
		tools={board.page === 'today' ? dayTools : null} onPage={(page) => board.setPage(page)} onExit={() => board.askExit()} onAdd={add}>
		{#if board.page === 'today'}
			<TodayGrid {cards} moves={day.moves} hopping={fun.playingOn('today') === 'hop'} planned={day.planned} isToday={day.isToday} onTap={(id) => day.tap(id)} onOpen={(id) => day.open(id)}
				onGoals={() => { board.setPage('goals'); goals.startNew(); }} />
		{:else if board.page === 'goals'}
			<GoalList goals={goals.all} dayLetters={board.dayLetters} locale={board.locale} onEdit={(id) => goals.edit(id)} />
		{:else if board.page === 'meals'}
			{#if meal}
				<MealPage {meal} onBack={() => meals.back()} onChange={() => meals.edit(meal.id)} />
			{:else}
				<MealList groups={meals.groups} group={meals.group} meals={meals.list} onGroup={(group) => meals.setGroup(group)}
					onShow={(id) => meals.show(id)} />
			{/if}
		{:else if board.page === 'device'}
			<DevicePage {device} />
		{:else if board.page === 'settings'}
			<SettingsPage {settings} {people} />
		{/if}
	</Page>
{/snippet}

<BoardLayout {sidebar} {page} />

<GoalSheet sheet={board.page === 'today' ? day.sheet : null} dayLabel={day.dayLabel} onClose={() => day.close()} onToggle={() => day.toggleOpened()} onSkip={() => day.toggleSkipOpened()}
	onLinks={(step) => day.moreLinks(step)} onRecipe={(step) => day.moreRecipe(step)}
	onRead={(whole) => day.read(whole)} onEnter={(text) => day.enter(text)} onOtherMeal={() => day.otherMeal()} />
<GoalEditor {goals} today={clock.today} locale={board.locale} />
<MealEditor {meals} />
<ConfirmSheet open={Boolean(board.confirmingExit)} title="Leave {people.currentName}'s profile?"
	message="It locks: opening it again takes the PIN." confirmLabel="Leave" tone="primary" busy={board.confirmingExit === 'leaving'}
	onConfirm={() => board.exit()} onCancel={() => board.cancelExit()} />
<PhoneSheet link={hub.menu} problem={hub.status.problem} onClose={() => hub.closeMenu()} />
<PrivatePinSheet {privacy} />
<Confetti burst={day.cheer} />
<FunLayer busy={fun.busy || (day.moving && board.page === 'today')} visitor={fun.visitor} onShoo={() => fun.shoo()} />
