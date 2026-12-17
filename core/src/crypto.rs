
//! The cryptographic building blocks, and nothing else (the vault decides what they protect).
//!
//!   seal / open       AES-256-GCM, each value tied to what it is (its `context`), so a
//!                     sealed value can't be moved to another place in the file and still open
//!   derive            HKDF-SHA256: one key for each purpose, from a secret
//!   stretch_pin       Argon2id: makes every PIN guess cost time and memory
//!   recovery keys     160 random bits, written as 8 groups of 4 letters and digits

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::{Algorithm, Argon2, Block, Params, Version};
use hkdf::Hkdf;
use sha2::Sha256;
use zeroize::Zeroizing;

pub const KEY_BYTES: usize = 32;
pub const NONCE_BYTES: usize = 12;
pub const SALT_BYTES: usize = 16;
const RECOVERY_BYTES: usize = 20; // 160 bits: 32 base32 characters
const RECOVERY_GROUP: usize = 4;

/// A 256-bit key, wiped from memory when dropped.
pub type Key = Zeroizing<[u8; KEY_BYTES]>;

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum CryptoError {
	#[error("a sealed value didn't open (wrong key, wrong place, or it was changed)")]
	Open,
	#[error("the system's random number generator failed")]
	Random,
	#[error("the PIN stretching failed: {0}")]
	Stretch(String),
	#[error("that isn't a recovery key")]
	RecoveryFormat,
}

/// `N` random bytes from the operating system.
pub fn random<const N: usize>() -> Result<[u8; N], CryptoError> {
	let mut bytes = [0u8; N];
	getrandom::fill(&mut bytes).map_err(|_| CryptoError::Random)?;
	Ok(bytes)
}

pub fn random_key() -> Result<Key, CryptoError> {
	Ok(Zeroizing::new(random::<KEY_BYTES>()?))
}

/// `plain` encrypted and authenticated with `key`, tied to `context`: nonce, then ciphertext and tag.
pub fn seal(key: &[u8; KEY_BYTES], plain: &[u8], context: &str) -> Result<Vec<u8>, CryptoError> {
	let nonce_bytes = random::<NONCE_BYTES>()?;
	let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| CryptoError::Open)?;
	let nonce = Nonce::try_from(&nonce_bytes[..]).map_err(|_| CryptoError::Open)?;
	let sealed = cipher
		.encrypt(&nonce, Payload { msg: plain, aad: context.as_bytes() })
		.map_err(|_| CryptoError::Open)?;
	let mut out = Vec::with_capacity(NONCE_BYTES + sealed.len());
	out.extend_from_slice(&nonce_bytes);
	out.extend_from_slice(&sealed);
	Ok(out)
}

/// Undoes seal(). Fails if the key or context is wrong, or anything was changed.
pub fn open(key: &[u8; KEY_BYTES], sealed: &[u8], context: &str) -> Result<Zeroizing<Vec<u8>>, CryptoError> {
	if sealed.len() < NONCE_BYTES {
		return Err(CryptoError::Open);
	}
	let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| CryptoError::Open)?;
	let nonce = Nonce::try_from(&sealed[..NONCE_BYTES]).map_err(|_| CryptoError::Open)?;
	cipher
		.decrypt(&nonce, Payload { msg: &sealed[NONCE_BYTES..], aad: context.as_bytes() })
		.map(Zeroizing::new)
		.map_err(|_| CryptoError::Open)
}

/// A key for one purpose (`info`), from a secret and a salt.
pub fn derive(secret: &[u8], salt: &[u8], info: &str) -> Key {
	let hkdf = Hkdf::<Sha256>::new(Some(salt), secret);
	let mut key = Zeroizing::new([0u8; KEY_BYTES]);
	hkdf.expand(info.as_bytes(), key.as_mut()).expect("32 bytes is a valid HKDF-SHA256 length");
	key
}

/// How hard Argon2id works on each PIN guess.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct StretchCost {
	pub memory_kib: u32,
	pub iterations: u32,
	pub parallelism: u32,
}

impl StretchCost {
	/// About a second on a small ARM board: slow for guessing, fine for unlocking.
	pub const DEFAULT: StretchCost = StretchCost { memory_kib: 64 * 1024, iterations: 3, parallelism: 1 };
	/// For tests only: fast.
	#[cfg(test)]
	pub const FAST: StretchCost = StretchCost { memory_kib: 64, iterations: 1, parallelism: 1 };
}

/// The PIN stretched with Argon2id (32 bytes). Alone it's guessable (a PIN is short);
/// the vault always mixes it with the device secret before using it.
pub fn stretch_pin(pin: &str, salt: &[u8], cost: StretchCost) -> Result<Key, CryptoError> {
	let params = Params::new(cost.memory_kib, cost.iterations, cost.parallelism, Some(KEY_BYTES))
		.map_err(|error| CryptoError::Stretch(error.to_string()))?;
	// Its working memory is ours, to be wiped after: its last blocks alone give the result.
	let mut memory = Zeroizing::new(Vec::new());
	memory.try_reserve_exact(params.block_count()).map_err(|_| CryptoError::Stretch("not enough memory".into()))?;
	memory.resize(params.block_count(), Block::new());
	let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
	let mut out = Zeroizing::new([0u8; KEY_BYTES]);
	argon
		.hash_password_into_with_memory(pin.as_bytes(), salt, out.as_mut(), memory.as_mut_slice())
		.map_err(|error| CryptoError::Stretch(error.to_string()))?;
	Ok(out)
}

// ---------- Recovery keys ----------

/// A new recovery key: (the bytes, the text the person writes down, e.g. "ABCD-EFGH-…").
pub fn new_recovery_key() -> Result<(Zeroizing<Vec<u8>>, String), CryptoError> {
	let bytes = Zeroizing::new(random::<RECOVERY_BYTES>()?.to_vec());
	let text = Zeroizing::new(data_encoding::BASE32_NOPAD.encode(&bytes));
	let mut grouped = String::with_capacity(text.len() + text.len() / RECOVERY_GROUP);
	for (at, letter) in text.chars().enumerate() {
		if at > 0 && at % RECOVERY_GROUP == 0 {
			grouped.push('-');
		}
		grouped.push(letter);
	}
	Ok((bytes, grouped))
}

/// A typed recovery key's bytes. Forgiving: any case, spaces or dashes, and the
/// digits people type for look-alike letters (0 for O, 1 for I, 8 for B; base32 has no 0, 1 or 8).
pub fn parse_recovery_key(text: &str) -> Result<Zeroizing<Vec<u8>>, CryptoError> {
	let cleaned: Zeroizing<String> = Zeroizing::new(text
		.chars()
		.filter(|c| c.is_ascii_alphanumeric())
		.map(|c| match c.to_ascii_uppercase() {
			'0' => 'O',
			'1' => 'I',
			'8' => 'B',
			other => other,
		})
		.collect());
	let bytes = Zeroizing::new(data_encoding::BASE32_NOPAD.decode(cleaned.as_bytes()).map_err(|_| CryptoError::RecoveryFormat)?);
	if bytes.len() != RECOVERY_BYTES {
		return Err(CryptoError::RecoveryFormat);
	}
	Ok(bytes)
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn seal_opens_only_with_its_key_and_context() {
		let key = random_key().unwrap();
		let other = random_key().unwrap();
		let sealed = seal(&key, b"weight 74.2", "entry:1").unwrap();
		assert_eq!(&open(&key, &sealed, "entry:1").unwrap()[..], b"weight 74.2");
		assert_eq!(open(&other, &sealed, "entry:1"), Err(CryptoError::Open));
		assert_eq!(open(&key, &sealed, "entry:2"), Err(CryptoError::Open));
	}

	#[test]
	fn a_changed_byte_is_noticed() {
		let key = random_key().unwrap();
		let mut sealed = seal(&key, b"hello", "x").unwrap();
		let last = sealed.len() - 1;
		sealed[last] ^= 1;
		assert_eq!(open(&key, &sealed, "x"), Err(CryptoError::Open));
		assert_eq!(open(&key, &[1, 2, 3], "x"), Err(CryptoError::Open));
	}

	#[test]
	fn stretching_depends_on_pin_and_salt() {
		let a = stretch_pin("1234", b"salt-salt-salt-1", StretchCost::FAST).unwrap();
		let b = stretch_pin("1234", b"salt-salt-salt-1", StretchCost::FAST).unwrap();
		let c = stretch_pin("1235", b"salt-salt-salt-1", StretchCost::FAST).unwrap();
		let d = stretch_pin("1234", b"salt-salt-salt-2", StretchCost::FAST).unwrap();
		assert_eq!(*a, *b);
		assert_ne!(*a, *c);
		assert_ne!(*a, *d);
	}

	#[test]
	fn recovery_keys_read_back_forgivingly() {
		let (bytes, text) = new_recovery_key().unwrap();
		assert_eq!(text.len(), 8 * 4 + 7);
		assert_eq!(parse_recovery_key(&text).unwrap(), bytes);
		let sloppy = text.to_lowercase().replace('-', " ");
		assert_eq!(parse_recovery_key(&sloppy).unwrap(), bytes);
		assert_eq!(parse_recovery_key("ABCD"), Err(CryptoError::RecoveryFormat));
	}
}
