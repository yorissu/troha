//! The hub: Troha as a small web server on the home network, so a phone can do things
//! on it through forms, without an app or an account.
//!
//! Troha shows a QR code; it holds a link like http://192.168.1.20:8765/f/<token>. The
//! phone opens it in its browser and gets a small page (the phone app, ui/phone/), which
//! asks this server for its form and sends the answer back. The token is the only key:
//!
//! - 128 random bits, made here and kept only in memory (a restart forgets them all);
//! - for one job (a kind, e.g. "value" or "text", and what it's about), for a few
//!   minutes, and for a number of answers (often one);
//! - links showing private things are dropped when Troha locks (`forget_private`);
//! - each link has its own 256-bit key, too, kept with it here and given to the phone in
//!   the link's #fragment (which a browser never sends over the network): every reply is
//!   sealed with it (AES-256-GCM, crate::crypto) and every answer must be, so the network
//!   carries nothing readable, and an answer only counts if it was sealed with that key
//!   (seen the QR code). The phone page opens and seals them in ui/lib/seal.js.
//! - an answer counts once: its nonce is remembered with its link, so the same sealed
//!   bytes sent again (recorded off the network) are turned away.
//!
//! The server knows nothing about goals or meals: it passes each request on to
//! Troha's own page (the event "hub"), whose controllers build the form from what's on
//! the board now and apply the answer the same way a tap would (so every rule, locked
//! or not, lives in one place), and answer with `hub_reply`. It only takes requests from
//! the home network (private addresses), turns away an address that keeps trying wrong
//! tokens, and serves nothing of Troha's own page: only the phone app's files.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tiny_http::{Header, Method, Request, Response, Server};

/// The port, unless TROHA_HUB_PORT says otherwise.
pub const DEFAULT_PORT: u16 = 8765;
const WORKERS: usize = 4;
/// How long a phone waits for Troha's page to answer.
const PAGE_WAIT: Duration = Duration::from_secs(15);
/// The most a phone may send (a form's answer).
const MAX_BODY: usize = 32 * 1024;
/// The longest a link may live.
const MAX_MINUTES: u64 = 24 * 60;
/// Wrong tokens an address may try in a minute before it's turned away (for the rest of it).
const STRIKES_PER_MINUTE: u32 = 20;
/// Answers one link takes in all (each one's nonce is remembered): past this, scan a new one.
const MAX_ANSWERS: usize = 4096;

// ---------- Links (no server here: tested on their own) ----------

/// A link's key: never printed, wiped when dropped.
#[derive(Clone)]
pub struct LinkKey(crate::crypto::Key);

impl std::fmt::Debug for LinkKey {
	fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
		f.write_str("LinkKey(…)")
	}
}

/// What a link is for, and how long and how often it may be used.
#[derive(Debug, Clone)]
pub struct Link {
	pub kind: String,
	key: LinkKey,
	pub params: Value,
	pub private: bool,
	expires: Instant,
	/// Answers it still takes (None: any number, until it expires).
	uses: Option<u32>,
	/// Answers on their way (not yet confirmed by Troha's page).
	pending: u32,
	/// The nonces of the answers it has had: each answer counts once.
	seen: std::collections::HashSet<[u8; crate::crypto::NONCE_BYTES]>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
	Open,
	Submit,
}

impl Action {
	fn name(self) -> &'static str {
		match self {
			Action::Open => "open",
			Action::Submit => "submit",
		}
	}
}

#[derive(Default)]
pub struct Links {
	map: HashMap<String, Link>,
}

impl Links {
	/// A new link: its token, and its key (base64url, for the link's #fragment).
	pub fn add(&mut self, kind: String, params: Value, minutes: u64, uses: Option<u32>, private: bool, now: Instant) -> Result<(String, String), String> {
		let token = new_token()?;
		let key = crate::crypto::random_key().map_err(|error| error.to_string())?;
		let written = data_encoding::BASE64URL_NOPAD.encode(key.as_ref());
		let minutes = minutes.clamp(1, MAX_MINUTES);
		let link = Link { kind, key: LinkKey(key), params, private, expires: now + Duration::from_secs(minutes * 60), uses, pending: 0, seen: Default::default() };
		self.map.insert(token.clone(), link);
		Ok((token, written))
	}

	/// The link behind `token`, if it can do `action` now. An answer is reserved (and must
	/// be `finish`ed): a link for one answer takes no second one while the first is on its way.
	pub fn begin(&mut self, token: &str, action: Action, now: Instant) -> Option<Link> {
		self.sweep(now);
		let link = self.map.get_mut(token)?;
		if action == Action::Submit {
			if let Some(uses) = link.uses {
				if uses <= link.pending {
					return None;
				}
			}
			link.pending += 1;
		}
		Some(link.clone())
	}

	/// Whether `token` is a live link (checked before a request's body is read, so a
	/// stranger can't keep a worker busy sending one slowly).
	pub fn knows(&mut self, token: &str, now: Instant) -> bool {
		self.sweep(now);
		self.map.contains_key(token)
	}

	/// An answer reserved by `begin` went through (`used`), or didn't (it can be sent again).
	pub fn finish(&mut self, token: &str, used: bool) {
		let Some(link) = self.map.get_mut(token) else { return };
		link.pending = link.pending.saturating_sub(1);
		if used {
			if let Some(uses) = link.uses.as_mut() {
				*uses = uses.saturating_sub(1);
				if *uses == 0 {
					self.map.remove(token);
				}
			}
		}
	}

	/// Whether an answer (its nonce) is new to the link: false if it came before (sent again,
	/// e.g. recorded off the network), or the link has had all it takes.
	pub fn first_time(&mut self, token: &str, nonce: [u8; crate::crypto::NONCE_BYTES]) -> bool {
		let Some(link) = self.map.get_mut(token) else { return false };
		link.seen.len() < MAX_ANSWERS && link.seen.insert(nonce)
	}

	pub fn forget(&mut self, token: &str) {
		self.map.remove(token);
	}

	pub fn forget_private(&mut self) {
		self.map.retain(|_, link| !link.private);
	}

	pub fn forget_all(&mut self) {
		self.map.clear();
	}

	fn sweep(&mut self, now: Instant) {
		self.map.retain(|_, link| link.expires > now);
	}

	#[cfg(test)]
	fn len(&self) -> usize {
		self.map.len()
	}
}

/// 128 random bits, as 22 URL-safe characters.
fn new_token() -> Result<String, String> {
	let bytes = crate::crypto::random::<16>().map_err(|error| error.to_string())?;
	Ok(data_encoding::BASE64URL_NOPAD.encode(&bytes))
}

/// A token's shape (anything else isn't looked up at all).
fn looks_like_token(text: &str) -> bool {
	text.len() == 22 && text.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// The home network: private, link-local and loopback addresses (IPv4 and IPv6).
pub fn is_home(ip: IpAddr) -> bool {
	match ip {
		IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local(),
		IpAddr::V6(v6) => {
			if let Some(v4) = v6.to_ipv4_mapped() {
				return is_home(IpAddr::V4(v4));
			}
			let first = v6.segments()[0];
			v6.is_loopback() || (first & 0xfe00) == 0xfc00 || (first & 0xffc0) == 0xfe80
		}
	}
}

// ---------- The server ----------

/// What Settings shows.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Status {
	pub running: bool,
	/// Where phones reach it, e.g. "http://192.168.1.20:8765" (running only).
	pub address: Option<String>,
	pub port: u16,
	/// Why it couldn't start (e.g. the port is taken), or null.
	pub problem: Option<String>,
}

struct Running {
	server: Arc<Server>,
	port: u16,
	host: String,
	workers: Vec<JoinHandle<()>>,
}

struct Shared {
	app: AppHandle,
	links: Mutex<Links>,
	waiting: Mutex<HashMap<u64, mpsc::Sender<Value>>>,
	next: AtomicU64,
	strikes: Mutex<HashMap<IpAddr, (Instant, u32)>>,
}

pub struct Hub {
	shared: Arc<Shared>,
	running: Mutex<Option<Running>>,
	problem: Mutex<Option<String>>,
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
	mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Hub {
	pub fn new(app: AppHandle) -> Self {
		Hub {
			shared: Arc::new(Shared {
				app,
				links: Mutex::new(Links::default()),
				waiting: Mutex::new(HashMap::new()),
				next: AtomicU64::new(1),
				strikes: Mutex::new(HashMap::new()),
			}),
			running: Mutex::new(None),
			problem: Mutex::new(None),
		}
	}

	fn port() -> u16 {
		std::env::var("TROHA_HUB_PORT").ok().and_then(|port| port.parse().ok()).unwrap_or(DEFAULT_PORT)
	}

	pub fn status(&self) -> Status {
		let running = locked(&self.running);
		match running.as_ref() {
			Some(run) => Status { running: true, address: Some(format!("http://{}:{}", run.host, run.port)), port: run.port, problem: None },
			None => Status { running: false, address: None, port: Self::port(), problem: locked(&self.problem).clone() },
		}
	}

	pub fn start(&self) -> Status {
		{
			let mut running = locked(&self.running);
			if running.is_none() {
				let port = Self::port();
				match Server::http(("0.0.0.0", port)) {
					Ok(server) => {
						let server = Arc::new(server);
						let workers = (0..WORKERS)
							.map(|_| {
								let server = Arc::clone(&server);
								let shared = Arc::clone(&self.shared);
								std::thread::spawn(move || {
									while let Ok(request) = server.recv() {
										handle(&shared, request);
									}
								})
							})
							.collect();
						*running = Some(Running { server, port, host: home_address(), workers });
						*locked(&self.problem) = None;
					}
					Err(error) => *locked(&self.problem) = Some(format!("Couldn't use port {port}: {error}")),
				}
			}
		}
		self.status()
	}

	pub fn stop(&self) -> Status {
		// Taken out first: the lock isn't held while the workers finish (a request may be
		// waiting on the page, which may ask for the status meanwhile).
		let run = locked(&self.running).take();
		if let Some(run) = run {
			for _ in &run.workers {
				run.server.unblock();
			}
			for worker in run.workers {
				let _ = worker.join();
			}
			drop(run.server);
			// tiny_http wakes its accept thread by connecting to the address it listens on,
			// 0.0.0.0, which Windows refuses (the port would stay taken): on loopback too.
			let _ = TcpStream::connect_timeout(&SocketAddr::from((Ipv4Addr::LOCALHOST, run.port)), Duration::from_secs(1));
		}
		locked(&self.shared.links).forget_all();
		self.status()
	}

	/// A new link: { token, url } (url: null while the server isn't running).
	pub fn link(&self, kind: String, params: Value, minutes: u64, uses: Option<u32>, private: bool) -> Result<Value, String> {
		let (token, key) = locked(&self.shared.links).add(kind, params, minutes, uses, private, Instant::now())?;
		let url = self.status().address.map(|address| format!("{address}/f/{token}#{key}"));
		Ok(json!({ "token": token, "url": url }))
	}

	pub fn forget(&self, token: &str) {
		locked(&self.shared.links).forget(token);
	}

	pub fn forget_private(&self) {
		locked(&self.shared.links).forget_private();
	}

	/// Every link, private or not (another person opened: they were the last one's).
	pub fn forget_all(&self) {
		locked(&self.shared.links).forget_all();
	}

	/// Troha's page answering request `id`.
	pub fn reply(&self, id: u64, reply: Value) {
		if let Some(sender) = locked(&self.shared.waiting).remove(&id) {
			let _ = sender.send(reply);
		}
	}
}

/// This device's address on the home network (the one its default route goes out of;
/// no packet is sent). TROHA_HUB_HOST overrides it.
fn home_address() -> String {
	if let Ok(host) = std::env::var("TROHA_HUB_HOST") {
		return host;
	}
	UdpSocket::bind("0.0.0.0:0")
		.and_then(|socket| socket.connect("192.0.2.1:9").map(|_| socket))
		.and_then(|socket| socket.local_addr())
		.map(|address| address.ip().to_string())
		.unwrap_or_else(|_| "127.0.0.1".into())
}

// ---------- Requests ----------


const PAGE_POLICY: &str = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

fn respond(request: Request, status: u16, mime: &str, body: Vec<u8>) {
	let mut response = Response::from_data(body).with_status_code(status);
	for (name, value) in [
		("Content-Type", mime),
		("Cache-Control", "no-store"),
		("X-Content-Type-Options", "nosniff"),
		("Referrer-Policy", "no-referrer"),
		("X-Frame-Options", "DENY"),
		("Content-Security-Policy", PAGE_POLICY),
	] {
		// A value that can't be a header (a dev server's odd type) is left out, never a panic.
		if let Ok(header) = Header::from_bytes(name.as_bytes(), value.as_bytes()) {
			response.add_header(header);
		}
	}
	let _ = request.respond(response);
}

fn respond_json(request: Request, status: u16, value: &Value) {
	respond(request, status, "application/json; charset=utf-8", value.to_string().into_bytes());
}

fn gone(message: &str) -> Value {
	json!({ "ok": false, "reason": "gone", "message": message })
}

fn handle(shared: &Arc<Shared>, mut request: Request) {
	let Some(ip) = request.remote_addr().map(|address| address.ip()) else {
		return respond(request, 403, "text/plain", b"Home network only".to_vec());
	};
	if !is_home(ip) {
		return respond(request, 403, "text/plain", b"Home network only".to_vec());
	}
	if struck_out(shared, ip) {
		return respond_json(request, 429, &json!({ "ok": false, "reason": "slow-down", "message": "Too many tries. Wait a minute." }));
	}
	let path = request.url().split(['?', '#']).next().unwrap_or("/").to_string();
	let method = request.method().clone();

	if let Some(token) = path.strip_prefix("/api/f/") {
		let action = match method {
			Method::Get => Action::Open,
			Method::Post => Action::Submit,
			_ => return respond_json(request, 405, &json!({ "ok": false, "reason": "method" })),
		};
		let known = looks_like_token(token) && locked(&shared.links).knows(token, Instant::now());
		if !known {
			strike(shared, ip);
			return respond_json(request, 410, &gone("This QR code has run out (or was used already). Scan a new one on Troha."));
		}
		let answer = if action == Action::Submit {
			let mut body = Vec::new();
			let read = request.as_reader().take(MAX_BODY as u64 + 1).read_to_end(&mut body);
			if read.is_err() || body.len() > MAX_BODY {
				return respond_json(request, 413, &json!({ "ok": false, "reason": "too-big" }));
			}
			match serde_json::from_slice::<Value>(&body) {
				Ok(answer) => answer,
				Err(_) => return respond_json(request, 400, &json!({ "ok": false, "reason": "not-json" })),
			}
		} else {
			Value::Null
		};
		let token = token.to_string();
		let (status, reply) = relay(shared, ip, &token, action, answer);
		return respond_json(request, status, &reply);
	}

	if method != Method::Get {
		return respond_json(request, 405, &json!({ "ok": false, "reason": "method" }));
	}
	// The phone app: its page (for "/" and every link) and its files.
	let file = if path == "/" || path.starts_with("/f/") { "/phone.html".to_string() } else { path };
	serve_file(shared, request, &file);
}

/// Passes a request on to Troha's page and waits for its answer: (HTTP status, body).
fn relay(shared: &Arc<Shared>, ip: IpAddr, token: &str, action: Action, answer: Value) -> (u16, Value) {
	let link = if looks_like_token(token) { locked(&shared.links).begin(token, action, Instant::now()) } else { None };
	let Some(link) = link else {
		strike(shared, ip);
		return (410, gone("This QR code has run out (or was used already). Scan a new one on Troha."));
	};
	// An answer only counts if it opens with the link's key (whoever sent it saw the QR code),
	// and only once.
	let answer = if action == Action::Submit {
		match open_answer(&link, token, &answer) {
			Some((answer, nonce)) if locked(&shared.links).first_time(token, nonce) => answer,
			Some(_) => {
				locked(&shared.links).finish(token, false);
				strike(shared, ip);
				return (400, json!({ "ok": false, "reason": "repeated", "message": "That was sent already." }));
			}
			None => {
				locked(&shared.links).finish(token, false);
				strike(shared, ip);
				return (400, json!({ "ok": false, "reason": "not-sealed", "message": "That didn't come from this QR code. Scan it again." }));
			}
		}
	} else {
		Value::Null
	};
	let id = shared.next.fetch_add(1, Ordering::Relaxed);
	let (sender, receiver) = mpsc::channel();
	locked(&shared.waiting).insert(id, sender);
	let event = json!({ "id": id, "token": token, "action": action.name(), "kind": link.kind, "params": link.params, "answer": answer });
	let sent = shared.app.emit_to("main", "hub", event).is_ok();
	let reply = if sent { receiver.recv_timeout(PAGE_WAIT).ok() } else { None };
	locked(&shared.waiting).remove(&id);
	let ok = reply.as_ref().and_then(|reply| reply.get("ok")).and_then(Value::as_bool) == Some(true);
	if action == Action::Submit {
		locked(&shared.links).finish(token, ok);
	}
	match reply {
		Some(reply) => match seal_reply(&link, token, &reply) {
			Some(sealed) => (200, json!({ "sealed": sealed })),
			None => (500, json!({ "ok": false, "reason": "busy", "message": "Troha couldn't seal its answer. Try again." })),
		},
		None => (503, json!({ "ok": false, "reason": "busy", "message": "Troha didn't answer. Try again." })),
	}
}

/// What a sealed message is: tied into its seal, so a reply can't pass as an answer, nor one link's as another's.
fn reply_context(token: &str) -> String {
	format!("troha-phone/reply/{token}")
}

fn answer_context(token: &str) -> String {
	format!("troha-phone/answer/{token}")
}

/// Troha's reply, sealed with the link's key (base64url of nonce, ciphertext and tag).
fn seal_reply(link: &Link, token: &str, reply: &Value) -> Option<String> {
	let plain = zeroize::Zeroizing::new(reply.to_string().into_bytes());
	let sealed = crate::crypto::seal(&link.key.0, &plain, &reply_context(token)).ok()?;
	Some(data_encoding::BASE64URL_NOPAD.encode(&sealed))
}

/// A phone's answer ({ "sealed": "…" }), opened with the link's key, with its nonce (what
/// makes it this answer and no other); None if it doesn't open.
fn open_answer(link: &Link, token: &str, answer: &Value) -> Option<(Value, [u8; crate::crypto::NONCE_BYTES])> {
	let sealed = data_encoding::BASE64URL_NOPAD.decode(answer.get("sealed")?.as_str()?.as_bytes()).ok()?;
	let plain = crate::crypto::open(&link.key.0, &sealed, &answer_context(token)).ok()?;
	let nonce = sealed.get(..crate::crypto::NONCE_BYTES)?.try_into().ok()?;
	Some((serde_json::from_slice(&plain).ok()?, nonce))
}

fn struck_out(shared: &Arc<Shared>, ip: IpAddr) -> bool {
	let strikes = locked(&shared.strikes);
	matches!(strikes.get(&ip), Some((since, count)) if since.elapsed() < Duration::from_secs(60) && *count >= STRIKES_PER_MINUTE)
}

fn strike(shared: &Arc<Shared>, ip: IpAddr) {
	let mut strikes = locked(&shared.strikes);
	strikes.retain(|_, (since, _)| since.elapsed() < Duration::from_secs(60));
	let entry = strikes.entry(ip).or_insert((Instant::now(), 0));
	entry.1 += 1;
}

/// Only the phone app's page and the files it loads (never Troha's own page).
fn serve_file(shared: &Arc<Shared>, request: Request, path: &str) {
	let allowed = path == "/phone.html" || path.starts_with("/build/") || path.starts_with("/assets/");
	// Nothing that climbs out, written plainly or encoded (dev or not).
	let lower = path.to_ascii_lowercase();
	if path.contains("..") || lower.contains("%2e") || lower.contains("%2f") || lower.contains("%5c") || path.contains('\\') {
		return respond(request, 404, "text/plain", b"Not here".to_vec());
	}
	if tauri::is_dev() {
		// Only the dev server's own modules, and the dependencies' (never other files of the project).
		if path.starts_with("/@fs/") && !path.contains("/node_modules/") {
			return respond(request, 404, "text/plain", b"Not here".to_vec());
		}
		// `tauri dev`: the files come from the dev server, as they're being written.
		return match from_dev_server(shared, path) {
			Some((status, mime, body)) => respond(request, status, &mime, body),
			None => respond(request, 502, "text/plain", b"The dev server isn't answering".to_vec()),
		};
	}
	if !allowed {
		return respond(request, 404, "text/plain", b"Not here".to_vec());
	}
	match shared.app.asset_resolver().get(path.to_string()) {
		// An unknown path comes back as index.html (Troha's own page): never serve that.
		Some(asset) if path == "/phone.html" || !asset.mime_type.starts_with("text/html") => {
			let mime = asset.mime_type.clone();
			respond(request, 200, &mime, asset.bytes)
		}
		_ => respond(request, 404, "text/plain", b"Not here".to_vec()),
	}
}

/// GET from the dev server (`tauri dev`): (status, type, body).
fn from_dev_server(shared: &Arc<Shared>, path: &str) -> Option<(u16, String, Vec<u8>)> {
	let url = shared.app.config().build.dev_url.clone()?;
	let host = url.host_str()?.to_string();
	let port = url.port_or_known_default()?;
	let mut stream = TcpStream::connect((host.as_str(), port)).ok()?;
	stream.set_read_timeout(Some(Duration::from_secs(10))).ok()?;
	write!(stream, "GET {path} HTTP/1.0\r\nHost: {host}:{port}\r\nAccept: */*\r\n\r\n").ok()?;
	let mut raw = Vec::new();
	stream.read_to_end(&mut raw).ok()?;
	let split = raw.windows(4).position(|window| window == b"\r\n\r\n")?;
	let head = String::from_utf8_lossy(&raw[..split]).to_string();
	let body = raw[split + 4..].to_vec();
	let status = head.split_whitespace().nth(1)?.parse().ok()?;
	let mime = head
		.lines()
		.find_map(|line| line.split_once(':').filter(|(name, _)| name.eq_ignore_ascii_case("content-type")).map(|(_, value)| value.trim().to_string()))
		.unwrap_or_else(|| "application/octet-stream".into());
	Some((status, mime, body))
}

// ---------- Commands ----------

pub struct HubState(pub Hub);

// Async, so they run off the window's thread: a request may be waiting on the page,
// and stopping waits for the requests on their way.

#[tauri::command]
pub async fn hub_start(app: AppHandle) -> Status {
	app.state::<HubState>().0.start()
}

#[tauri::command]
pub async fn hub_stop(app: AppHandle) -> Status {
	tauri::async_runtime::spawn_blocking(move || app.state::<HubState>().0.stop()).await.unwrap_or(Status { running: false, address: None, port: 0, problem: None })
}

#[tauri::command]
pub async fn hub_status(app: AppHandle) -> Status {
	app.state::<HubState>().0.status()
}

/// A new link for a form: { token, url }. `uses`: answers it takes (null: any, until it runs out).
#[tauri::command]
pub async fn hub_link(app: AppHandle, kind: String, params: Value, minutes: u64, uses: Option<u32>, private: bool) -> Result<Value, String> {
	app.state::<HubState>().0.link(kind, params, minutes, uses, private)
}

#[tauri::command]
pub async fn hub_forget(app: AppHandle, token: String) {
	app.state::<HubState>().0.forget(&token);
}

/// Troha locked: links to private things stop working.
#[tauri::command]
pub async fn hub_forget_private(app: AppHandle) {
	app.state::<HubState>().0.forget_private();
}

#[tauri::command]
pub async fn hub_reply(app: AppHandle, id: u64, reply: Value) {
	app.state::<HubState>().0.reply(id, reply);
}

/// Called once, as the app starts: the hub, managed (stopped until the page starts it).
pub fn manage(app: &AppHandle) {
	app.manage(HubState(Hub::new(app.clone())));
}

#[cfg(test)]
mod tests {
	use super::*;
	use std::net::Ipv6Addr;

	#[test]
	fn replies_are_sealed_and_answers_only_count_sealed_with_the_links_key() {
		let mut links = Links::default();
		let now = Instant::now();
		let (token, key) = links.add("menu".into(), Value::Null, 10, None, true, now).unwrap();
		assert_eq!(data_encoding::BASE64URL_NOPAD.decode(key.as_bytes()).unwrap().len(), 32);
		let link = links.begin(&token, Action::Open, now).unwrap();
		let sealed = seal_reply(&link, &token, &json!({ "ok": true, "form": { "title": "Weigh yourself" } })).unwrap();
		assert!(!sealed.contains("Weigh"));
		let raw = data_encoding::BASE64URL_NOPAD.decode(sealed.as_bytes()).unwrap();
		let plain = crate::crypto::open(&link.key.0, &raw, &reply_context(&token)).unwrap();
		assert_eq!(serde_json::from_slice::<Value>(&plain).unwrap()["form"]["title"], "Weigh yourself");
		// An answer sealed as the phone does opens; anything else doesn't.
		let answer = crate::crypto::seal(&link.key.0, br#"{"do":"tick"}"#, &answer_context(&token)).unwrap();
		let answer = json!({ "sealed": data_encoding::BASE64URL_NOPAD.encode(&answer) });
		assert_eq!(open_answer(&link, &token, &answer).map(|(answer, _)| answer), Some(json!({ "do": "tick" })));
		assert_eq!(open_answer(&link, &token, &json!({ "do": "tick" })), None, "plain");
		assert_eq!(open_answer(&link, &token, &json!({ "sealed": sealed })), None, "a reply sent back");
		let (other, _) = links.add("menu".into(), Value::Null, 10, None, true, now).unwrap();
		assert_eq!(open_answer(&links.begin(&other, Action::Open, now).unwrap(), &other, &answer), None, "another link's");
		assert_eq!(format!("{:?}", link.key), "LinkKey(…)");
	}

	#[test]
	fn only_live_links_are_known() {
		let mut links = Links::default();
		let now = Instant::now();
		let (token, _) = links.add("menu".into(), Value::Null, 1, None, false, now).unwrap();
		assert!(links.knows(&token, now));
		assert!(!links.knows("AAAAAAAAAAAAAAAAAAAAAA", now));
		assert!(!links.knows(&token, now + Duration::from_secs(61)), "run out");
	}

	#[test]
	fn an_answer_counts_once() {
		let mut links = Links::default();
		let now = Instant::now();
		let (token, _) = links.add("menu".into(), Value::Null, 10, None, true, now).unwrap();
		let link = links.begin(&token, Action::Open, now).unwrap();
		let sealed = crate::crypto::seal(&link.key.0, br#"{"do":"pin","pin":"1111"}"#, &answer_context(&token)).unwrap();
		let (_, nonce) = open_answer(&link, &token, &json!({ "sealed": data_encoding::BASE64URL_NOPAD.encode(&sealed) })).unwrap();
		assert!(links.first_time(&token, nonce));
		assert!(!links.first_time(&token, nonce), "the same sealed bytes again (recorded off the network)");
		let again = crate::crypto::seal(&link.key.0, br#"{"do":"pin","pin":"1111"}"#, &answer_context(&token)).unwrap();
		let (_, other) = open_answer(&link, &token, &json!({ "sealed": data_encoding::BASE64URL_NOPAD.encode(&again) })).unwrap();
		assert!(links.first_time(&token, other), "the same answer sealed afresh (as the phone does each time)");
		assert!(!links.first_time("nope", other));
	}

	#[test]
	fn tokens_are_long_random_and_url_safe() {
		let a = new_token().unwrap();
		let b = new_token().unwrap();
		assert_ne!(a, b);
		assert!(looks_like_token(&a) && looks_like_token(&b));
		assert!(!looks_like_token("short") && !looks_like_token("../../../../etc/passwd/x"));
	}

	#[test]
	fn a_link_for_one_answer_takes_one() {
		let mut links = Links::default();
		let now = Instant::now();
		let token = links.add("value".into(), json!({ "field": 1 }), 5, Some(1), false, now).unwrap().0;
		assert!(links.begin(&token, Action::Open, now).is_some());
		assert!(links.begin(&token, Action::Open, now).is_some(), "opening it again is fine");
		assert!(links.begin(&token, Action::Submit, now).is_some());
		assert!(links.begin(&token, Action::Submit, now).is_none(), "no second answer while the first is on its way");
		links.finish(&token, true);
		assert!(links.begin(&token, Action::Open, now).is_none(), "used up");
	}

	#[test]
	fn an_answer_turned_down_can_be_sent_again() {
		let mut links = Links::default();
		let now = Instant::now();
		let token = links.add("value".into(), Value::Null, 5, Some(1), false, now).unwrap().0;
		assert!(links.begin(&token, Action::Submit, now).is_some());
		links.finish(&token, false); // e.g. a value Troha turned down
		assert!(links.begin(&token, Action::Submit, now).is_some());
	}

	#[test]
	fn links_run_out_and_private_ones_go_on_locking() {
		let mut links = Links::default();
		let now = Instant::now();
		let open = links.add("menu".into(), Value::Null, 10, None, false, now).unwrap().0;
		let private = links.add("text".into(), Value::Null, 10, Some(1), true, now).unwrap().0;
		assert!(links.begin(&open, Action::Submit, now).is_some());
		links.finish(&open, true);
		assert!(links.begin(&open, Action::Submit, now).is_some(), "any number of answers");
		links.finish(&open, true);
		links.forget_private();
		assert!(links.begin(&private, Action::Open, now).is_none());
		assert!(links.begin(&open, Action::Open, now + Duration::from_secs(11 * 60)).is_none(), "run out");
		assert_eq!(links.len(), 0);
	}

	#[test]
	fn only_the_home_network() {
		for home in ["192.168.1.20", "10.0.0.5", "172.16.3.4", "127.0.0.1", "169.254.1.1", "::1", "fd12::1", "fe80::1", "::ffff:192.168.1.2"] {
			assert!(is_home(home.parse().unwrap()), "{home}");
		}
		for away in ["8.8.8.8", "172.32.0.1", "2001:4860::8888", "::ffff:8.8.8.8"] {
			assert!(!is_home(away.parse().unwrap()), "{away}");
		}
		assert!(is_home(IpAddr::V4(Ipv4Addr::LOCALHOST)) && is_home(IpAddr::V6(Ipv6Addr::LOCALHOST)));
	}
}
