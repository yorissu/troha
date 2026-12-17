//! What the UI can ask the core for (invoke('vault_…') from @tauri-apps/api). Each
//! answers with its result, or fails with a VaultError ({reason, …}; see vault.rs).
//!
//! The work runs on a thread of its own (spawn_blocking): a PIN check (Argon2id, about
//! a second), a save to an SD card or a look at the system never holds up the window
//! or the other calls waiting their turn.

use std::sync::Mutex;

use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::device::{self, Device, DeviceError};
use crate::vault::{Status, Vault, VaultError};

/// The vault, or why it couldn't be opened (a damaged file: it's left as it is).
pub struct VaultState(Mutex<Result<Vault, VaultError>>);

impl VaultState {
	pub fn new(vault: Result<Vault, VaultError>) -> Self {
		VaultState(Mutex::new(vault))
	}

	/// Another person's vault in its place (people.rs). The one before is dropped: its
	/// keys forgotten, its file let go.
	pub fn replace(&self, vault: Result<Vault, VaultError>) {
		let mut guard = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
		*guard = vault;
	}

	/// The open profile's vault state ("new", "locked", "unlocked", "recovery"), or None (it couldn't be opened).
	pub fn state_name(&self) -> Option<&'static str> {
		self.with(|vault| Ok(vault.status().state)).ok()
	}

	fn with<T>(&self, work: impl FnOnce(&mut Vault) -> Result<T, VaultError>) -> Result<T, VaultError> {
		let mut guard = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
		match guard.as_mut() {
			Ok(vault) => work(vault),
			Err(error) => Err(clone_error(error)),
		}
	}
}

fn clone_error(error: &VaultError) -> VaultError {
	match error {
		VaultError::Damaged { detail } => VaultError::Damaged { detail: detail.clone() },
		VaultError::Io { detail } => VaultError::Io { detail: detail.clone() },
		VaultError::InUse => VaultError::InUse,
		other => VaultError::Damaged { detail: other.to_string() },
	}
}

type Answer<T> = Result<T, VaultError>;

/// Runs `work` on the vault, on a thread of its own.
async fn on_vault<T: Send + 'static>(app: AppHandle, work: impl FnOnce(&mut Vault) -> Answer<T> + Send + 'static) -> Answer<T> {
	tauri::async_runtime::spawn_blocking(move || app.state::<VaultState>().with(work))
		.await
		.map_err(|error| VaultError::Io { detail: error.to_string() })?
}

#[tauri::command]
pub async fn vault_status(app: AppHandle) -> Answer<Status> {
	on_vault(app, |vault| Ok(vault.status())).await
}

/// Sets up a new data file. @returns the recovery key (shown once).
#[tauri::command]
pub async fn vault_create(app: AppHandle, pin: String) -> Answer<String> {
	on_vault(app, move |vault| vault.create(&pin)).await
}

#[tauri::command]
pub async fn vault_unlock(app: AppHandle, pin: String) -> Answer<()> {
	on_vault(app, move |vault| vault.unlock(&pin)).await
}

#[tauri::command]
pub async fn vault_lock(app: AppHandle) -> Answer<()> {
	// Locked: no phone link reaches its things any more (the page asks too, but needn't).
	app.state::<crate::hub::HubState>().0.forget_private();
	on_vault(app, |vault| {
		vault.lock();
		Ok(())
	})
	.await
}

/// The data (unlocked only).
#[tauri::command]
pub async fn vault_read(app: AppHandle) -> Answer<Value> {
	on_vault(app, |vault| vault.read()).await
}

/// Replaces the data (unlocked only).
#[tauri::command]
pub async fn vault_write(app: AppHandle, data: Value) -> Answer<()> {
	on_vault(app, move |vault| vault.write_data(&data)).await
}

#[tauri::command]
pub async fn vault_change_pin(app: AppHandle, current: String, new: String) -> Answer<()> {
	on_vault(app, move |vault| vault.change_pin(&current, &new)).await
}

/// Checks the PIN while it's open (counted, with the waits after too many).
#[tauri::command]
pub async fn vault_check_pin(app: AppHandle, pin: String) -> Answer<()> {
	on_vault(app, move |vault| vault.check_pin(&pin)).await
}

/// Opens the data file with the recovery key, with a new PIN.
#[tauri::command]
pub async fn vault_recover(app: AppHandle, recovery_key: String, new_pin: String) -> Answer<()> {
	on_vault(app, move |vault| vault.recover(&recovery_key, &new_pin)).await
}

/// A new recovery key, with the PIN typed again (the old key stops working). @returns it (shown once).
#[tauri::command]
pub async fn vault_new_recovery_key(app: AppHandle, pin: String) -> Answer<String> {
	on_vault(app, move |vault| vault.new_recovery_key(&pin)).await
}

// ---------- The device ----------

/// The device's state, for the Device page.
#[tauri::command]
pub async fn device_status(app: AppHandle) -> Result<device::Status, DeviceError> {
	tauri::async_runtime::spawn_blocking(move || app.state::<Device>().status())
		.await
		.map_err(|error| DeviceError::Failed { detail: error.to_string() })?
}

/// Sets the screen's own brightness (0–1). May answer {reason: "not-implemented"}.
#[tauri::command]
pub async fn screen_brightness(level: f64) -> Result<(), DeviceError> {
	tauri::async_runtime::spawn_blocking(move || device::set_brightness(level))
		.await
		.map_err(|error| DeviceError::Failed { detail: error.to_string() })?
}

/// Turns the screen on or off. May answer {reason: "not-implemented"}.
#[tauri::command]
pub async fn screen_power(on: bool) -> Result<(), DeviceError> {
	device::set_screen_on(on)
}
