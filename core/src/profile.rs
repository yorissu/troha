//! Profiles on file: a plain JSON file of goals and meals to start a data file
//! with (or add to one), e.g. the same set on a new device. `troha --load-profile <file>`
//! loads one into the first profile.
//!
//!   {
//!     "meals": [{ "id", "name", "groups", … }],
//!     "goals": [{ "id", "name", "about", "links", "meal", "input", … }]
//!   }
//!
//! Goals once held "activities" of their own: such a file is turned away (a data file of
//! that time is converted by the UI as it opens it, but a list added to one already
//! converted would be lost).
//!
//! Only "id" and the name are needed; the UI fills in the rest (see ui/lib/schema.js).
//! Items whose id is in the data already are left as they are, so loading twice adds
//! nothing. The file itself is plain JSON: delete it once it's loaded.

use serde_json::{Map, Value};

use crate::vault::{Result, Vault};

const LISTS: [&str; 2] = ["meals", "goals"];

/// Whether the file is of the old kind (goals holding activities): see above.
pub fn has_activities(profile: &Value) -> bool {
	profile.get("activities").and_then(Value::as_array).is_some_and(|list| !list.is_empty())
}

/// Adds the profile's meals and goals to the vault, which must be unlocked.
/// @returns how many of each were added, in LISTS' order.
pub fn load(vault: &mut Vault, profile: &Value) -> Result<[usize; 2]> {
	let mut data = match vault.read()? {
		Value::Object(map) => map,
		_ => Map::new(),
	};
	let added = LISTS.map(|key| merge(&mut data, profile.get(key), key));
	vault.write_data(&Value::Object(data))?;
	Ok(added)
}

/// Adds each new item of `items` (by id) to data[key], a list. @returns how many.
fn merge(data: &mut Map<String, Value>, items: Option<&Value>, key: &str) -> usize {
	let Some(items) = items.and_then(Value::as_array) else { return 0 };
	// Anything but a list there is left as it is (never replaced, losing what's in it).
	let Some(list) = data.entry(key).or_insert_with(|| Value::Array(Vec::new())).as_array_mut() else { return 0 };
	let mut count = 0;
	for item in items {
		let Some(id) = item.get("id").and_then(Value::as_str).filter(|id| is_id(id)) else { continue };
		if list.iter().any(|known| known.get("id").and_then(Value::as_str) == Some(id)) {
			continue;
		}
		list.push(item.clone());
		count += 1;
	}
	count
}

/// As ui/lib/schema.js has it: 1 to 40 letters, digits, "_" or "-".
fn is_id(id: &str) -> bool {
	(1..=40).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

#[cfg(test)]
mod tests {
	use super::*;
	use serde_json::json;

	#[test]
	fn items_are_added_once_by_id() {
		let mut data = Map::new();
		let goals = json!([
			{ "id": "g1", "name": "Walk" },
			{ "id": "g1", "name": "Again" },
			{ "name": "no id" },
			{ "id": "not an id!", "name": "bad id" },
		]);
		assert_eq!(merge(&mut data, Some(&goals), "goals"), 1);
		assert_eq!(data["goals"], json!([{ "id": "g1", "name": "Walk" }]));
		assert_eq!(merge(&mut data, Some(&goals), "goals"), 0);
		data.insert("meals".into(), json!({ "kept": true }));
		assert_eq!(merge(&mut data, Some(&goals), "meals"), 0);
		assert_eq!(data["meals"], json!({ "kept": true }));
	}
}
