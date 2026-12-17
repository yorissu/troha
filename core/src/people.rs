//! People: several people on one device, each like a Troha of their own. Nothing is
//! shared: each has their own data file, PIN, recovery key and device secret (so one
//! person's recovery, which makes a new secret, never locks out another). One is open at
//! a time; switching closes the one before (locked: its keys forgotten).
//!
//! The first person is the one Troha always had: their file stays where it was
//! (`<data>/troha.vault`), their secret in the keyring's old entry. Each other person
//! has `<data>/people/<id>/` and `<config>/people/<id>/`, and the keyring entry
//! "device-secret:<id>".
//!
//! `people.vault` (next to the first person's file) lists them, with the name and picture
//! each shows on the picker, and who was open last. It's sealed with a key from a device
//! secret of its own (the keyring's "device-secret:list"), so the picker can show it
//! before any PIN, and a copied disk shows nothing, not even who uses Troha. (Anyone at
//! the screen sees the picker, of course.) If it can't be opened (that secret is gone),
//! the list is rebuilt from the folders: every profile is still there, without its name
//! and picture.

use std::fs;
use std::path::{Path, PathBuf};

use data_encoding::BASE64;
use serde::{Deserialize, Serialize};

use crate::crypto::{self, Key};
use crate::device_secret::{DeviceSecret, ACCOUNT};
use crate::vault::{Vault, VaultError};

pub const MAIN: &str = "main";
const LIST_FILE: &str = "people.vault";
/// (Its tag and its key's label keep the app's old name, TrohaNext: changed, the list already kept wouldn't open.)
const LIST_FORMAT: &str = "trohanext-people";
const LIST_SECRET_DIR: &str = "list";
const PEOPLE_DIR: &str = "people";
const MAX_PEOPLE: usize = 8;
pub const MAX_NAME: usize = 24;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Person {
	pub id: String,
	/// What the picker calls them (null: "Me" for the first, "Person 2"…).
	pub name: Option<String>,
	/// Their picture on the picker: one of Troha's icons ("pic_cat"…; null: the plain one).
	#[serde(default)]
	pub icon: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct List {
	pub people: Vec<Person>,
	pub current: String,
}

pub struct People {
	data_dir: PathBuf,
	config_dir: PathBuf,
	use_keyring: bool,
	pub list: List,
}

#[derive(Debug, thiserror::Error)]
pub enum PeopleError {
	#[error("there's no such person")]
	Unknown,
	#[error("at most {MAX_PEOPLE} people")]
	TooMany,
	#[error("another profile is called that")]
	NameTaken,
	#[error("only someone who hasn't set up yet can be taken off")]
	SetUp,
	#[error("only the profile that's open can change its name and picture")]
	NotOpen,
	#[error("{0}")]
	Io(String),
}

impl From<std::io::Error> for PeopleError {
	fn from(error: std::io::Error) -> Self {
		PeopleError::Io(error.to_string())
	}
}

impl Serialize for PeopleError {
	fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
		serializer.serialize_str(&self.to_string())
	}
}

impl People {
	/// The list as kept (or, if it can't be opened, the profiles found in the folders;
	/// or just the first person, if there's none yet).
	pub fn load(data_dir: &Path, config_dir: &Path, use_keyring: bool) -> People {
		// Each secret there is (the keyring's, the file's): the one that opens it.
		let kept = fs::read(data_dir.join(LIST_FILE)).ok().and_then(|bytes| {
			list_secret(config_dir, use_keyring).load_all().into_iter().find_map(|(secret, _)| open_list(&bytes, &secret))
		});
		let mut list = kept.unwrap_or_else(|| List { people: found_in(data_dir), current: MAIN.into() });
		if !list.people.iter().any(|person| person.id == MAIN) {
			list.people.insert(0, Person { id: MAIN.into(), name: None, icon: None });
		}
		list.people.retain(|person| valid_id(&person.id));
		if !list.people.iter().any(|person| person.id == list.current) {
			list.current = MAIN.into();
		}
		People { data_dir: data_dir.to_path_buf(), config_dir: config_dir.to_path_buf(), use_keyring, list }
	}

	/// A person's data folder, config folder and keyring entry.
	fn places(&self, id: &str) -> (PathBuf, PathBuf, String) {
		if id == MAIN {
			return (self.data_dir.clone(), self.config_dir.clone(), ACCOUNT.into());
		}
		(self.data_dir.join(PEOPLE_DIR).join(id), self.config_dir.join(PEOPLE_DIR).join(id), format!("{ACCOUNT}:{id}"))
	}

	/// Opens a person's vault (locked).
	pub fn open(&self, id: &str) -> Result<Vault, VaultError> {
		let (data, config, account) = self.places(id);
		Vault::open(&data, DeviceSecret::for_person(&config, self.use_keyring, account))
	}

	/// Who's open now (kept for next time).
	pub fn set_current(&mut self, id: &str) -> Result<(), PeopleError> {
		if !self.list.people.iter().any(|person| person.id == id) {
			return Err(PeopleError::Unknown);
		}
		self.list.current = id.into();
		self.save()
	}

	/// The id of the person named `name` (any case), if there's one.
	pub fn find(&self, name: &str) -> Option<String> {
		let name = name.trim().to_lowercase();
		self.list.people.iter().find(|person| person.name.as_deref().map(str::to_lowercase) == Some(name.clone())).map(|person| person.id.clone())
	}

	/// No two profiles share a name (any case): the picker tells them apart by it.
	fn check_name(&self, id: &str, name: Option<&str>) -> Result<(), PeopleError> {
		let Some(name) = name.map(str::to_lowercase) else { return Ok(()) };
		let taken = self.list.people.iter().any(|person| person.id != id && person.name.as_deref().map(str::to_lowercase) == Some(name.clone()));
		if taken { Err(PeopleError::NameTaken) } else { Ok(()) }
	}

	/// Someone new (not set up yet): their id.
	pub fn add(&mut self, name: Option<String>, icon: Option<String>) -> Result<String, PeopleError> {
		if self.list.people.len() >= MAX_PEOPLE {
			return Err(PeopleError::TooMany);
		}
		let bytes = crypto::random::<5>().map_err(|error| PeopleError::Io(error.to_string()))?;
		let id = format!("p{}", data_encoding::BASE32_NOPAD.encode(&bytes).to_lowercase());
		let name = tidy(name);
		self.check_name(&id, name.as_deref())?;
		self.list.people.push(Person { id: id.clone(), name, icon: icon_id(icon) });
		self.save()?;
		Ok(id)
	}

	/// A person's name and picture (each null: none).
	pub fn update(&mut self, id: &str, name: Option<String>, icon: Option<String>) -> Result<(), PeopleError> {
		let name = tidy(name);
		self.check_name(id, name.as_deref())?;
		let person = self.list.people.iter_mut().find(|person| person.id == id).ok_or(PeopleError::Unknown)?;
		person.name = name;
		person.icon = icon_id(icon);
		self.save()
	}

	/// Takes off someone who never set up (e.g. "Back" on their setup): their folders go.
	/// Never the first person, nor anyone with a data file.
	pub fn remove_unset(&mut self, id: &str) -> Result<(), PeopleError> {
		if id == MAIN {
			return Err(PeopleError::SetUp);
		}
		// Only someone on the list: their folders are the ones to go (never a path made up of `id`).
		if !self.list.people.iter().any(|person| person.id == id) {
			return Err(PeopleError::Unknown);
		}
		let (data, config, _) = self.places(id);
		if fs::exists(data.join(crate::vault::FILE_NAME))? {
			return Err(PeopleError::SetUp);
		}
		self.list.people.retain(|person| person.id != id);
		if self.list.current == id {
			self.list.current = MAIN.into();
		}
		self.save()?;
		let _ = fs::remove_dir_all(data);
		let _ = fs::remove_dir_all(config);
		Ok(())
	}

	/// The list for the page: each person with whether they've set up yet.
	pub fn summary(&self) -> serde_json::Value {
		let people: Vec<_> = self.list.people.iter().map(|person| {
			let (data, _, _) = self.places(&person.id);
			serde_json::json!({ "id": person.id, "name": person.name, "icon": person.icon, "setUp": data.join(crate::vault::FILE_NAME).exists() })
		}).collect();
		serde_json::json!({ "people": people, "current": self.list.current, "max": MAX_PEOPLE })
	}

	/// Forgets every person's device secret, and the list's (uninstalling with the data).
	pub fn forget_secrets(&self) {
		list_secret(&self.config_dir, self.use_keyring).forget();
		for person in &self.list.people {
			let (_, config, account) = self.places(&person.id);
			DeviceSecret::for_person(&config, self.use_keyring, account).forget();
		}
	}

	fn save(&self) -> Result<(), PeopleError> {
		let secrets = list_secret(&self.config_dir, self.use_keyring);
		let secret = match secrets.load() {
			Some((secret, _)) => secret,
			None => secrets.create().map_err(|error| PeopleError::Io(error.to_string()))?.0,
		};
		let plain = zeroize::Zeroizing::new(serde_json::to_vec(&self.list).map_err(|error| PeopleError::Io(error.to_string()))?);
		let sealed = crypto::seal(&list_key(&secret), &plain, LIST_FORMAT).map_err(|error| PeopleError::Io(error.to_string()))?;
		let file = serde_json::json!({ "format": LIST_FORMAT, "version": 1, "sealed": BASE64.encode(&sealed) });
		crate::vault::save_privately(&self.data_dir, LIST_FILE, file.to_string().as_bytes()).map_err(|error| PeopleError::Io(error.to_string()))
	}
}

/// The list's own device secret.
fn list_secret(config_dir: &Path, use_keyring: bool) -> DeviceSecret {
	DeviceSecret::for_person(&config_dir.join(LIST_SECRET_DIR), use_keyring, format!("{ACCOUNT}:list"))
}

fn list_key(secret: &Key) -> Key {
	crypto::derive(secret.as_ref(), LIST_FORMAT.as_bytes(), "trohanext/people")
}

fn open_list(bytes: &[u8], secret: &Key) -> Option<List> {
	let file: serde_json::Value = serde_json::from_slice(bytes).ok()?;
	if file.get("format")?.as_str()? != LIST_FORMAT {
		return None;
	}
	let sealed = BASE64.decode(file.get("sealed")?.as_str()?.as_bytes()).ok()?;
	let plain = crypto::open(&list_key(secret), &sealed, LIST_FORMAT).ok()?;
	serde_json::from_slice(&plain).ok()
}

/// The profiles there are, from the folders (the list couldn't be opened): no names or pictures.
fn found_in(data_dir: &Path) -> Vec<Person> {
	let mut ids: Vec<String> = fs::read_dir(data_dir.join(PEOPLE_DIR))
		.map(|entries| entries.filter_map(|entry| entry.ok()?.file_name().into_string().ok()).collect())
		.unwrap_or_default();
	ids.retain(|id| valid_id(id) && id != MAIN && data_dir.join(PEOPLE_DIR).join(id).join(crate::vault::FILE_NAME).exists());
	ids.sort();
	std::iter::once(MAIN.to_string()).chain(ids).map(|id| Person { id, name: None, icon: None }).collect()
}

fn valid_id(id: &str) -> bool {
	id == MAIN || (id.len() <= 16 && id.starts_with('p') && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit()))
}

/// A picture's id as kept: "pic_" and a short lowercase name (the page knows which exist), else none.
fn icon_id(icon: Option<String>) -> Option<String> {
	icon.filter(|icon| icon.len() <= 24 && icon.starts_with("pic_") && icon[4..].bytes().all(|b| b.is_ascii_lowercase() || b == b'_') && icon.len() > 4)
}

fn tidy(name: Option<String>) -> Option<String> {
	let name = name?.split_whitespace().collect::<Vec<_>>().join(" ");
	let name: String = name.chars().take(MAX_NAME).collect();
	(!name.is_empty()).then_some(name)
}

// ---------- Commands ----------

use std::sync::Mutex;
use tauri::{AppHandle, Manager};

use crate::commands::VaultState;

pub struct PeopleState(pub Mutex<People>);

fn with<T>(app: &AppHandle, work: impl FnOnce(&mut People) -> Result<T, PeopleError>) -> Result<T, PeopleError> {
	let state = app.state::<PeopleState>();
	let mut people = state.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
	work(&mut people)
}

/// Who's on this device, and who's open: { people: [{ id, name, setUp }], current }.
#[tauri::command]
pub async fn people_list(app: AppHandle) -> Result<serde_json::Value, PeopleError> {
	with(&app, |people| Ok(people.summary()))
}

/// Opens another person (locked; or their setup, if they haven't). The one before is
/// closed: locked, and every phone link forgotten (they were theirs).
#[tauri::command]
pub async fn people_switch(app: AppHandle, id: String) -> Result<(), PeopleError> {
	let handle = app.clone();
	tauri::async_runtime::spawn_blocking(move || {
		with(&handle, |people| {
			if !people.list.people.iter().any(|person| person.id == id) {
				return Err(PeopleError::Unknown);
			}
			handle.state::<crate::hub::HubState>().0.forget_all();
			let vaults = handle.state::<VaultState>();
			vaults.replace(Err(VaultError::InUse)); // the old one's lock let go first
			vaults.replace(people.open(&id));
			people.set_current(&id)
		})
	})
	.await
	.map_err(|error| PeopleError::Io(error.to_string()))?
}

/// Someone new (not set up yet). @returns their id (switch to them to set up).
#[tauri::command]
pub async fn people_add(app: AppHandle, name: Option<String>, icon: Option<String>) -> Result<String, PeopleError> {
	with(&app, |people| people.add(name, icon))
}

/// A person's name and picture on the picker: only the profile that's open (unlocked, or
/// setting up), never another's from the picker.
#[tauri::command]
pub async fn people_update(app: AppHandle, id: String, name: Option<String>, icon: Option<String>) -> Result<(), PeopleError> {
	with(&app, |people| {
		let open = matches!(app.state::<VaultState>().state_name(), Some("unlocked" | "new"));
		if people.list.current != id || !open {
			return Err(PeopleError::NotOpen);
		}
		people.update(&id, name, icon)
	})
}

/// Takes off someone who never set up ("Back" on their setup). Switch away first.
#[tauri::command]
pub async fn people_remove_unset(app: AppHandle, id: String) -> Result<(), PeopleError> {
	with(&app, |people| {
		if people.list.current == id {
			return Err(PeopleError::SetUp);
		}
		people.remove_unset(&id)
	})
}

#[cfg(test)]
mod tests {
	use super::*;

	fn people(dir: &Path) -> People {
		People::load(&dir.join("data"), &dir.join("config"), false)
	}

	#[test]
	fn no_two_profiles_share_a_name() {
		let dir = tempfile::tempdir().unwrap();
		let mut people = people(dir.path());
		people.update(MAIN, Some("Ana".into()), None).unwrap();
		assert!(matches!(people.add(Some(" ana ".into()), None), Err(PeopleError::NameTaken)));
		let bo = people.add(Some("Bo".into()), None).unwrap();
		assert!(matches!(people.update(&bo, Some("ANA".into()), None), Err(PeopleError::NameTaken)));
		people.update(MAIN, Some("ana".into()), None).unwrap(); // their own name, in another case: fine
		people.update(&bo, None, None).unwrap(); // no name: fine
	}

	#[test]
	fn the_first_person_is_where_troha_always_kept_its_file() {
		let dir = tempfile::tempdir().unwrap();
		let people = people(dir.path());
		assert_eq!(people.list.people, vec![Person { id: MAIN.into(), name: None, icon: None }]);
		let (data, config, account) = people.places(MAIN);
		assert_eq!((data, config, account.as_str()), (dir.path().join("data"), dir.path().join("config"), ACCOUNT));
	}

	#[test]
	fn each_person_has_a_file_a_pin_and_a_secret_of_their_own() {
		let dir = tempfile::tempdir().unwrap();
		let mut people = people(dir.path());
		let ana = people.add(Some("  Ana  ".into()), Some("pic_fox".into())).unwrap();
		assert_eq!(people.list.people[1].name.as_deref(), Some("Ana"));
		assert_eq!(people.list.people[1].icon.as_deref(), Some("pic_fox"));
		people.update(&ana, Some("Ana".into()), Some("../etc".into())).unwrap();
		assert_eq!(people.list.people[1].icon, None, "only a picture id is kept");
		let (data, config, account) = people.places(&ana);
		assert!(data.ends_with(format!("people/{ana}")) && config.ends_with(format!("people/{ana}")) && account == format!("{ACCOUNT}:{ana}"));

		let mut me = people.open(MAIN).unwrap();
		me.create("2468").unwrap();
		drop(me);
		let mut her = people.open(&ana).unwrap();
		let her_key = her.create("1357").unwrap();
		drop(her);
		// Her recovery (a new device secret for her) leaves mine alone.
		let mut her = people.open(&ana).unwrap();
		her.recover(&her_key, "9753").unwrap();
		drop(her);
		let mut me = people.open(MAIN).unwrap();
		assert!(me.unlock("1357").is_err());
		me.unlock("2468").unwrap();
		let mut her = people.open(&ana).unwrap();
		her.unlock("9753").unwrap();
	}

	#[test]
	fn the_list_and_who_was_open_last_are_kept() {
		let dir = tempfile::tempdir().unwrap();
		let mut first = people(dir.path());
		let ana = first.add(None, None).unwrap();
		first.set_current(&ana).unwrap();
		let again = people(dir.path());
		assert_eq!(again.list.current, ana);
		assert_eq!(again.list.people.len(), 2);
		assert!(matches!(first.clone_set_unknown(), Err(PeopleError::Unknown)));
	}

	#[test]
	fn the_list_is_sealed_and_rebuilt_from_the_folders_if_it_cant_be_opened() {
		let dir = tempfile::tempdir().unwrap();
		let mut people = people(dir.path());
		people.update(MAIN, Some("Ana".into()), Some("pic_fox".into())).unwrap();
		let bo = people.add(Some("Bo".into()), Some("pic_rocket".into())).unwrap();
		people.open(&bo).unwrap().create("1357").unwrap();
		let raw = fs::read_to_string(dir.path().join("data").join(LIST_FILE)).unwrap();
		// As they'd be written plainly (quoted): a short name could turn up in base64 by chance.
		for word in ["\"Ana\"", "\"Bo\"", "pic_", &bo, "\"main\""] {
			assert!(!raw.contains(word), "{word} is in the list file");
		}
		assert_eq!(super::People::load(&dir.path().join("data"), &dir.path().join("config"), false).list.people[1].name.as_deref(), Some("Bo"));

		list_secret(&dir.path().join("config"), false).forget();
		let rebuilt = super::People::load(&dir.path().join("data"), &dir.path().join("config"), false);
		assert_eq!(rebuilt.list.people, vec![
			Person { id: MAIN.into(), name: None, icon: None },
			Person { id: bo, name: None, icon: None },
		]);
	}

	#[test]
	fn only_someone_never_set_up_can_be_taken_off() {
		let dir = tempfile::tempdir().unwrap();
		let mut people = people(dir.path());
		let ana = people.add(None, None).unwrap();
		let bo = people.add(None, None).unwrap();
		people.open(&bo).unwrap().create("1357").unwrap();
		assert!(matches!(people.remove_unset(&bo), Err(PeopleError::SetUp)));
		assert!(matches!(people.remove_unset(MAIN), Err(PeopleError::SetUp)));
		assert!(matches!(people.remove_unset("../.."), Err(PeopleError::Unknown)));
		people.remove_unset(&ana).unwrap();
		assert_eq!(people.list.people.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(), vec![MAIN, bo.as_str()]);
	}

	impl People {
		fn clone_set_unknown(&mut self) -> Result<(), PeopleError> {
			self.set_current("nobody")
		}
	}
}
