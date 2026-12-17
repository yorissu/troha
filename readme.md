# Troha

The next Troha, tried out apart from the real one (its own app id, folders, keyring entry
and dev port, so it never touches Troha's data): a board that **plans the day** for a
wall-mounted touchscreen or any desktop, and a **hub for phones on the home network**.
Everything stays on the device, every bit of it encrypted under the PIN: no cloud, no account.

- **Goals** are what to get done: a name, a colour, a priority, when it lands, and what
  helps doing it: instructions, links (shown as QR codes), a meal group (Troha picks a
  meal of it each day), and a value to note down (a number with its unit, or text),
  always optional. When: days marked on a calendar (Mondays and Thursdays, every other
  day, the 20th of every month…), or **N times a week or month**: Troha picks the days,
  spread out; a picked day that passes undone moves to the next free day in the period.
  (Goals once held separate "activities"; an older data file is converted as it opens.)
- **Private goals**: a goal can be private. Anywhere it isn't opened (Today's card, the
  Goals page, the phone's menu, the shopping list, messages) it goes by a name of your
  choosing ("Private" if none), and nothing else of it shows: no meal, value or trend.
  Anything done to it (ticking it, opening it, its editor: changing or deleting it) asks
  for the profile's PIN first, on Troha or on the phone; then private goals are free until
  Troha is left untouched for 2 minutes. Opened and left, it closes by itself after 45 s.
- **Undo a tick**: ticking or unticking a card (or skipping) shows what it did, with Undo
  for a few seconds: a tap by mistake on a shared screen is easily put back.
- **What's left on top**: on Today, a goal done (or skipped) moves to the end, after the
  ones done before it; unticked, it moves to the very top. The cards move once the taps
  pause (a few ticks in a row move together) and slide to their places; taps wait meanwhile.
- **Easter eggs** (`controllers/fun_controller.svelte.js`): the big day number swings
  when tapped, and the weekday, month, year, clock and page titles' letters rise and
  settle; when the day's all done the cards hop (taps wait till these end: they're
  short). And every minute or two (the first time soon after Troha starts), whether or
  not someone's using it, the profile's picture comes by, a different way each time: strolling across, peeking out
  from behind a card and hugging its corner, romping about, dropping in from the top, or
  peeking in from the side. It never holds the screen: taps and keys go through to
  Troha, and the first one makes it fade away. None plays when
  the system asks for less motion.
- **Skip**: a goal of the day can be skipped (ill, closed…) from its pop-up or its page on
  the phone: not done, not missed, its streak kept; a "times a week" goal goes to another
  day of the week.
- **Meals**, grouped Breakfast, Lunch, Dinner, Dessert, and specific: ingredients with
  their amounts, steps, kcal, protein, minutes, how long it keeps. A new profile starts
  with Troha's own recipes (`ui/lib/recipes.js`), to keep, change or delete.
- **Troha plans the day** (`ui/lib/planner.js`): the goals that land, and for each meal
  goal a meal of its group (never twice a day, the longest-unhad first; "Something
  else" picks another). The planner is **deterministic**: the same goals and
  meals always give the same plan, so today's is simply built again whenever a profile
  opens or anything changes, keeping what happened (ticks, values, meals chosen or eaten).
  **Today** shows the cards: tap one to tick it, open it for its **pop-up** (instructions, its QR
  codes one at a time, the recipe, its value). The arrows go
  back to **past days**, which stay as they were and can still be changed.
- **Pages are laid out on an invisible grid** of fixed-size cells (`--grid-col`,
  `--grid-row`; 12 columns in a 16:9 window, fewer in a narrower one): every card is a
  whole number of cells, so the pages pack like blocks and still look uniform.
- **Insights** (`ui/lib/insights.js`): a goal's **streak** on its tile ("5 in a row"), a
  number goal's latest value and **trend** ("−0.7 kg a week").
- **On a phone**: Troha shows a QR code; the phone's camera opens today there: goals to
  tick, each goal's page as its pop-up on Troha (instructions, links to open, the recipe,
  values to enter), and a **shopping list** for the meals still to come today, or over 3 or 7
  days. Sealed end to end, and the phone keeps nothing. See below.
- **Profiles**: several on one Troha, each fully separate. See below.

## Phones: forms from QR codes

Troha runs a small web server on the home network (port 8765; Settings > Phone turns it
off). There's no phone app, no pairing and no account: a phone scans one of Troha's QR
codes and its browser opens a page, in Troha's look, for one job:

| Where on Troha | What the phone gets | The link |
| --- | --- | --- |
| The sidebar's phone button | Today: tick goals; open one (its instructions, links to open on the phone, the meal with its recipe and "Something else", values to enter); a shopping list | 15 minutes, any number of answers |
| The on-screen keyboard's phone key | The field being typed, with the phone's own keyboard | 10 minutes, one answer |

How it's kept safe:

- **The link is the key.** Each QR code holds a new token: 128 random bits, kept only in
  Troha's memory, for one kind of form, for minutes (the keyboard's for one answer too).
- **Sealed end to end.** Each link also has its own 256-bit key, in the link's `#fragment`
  (which a browser never sends over the network). Every reply is sealed with it
  (AES-256-GCM) and every answer must be, so the Wi-Fi carries nothing readable, and
  nothing else on the network can answer in the phone's place. Plain-HTTP pages get no
  WebCrypto, so the phone page seals with `ui/lib/seal.js`, checked against OpenSSL's
  AES-GCM in `tests/ui/seal.test.js`.
- **Each answer counts once.** The hub remembers every answer's nonce with its link, so
  sealed bytes recorded off the network and sent again are turned away (no replayed
  ticks, values or PIN tries). A reply that isn't sealed is only ever taken as the hub's
  own refusal: it can't put a form on the phone.
- **Private goals ask for the PIN on the phone too.** Typed there, sealed, and counted
  like any try; Troha answers with a pass kept only in that page's memory, good for 2
  minutes of use and forgotten as soon as the page is hidden.
- **The phone keeps nothing.** The page takes the link out of the address bar at once,
  stores nothing (no cookies, no storage, no cache), forgets what's on show whenever it's
  hidden (asking Troha again when it's back, if the link still works), and forgets the
  link itself when it's left: opened again, it shows nothing.
- **Only the home network.** Requests from anything but a private address are turned
  away; an address that keeps trying wrong tokens is turned away for a minute.
- **Leaving the profile ends it.** Links belong to the profile on screen; exiting it drops
  them all.
- **Troha decides.** The server (`core/src/hub.rs`) only relays: every request goes to the
  board's own controllers, which build the form from the board as it is and check and apply
  answers exactly as their buttons do. Nothing of the board's own page is served; recovery
  keys are never offered to the phone.
- **What's left.** The page itself comes over plain HTTP (phones warn about home-made HTTPS
  certificates): a device on the network that can change traffic, not just read it, could
  serve a doctored page. Reading along gets nothing; that needs HTTPS, a later step.

## Profiles

Troha opens on the **profile picker** ("Who's this?"): a tile for each profile, with its
picture and name (up to 8 profiles, in two rows; no two share a name). Picking one asks
for its PIN. Nothing locks by itself: the **exit** button in the page head asks, then
leaves the profile, which saves, locks it, ends its phone links and brings the picker back (the page starts afresh, so nothing of it stays in memory).

- Each profile is a Troha of its own: its own data file, PIN, recovery key and device
  secret (`core/src/people.rs`), so one profile's recovery never touches another's.
- **Add a profile** is on the picker; the new profile sets up on the screen (name, picture,
  PIN), with Back to take it off again. The very first one skips the picker.
- **Pictures** are Troha's own icons (`ui/lib/pictures.js`). The name and picture can be
  changed in Settings > Your profile. The list of profiles is sealed too (`people.vault`,
  with a device secret of its own): only the picker on this device shows them.
- Settings (theme, brightness…) are each profile's own, inside its file: the picker,
  before any PIN, always looks as it does by default.
- The first profile's file stays where Troha always kept it. Each other profile has
  `people/<id>/` in the data folder and the config folder, and the keyring entry
  `device-secret:<id>`.

## The data file and its keys

`troha.vault` holds the profile's data in one layer, encrypted (AES-256-GCM) under a data
key. That key is kept twice in the file: sealed by the PIN (stretched with Argon2id) together
with the device secret, and sealed by the recovery key. Without the PIN nothing in it can be
read: not a goal's name, not a tick, not a setting.

The device secret is 32 random bytes in the system keyring, or a private file where there's
no keyring. It never goes in the data file, so a copied file can't be opened elsewhere, however
short the PIN. The **recovery key**, shown once when Troha is set up, opens the file anywhere
and sets a new PIN. Every save keeps a daily backup next to the file (the last 14 days).

| | Linux | Windows |
| --- | --- | --- |
| Data file and backups | `~/.local/share/app.troha.board/` | `%APPDATA%\app.troha.board\` |
| Device secret | the keyring (`troha`), or `~/.config/app.troha.board/device_secret` | Credential Manager |

## Develop

Needs Node 22, Rust (rustup) and, on Linux, WebKitGTK 4.1 (Fedora: `webkit2gtk4.1-devel`).

| What | Command |
| --- | --- |
| Run it, reloading as the code changes | `npm install`, then `npm run tauri dev` |
| …with the dev data file (`dev_data/`, never the real one; its device secret stays in there, not in the keyring) | `npm run dev:test` |
| Fill a profile from a JSON file (Troha closed) | `TROHA_DATA_DIR=$PWD/dev_data troha --load-profile dev_profiles/test1.json --person Test1 --picture pic_bear` (also `test1_qr.json`: goals with links; `test1_private.json` and `test1_intimate.json`: private goals) (asks for the PIN, or reads `TROHA_PIN`; a new profile prints its recovery key) |
| Every component in its states | open `#gallery` in the dev app (e.g. from the inspector) |
| Checks and tests | `npm test` (styles, layers, the UI's helpers and controllers: `tests/support/register.mjs` compiles their runes for Node, the core); one part: `npm run check`, `npm run test:ui` |
| End-to-end test of the real app (screenshots in `e2e_screens/`) | `npm run test:e2e` (beside another run: its own `E2E_DISPLAY`, `E2E_PORT`, `E2E_NATIVE_PORT`) |
| Build the app | `npm run tauri build` |

The end-to-end test also needs `Xvfb`, `WebKitWebDriver` (Fedora: `webkitgtk6.0`),
`cargo install tauri-driver`, and WebKit's `MiniBrowser` (`/usr/libexec/webkit2gtk-4.1/`)
to play the phone. It uses its own data folder and never touches the keyring.

## Layout

- `core/`: the Rust side. `vault.rs` (the data file), `people.rs` (the profiles),
  `hub.rs` (the phones' server), `profile.rs` (`--load-profile`), `crypto.rs`,
  `device_secret.rs`, `device.rs` (the device's state, the screen), `commands.rs` (what
  the UI may ask for).
- `dev_profiles/`: sets of goals and meals for trying things out.
- `ui/`: the Svelte side, in layers. Each layer only uses the layers below it
  (`npm run check:layers` enforces this):
  `lib` (plain helpers), then `components/primitives`, `controls`, `composites`, `widgets`, `sections`,
  then `views` and the app (`app.svelte`; the phone page's `phone_app.svelte`). `controllers/` sit
  beside them: they hold the state and do the work.
  Views only put components together.
- `ui/style/theme.css`: the whole look (colours, sizes, buttons, animations). Nothing else
  styles anything (`npm run check:styles` enforces this).
- `scripts/`: the checks and the end-to-end test; `scripts/recipes/` holds Troha's recipes
  and writes `ui/lib/recipes.js` from them (`node scripts/recipes/write_recipes.mjs ui/lib/recipes.js`;
  `check.mjs` lists their kcal). `tests/ui/`: the UI's unit tests.

Indentation is tabs, shown 4 wide; every file starts with an empty line.

## Hardware

Made for a 15.6" HDMI touchscreen
(<https://www.waveshare.com/15.6inch-hdmi-lcd-h-with-case.htm?sku=16645>) on a Raspberry Pi or
a mini PC. Some screen control (HDMI brightness over DDC/CI, turning the screen off) still
needs writing for the real device: search the code for `TODO`. Until then, using it shows a
"TODO: not implemented yet" message.
