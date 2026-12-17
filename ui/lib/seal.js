/**
 * Sealing for the phone page: AES-256-GCM, as core/src/crypto.rs seals (a 12-byte random
 * nonce, then the ciphertext and its 16-byte tag), each message tied to what it is (its
 * `context`, the additional data). The phone talks to Troha over plain HTTP on the home
 * network, where the browser offers no WebCrypto (that's for HTTPS pages only), so it's
 * done here, in plain JavaScript: the block cipher (FIPS 197) and GCM (NIST SP 800-38D).
 * tests/ui/seal.test.js checks it against Node's own (OpenSSL's) AES-GCM, both ways.
 *
 * The key comes with the link (its #fragment, which a browser never sends anywhere): each
 * QR code's link has its own, made by Troha and kept only in its memory. So nothing that
 * passes over the network can be read, or changed, by anything else on it.
 */

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const ROUNDS = 14; // AES-256

// ---------- The block cipher ----------

const SBOX = new Uint8Array(256);
const T0 = new Uint32Array(256); // the round tables: SubBytes, ShiftRows and MixColumns in one look-up
const T1 = new Uint32Array(256);
const T2 = new Uint32Array(256);
const T3 = new Uint32Array(256);

(function buildTables() {
	// The S-box from the multiplicative inverse in GF(2^8) and the affine map.
	const times3 = (x) => x ^ (((x << 1) ^ (x & 0x80 ? 0x1b : 0)) & 0xff);
	let p = 1;
	let q = 1;
	do {
		p = times3(p); // p runs through every non-zero element (3 is a generator)…
		q ^= q << 1; // …and q through their inverses (dividing by 3)
		q ^= q << 2;
		q ^= q << 4;
		if (q & 0x80) q ^= 0x09;
		q &= 0xff;
		const rotl = (x, s) => ((x << s) | (x >> (8 - s))) & 0xff;
		SBOX[p] = q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4) ^ 0x63;
	} while (p !== 1);
	SBOX[0] = 0x63;
	for (let i = 0; i < 256; i += 1) {
		const s = SBOX[i];
		const s2 = ((s << 1) ^ (s & 0x80 ? 0x1b : 0)) & 0xff;
		const s3 = s2 ^ s;
		const t = ((s2 << 24) | (s << 16) | (s << 8) | s3) >>> 0;
		T0[i] = t;
		T1[i] = ((t >>> 8) | (t << 24)) >>> 0;
		T2[i] = ((t >>> 16) | (t << 16)) >>> 0;
		T3[i] = ((t >>> 24) | (t << 8)) >>> 0;
	}
})();

/** The round keys of a 256-bit key: 60 words. */
function expandKey(key) {
	if (key.length !== KEY_BYTES) throw new Error('A key is 32 bytes');
	const words = new Uint32Array(4 * (ROUNDS + 1));
	for (let i = 0; i < 8; i += 1) words[i] = ((key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3]) >>> 0;
	let rcon = 1;
	const sub = (w) => ((SBOX[w >>> 24] << 24) | (SBOX[(w >>> 16) & 0xff] << 16) | (SBOX[(w >>> 8) & 0xff] << 8) | SBOX[w & 0xff]) >>> 0;
	for (let i = 8; i < words.length; i += 1) {
		let w = words[i - 1];
		if (i % 8 === 0) {
			w = (sub(((w << 8) | (w >>> 24)) >>> 0) ^ (rcon << 24)) >>> 0;
			rcon = ((rcon << 1) ^ (rcon & 0x80 ? 0x1b : 0)) & 0xff;
		} else if (i % 8 === 4) {
			w = sub(w);
		}
		words[i] = (words[i - 8] ^ w) >>> 0;
	}
	return words;
}

/** One 16-byte block (`input` at `at`) encrypted into `out`. */
function encryptBlock(words, input, out) {
	let a = ((input[0] << 24) | (input[1] << 16) | (input[2] << 8) | input[3]) ^ words[0];
	let b = ((input[4] << 24) | (input[5] << 16) | (input[6] << 8) | input[7]) ^ words[1];
	let c = ((input[8] << 24) | (input[9] << 16) | (input[10] << 8) | input[11]) ^ words[2];
	let d = ((input[12] << 24) | (input[13] << 16) | (input[14] << 8) | input[15]) ^ words[3];
	let k = 4;
	for (let round = 1; round < ROUNDS; round += 1) {
		const a2 = T0[a >>> 24] ^ T1[(b >>> 16) & 0xff] ^ T2[(c >>> 8) & 0xff] ^ T3[d & 0xff] ^ words[k];
		const b2 = T0[b >>> 24] ^ T1[(c >>> 16) & 0xff] ^ T2[(d >>> 8) & 0xff] ^ T3[a & 0xff] ^ words[k + 1];
		const c2 = T0[c >>> 24] ^ T1[(d >>> 16) & 0xff] ^ T2[(a >>> 8) & 0xff] ^ T3[b & 0xff] ^ words[k + 2];
		const d2 = T0[d >>> 24] ^ T1[(a >>> 16) & 0xff] ^ T2[(b >>> 8) & 0xff] ^ T3[c & 0xff] ^ words[k + 3];
		a = a2;
		b = b2;
		c = c2;
		d = d2;
		k += 4;
	}
	const last = (w0, w1, w2, w3, key) =>
		((SBOX[w0 >>> 24] << 24) | (SBOX[(w1 >>> 16) & 0xff] << 16) | (SBOX[(w2 >>> 8) & 0xff] << 8) | SBOX[w3 & 0xff]) ^ key;
	const r = [last(a, b, c, d, words[k]), last(b, c, d, a, words[k + 1]), last(c, d, a, b, words[k + 2]), last(d, a, b, c, words[k + 3])];
	for (let i = 0; i < 4; i += 1) {
		out[4 * i] = r[i] >>> 24;
		out[4 * i + 1] = (r[i] >>> 16) & 0xff;
		out[4 * i + 2] = (r[i] >>> 8) & 0xff;
		out[4 * i + 3] = r[i] & 0xff;
	}
}

// ---------- GCM ----------

/** x·y in GF(2^128), GCM's bit order (16-byte blocks). */
function gfMultiply(x, y) {
	const z = new Uint8Array(16);
	const v = Uint8Array.from(y);
	for (let i = 0; i < 128; i += 1) {
		if ((x[i >> 3] >> (7 - (i & 7))) & 1) for (let j = 0; j < 16; j += 1) z[j] ^= v[j];
		const carry = v[15] & 1;
		for (let j = 15; j > 0; j -= 1) v[j] = (v[j] >>> 1) | ((v[j - 1] & 1) << 7);
		v[0] >>>= 1;
		if (carry) v[0] ^= 0xe1;
	}
	return z;
}

/** GHASH of the additional data and the ciphertext (each padded to whole blocks), then their lengths in bits. */
function ghash(h, aad, cipher) {
	let y = new Uint8Array(16);
	const absorb = (bytes) => {
		for (let at = 0; at < bytes.length; at += 16) {
			for (let j = 0; j < 16 && at + j < bytes.length; j += 1) y[j] ^= bytes[at + j];
			y = gfMultiply(y, h);
		}
	};
	absorb(aad);
	absorb(cipher);
	const lengths = new Uint8Array(16);
	const view = new DataView(lengths.buffer);
	view.setUint32(4, aad.length * 8);
	view.setUint32(12, cipher.length * 8);
	for (let j = 0; j < 16; j += 1) y[j] ^= lengths[j];
	return gfMultiply(y, h);
}

/** The counter-mode stream over `input` from counter block `j0` + 1, and E(j0) for the tag. */
function gcmCore(words, nonce, input) {
	const counter = new Uint8Array(16);
	counter.set(nonce);
	counter[15] = 1; // J0 (a 96-bit nonce)
	const tagMask = new Uint8Array(16);
	encryptBlock(words, counter, tagMask);
	const out = new Uint8Array(input.length);
	const stream = new Uint8Array(16);
	for (let at = 0; at < input.length; at += 16) {
		for (let j = 15; j >= 12; j -= 1) {
			counter[j] = (counter[j] + 1) & 0xff; // inc32
			if (counter[j]) break;
		}
		encryptBlock(words, counter, stream);
		for (let j = 0; j < 16 && at + j < input.length; j += 1) out[at + j] = input[at + j] ^ stream[j];
	}
	return { out, tagMask };
}

function hashKey(words) {
	const h = new Uint8Array(16);
	encryptBlock(words, new Uint8Array(16), h);
	return h;
}

/**
 * `plain` (bytes) encrypted and authenticated under `key` (32 bytes), tied to `aad`
 * (bytes), with `nonce` (12 bytes, never used twice with the key): ciphertext and tag.
 */
export function gcmEncrypt(key, nonce, plain, aad = new Uint8Array(0)) {
	if (nonce.length !== NONCE_BYTES) throw new Error('A nonce is 12 bytes');
	const words = expandKey(key);
	const { out, tagMask } = gcmCore(words, nonce, plain);
	const tag = ghash(hashKey(words), aad, out);
	const result = new Uint8Array(out.length + TAG_BYTES);
	result.set(out);
	for (let j = 0; j < TAG_BYTES; j += 1) result[out.length + j] = tag[j] ^ tagMask[j];
	return result;
}

/** Undoes gcmEncrypt: the plain bytes, or null if the key, nonce or aad is wrong, or anything was changed. */
export function gcmDecrypt(key, nonce, sealed, aad = new Uint8Array(0)) {
	if (nonce.length !== NONCE_BYTES || sealed.length < TAG_BYTES) return null;
	const words = expandKey(key);
	const cipher = sealed.subarray(0, sealed.length - TAG_BYTES);
	const tag = ghash(hashKey(words), aad, cipher);
	const { out, tagMask } = gcmCore(words, nonce, cipher);
	let difference = 0; // every byte compared, whatever the first wrong one
	for (let j = 0; j < TAG_BYTES; j += 1) difference |= (tag[j] ^ tagMask[j]) ^ sealed[cipher.length + j];
	if (difference) {
		out.fill(0);
		return null;
	}
	return out;
}

// ---------- Messages ----------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Bytes as base64url, no padding (as the core writes them). */
export function toBase64Url(bytes) {
	let text = '';
	for (const byte of bytes) text += String.fromCharCode(byte);
	return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** Undoes toBase64Url; null if it isn't that. */
function fromBase64Url(text) {
	if (typeof text !== 'string' || !/^[A-Za-z0-9_-]*$/.test(text)) return null;
	try {
		const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (text.length % 4)) % 4));
		return Uint8Array.from(raw, (char) => char.charCodeAt(0));
	} catch {
		return null;
	}
}

/** A link's key, from its #fragment (base64url, 32 bytes), or null. */
export function readKey(text) {
	const key = fromBase64Url(text);
	return key?.length === KEY_BYTES ? key : null;
}

/** `value` as JSON, sealed under `key` for `context`: base64url of nonce, ciphertext and tag. */
export function sealJson(key, value, context, random = (bytes) => crypto.getRandomValues(bytes)) {
	const nonce = random(new Uint8Array(NONCE_BYTES));
	const sealed = gcmEncrypt(key, nonce, encoder.encode(JSON.stringify(value)), encoder.encode(context));
	const all = new Uint8Array(NONCE_BYTES + sealed.length);
	all.set(nonce);
	all.set(sealed, NONCE_BYTES);
	return toBase64Url(all);
}

/** Undoes sealJson: the value, or undefined if it doesn't open (wrong key or context, changed, not JSON). */
export function openJson(key, text, context) {
	const all = fromBase64Url(text);
	if (!all || all.length < NONCE_BYTES + TAG_BYTES) return undefined;
	const plain = gcmDecrypt(key, all.subarray(0, NONCE_BYTES), all.subarray(NONCE_BYTES), encoder.encode(context));
	if (!plain) return undefined;
	try {
		return JSON.parse(decoder.decode(plain));
	} catch {
		return undefined;
	} finally {
		plain.fill(0);
	}
}

/** What a message is, tied into its seal: a reply can't be passed off as an answer, nor one link's as another's. */
export const replyContext = (token) => `troha-phone/reply/${token}`;
export const answerContext = (token) => `troha-phone/answer/${token}`;
