/**
 * Profiles: several people on one Troha, each fully separate (core/src/people.rs): their
 * own data file, PIN and recovery key. One is open at a time. Troha opens on the
 * picker (each with their name and picture); picking one asks for its PIN. The picker
 * also adds someone (who then sets up on this screen, with a Back that takes them off
 * again); Settings changes this one's name and picture.
 *
 * Switching saves what's waiting, has the core open the other person (locked; every
 * phone link forgotten), and starts the page afresh, so nothing of the one before
 * stays in memory. What to do after (ask for the PIN) waits in sessionStorage.
 */

import { invoke } from '@tauri-apps/api/core';
import { freePicture, pictureIcon } from '../lib/pictures.js';

const AFTER_SWITCH = 'troha.afterSwitch';
const MAX_NAME = 24;

export class PeopleController {
	/** { people: [{ id, name, icon, setUp }], current, max } */
	list = $state.raw({ people: [], current: 'main', max: null });
	/** On its way to another person (the page is about to start again). */
	switching = $state(false);
	/** The list has been read. */
	loaded = $state(false);
	/** What's wrong with the name just tried (another profile has it), or null. */
	nameProblem = $state(null);

	#beforeSwitch;
	#toast;
	#after = null;

	/**
	 * @param {{ beforeSwitch: () => Promise<boolean>, toast: import('./toast_controller.svelte.js').ToastController }} options
	 *   beforeSwitch: saves what's waiting; false: it couldn't, so don't switch
	 */
	constructor({ beforeSwitch, toast }) {
		this.#beforeSwitch = beforeSwitch;
		this.#toast = toast;
		try {
			this.#after = JSON.parse(sessionStorage.getItem(AFTER_SWITCH) ?? 'null');
		} catch {
			this.#after = null;
		}
		sessionStorage.removeItem(AFTER_SWITCH);
	}

	async start() {
		await this.#refresh();
	}

	/** What to do now that the page started again after a switch: 'unlock', or null. */
	get after() {
		return this.#after?.after ?? null;
	}

	get current() {
		return this.list.current;
	}

	/** This person's name as the lock screen shows it. */
	get currentName() {
		return this.nameOf(this.current);
	}

	/** This person's own name (null: they haven't given one). */
	get ownName() {
		return this.list.people.find((person) => person.id === this.current)?.name ?? null;
	}

	/** This person's picture (an icon name; the plain one if they haven't picked one). */
	get currentPicture() {
		return this.pictureOf(this.current);
	}

	/** This person's own picture id, or null. */
	get ownPicture() {
		return this.list.people.find((person) => person.id === this.current)?.icon ?? null;
	}

	pictureOf(id) {
		return pictureIcon(this.list.people.find((person) => person.id === id)?.icon ?? null);
	}

	nameOf(id) {
		const person = this.list.people.find((p) => p.id === id);
		if (!person) return '';
		return person.name ?? this.#defaultName(id);
	}

	/** What a profile with no name is called: "Me" (the first), "Person 2"… */
	#defaultName(id) {
		return id === 'main' ? 'Me' : `Person ${this.list.people.findIndex((person) => person.id === id) + 1}`;
	}

	/** Whether another profile can be added (Troha takes so many: list.max). */
	get canAdd() {
		return this.list.people.length < (this.list.max ?? Infinity);
	}

	/** Whether anyone has set up (else the very first setup comes straight away, no picker). */
	get anySetUp() {
		return this.list.people.some((person) => person.setUp);
	}

	/** The profiles set up, for the picker: [{ id, name, picture }]. */
	get profiles() {
		return this.list.people.filter((person) => person.setUp)
			.map((person) => ({ id: person.id, name: this.nameOf(person.id), picture: this.pictureOf(person.id) }));
	}

	/** This person hasn't set up, and someone else has: their setup can go Back. */
	get canGoBack() {
		const me = this.list.people.find((person) => person.id === this.current);
		return Boolean(me && !me.setUp && this.current !== 'main' && this.list.people.some((person) => person.setUp));
	}

	/** Opens another person (locked; their setup if they haven't), then asks for their PIN. */
	async switchTo(id, after = 'unlock') {
		if (id === this.current || this.switching) return;
		this.switching = true;
		try {
			if (!(await this.#beforeSwitch())) return;
			await invoke('people_switch', { id });
			sessionStorage.setItem(AFTER_SWITCH, JSON.stringify({ after, from: this.current }));
			location.reload();
		} catch (error) {
			console.error(error);
			this.#toast.show("Couldn't switch. Try again", { tone: 'danger' });
		} finally {
			this.switching = false;
		}
	}

	/** Someone new: they set up on this screen next. */
	async add() {
		try {
			const icon = freePicture(this.list.people.map((person) => person.icon));
			const id = await invoke('people_add', { name: null, icon });
			await this.#refresh();
			await this.switchTo(id, 'setup');
		} catch (error) {
			console.error(error);
			this.#toast.show(String(error).includes('at most') ? 'That many people is all Troha takes' : "Couldn't add someone. Try again", { tone: 'danger' });
		}
	}

	/**
	 * This person's name and picture on the picker (a blank name: none; either left out:
	 * as it is). @returns whether they were kept.
	 */
	async update({ name = this.ownName, icon = this.ownPicture } = {}) {
		const tidy = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
		this.nameProblem = null;
		// The name the picker would show (none given: "Me", "Person 2"…): never another's.
		const shown = (tidy || this.#defaultName(this.current)).toLocaleLowerCase();
		if (this.list.people.some((person) => person.id !== this.current && this.nameOf(person.id).toLocaleLowerCase() === shown)) {
			this.nameProblem = 'Another profile is called that';
			return false;
		}
		try {
			await invoke('people_update', { id: this.current, name: tidy || null, icon });
			await this.#refresh();
			return true;
		} catch (error) {
			console.error(error);
			if (String(error).includes('another profile')) this.nameProblem = 'Another profile is called that';
			else this.#toast.show("Couldn't keep that. Try again", { tone: 'danger' });
			return false;
		}
	}

	/** Forgets what was wrong with the name (it's being typed again). */
	clearNameProblem() {
		this.nameProblem = null;
	}

	/** Back from a new person's setup: to whoever was open before, and the new one is taken off. */
	async goBack() {
		if (!this.canGoBack || this.switching) return;
		const leaving = this.current;
		const from = this.#after?.from;
		const to = this.list.people.find((person) => person.id === from && person.setUp)?.id
			?? this.list.people.find((person) => person.setUp).id;
		this.switching = true;
		try {
			await invoke('people_switch', { id: to });
			await invoke('people_remove_unset', { id: leaving });
			location.reload();
		} catch (error) {
			console.error(error);
			this.#toast.show("Couldn't go back. Try again", { tone: 'danger' });
		} finally {
			this.switching = false;
		}
	}

	async #refresh() {
		try {
			this.list = await invoke('people_list');
		} catch (error) {
			console.error(error);
		}
		this.loaded = true;
	}
}
