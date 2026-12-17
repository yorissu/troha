
//! The vault: one profile's data file (troha.vault), and the keys that open it.
//!
//! Everything in it is sealed under the PIN: there's nothing to read without it (no
//! titles, no schedules, no colours, not even how many goals there are). What's in the
//! clear is only what the PIN pad needs before the PIN: how long the PIN is, its salt
//! and stretch cost, and the wrong-try count.
//!
//! Keys (none of them stored in the clear):
//!   data key      random; sealed with a key from (Argon2id(PIN) + device secret), and with
//!                 one from the recovery key
//!   device check  a few bytes sealed with a key from the device secret alone, so Troha can
//!                 tell before the PIN whether this device's secret fits (else: recovery)
//!
//! The PIN guard: from the FREE_TRIES-th wrong PIN on, each makes the next try wait,
//! FIRST_WAIT_SECONDS at first and twice as long each time (at most MAX_WAIT_SECONDS).
//! Each try is counted (and saved) before the PIN is even checked.
//!
//! Saving writes a new file and swaps it in, so a crash never leaves half a file; the
//! first save of each day keeps the previous file in backups/ (the last BACKUPS_KEPT days,
//! as sealed as the file itself). While a Vault is open it holds a lock on the folder, so
//! no other Troha (or the command line) can save over it.
//!
//! What it protects against, honestly: a copied data file alone opens only with the
//! recovery key. A copy of the whole device (the file and the device secret, e.g. a
//! stolen SD card) is as strong as the PIN: each guess costs one Argon2id run, so a
//! 4-digit PIN falls in minutes on a fast computer, 6 digits in hours, 8 in weeks.
//!
//! Making a new recovery key, or recovering with one, gives everything new keys, so an
//! old recovery key or PIN can't open the file as it is from then on (old backups
//! still open the way they did).

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use data_encoding::BASE64;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use zeroize::Zeroizing;

use crate::crypto::{self, CryptoError, Key, StretchCost, KEY_BYTES, SALT_BYTES};
use crate::device_secret::{DeviceSecret, Place};

pub const FILE_NAME: &str = "troha.vault";
const BACKUP_DIR: &str = "backups";
const BACKUPS_KEPT: usize = 14;
/// (Its tag, and the labels its keys are made with below, keep the name the app had
/// when it was TrohaNext: changed, no file made until then would open.)
const FORMAT: &str = "trohanext-vault";
const VERSION: u32 = 2;

pub const PIN_MIN_LENGTH: usize = 4;
pub const PIN_MAX_LENGTH: usize = 8;
const JOKE_PIN: &str = "0000"; // can't be set; tried, it gets a "nice try" and isn't counted
const FREE_TRIES: u32 = 3;
const FIRST_WAIT_SECONDS: u64 = 60;
const MAX_WAIT_SECONDS: u64 = 60 * 60;
const LOCK_FILE: &str = "troha.lock";
const MAX_DATA_BYTES: usize = 64 * 1024 * 1024;
const DEVICE_CHECK: &[u8] = b"this device";
/// The most a file may ask Argon2id for (a damaged or doctored one could ask for terabytes).
const MAX_STRETCH: StretchCost = StretchCost { memory_kib: 1024 * 1024, iterations: 16, parallelism: 8 };

/// What went wrong, as the UI gets it: {"reason": "...", ...}.
#[derive(Debug, thiserror::Error, Serialize, PartialEq, Eq)]
#[serde(tag = "reason", rename_all = "kebab-case", rename_all_fields = "camelCase")]
pub enum VaultError {
	#[error("there's no data file yet")]
	NoVault,
	#[error("there's a data file already")]
	Exists,
	#[error("this needs the PIN")]
	Locked,
	#[error("this device can't open the data file: it needs the recovery key")]
	NeedsRecovery,
	#[error("wrong PIN")]
	Wrong { wait_seconds: u64 },
	#[error("too many wrong PINs: wait")]
	Wait { wait_seconds: u64 },
	#[error("nice try")]
	NiceTry,
	#[error("a PIN is 4 to 8 digits, and not 0000")]
	BadPin,
	#[error("that recovery key doesn't open this data file")]
	BadRecoveryKey,
	#[error("the data file is damaged: {detail}")]
	Damaged { detail: String },
	#[error("couldn't read or write the data file: {detail}")]
	Io { detail: String },
	#[error("another Troha has this data file open")]
	InUse,
	#[error("that's too much to keep")]
	TooBig,
}

impl From<std::io::Error> for VaultError {
	fn from(error: std::io::Error) -> Self {
		VaultError::Io { detail: error.to_string() }
	}
}

impl From<crypto::CryptoError> for VaultError {
	fn from(error: crypto::CryptoError) -> Self {
		VaultError::Damaged { detail: error.to_string() }
	}
}

impl From<crate::device_secret::SecretError> for VaultError {
	fn from(error: crate::device_secret::SecretError) -> Self {
		VaultError::Io { detail: error.to_string() }
	}
}

pub type Result<T> = std::result::Result<T, VaultError>;

// ---------- The file ----------

/// troha.vault, as stored (JSON; binary values in base64).
#[derive(Debug, Clone, Serialize, Deserialize)]
struct VaultFile {
	format: String,
	version: u32,
	id: String,
	pin: PinRecord,
	keys: WrappedKeys,
	data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PinRecord {
	length: usize,          // the PIN pad checks as soon as this many digits are typed
	salt: String,
	cost: StretchCost,
	failures: u32,
	wait_until: u64,        // unix seconds; no PIN may be tried before then
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WrappedKeys {
	data_by_pin: String,
	data_by_recovery: String,
	device_check: String,
}

// ---------- The vault ----------

/// What the UI is told about the vault.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Status {
	/// "new" (no file yet), "locked", "unlocked", or "recovery" (this device can't open it).
	pub state: &'static str,
	pub pin_length: Option<usize>,
	pub wait_seconds: u64,
	/// Where the device secret is kept ("keyring" or "file"), once there is one.
	pub secret_place: Option<Place>,
}

enum State {
	Missing,
	NeedsRecovery(VaultFile),
	/// `secret`: the device secret that fits it (the PIN's key needs it too).
	Locked { file: VaultFile, secret: Key, place: Place },
	Unlocked { file: VaultFile, data_key: Key, secret: Key, place: Place },
}

pub struct Vault {
	dir: PathBuf,
	secrets: DeviceSecret,
	cost: StretchCost,
	state: State,
	now: fn() -> u64,
	_lock: fs::File, // held while open: no other Troha saves over this one
}

impl Vault {
	/// Opens the vault in `dir` (locked), with the device secret from `secrets`.
	/// A file that's there but can't be read is an error: it's never replaced by a new one.
	pub fn open(dir: &Path, secrets: DeviceSecret) -> Result<Vault> {
		Vault::open_with(dir, secrets, StretchCost::DEFAULT, unix_now)
	}

	fn open_with(dir: &Path, secrets: DeviceSecret, cost: StretchCost, now: fn() -> u64) -> Result<Vault> {
		make_private_dir(dir)?;
		let lock = fs::OpenOptions::new().create(true).truncate(false).write(true).open(dir.join(LOCK_FILE))?;
		lock.try_lock().map_err(|error| match error {
			fs::TryLockError::WouldBlock => VaultError::InUse,
			fs::TryLockError::Error(error) => error.into(),
		})?;
		let mut vault = Vault { dir: dir.to_path_buf(), secrets, cost, state: State::Missing, now, _lock: lock };
		vault.state = vault.load_state()?;
		Ok(vault)
	}

	fn load_state(&self) -> Result<State> {
		let path = self.path();
		// Only "not there" means new: a file that can't be looked at (no permission, a
		// drive not mounted yet) is an error, never a reason to set up a new one.
		if !fs::exists(&path)? {
			return Ok(State::Missing);
		}
		let raw: serde_json::Value = serde_json::from_slice(&fs::read(&path)?)
			.map_err(|error| VaultError::Damaged { detail: error.to_string() })?;
		// Another kind of file, or another version of this one: said plainly (an older
		// Troha's file (before TrohaNext) has a different shape, so it's checked before the rest).
		let (format, version) = (raw["format"].as_str().unwrap_or(""), raw["version"].as_u64().unwrap_or(0));
		if format == "troha-vault" || (format == FORMAT && version < u64::from(VERSION)) {
			return Err(VaultError::Damaged { detail: "it was made by an older Troha, before everything was sealed under the PIN: this one can't open it".into() });
		}
		if format != FORMAT || version != u64::from(VERSION) {
			return Err(VaultError::Damaged { detail: format!("not a {FORMAT} version {VERSION} file") });
		}
		let file: VaultFile = serde_json::from_value(raw).map_err(|error| VaultError::Damaged { detail: error.to_string() })?;
		let cost = file.pin.cost;
		if cost.memory_kib > MAX_STRETCH.memory_kib || cost.iterations > MAX_STRETCH.iterations || cost.parallelism > MAX_STRETCH.parallelism
			|| !(PIN_MIN_LENGTH..=PIN_MAX_LENGTH).contains(&file.pin.length)
		{
			return Err(VaultError::Damaged { detail: "its PIN record is out of bounds".into() });
		}
		// Each secret this device has (the keyring's, the file's): the one that fits it.
		for (secret, place) in self.secrets.load_all() {
			let fits = decode(&file.keys.device_check)
				.ok()
				.and_then(|sealed| crypto::open(&device_key(&secret, &file.id), &sealed, &context(&file.id, "device-check")).ok())
				.is_some_and(|plain| plain.as_slice() == DEVICE_CHECK);
			if fits {
				return Ok(State::Locked { file, secret, place });
			}
		}
		Ok(State::NeedsRecovery(file)) // no secret, another device's, or a new one
	}

	fn path(&self) -> PathBuf {
		self.dir.join(FILE_NAME)
	}

	pub fn status(&self) -> Status {
		let now = (self.now)();
		let (state, file, place) = match &self.state {
			State::Missing => ("new", None, None),
			State::NeedsRecovery(file) => ("recovery", Some(file), None),
			State::Locked { file, place, .. } => ("locked", Some(file), Some(*place)),
			State::Unlocked { file, place, .. } => ("unlocked", Some(file), Some(*place)),
		};
		Status {
			state,
			pin_length: file.map(|file| file.pin.length),
			wait_seconds: file.map_or(0, |file| wait_left(file, now)),
			secret_place: place,
		}
	}

	/// Sets up a new vault with `pin` (unlocked, its data empty: {}).
	/// @returns the recovery key's text, to be shown once and written down.
	pub fn create(&mut self, pin: &str) -> Result<String> {
		if !matches!(self.state, State::Missing) {
			return Err(VaultError::Exists);
		}
		check_new_pin(pin)?;
		let id = BASE64.encode(&crypto::random::<16>()?);
		// The secret this device has already, if any (replacing it would cut off any
		// other file it opens, e.g. one on a drive that isn't mounted right now).
		let (secret, place) = match self.secrets.load_all().into_iter().next() {
			Some(found) => found,
			None => self.secrets.create()?,
		};
		let (recovery, recovery_text) = crypto::new_recovery_key()?;
		let sealed = seal_file(&id, pin, self.cost, &secret, &recovery, &Value::Object(Default::default()))?;
		self.write(&sealed.file)?;
		self.state = sealed.unlocked(secret, place);
		Ok(recovery_text)
	}

	/// Unlocks it with the PIN. Already unlocked, the PIN is still checked (and counted):
	/// a wrong one never passes.
	pub fn unlock(&mut self, pin: &str) -> Result<()> {
		let (mut file, secret, place) = match std::mem::replace(&mut self.state, State::Missing) {
			State::Locked { file, secret, place } => (file, secret, place),
			other => {
				self.state = other;
				return self.check_pin(pin);
			}
		};
		match try_pin(&self.dir, (self.now)(), &mut file, pin, &secret) {
			Ok(data_key) => {
				self.state = State::Unlocked { file, data_key, secret, place };
				Ok(())
			}
			Err(error) => {
				self.state = State::Locked { file, secret, place }; // with the try counted
				Err(error)
			}
		}
	}

	/// Locks it again (its key is wiped from memory).
	pub fn lock(&mut self) {
		let state = std::mem::replace(&mut self.state, State::Missing);
		self.state = match state {
			State::Unlocked { file, secret, place, .. } => State::Locked { file, secret, place },
			other => other,
		};
	}

	/// The data (unlocked only).
	pub fn read(&self) -> Result<Value> {
		let State::Unlocked { file, data_key, .. } = &self.state else {
			return Err(self.not_unlocked());
		};
		open_json(data_key, &file.data, &context(&file.id, "data"))
	}

	/// Replaces the data (unlocked only).
	pub fn write_data(&mut self, data: &Value) -> Result<()> {
		let State::Unlocked { file, data_key, .. } = &mut self.state else {
			return Err(self.not_unlocked());
		};
		let mut next = file.clone();
		next.data = seal_json(data_key, data, &context(&next.id, "data"))?;
		if next.data.len() > MAX_DATA_BYTES {
			return Err(VaultError::TooBig);
		}
		write_file(&self.dir, &next)?;
		*file = next;
		Ok(())
	}

	/// A new PIN (unlocked, with the current PIN typed again).
	pub fn change_pin(&mut self, current: &str, new: &str) -> Result<()> {
		check_new_pin(new)?;
		let now = (self.now)();
		let State::Unlocked { file, data_key, secret, .. } = &mut self.state else {
			return Err(self.not_unlocked());
		};
		try_pin(&self.dir, now, file, current, secret)?; // counted (and saved), right or wrong
		let mut next = file.clone();
		rewrap_pin(&mut next, new, self.cost, secret, data_key)?;
		write_file(&self.dir, &next)?;
		*file = next;
		Ok(())
	}

	/// Checks the PIN while unlocked (a private goal opened, say): counted like any try,
	/// with the same waits after too many. Nothing else changes.
	pub fn check_pin(&mut self, pin: &str) -> Result<()> {
		let now = (self.now)();
		let State::Unlocked { file, secret, .. } = &mut self.state else {
			return Err(self.not_unlocked());
		};
		try_pin(&self.dir, now, file, pin, secret).map(|_| ())
	}

	/// Opens the vault with the recovery key and sets a new PIN: for a forgotten PIN, or
	/// on a device without the secret (a new one is made). Leaves it unlocked.
	pub fn recover(&mut self, recovery_text: &str, new_pin: &str) -> Result<()> {
		check_new_pin(new_pin)?;
		let file = match &self.state {
			State::Missing => return Err(VaultError::NoVault),
			State::NeedsRecovery(file) | State::Locked { file, .. } | State::Unlocked { file, .. } => file.clone(),
		};
		let recovery = crypto::parse_recovery_key(recovery_text).map_err(|_| VaultError::BadRecoveryKey)?;
		let data_key = open_key(&recovery_key(&recovery, &file.id), &file.keys.data_by_recovery, &context(&file.id, "data-key-recovery"))
			.map_err(|_| VaultError::BadRecoveryKey)?;
		let data = open_json(&data_key, &file.data, &context(&file.id, "data"))?;

		let (secret, place) = match &self.state {
			State::Locked { secret, place, .. } | State::Unlocked { secret, place, .. } => (secret.clone(), *place),
			_ => self.secrets.create()?, // this device's secret doesn't fit it: a new one
		};
		let sealed = seal_file(&file.id, new_pin, self.cost, &secret, &recovery, &data)?;
		self.write(&sealed.file)?;
		self.state = sealed.unlocked(secret, place);
		Ok(())
	}

	/// A new recovery key (unlocked, with the PIN typed again), and new keys for
	/// everything: the old recovery key opens nothing from now on. @returns its text.
	pub fn new_recovery_key(&mut self, pin: &str) -> Result<String> {
		let now = (self.now)();
		let State::Unlocked { file, data_key, secret, place } = &mut self.state else {
			return Err(self.not_unlocked());
		};
		try_pin(&self.dir, now, file, pin, secret)?; // counted (and saved), right or wrong
		let data = open_json(data_key, &file.data, &context(&file.id, "data"))?;
		let (recovery, text) = crypto::new_recovery_key()?;
		let sealed = seal_file(&file.id, pin, self.cost, secret, &recovery, &data)?;
		write_file(&self.dir, &sealed.file)?;
		let (secret, place) = (secret.clone(), *place);
		self.state = sealed.unlocked(secret, place);
		Ok(text)
	}

	/// Why it can't do what needs it unlocked.
	fn not_unlocked(&self) -> VaultError {
		match self.state {
			State::Missing => VaultError::NoVault,
			State::NeedsRecovery(_) => VaultError::NeedsRecovery,
			State::Locked { .. } | State::Unlocked { .. } => VaultError::Locked,
		}
	}

	fn write(&self, file: &VaultFile) -> Result<()> {
		write_file(&self.dir, file)
	}
}

// ---------- Keys ----------

fn context(id: &str, purpose: &str) -> String {
	format!("trohanext/v{VERSION}/{id}/{purpose}")
}

fn device_key(secret: &Key, id: &str) -> Key {
	crypto::derive(secret.as_ref(), id.as_bytes(), "trohanext/device")
}

/// The key the PIN opens: the stretched PIN and the device secret together, so neither
/// alone is enough: a copied file without the device's secret can't be guessed through,
/// however short the PIN (with the secret too, it's as strong as the PIN: see the top).
fn pin_key(pin: &str, salt: &[u8], cost: StretchCost, secret: &Key, id: &str) -> Result<Key> {
	let stretched = crypto::stretch_pin(pin, salt, cost)?;
	let mut both = Zeroizing::new([0u8; 2 * KEY_BYTES]);
	both[..KEY_BYTES].copy_from_slice(stretched.as_ref());
	both[KEY_BYTES..].copy_from_slice(secret.as_ref());
	Ok(crypto::derive(both.as_ref(), id.as_bytes(), "trohanext/pin"))
}

fn recovery_key(recovery: &[u8], id: &str) -> Key {
	crypto::derive(recovery, id.as_bytes(), "trohanext/recovery")
}

/// Counts the try (saved before the PIN is even checked), then checks the PIN.
/// @returns the data key if it's right.
fn try_pin(dir: &Path, now: u64, file: &mut VaultFile, pin: &str, secret: &Key) -> Result<Key> {
	// Never longer than the longest wait from now (the clock may have been set back).
	file.pin.wait_until = file.pin.wait_until.min(now + MAX_WAIT_SECONDS);
	if file.pin.wait_until > now {
		return Err(VaultError::Wait { wait_seconds: file.pin.wait_until - now });
	}
	if pin == JOKE_PIN {
		return Err(VaultError::NiceTry);
	}
	// Counted, and the wait it would earn saved, before checking: a crash or a quick
	// second try can't slip past it.
	file.pin.failures = file.pin.failures.saturating_add(1);
	if file.pin.failures >= FREE_TRIES {
		let doublings = (file.pin.failures - FREE_TRIES).min(10);
		file.pin.wait_until = now + (FIRST_WAIT_SECONDS << doublings).min(MAX_WAIT_SECONDS);
	}
	write_file(dir, file)?;

	let salt = decode(&file.pin.salt)?;
	let opened = if is_pin_shaped(pin) {
		let key = pin_key(pin, &salt, file.pin.cost, secret, &file.id)?;
		open_key(&key, &file.keys.data_by_pin, &context(&file.id, "data-key")).ok()
	} else {
		None
	};
	match opened {
		Some(data_key) => {
			file.pin.failures = 0;
			file.pin.wait_until = 0;
			write_file(dir, file)?;
			Ok(data_key)
		}
		None => Err(VaultError::Wrong { wait_seconds: file.pin.wait_until.saturating_sub(now) }),
	}
}

/// A file sealed with a new data key, and that key.
struct Sealed {
	file: VaultFile,
	data_key: Key,
}

impl Sealed {
	fn unlocked(self, secret: Key, place: Place) -> State {
		State::Unlocked { file: self.file, data_key: self.data_key, secret, place }
	}
}

/// Seals `data` in a file with a new data key and salt, wrapped for the PIN (with the
/// device `secret`) and the recovery key, and the device check. The PIN guard starts afresh.
fn seal_file(id: &str, pin: &str, cost: StretchCost, secret: &Key, recovery: &[u8], data: &Value) -> Result<Sealed> {
	let data_key = crypto::random_key()?;
	let salt = crypto::random::<SALT_BYTES>()?;
	let pin_key = pin_key(pin, &salt, cost, secret, id)?;
	let file = VaultFile {
		format: FORMAT.into(),
		version: VERSION,
		id: id.to_owned(),
		pin: PinRecord { length: pin.len(), salt: BASE64.encode(&salt), cost, failures: 0, wait_until: 0 },
		keys: WrappedKeys {
			data_by_pin: wrap_key(&pin_key, &data_key, &context(id, "data-key"))?,
			data_by_recovery: wrap_key(&recovery_key(recovery, id), &data_key, &context(id, "data-key-recovery"))?,
			device_check: BASE64.encode(&crypto::seal(&device_key(secret, id), DEVICE_CHECK, &context(id, "device-check"))?),
		},
		data: seal_json(&data_key, data, &context(id, "data"))?,
	};
	Ok(Sealed { file, data_key })
}

/// How long until a PIN may be tried, seconds (never more than the longest wait).
fn wait_left(file: &VaultFile, now: u64) -> u64 {
	file.pin.wait_until.saturating_sub(now).min(MAX_WAIT_SECONDS)
}

/// A new salt and PIN for the data key; the PIN guard starts afresh.
fn rewrap_pin(file: &mut VaultFile, pin: &str, cost: StretchCost, secret: &Key, data_key: &Key) -> Result<()> {
	let salt = crypto::random::<SALT_BYTES>()?;
	let key = pin_key(pin, &salt, cost, secret, &file.id)?;
	file.keys.data_by_pin = wrap_key(&key, data_key, &context(&file.id, "data-key"))?;
	file.pin = PinRecord { length: pin.len(), salt: BASE64.encode(&salt), cost, failures: 0, wait_until: 0 };
	Ok(())
}

fn wrap_key(with: &Key, key: &Key, context: &str) -> Result<String> {
	Ok(BASE64.encode(&crypto::seal(with, key.as_ref(), context)?))
}

fn open_key(with: &Key, wrapped: &str, context: &str) -> Result<Key> {
	let bytes = crypto::open(with, &decode(wrapped)?, context)?;
	let array: [u8; KEY_BYTES] = bytes.as_slice().try_into().map_err(|_| VaultError::from(CryptoError::Open))?;
	Ok(Zeroizing::new(array))
}

fn seal_json(key: &Key, value: &Value, context: &str) -> Result<String> {
	let plain = Zeroizing::new(serde_json::to_vec(value).map_err(|error| VaultError::Damaged { detail: error.to_string() })?);
	Ok(BASE64.encode(&crypto::seal(key, &plain, context)?))
}

fn open_json(key: &Key, sealed: &str, context: &str) -> Result<Value> {
	let plain = crypto::open(key, &decode(sealed)?, context)?;
	serde_json::from_slice(&plain).map_err(|error| VaultError::Damaged { detail: error.to_string() })
}

fn decode(text: &str) -> Result<Vec<u8>> {
	BASE64.decode(text.as_bytes()).map_err(|error| VaultError::Damaged { detail: error.to_string() })
}

fn is_pin_shaped(pin: &str) -> bool {
	(PIN_MIN_LENGTH..=PIN_MAX_LENGTH).contains(&pin.len()) && pin.bytes().all(|b| b.is_ascii_digit())
}

fn check_new_pin(pin: &str) -> Result<()> {
	if is_pin_shaped(pin) && pin != JOKE_PIN { Ok(()) } else { Err(VaultError::BadPin) }
}

// ---------- Saving ----------

/// Writes the file safely: a new file, flushed to disk, then swapped in. The first save
/// of each day keeps the file as it was in backups/.
fn write_file(dir: &Path, file: &VaultFile) -> Result<()> {
	make_private_dir(dir)?;
	let path = dir.join(FILE_NAME);
	if fs::exists(&path)? {
		// A backup is a spare: if it can't be made, the save itself still goes ahead.
		if let Err(error) = back_up_once_today(dir, &path) {
			eprintln!("Troha: couldn't keep today's backup: {error}");
		}
	}
	let bytes = serde_json::to_vec(file).map_err(|error| VaultError::Damaged { detail: error.to_string() })?;
	swap_in(dir, &path, &bytes)
}

/// Writes `bytes` as `dir`/`name` the way the data file is: in a folder and a file only
/// this user can open, whole or not at all (people.rs keeps its list this way too).
pub(crate) fn save_privately(dir: &Path, name: &str, bytes: &[u8]) -> Result<()> {
	make_private_dir(dir)?;
	swap_in(dir, &dir.join(name), bytes)
}

/// Writes `bytes` to a new file next to `path`, flushed to disk, then swaps it in.
fn swap_in(dir: &Path, path: &Path, bytes: &[u8]) -> Result<()> {
	let mut partial = path.as_os_str().to_owned();
	partial.push(".partial");
	let partial = PathBuf::from(partial);
	{
		let mut out = private_file(&partial)?;
		out.write_all(bytes)?;
		out.sync_all()?;
	}
	fs::rename(&partial, path)?;
	#[cfg(unix)]
	if let Ok(folder) = fs::File::open(dir) {
		let _ = folder.sync_all(); // the swap itself reaches the disk
	}
	Ok(())
}

fn back_up_once_today(dir: &Path, path: &Path) -> Result<()> {
	let backups = dir.join(BACKUP_DIR);
	let today = backups.join(format!("troha_{}.vault", civil_date(unix_now())));
	if fs::exists(&today)? {
		return Ok(());
	}
	make_private_dir(&backups)?;
	swap_in(&backups, &today, &fs::read(path)?)?; // whole, or not at all
	let mut kept: Vec<PathBuf> = fs::read_dir(&backups)?
		.filter_map(|entry| entry.ok().map(|entry| entry.path()))
		.filter(|path| path.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with("troha_") && name.ends_with(".vault")))
		.collect();
	kept.sort(); // the names sort by date
	let excess = kept.len().saturating_sub(BACKUPS_KEPT);
	for old in kept.drain(..excess) {
		let _ = fs::remove_file(old);
	}
	Ok(())
}

/// A folder only this user can open (on Unix; Windows profile folders are private already).
fn make_private_dir(dir: &Path) -> Result<()> {
	let mut builder = fs::DirBuilder::new();
	builder.recursive(true);
	#[cfg(unix)]
	{
		use std::os::unix::fs::DirBuilderExt;
		builder.mode(0o700);
	}
	Ok(builder.create(dir)?)
}

/// A new file (or emptied) only this user can read.
fn private_file(path: &Path) -> Result<fs::File> {
	let mut options = fs::OpenOptions::new();
	options.write(true).create(true).truncate(true);
	#[cfg(unix)]
	{
		use std::os::unix::fs::OpenOptionsExt;
		options.mode(0o600);
	}
	Ok(options.open(path)?)
}

fn unix_now() -> u64 {
	SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_secs())
}

/// "YYYY-MM-DD" (UTC) of a unix time (Howard Hinnant's days-to-civil algorithm).
fn civil_date(seconds: u64) -> String {
	let days = (seconds / 86_400) as i64 + 719_468;
	let era = days.div_euclid(146_097);
	let day_of_era = days - era * 146_097;
	let year_of_era = (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
	let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
	let mp = (5 * day_of_year + 2) / 153;
	let day = day_of_year - (153 * mp + 2) / 5 + 1;
	let month = if mp < 10 { mp + 3 } else { mp - 9 };
	let year = year_of_era + era * 400 + i64::from(month <= 2);
	format!("{year:04}-{month:02}-{day:02}")
}

#[cfg(test)]
mod tests {
	use super::*;
	use serde_json::json;
	use std::sync::atomic::{AtomicU64, Ordering};

	static CLOCK: AtomicU64 = AtomicU64::new(1_800_000_000);

	fn clock() -> u64 {
		CLOCK.load(Ordering::SeqCst)
	}

	fn vault_in(dir: &Path) -> Vault {
		Vault::open_with(dir, DeviceSecret::new(&dir.join("config"), false), StretchCost::FAST, clock).unwrap()
	}

	fn new_vault(dir: &Path) -> (Vault, String) {
		let mut vault = vault_in(dir);
		let recovery = vault.create("2468").unwrap();
		(vault, recovery)
	}

	#[test]
	fn a_new_vault_opens_locked_and_unlocks_with_the_pin() {
		let dir = tempfile::tempdir().unwrap();
		assert_eq!(vault_in(dir.path()).status().state, "new");
		let (mut vault, _) = new_vault(dir.path());
		vault.write_data(&json!({"goals": [{"id": "g1", "name": "Weigh yourself"}]})).unwrap();
		drop(vault);

		let mut vault = vault_in(dir.path());
		assert_eq!(vault.status(), Status { state: "locked", pin_length: Some(4), wait_seconds: 0, secret_place: Some(Place::File) });
		assert_eq!(vault.read(), Err(VaultError::Locked), "nothing at all reads without the PIN");
		assert_eq!(vault.write_data(&json!({})), Err(VaultError::Locked));

		vault.unlock("2468").unwrap();
		assert_eq!(vault.read().unwrap()["goals"][0]["name"], "Weigh yourself");
		assert_eq!(vault.unlock("1111"), Err(VaultError::Wrong { wait_seconds: 0 }), "open already, a wrong PIN still fails");
		vault.unlock("2468").unwrap();
		vault.lock();
		assert_eq!(vault.read(), Err(VaultError::Locked));
	}

	#[test]
	fn nothing_is_readable_in_the_file() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, _) = new_vault(dir.path());
		vault.write_data(&json!({"goals": [{"id": "goal-first", "name": "Weigh yourself", "color": "skyblue", "schedule": "every day"}], "weight": 74.25})).unwrap();
		let raw = fs::read_to_string(dir.path().join(FILE_NAME)).unwrap();
		// (Words long enough that the sealed text, random letters, never holds them by chance: "g1" would, now and then.)
		for word in ["Weigh", "74.25", "2468", "goal-first", "skyblue", "every day", "goals\""] {
			assert!(!raw.contains(word), "{word} is in the file");
		}
	}

	#[test]
	fn wrong_pins_are_counted_and_make_the_next_try_wait() {
		let dir = tempfile::tempdir().unwrap();
		new_vault(dir.path());
		let mut vault = vault_in(dir.path());
		assert_eq!(vault.unlock("1111"), Err(VaultError::Wrong { wait_seconds: 0 }));
		assert_eq!(vault.unlock("abc"), Err(VaultError::Wrong { wait_seconds: 0 }));
		assert_eq!(vault.unlock("0000"), Err(VaultError::NiceTry)); // not counted
		assert_eq!(vault.unlock("1112"), Err(VaultError::Wrong { wait_seconds: 60 }));
		assert_eq!(vault.unlock("2468"), Err(VaultError::Wait { wait_seconds: 60 })); // even the right one waits
		// The count survives a restart.
		drop(vault);
		let mut vault = vault_in(dir.path());
		assert_eq!(vault.status().wait_seconds, 60);

		CLOCK.fetch_add(61, Ordering::SeqCst);
		assert_eq!(vault.unlock("1113"), Err(VaultError::Wrong { wait_seconds: 120 }));
		CLOCK.fetch_add(121, Ordering::SeqCst);
		vault.unlock("2468").unwrap();
		assert_eq!(vault.status().wait_seconds, 0);
		vault.lock();
		assert_eq!(vault.unlock("1111"), Err(VaultError::Wrong { wait_seconds: 0 })); // free tries again
	}

	#[test]
	fn the_pin_is_checked_again_while_open_counted_like_any_try() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, _) = new_vault(dir.path());
		vault.check_pin("2468").unwrap();
		assert!(matches!(vault.check_pin("1111"), Err(VaultError::Wrong { .. })));
		assert!(matches!(vault.check_pin("1112"), Err(VaultError::Wrong { .. })));
		assert!(matches!(vault.check_pin("1113"), Err(VaultError::Wrong { wait_seconds }) if wait_seconds > 0));
		assert!(vault.read().is_ok(), "it stays open");
		vault.lock();
		assert!(matches!(vault.check_pin("2468"), Err(VaultError::Locked)), "only while open");
		drop(vault);
		let saved: VaultFile = serde_json::from_str(&fs::read_to_string(dir.path().join(FILE_NAME)).unwrap()).unwrap();
		assert_eq!(saved.pin.failures, 3, "the tries were saved");
	}

	#[test]
	fn the_file_does_not_open_on_another_device() {
		let dir = tempfile::tempdir().unwrap();
		new_vault(dir.path());
		DeviceSecret::new(&dir.path().join("config"), false).forget();
		let mut vault = vault_in(dir.path());
		assert_eq!(vault.status().state, "recovery");
		assert_eq!(vault.read(), Err(VaultError::NeedsRecovery));
		assert_eq!(vault.unlock("2468"), Err(VaultError::NeedsRecovery));
	}

	#[test]
	fn the_recovery_key_opens_it_anywhere_and_sets_a_new_pin() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, recovery) = new_vault(dir.path());
		vault.write_data(&json!({"kept": true})).unwrap();
		drop(vault);
		DeviceSecret::new(&dir.path().join("config"), false).forget();

		let mut vault = vault_in(dir.path());
		assert_eq!(vault.recover("AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH", "1357"), Err(VaultError::BadRecoveryKey));
		vault.recover(&recovery.to_lowercase(), "1357").unwrap();
		assert_eq!(vault.read().unwrap()["kept"], true);
		drop(vault);

		let mut vault = vault_in(dir.path()); // a new device secret was made: it opens normally now
		assert_eq!(vault.status().state, "locked");
		assert_eq!(vault.unlock("2468"), Err(VaultError::Wrong { wait_seconds: 0 }));
		vault.unlock("1357").unwrap();
	}

	#[test]
	fn changing_the_pin_needs_the_current_one() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, _) = new_vault(dir.path());
		assert_eq!(vault.change_pin("2468", "0000"), Err(VaultError::BadPin));
		assert_eq!(vault.change_pin("9999", "1357"), Err(VaultError::Wrong { wait_seconds: 0 }));
		vault.change_pin("2468", "135790").unwrap();
		vault.lock();
		assert_eq!(vault.status().pin_length, Some(6));
		vault.unlock("135790").unwrap();
	}

	#[test]
	fn a_new_recovery_key_needs_the_pin_and_replaces_every_key() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, old) = new_vault(dir.path());
		vault.write_data(&json!({"kept": true})).unwrap();
		let key_of = |vault: &Vault| match &vault.state {
			State::Unlocked { data_key, .. } => **data_key,
			_ => panic!("not unlocked"),
		};
		let before = key_of(&vault);

		assert_eq!(vault.new_recovery_key("1111"), Err(VaultError::Wrong { wait_seconds: 0 }));
		let new = vault.new_recovery_key("2468").unwrap();
		assert!(before != key_of(&vault));
		assert_eq!(vault.read().unwrap()["kept"], true);

		assert_eq!(vault.recover(&old, "1357"), Err(VaultError::BadRecoveryKey));
		vault.lock();
		vault.unlock("2468").unwrap(); // the PIN still works
		vault.recover(&new, "1357").unwrap();
		assert_eq!(vault.read().unwrap()["kept"], true);
	}

	#[test]
	fn a_second_troha_cant_open_the_same_folder() {
		let dir = tempfile::tempdir().unwrap();
		let (vault, _) = new_vault(dir.path());
		let second = Vault::open_with(dir.path(), DeviceSecret::new(&dir.path().join("config"), false), StretchCost::FAST, clock);
		assert!(matches!(second, Err(VaultError::InUse)));
		drop(vault);
		assert_eq!(vault_in(dir.path()).status().state, "locked");
	}

	#[test]
	fn a_new_vault_keeps_the_device_secret_there_is() {
		let dir = tempfile::tempdir().unwrap();
		let secrets = DeviceSecret::new(&dir.path().join("config"), false);
		let (before, _) = secrets.create().unwrap();
		new_vault(dir.path());
		let (after, _) = secrets.load().unwrap();
		assert_eq!(*before, *after);
	}

	#[test]
	fn a_wait_is_never_longer_than_the_longest_even_if_the_clock_went_back() {
		let dir = tempfile::tempdir().unwrap();
		new_vault(dir.path());
		let mut vault = vault_in(dir.path());
		if let State::Locked { file, .. } = &mut vault.state {
			file.pin.wait_until = clock() + 365 * 86_400; // set when the clock was a year ahead
		}
		assert_eq!(vault.status().wait_seconds, MAX_WAIT_SECONDS);
		assert_eq!(vault.unlock("2468"), Err(VaultError::Wait { wait_seconds: MAX_WAIT_SECONDS }));
	}

	#[test]
	fn a_damaged_or_older_file_is_an_error_and_is_left_alone() {
		let dir = tempfile::tempdir().unwrap();
		fs::write(dir.path().join(FILE_NAME), b"{ not json").unwrap();
		let result = Vault::open_with(dir.path(), DeviceSecret::new(dir.path(), false), StretchCost::FAST, clock);
		assert!(matches!(result, Err(VaultError::Damaged { .. })));
		assert_eq!(fs::read(dir.path().join(FILE_NAME)).unwrap(), b"{ not json");
	}

	#[test]
	fn the_first_save_of_a_day_keeps_a_backup() {
		let dir = tempfile::tempdir().unwrap();
		let (mut vault, _) = new_vault(dir.path());
		vault.write_data(&json!({"n": 1})).unwrap();
		vault.write_data(&json!({"n": 2})).unwrap();
		let backups: Vec<_> = fs::read_dir(dir.path().join(BACKUP_DIR)).unwrap().collect();
		assert_eq!(backups.len(), 1);
		assert!(!dir.path().join(format!("{FILE_NAME}.partial")).exists());
	}

	#[test]
	fn civil_dates() {
		assert_eq!(civil_date(0), "1970-01-01");
		assert_eq!(civil_date(951_782_400), "2000-02-29");
		assert_eq!(civil_date(1_798_675_200), "2026-12-31");
	}
}
