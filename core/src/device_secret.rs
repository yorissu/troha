
//! The device secret: 32 random bytes that never go into the data file. Every key that
//! opens the file is mixed with it, so a copied file is useless on any other machine,
//! however short the PIN (only the recovery key opens it without this secret).
//!
//! Kept in the system's keyring (Windows Credential Manager; on Linux the Secret
//! Service, e.g. GNOME Keyring or KWallet). Where there's no keyring (e.g. a bare
//! kiosk session), it's kept in a file only this user can read, in the app's
//! config folder, apart from the data; status() says which one is in use.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use zeroize::Zeroizing;

use crate::crypto::{self, Key, KEY_BYTES};

const SERVICE: &str = "troha";
/// The first person's keyring entry (as it always was); others' are "device-secret:<id>".
pub const ACCOUNT: &str = "device-secret";
const FILE_NAME: &str = "device_secret";

#[derive(Debug, thiserror::Error)]
pub enum SecretError {
	#[error("couldn't save the device secret: {0}")]
	Save(String),
	#[error("couldn't make the device secret: {0}")]
	Random(#[from] crypto::CryptoError),
}

/// Where the device secret is kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Place {
	Keyring,
	File,
}

/// Finds and keeps the device secret.
pub struct DeviceSecret {
	file: PathBuf,
	use_keyring: bool,
	/// The keyring entry's name: each person on the device has a secret of their own.
	account: String,
}

impl DeviceSecret {
	/// `config_dir`: the folder for the fallback file. `use_keyring`: false skips the
	/// keyring (tests, or TROHA_NO_KEYRING for a kiosk that has none).
	#[cfg(test)]
	pub fn new(config_dir: &Path, use_keyring: bool) -> Self {
		Self::for_person(config_dir, use_keyring, ACCOUNT.to_string())
	}

	/// A person's own secret (people.rs): its own file in `config_dir`, its own keyring
	/// entry (`account`). One person's recovery (a new secret) never touches another's.
	pub fn for_person(config_dir: &Path, use_keyring: bool, account: String) -> Self {
		DeviceSecret { file: config_dir.join(FILE_NAME), use_keyring, account }
	}

	/// The secret, and where it was found; None if there's none on this device.
	pub fn load(&self) -> Option<(Key, Place)> {
		self.load_all().into_iter().next()
	}

	/// Every secret this device has, the keyring's first. Usually one; two if the
	/// keyring was out of reach once and the file took over (the vault tries each).
	pub fn load_all(&self) -> Vec<(Key, Place)> {
		let mut found = Vec::new();
		if self.use_keyring {
			if let Some(secret) = keyring_entry(&self.account).ok().and_then(|entry| entry.get_secret().ok()).and_then(to_key) {
				found.push((secret, Place::Keyring));
			}
		}
		if let Some(secret) = fs::read(&self.file).ok().and_then(to_key) {
			found.push((secret, Place::File));
		}
		found
	}

	/// Makes a new secret and keeps it (the keyring if it works, else the file).
	/// Replaces any earlier one: only call this when setting up a new data file.
	pub fn create(&self) -> Result<(Key, Place), SecretError> {
		let secret = crypto::random_key()?;
		let place = self.store(&secret)?;
		Ok((secret, place))
	}

	/// Keeps `secret`. @returns where.
	pub fn store(&self, secret: &Key) -> Result<Place, SecretError> {
		if self.use_keyring {
			let saved = keyring_entry(&self.account).and_then(|entry| entry.set_secret(secret.as_ref()));
			if saved.is_ok() && self.load().is_some_and(|(back, _)| *back == **secret) {
				let _ = fs::remove_file(&self.file); // only one copy: no stale fallback file left behind
				return Ok(Place::Keyring);
			}
		}
		write_private(&self.file, secret.as_ref()).map_err(|error| SecretError::Save(error.to_string()))?;
		if self.use_keyring {
			// An older secret left in the keyring would be found first next time.
			if let Ok(entry) = keyring_entry(&self.account) {
				let _ = entry.delete_credential();
			}
		}
		Ok(Place::File)
	}

	/// Forgets the secret everywhere (uninstalling with the data).
	pub fn forget(&self) {
		if self.use_keyring {
			if let Ok(entry) = keyring_entry(&self.account) {
				let _ = entry.delete_credential();
			}
		}
		let _ = fs::remove_file(&self.file);
	}
}

fn keyring_entry(account: &str) -> keyring::Result<keyring::Entry> {
	keyring::Entry::new(SERVICE, account)
}

fn to_key(bytes: Vec<u8>) -> Option<Key> {
	let bytes = Zeroizing::new(bytes);
	let array: [u8; KEY_BYTES] = bytes.as_slice().try_into().ok()?;
	Some(Zeroizing::new(array))
}

/// Writes a file only this user can read (on Unix; on Windows the user's own profile
/// folder is private): a new file, flushed, then swapped in, so a power cut never
/// leaves half a secret.
fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
	let parent = path.parent().unwrap_or(Path::new("."));
	fs::create_dir_all(parent)?;
	let partial = parent.join(format!("{FILE_NAME}.partial"));
	let mut options = fs::OpenOptions::new();
	options.write(true).create(true).truncate(true);
	#[cfg(unix)]
	{
		use std::os::unix::fs::OpenOptionsExt;
		options.mode(0o600);
	}
	{
		let mut file = options.open(&partial)?;
		#[cfg(unix)]
		{
			use std::os::unix::fs::PermissionsExt;
			file.set_permissions(fs::Permissions::from_mode(0o600))?; // even if it was there already
		}
		file.write_all(bytes)?;
		file.sync_all()?;
	}
	fs::rename(&partial, path)?;
	#[cfg(unix)]
	if let Ok(folder) = fs::File::open(parent) {
		let _ = folder.sync_all();
	}
	Ok(())
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn the_file_fallback_keeps_and_forgets_the_secret() {
		let dir = tempfile::tempdir().unwrap();
		let store = DeviceSecret::new(dir.path(), false);
		assert!(store.load().is_none());
		let (secret, place) = store.create().unwrap();
		assert_eq!(place, Place::File);
		let (loaded, place) = store.load().unwrap();
		assert_eq!(*loaded, *secret);
		assert_eq!(place, Place::File);
		#[cfg(unix)]
		{
			use std::os::unix::fs::PermissionsExt;
			let mode = fs::metadata(dir.path().join(FILE_NAME)).unwrap().permissions().mode();
			assert_eq!(mode & 0o777, 0o600);
		}
		store.forget();
		assert!(store.load().is_none());
	}
}
