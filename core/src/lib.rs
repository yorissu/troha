
//! Troha's core: the part of the app outside the web view. The UI (ui/) calls it
//! through the commands in commands.rs.
//!
//!   crypto.rs          the cryptographic building blocks
//!   device_secret.rs   the secret that ties the data file to this device
//!   vault.rs           a profile's data file (all of it sealed under the PIN) and its keys
//!   people.rs          the profiles on this device (their list sealed too)
//!   hub.rs             the server for phones on the home network
//!   device.rs          the device: its state (for the widget) and its screen
//!   commands.rs        what the UI can ask for
//!
//! Where things are kept (Linux, then Windows):
//!   data file and backups   ~/.local/share/app.troha.board/   %APPDATA%\app.troha.board\
//!   device secret           the system keyring, or a file in ~/.config/app.troha.board/
//! TROHA_DATA_DIR puts the data file elsewhere (e.g. while developing), and
//! TROHA_NO_KEYRING=1 keeps the device secret in the file instead of the keyring.
//!
//! `troha --load-profile <file> [--person <name> [--picture pic_…]]` adds the goals
//! and meals in a JSON file (see profile.rs) to a profile's data file: the
//! first profile's, or the one named (made, with that picture, if there's none yet). It
//! asks for the PIN (or reads TROHA_PIN); with no data file yet, it makes one with that
//! PIN and prints its recovery key. Close Troha first: it would save its own copy over them.
//!
//! `troha --forget-device-secret` deletes the device secrets (every profile's) and exits (the uninstall
//! scripts use it when the data is deleted too): after that, only the recovery key
//! opens the data file or its backups.

mod commands;
mod crypto;
mod device;
mod device_secret;
mod hub;
mod people;
mod profile;
mod vault;

use std::path::PathBuf;

use tauri::Manager;

/// The app's id: its folders are named after it (keep it in step with tauri.conf.json).
const IDENTIFIER: &str = "app.troha.board";

pub fn run() {
	if std::env::args().any(|arg| arg == "--forget-device-secret") {
		forget_device_secret();
		return;
	}
	let args: Vec<String> = std::env::args().collect();
	if let Some(at) = args.iter().position(|arg| arg == "--load-profile") {
		std::process::exit(match load_profile(args.get(at + 1)) {
			Ok(()) => 0,
			Err(error) => {
				eprintln!("{error}");
				1
			}
		});
	}
	let mut builder = tauri::Builder::default();
	// One Troha at a time on the real data file: two would save over each other.
	// Starting it again brings the one that's running to the front instead. (With
	// TROHA_DATA_DIR, e.g. trying things out or testing, each has a file of its own.)
	if std::env::var_os("TROHA_DATA_DIR").is_none() {
		builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
			if let Some(window) = app.get_webview_window("main") {
				let _ = window.unminimize();
				let _ = window.show();
				let _ = window.set_focus();
			}
		}));
	}
	builder
		.setup(|app| {
			let paths = app.path();
			let data_dir = std::env::var_os("TROHA_DATA_DIR").map(PathBuf::from).map_or_else(|| paths.app_data_dir(), Ok)?;
			let config_dir = match std::env::var_os("TROHA_DATA_DIR") {
				Some(dir) => PathBuf::from(dir).join("config"),
				None => paths.app_config_dir()?,
			};
			let people = people::People::load(&data_dir, &config_dir, use_keyring());
			app.manage(device::Device::new(&data_dir));
			app.manage(commands::VaultState::new(people.open(&people.list.current.clone())));
			app.manage(people::PeopleState(std::sync::Mutex::new(people)));
			hub::manage(app.handle());
			Ok(())
		})
		.invoke_handler(tauri::generate_handler![
			commands::vault_status,
			commands::vault_create,
			commands::vault_unlock,
			commands::vault_lock,
			commands::vault_read,
			commands::vault_write,
			commands::vault_change_pin,
			commands::vault_recover,
			commands::vault_new_recovery_key,
			commands::vault_check_pin,
			commands::device_status,
			commands::screen_brightness,
			commands::screen_power,
			hub::hub_start,
			hub::hub_stop,
			hub::hub_status,
			hub::hub_link,
			hub::hub_forget,
			hub::hub_forget_private,
			hub::hub_reply,
			people::people_list,
			people::people_switch,
			people::people_add,
			people::people_update,
			people::people_remove_unset,
		])
		.run(tauri::generate_context!())
		.expect("Troha couldn't start");
}

/// Whether the device secret goes in the keyring. The keyring has one entry for the
/// whole device, so it's only for the real data file: a TROHA_DATA_DIR one keeps its
/// secret in its own folder (else setting it up would replace the real file's secret).
fn use_keyring() -> bool {
	std::env::var_os("TROHA_NO_KEYRING").is_none() && std::env::var_os("TROHA_DATA_DIR").is_none()
}

/// The data folder and the config folder, as Tauri's own would be found (for the
/// command-line tasks, which run without Tauri).
fn folders() -> Result<(PathBuf, PathBuf), String> {
	if let Some(dir) = std::env::var_os("TROHA_DATA_DIR") {
		let dir = PathBuf::from(dir);
		return Ok((dir.clone(), dir.join("config")));
	}
	let data = dirs::data_dir().ok_or("No data folder found")?.join(IDENTIFIER);
	let config = dirs::config_dir().ok_or("No config folder found")?.join(IDENTIFIER);
	Ok((data, config))
}

/// Deletes the device secret (keyring and file).
fn forget_device_secret() {
	match folders() {
		Ok((data_dir, config_dir)) => {
			people::People::load(&data_dir, &config_dir, use_keyring()).forget_secrets();
			println!("Forgot this device's secrets (everyone's)");
		}
		Err(error) => eprintln!("{error}"),
	}
}

/// The PIN, typed at the terminal without showing it (where the terminal lets that be turned off).
fn read_pin() -> Result<zeroize::Zeroizing<String>, String> {
	use std::io::IsTerminal;
	eprint!("PIN: ");
	let hide = std::io::stdin().is_terminal() && cfg!(unix);
	let stty = |setting: &str| std::process::Command::new("stty").arg(setting).stdin(std::process::Stdio::inherit()).status();
	if hide {
		let _ = stty("-echo");
	}
	let mut line = zeroize::Zeroizing::new(String::new());
	let read = std::io::stdin().read_line(&mut line);
	if hide {
		let _ = stty("echo");
		eprintln!();
	}
	read.map_err(|error| error.to_string())?;
	Ok(zeroize::Zeroizing::new(line.trim().to_owned()))
}

/// `--load-profile <file>`: see the top of this file.
fn load_profile(path: Option<&String>) -> Result<(), String> {
	let path = path.ok_or("Which file? troha --load-profile <file>")?;
	let text = std::fs::read_to_string(path).map_err(|error| format!("Couldn't read {path}: {error}"))?;
	let profile: serde_json::Value = serde_json::from_str(&text).map_err(|error| format!("{path} isn't JSON: {error}"))?;
	if profile::has_activities(&profile) {
		return Err(format!("{path} has \"activities\": goals hold their own instructions, links, meal and value now (see profile.rs)"));
	}
	let (data_dir, config_dir) = folders()?;
	let args: Vec<String> = std::env::args().collect();
	let after = |flag: &str| args.iter().position(|arg| arg == flag).and_then(|at| args.get(at + 1)).cloned();
	let mut people = people::People::load(&data_dir, &config_dir, use_keyring());
	let id = match after("--person") {
		None => people::MAIN.to_owned(),
		Some(name) => match people.find(&name) {
			Some(id) => id,
			None => {
				let id = people.add(Some(name.clone()), after("--picture")).map_err(|error| format!("Couldn't add {name}: {error:?}"))?;
				println!("Added the profile {name}");
				id
			}
		},
	};
	let mut vault = people.open(&id).map_err(|error| error.to_string())?;
	let pin = match std::env::var("TROHA_PIN") {
		Ok(pin) => zeroize::Zeroizing::new(pin),
		Err(_) => read_pin()?,
	};
	if vault.status().state == "new" {
		let recovery = vault.create(&pin).map_err(|error| error.to_string())?;
		println!("Made a new data file for this profile");
		println!("Recovery key (write it down; it's shown only now): {recovery}");
	} else {
		vault.unlock(&pin).map_err(|error| error.to_string())?;
	}
	let added = profile::load(&mut vault, &profile).map_err(|error| error.to_string())?;
	println!("Added {} meals and {} goals", added[0], added[1]);
	println!("{path} is plain text, readable by anyone: delete it now that it's in the sealed file.");
	Ok(())
}
