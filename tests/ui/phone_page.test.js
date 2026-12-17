import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PhonePageController } from '../../ui/controllers/phone_page_controller.svelte.js';
import { answerContext, openJson, replyContext, sealJson, toBase64Url } from '../../ui/lib/seal.js';

const TOKEN = 'abcdefghijklmnopqrstuv';
const KEY = new Uint8Array(32).fill(7);

/** A browser, enough for the page: hiding it, and a hub that answers when told to. */
function browser() {
	const document = new EventTarget();
	document.visibilityState = 'visible';
	document.documentElement = { dataset: {} };
	const window = new EventTarget();
	window.matchMedia = () => null;
	Object.assign(globalThis, { document, window, location: { pathname: '/', hash: '' }, history: { replaceState() {} } });
	const asked = []; // { answer, reply(value) }
	globalThis.fetch = async (_url, { method, body }) => {
		const answer = method === 'POST' ? openJson(KEY, JSON.parse(body).sealed, answerContext(TOKEN)) : null;
		const value = await new Promise((resolve) => asked.push({ answer, reply: resolve }));
		return { status: 200, json: async () => ({ sealed: sealJson(KEY, value, replyContext(TOKEN)) }) };
	};
	const hide = () => {
		document.visibilityState = 'hidden';
		document.dispatchEvent(new Event('visibilitychange'));
	};
	return { asked, hide };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test("hidden while an answer is on its way: its reply shows nothing, and its PIN pass isn't kept", async () => {
	const { asked, hide } = browser();
	const page = new PhonePageController({ pathname: `/f/${TOKEN}`, hash: `#${toBase64Url(KEY)}` });
	const opening = page.start();
	await flush();
	asked.shift().reply({ ok: true, form: { type: 'menu', title: 'Today', goals: [] } });
	await opening;
	assert.equal(page.form.type, 'menu');

	const sending = page.send({ do: 'pin', pin: '2468', goal: 'g1' });
	await flush();
	hide();
	asked.shift().reply({ ok: true, back: true, pass: 'a-pass', form: { type: 'goal', goal: 'g1', title: 'Call the clinic' } });
	assert.equal(await sending, null);
	assert.equal(page.form, null, 'nothing on show while hidden');
	assert.equal(page.busy, false);

	page.send({ do: 'goal', goal: 'g1' });
	await flush();
	assert.equal(asked.at(-1).answer.pass, undefined, 'no pass from the reply that came too late');
	window.dispatchEvent(new Event('pagehide'));
});
