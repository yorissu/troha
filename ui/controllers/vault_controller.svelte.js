
/**
 * The vault: the open profile's data file, through the core (core/src/vault.rs). Holds
 * what's been read from it (only while unlocked: nothing reads without the PIN), and
 * whether it's locked.
 *
 * The core answers problems as { reason, … } (see VaultError in vault.rs).
 */

import { invoke } from '@tauri-apps/api/core';

export class VaultController {
	/** { state: 'new'|'locked'|'unlocked'|'recovery', pinLength, waitSeconds, secretPlace }; null until known. */
	status = $state(null);
	/** Why the file couldn't be opened ({ reason, detail }), or null. */
	problem = $state(null);
	/** As last read or saved, unlocked only: a plain object (the data controller keeps the working copy). */
	data = $state.raw(null);
	/** Seconds until another PIN may be tried (counts down by itself). */
	waitSeconds = $state(0);

	#countdown = null;
	#listeners = new Set();

	/** 'loading', 'problem', 'new', 'locked', 'unlocked' or 'recovery'. */
	get state() {
		if (this.problem) return 'problem';
		return this.status?.state ?? 'loading';
	}

	/** True while sensitive things must not show. */
	get censored() {
		return this.state !== 'unlocked';
	}

	get pinLength() {
		return this.status?.pinLength ?? null;
	}

	/** Finds out how things are, and reads what can be read. */
	async start() {
		try {
			await this.#refresh();
		} catch (error) {
			this.problem = asProblem(error);
		}
	}

	/** Sets up a new data file with `pin`. @returns the recovery key (show it once), or null if it failed. */
	async create(pin) {
		try {
			const recoveryKey = await invoke('vault_create', { pin });
			await this.#refresh();
			return recoveryKey;
		} catch (error) {
			console.error(error);
			return null;
		}
	}

	/** Tries a PIN. @returns 'ok', 'wrong', 'wait', 'nice-try' or 'error'. */
	async unlock(pin) {
		try {
			await invoke('vault_unlock', { pin });
			await this.#refresh();
			return 'ok';
		} catch (error) {
			const { reason, waitSeconds = 0 } = asProblem(error);
			this.#wait(waitSeconds);
			return ['wrong', 'wait', 'nice-try'].includes(reason) ? reason : 'error';
		}
	}

	async lock() {
		await invoke('vault_lock');
		await this.#refresh();
	}

	/** Opens the file with the recovery key, with a new PIN. @returns 'ok', 'bad-recovery-key', 'bad-pin' or 'error'. */
	async recover(recoveryKey, newPin) {
		try {
			await invoke('vault_recover', { recoveryKey, newPin });
			await this.#refresh();
			return 'ok';
		} catch (error) {
			const { reason } = asProblem(error);
			return ['bad-recovery-key', 'bad-pin'].includes(reason) ? reason : 'error';
		}
	}

	/** A new PIN, with the current one. @returns 'ok', 'wrong', 'wait', 'nice-try', 'bad-pin' or 'error'. */
	async changePin(current, next) {
		try {
			await invoke('vault_change_pin', { current, new: next });
			await this.#refresh();
			return 'ok';
		} catch (error) {
			const { reason, waitSeconds = 0 } = asProblem(error);
			this.#wait(waitSeconds);
			return ['wrong', 'wait', 'nice-try', 'bad-pin'].includes(reason) ? reason : 'error';
		}
	}

	/**
	 * A new recovery key, with the PIN (the old key stops working).
	 * @returns { key }, or { problem: 'wrong' | 'wait' | 'nice-try' | 'error' }.
	 */
	async newRecoveryKey(pin) {
		try {
			return { key: await invoke('vault_new_recovery_key', { pin }) };
		} catch (error) {
			const { reason, waitSeconds = 0 } = asProblem(error);
			this.#wait(waitSeconds);
			const known = ['wrong', 'wait', 'nice-try'].includes(reason);
			if (!known) console.error(error);
			return { problem: known ? reason : 'error' };
		}
	}

	/** The PIN again, while open (a private goal): counted like any try. @returns 'ok', 'wrong', 'wait', 'nice-try' or 'error'. */
	async checkPin(pin) {
		try {
			await invoke('vault_check_pin', { pin });
			this.#wait(0);
			return 'ok';
		} catch (error) {
			const { reason, waitSeconds = 0 } = asProblem(error);
			this.#wait(waitSeconds);
			if (!['wrong', 'wait', 'nice-try'].includes(reason)) console.error(error);
			return ['wrong', 'wait', 'nice-try'].includes(reason) ? reason : 'error';
		}
	}

	/** Saves the data (unlocked only). Throws if it can't be saved. */
	async save(data) {
		await invoke('vault_write', { data });
		this.data = data;
	}

	/** Calls `listener()` after every change of what can be read (unlocked, locked). @returns stop */
	onChange(listener) {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}

	async #refresh() {
		const status = await invoke('vault_status');
		const data = status.state === 'unlocked' ? await invoke('vault_read') : null;
		// All at once, the state with what it can read (never "unlocked" with nothing to show yet).
		this.status = status;
		this.data = data;
		this.#wait(status.waitSeconds);
		for (const listener of this.#listeners) listener();
	}

	#wait(seconds) {
		clearInterval(this.#countdown);
		this.waitSeconds = seconds;
		if (seconds <= 0) return;
		const until = performance.now() + seconds * 1000;
		this.#countdown = setInterval(() => {
			this.waitSeconds = Math.max(0, Math.ceil((until - performance.now()) / 1000));
			if (this.waitSeconds === 0) clearInterval(this.#countdown);
		}, 250);
	}
}

/** What the core sent back as a problem: { reason, … } (anything else becomes reason 'error'). */
function asProblem(error) {
	return error && typeof error === 'object' && 'reason' in error ? error : { reason: 'error', detail: String(error) };
}
