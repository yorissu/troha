
/**
 * The device Troha runs on: its state (CPU, temperature, memory, disk, uptime), read
 * from the core every few seconds while the Device page is open (and only then: a
 * look at every process on the device isn't free), with the last few minutes of
 * readings for its little charts. CPU, memory and disk are split three ways: what
 * Troha uses (its process, its web view's, its data and program), what everything
 * else uses, and what's free. Nothing of it is stored.
 */

import { invoke } from '@tauri-apps/api/core';

const EVERY_MS = 5000;
const KEEP = 60; // readings kept for the charts: five minutes
const GB = 1024 ** 3;
const HOT_C = 75;

export class DeviceController {
	/** The last reading (see core/src/device.rs, Status), or null if there's none. */
	status = $state(null);
	/** Recent readings, oldest first: [{ cpu, trohaCpu, temperature, memory, trohaMemory }] (memory: shares, 0–1). */
	history = $state.raw([]);

	#timer = null;
	#watchers = 0;
	#lastRead = 0;

	/** Reads every few seconds until the returned stop() (the Device page, while it's open). */
	watch() {
		this.#watchers += 1;
		if (this.#watchers === 1) {
			// A chart with a gap in it would squeeze time: after a break, it starts afresh.
			if (performance.now() - this.#lastRead > 2 * EVERY_MS) this.history = [];
			this.#read();
			this.#timer = setInterval(() => this.#read(), EVERY_MS);
		}
		return () => {
			this.#watchers -= 1;
			if (this.#watchers > 0) return;
			clearInterval(this.#timer);
			this.#timer = null;
		};
	}

	/**
	 * The readings, each a card: CPU, memory and disk split three ways (Troha, everything
	 * else, free), temperature as one share. Each { id, title, value, warn, history,
	 * under (Troha's line), and either split: { troha, other } (shares, 0–1) with legend
	 * [{ part: 'troha' | 'other' | 'free', label, value }], or fraction (0–1) and detail }.
	 */
	get cards() {
		const s = this.status;
		if (!s || !(s.memoryTotal > 0)) return [];
		// Troha's share is read a moment apart from the whole: never more than the whole.
		const trohaCpu = Math.min(s.trohaCpu, s.cpu);
		const cpuOther = Math.max(0, s.cpu - trohaCpu);
		const cards = [{
			id: 'cpu', title: 'CPU', value: `${Math.round(s.cpu)}%`, warn: s.cpu >= 90,
			split: { troha: trohaCpu / 100, other: cpuOther / 100 },
			legend: legend(percent(trohaCpu), percent(cpuOther), percent(Math.max(0, 100 - s.cpu))),
			history: this.history.map((h) => h.cpu / 100), under: this.history.map((h) => h.trohaCpu / 100),
		}];
		const trohaMemory = Math.min(s.trohaMemory, s.memoryUsed);
		const memoryOther = Math.max(0, s.memoryUsed - trohaMemory);
		cards.push({
			id: 'memory', title: 'Memory', value: `${Math.round((s.memoryUsed / s.memoryTotal) * 100)}%`,
			warn: s.memoryUsed / s.memoryTotal >= 0.9,
			split: { troha: trohaMemory / s.memoryTotal, other: memoryOther / s.memoryTotal },
			legend: legend(bytes(trohaMemory), bytes(memoryOther), bytes(s.memoryTotal - s.memoryUsed)),
			history: this.history.map((h) => h.memory), under: this.history.map((h) => h.trohaMemory),
		});
		if (s.diskTotal) {
			const trohaDisk = Math.min(s.trohaDisk, s.diskUsed);
			cards.push({
				id: 'disk', title: 'Disk', value: `${Math.round((s.diskUsed / s.diskTotal) * 100)}%`, warn: s.diskUsed / s.diskTotal >= 0.95,
				split: { troha: trohaDisk / s.diskTotal, other: (s.diskUsed - trohaDisk) / s.diskTotal },
				legend: legend(bytes(trohaDisk), bytes(s.diskUsed - trohaDisk), bytes(s.diskTotal - s.diskUsed)),
				history: [], under: [],
			});
		}
		if (s.temperature !== null) {
			cards.push({
				id: 'temperature', title: 'Temperature', value: `${Math.round(s.temperature)} °C`, warn: s.temperature >= HOT_C,
				fraction: s.temperature / 100, detail: s.temperature >= HOT_C ? 'Running hot' : 'The hottest sensor',
				history: this.history.map((h) => (h.temperature ?? 0) / 100), under: [],
			});
		}
		return cards;
	}

	/** The system card: [{ label, value }]. */
	get facts() {
		const s = this.status;
		if (!s) return [];
		return [
			{ label: 'Name', value: s.host ?? '—' },
			{ label: 'System', value: s.os ?? '—' },
			{ label: 'Running for', value: s.uptimeSeconds === null ? '—' : uptime(s.uptimeSeconds) },
		];
	}

	async #read() {
		try {
			const status = await invoke('device_status');
			this.#lastRead = performance.now();
			this.status = status;
			const total = status.memoryTotal || 1;
			this.history = [...this.history, {
				cpu: status.cpu, trohaCpu: Math.min(status.trohaCpu, status.cpu), temperature: status.temperature,
				memory: status.memoryUsed / total, trohaMemory: Math.min(status.trohaMemory, status.memoryUsed) / total,
			}].slice(-KEEP);
		} catch {
			this.status = null; // the page says there's nothing to show
		}
	}
}

function uptime(seconds) {
	const days = Math.floor(seconds / 86400);
	const hours = Math.floor((seconds % 86400) / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	return days ? `${days} d ${hours} h` : hours ? `${hours} h ${minutes} min` : `${minutes} min`;
}

function legend(troha, other, free) {
	return [
		{ part: 'troha', label: 'Troha', value: troha },
		{ part: 'other', label: 'Everything else', value: other },
		{ part: 'free', label: 'Free', value: free },
	];
}

/** e.g. 0.4 → "0.4%", 42.3 → "42%". */
function percent(value) {
	return value < 10 ? `${value.toFixed(1)}%` : `${Math.round(value)}%`;
}

/** e.g. "340 MB", "2.4 GB", "118 GB". */
function bytes(value) {
	if (value < GB) return `${Math.max(0, Math.round(value / 1024 ** 2))} MB`;
	const gb = value / GB;
	return gb < 10 ? `${gb.toFixed(1)} GB` : `${Math.round(gb)} GB`;
}
