import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { answerContext, gcmDecrypt, gcmEncrypt, openJson, readKey, replyContext, sealJson, toBase64Url } from '../../ui/lib/seal.js';

const node = {
	encrypt(key, nonce, plain, aad) {
		const cipher = createCipheriv('aes-256-gcm', key, nonce);
		cipher.setAAD(aad);
		return Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
	},
	decrypt(key, nonce, sealed, aad) {
		const decipher = createDecipheriv('aes-256-gcm', key, nonce);
		decipher.setAAD(aad);
		decipher.setAuthTag(sealed.subarray(sealed.length - 16));
		return Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]);
	},
};

test('AES-256-GCM: the known answer (NIST test case 16)', () => {
	const key = Buffer.from('feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308', 'hex');
	const nonce = Buffer.from('cafebabefacedbaddecaf888', 'hex');
	const plain = Buffer.from('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39', 'hex');
	const aad = Buffer.from('feedfacedeadbeeffeedfacedeadbeefabaddad2', 'hex');
	const sealed = Buffer.from(gcmEncrypt(key, nonce, plain, aad)).toString('hex');
	assert.equal(sealed, '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f662'
		+ '76fc6ece0f4e1768cddf8853bb2d551b');
});

test('AES-256-GCM agrees with OpenSSL both ways, whatever the lengths', () => {
	for (let round = 0; round < 300; round += 1) {
		const key = randomBytes(32);
		const nonce = randomBytes(12);
		const plain = randomBytes(round < 70 ? round : Math.floor(Math.random() * 3000));
		const aad = randomBytes(Math.floor(Math.random() * 40));
		const ours = Buffer.from(gcmEncrypt(key, nonce, plain, aad));
		assert.deepEqual(ours, node.encrypt(key, nonce, plain, aad));
		assert.deepEqual(Buffer.from(gcmDecrypt(key, nonce, node.encrypt(key, nonce, plain, aad), aad)), plain);
	}
});

test('anything changed, or the wrong key or context, opens nothing', () => {
	const key = randomBytes(32);
	const nonce = randomBytes(12);
	const sealed = gcmEncrypt(key, nonce, Buffer.from('72.5 kg'), Buffer.from('a'));
	for (let i = 0; i < sealed.length; i += 1) {
		const changed = Uint8Array.from(sealed);
		changed[i] ^= 1;
		assert.equal(gcmDecrypt(key, nonce, changed, Buffer.from('a')), null);
	}
	assert.equal(gcmDecrypt(randomBytes(32), nonce, sealed, Buffer.from('a')), null);
	assert.equal(gcmDecrypt(key, nonce, sealed, Buffer.from('b')), null);
	assert.equal(gcmDecrypt(key, nonce, sealed.subarray(0, 10), Buffer.from('a')), null);
});

test('messages: JSON sealed for one direction and one link only', () => {
	const key = randomBytes(32);
	const token = 'AAAAAAAAAAAAAAAAAAAAAA';
	const text = sealJson(key, { ok: true, form: { title: 'Ąžuolas 🌳' } }, replyContext(token));
	assert.deepEqual(openJson(key, text, replyContext(token)), { ok: true, form: { title: 'Ąžuolas 🌳' } });
	assert.equal(openJson(key, text, answerContext(token)), undefined, 'a reply is no answer');
	assert.equal(openJson(key, text, replyContext('BBBBBBBBBBBBBBBBBBBBBB')), undefined, "nor another link's");
	assert.equal(openJson(key, 'not base64!', replyContext(token)), undefined);
	assert.notEqual(sealJson(key, 1, 'x'), sealJson(key, 1, 'x'), 'a new nonce every time');
	assert.deepEqual(readKey(toBase64Url(key)), Uint8Array.from(key));
	assert.equal(readKey('short'), null);
});
