
//! The device Troha runs on: its state (for the small widget in the sidebar), and its
//! screen (brightness, and turning it off when nobody's around).
//!
//! The state is read from the system each time it's asked for (only while the Device
//! page is open); nothing is stored. What can't change while it runs (the host's name,
//! the system, the disk and sensors to read) is found once and kept.
//! Screen control depends on the hardware: what works here is done, the rest answers
//! NotImplemented (the UI says "TODO: not implemented yet") until it's written for
//! the real device.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use sysinfo::{Components, Disk, Disks, Pid, ProcessRefreshKind, ProcessesToUpdate, System, get_current_pid};

#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "reason", rename_all = "kebab-case", rename_all_fields = "camelCase")]
pub enum DeviceError {
	/// Not written for this device yet (see the TODOs below).
	#[error("not implemented yet: {feature}")]
	NotImplemented { feature: String },
	#[error("couldn't: {detail}")]
	Failed { detail: String },
}

fn todo(feature: &str) -> DeviceError {
	DeviceError::NotImplemented { feature: feature.into() }
}

/// What the widget shows. Anything the system doesn't tell is None.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
	pub host: Option<String>,
	pub os: Option<String>,
	/// 0–100, averaged over all cores since the last call.
	pub cpu: f32,
	/// Troha's own share of that (0–100): its process and its children (the web view's).
	pub troha_cpu: f32,
	pub memory_used: u64,
	pub memory_total: u64,
	/// Troha's own memory (its process and its children), bytes.
	pub troha_memory: u64,
	/// The disk the data is on.
	pub disk_used: Option<u64>,
	pub disk_total: Option<u64>,
	/// Troha's own on that disk: its data folder (the file, its backups) and the program, bytes.
	pub troha_disk: u64,
	/// The hottest sensor, °C.
	pub temperature: Option<f32>,
	pub uptime_seconds: Option<u64>,
}

/// Keeps the system's readings between calls (CPU use is measured between two of them).
pub struct Device {
	probe: Mutex<Option<Probe>>,
	data_dir: PathBuf,
}

/// What's read again each time, and what was found once.
struct Probe {
	system: System,
	disk: Option<Disk>, // the disk the data is on
	components: Option<Components>,
	host: Option<String>,
	os: Option<String>,
	program_size: u64,
}

impl Device {
	pub fn new(data_dir: &Path) -> Self {
		Device { probe: Mutex::new(None), data_dir: data_dir.to_path_buf() }
	}

	pub fn status(&self) -> Result<Status, DeviceError> {
		let mut guard = self.probe.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
		if guard.is_none() {
			*guard = Some(Probe::new(&self.data_dir)?);
		}
		let probe = guard.as_mut().expect("just made");
		let system = &mut probe.system;
		system.refresh_cpu_usage();
		system.refresh_memory();
		// Processes only, not each of their threads (thousands, on a desktop).
		system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_cpu().with_memory().without_tasks());
		let (troha_cpu, troha_memory) = own_usage(system);

		let temperature = probe.components.as_mut().and_then(|components| {
			components.iter_mut().for_each(|component| component.refresh());
			components.iter().filter_map(|component| component.temperature()).filter(|t| t.is_finite()).reduce(f32::max)
		});
		let (disk_used, disk_total) = match probe.disk.as_mut() {
			Some(disk) => {
				disk.refresh();
				(Some(disk.total_space().saturating_sub(disk.available_space())), Some(disk.total_space()))
			}
			None => (None, None),
		};

		Ok(Status {
			host: probe.host.clone(),
			os: probe.os.clone(),
			cpu: system.global_cpu_usage(),
			troha_cpu: troha_cpu.min(system.global_cpu_usage()),
			memory_used: system.used_memory(),
			memory_total: system.total_memory(),
			troha_memory: troha_memory.min(system.used_memory()),
			disk_used,
			disk_total,
			troha_disk: folder_size(&self.data_dir) + probe.program_size,
			temperature,
			uptime_seconds: System::uptime().ok(),
		})
	}
}

impl Probe {
	fn new(data_dir: &Path) -> Result<Probe, DeviceError> {
		// The disk whose mount point is the longest prefix of the data folder.
		let disk = Disks::new_with_refreshed_list().ok().and_then(|disks| {
			let found = disks
				.iter()
				.enumerate()
				.filter(|(_, disk)| data_dir.starts_with(disk.mount_point()))
				.max_by_key(|(_, disk)| disk.mount_point().as_os_str().len())
				.map(|(at, _)| at)?;
			Vec::from(disks).into_iter().nth(found)
		});
		Ok(Probe {
			system: System::new().map_err(failed)?,
			disk,
			components: Components::new_with_refreshed_list().ok(),
			host: System::host_name().ok(),
			os: System::long_os_version().ok(),
			program_size: std::env::current_exe().ok().and_then(|exe| fs::metadata(exe).ok()).map_or(0, |m| m.len()),
		})
	}
}

/// Troha's CPU (0–100, of the whole machine) and memory (bytes): its own process and
/// every process below it (WebKit runs the web view in child processes).
fn own_usage(system: &System) -> (f32, u64) {
	let Ok(me) = get_current_pid() else { return (0.0, 0) };
	let processes = system.processes();
	let ours = |pid: Pid| {
		let mut pid = pid;
		for _ in 0..64 {
			if pid == me {
				return true;
			}
			match processes.get(&pid).and_then(|process| process.parent()) {
				Some(parent) => pid = parent,
				None => return false,
			}
		}
		false
	};
	let cores = system.cpus().len().max(1) as f32; // a process's CPU is a share of one core
	processes
		.iter()
		// Threads are listed as processes too (with the whole process's memory): only the processes.
		.filter(|(pid, process)| process.thread_kind().is_none() && ours(**pid))
		.fold((0.0, 0), |(cpu, memory), (_, process)| (cpu + process.cpu_usage() / cores, memory + process.memory()))
}

/// The size of a folder and everything in it, bytes (0 if it can't be read).
fn folder_size(path: &Path) -> u64 {
	let Ok(entries) = fs::read_dir(path) else { return 0 };
	entries
		.filter_map(Result::ok)
		.map(|entry| match entry.file_type() {
			Ok(kind) if kind.is_dir() => folder_size(&entry.path()),
			Ok(kind) if kind.is_file() => entry.metadata().map_or(0, |m| m.len()),
			_ => 0,
		})
		.sum()
}

fn failed(error: impl std::fmt::Display) -> DeviceError {
	DeviceError::Failed { detail: error.to_string() }
}

// ---------- The screen ----------

/// Sets the screen's own brightness (0.0–1.0). The UI also dims its picture itself,
/// which works everywhere; this is the backlight, where it can be reached.
pub fn set_brightness(level: f64) -> Result<(), DeviceError> {
	let level = level.clamp(0.0, 1.0);
	#[cfg(target_os = "linux")]
	{
		// Laptops and DSI panels (e.g. the Raspberry Pi touch display) have a backlight
		// in /sys/class/backlight; the install script lets the app's user write to it.
		if let Some(backlight) = first_backlight() {
			let max: f64 = read_number(&backlight.join("max_brightness")).ok_or_else(|| failed("unreadable max_brightness"))?;
			let value = (max * level).round().max(1.0) as u64; // never fully off: that's set_screen_on's job
			return fs::write(backlight.join("brightness"), value.to_string()).map_err(failed);
		}
		// TODO: HDMI screens (like the Waveshare 15.6") have no backlight file. Their
		// brightness can be set over DDC/CI (`ddcutil setvcp 10 <0-100>`), if the screen
		// supports it: needs the i2c-dev module and access to /dev/i2c-* (the install
		// script's job), then a call to ddcutil (or the ddc-hi crate) here.
		Err(todo("screen brightness over DDC/CI (HDMI screens)"))
	}
	#[cfg(target_os = "windows")]
	{
		let _ = level;
		// TODO: Windows: WmiSetBrightness (laptops), or DDC/CI through the
		// SetMonitorBrightness API (dxva2) for external screens.
		Err(todo("screen brightness on Windows"))
	}
	#[cfg(not(any(target_os = "linux", target_os = "windows")))]
	{
		let _ = level;
		Err(todo("screen brightness on this system"))
	}
}

/// Turns the screen on or off (the UI blacks itself out either way; this saves the panel).
pub fn set_screen_on(on: bool) -> Result<(), DeviceError> {
	let _ = on;
	// TODO: Linux: depends on the session: `wlr-randr --output <name> --off|--on`
	// (wlroots compositors, e.g. the Raspberry Pi's labwc), `xset dpms force off|on`
	// (X11), or `vcgencmd display_power 0|1` (older Raspberry Pi firmware). Pick by
	// what's there, on the real device.
	// TODO: Windows: SendMessage(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER, 2 | -1).
	Err(todo("turning the screen off and on"))
}

#[cfg(target_os = "linux")]
fn first_backlight() -> Option<PathBuf> {
	let mut entries: Vec<PathBuf> = fs::read_dir("/sys/class/backlight").ok()?.filter_map(|e| e.ok().map(|e| e.path())).collect();
	entries.sort();
	entries.into_iter().next()
}

#[cfg(target_os = "linux")]
fn read_number(path: &Path) -> Option<f64> {
	fs::read_to_string(path).ok()?.trim().parse().ok()
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn the_status_reads_something_sensible() {
		let dir = tempfile::tempdir().unwrap();
		let device = Device::new(dir.path());
		let status = device.status().unwrap();
		assert!(status.memory_total > 0);
		assert!(status.memory_used <= status.memory_total);
		assert!(status.troha_memory > 0 && status.troha_memory <= status.memory_used); // the test itself is "Troha" here
		assert!(status.troha_cpu <= status.cpu);
		assert!((0.0..=100.0).contains(&status.cpu));
		if let (Some(used), Some(total)) = (status.disk_used, status.disk_total) {
			assert!(used <= total);
		}
	}

	#[test]
	fn turning_the_screen_off_is_a_todo_for_now() {
		assert!(matches!(set_screen_on(false), Err(DeviceError::NotImplemented { .. })));
	}
}
