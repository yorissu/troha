# To do

What's left in the rework (branch `rework`), roughly in order. Tick things off here as they're done.

## First, before the next implementation step: study the original Troha

The user's verdict: the new UI isn't getting the original's design. Before building anything else:

- [x] Run the original Troha (commit `caa5551`, `client/` + `server/`; e.g. `git worktree add ../troha-original caa5551`, then its compose setup or the client's dev server) and look at every screen: layouts, sizes, spacing, motion, how each overlay looks and behaves.
- [x] Review its code: the components (`client/src/components/`), its style file(s) and tokens, the keyboard, toasts, sheets, overlays, the timeout rings (`controls/timeout_ring.js`).
- [ ] Then adjust the new Troha to match, for example:
  - [x] The on-screen keyboard spans the full width of the screen (now it doesn't).
  - [x] Toasts: the original had several standardized subvariants with uniform geometry; port them.
  - [x] Port the timeout rings (the countdown ring around buttons/overlays that close by themselves).
  - [ ] Anything else the review finds (write it down here first).

### Findings (2026-12-05, both apps side by side at 1920×1080, same habits)

How to compare again: the original runs from a worktree of `caa5551` (its server with uvicorn + a
venv, its client with vite on :5174); a WebDriver session drives the new app's webview and opens
the original in it too, so both render in the same engine.

Biggest problems, in order. Status (2026-12-05, end of session):
- Done: 1 (keyboard overlays, full width), 3 (Today fill grid), 5 (sidebar cycle buttons), 6 (+ always
  there), 7 (toasts), 8 (timeout rings: toast, lock, Screen, page buttons), 9 (theme Auto at night),
  10 (Goals week strip + tags), 12 (outlined Settings sections), 15 (one-column goal and metric
  editors; metrics picked in place via "Ticking it asks for"), 16 except the pixel shift (idle: back
  to Today after 2 min; "Lock Troha?" after a minute unlocked, with a 10 s countdown and "Not yet").
- Partly: 2 (no × any more, original padding and top offset; still to do: the original widths and
  swinging in from / shrinking back to the button).
- Done since (checked 2026-12-08): 14 (squish on press, spin-in icons, the wrong PIN shakes).
- Done since (2026-12-09): 4 (the cards hop in a wave when the day is complete), 17 (easter eggs:
  controllers/fun_controller).
- Still to do: 11 (Calendar view), 13 (Device page outlined sections), 16's screen-care pixel shift.
  Then compare side by side again.
- Dropped: 16's "Lock Troha?" (nothing locks by itself now: the exit button leaves a profile).

1. Keyboard: in the new app it takes a row of the stage, so the whole layout reflows when it opens
   (the sidebar squashes, the clock is cut off, the pop-up jumps and narrows). In the original
   nothing makes room: it slides up over everything (spring), and only the box holding the field
   lifts just enough (`data-keyboard-lift`). It should span the full width.
2. Pop-ups: the original centres every sheet over the whole stage (sidebar included), sitting high
   (2.5rem from the top), at fixed widths (76rem, small 48rem, PIN 44rem, date 54rem, time 52rem),
   padding 2.5rem 3.5rem, radius 2.5rem. It swings in from the side of the button that opened it,
   sways and settles, its contents rise in one by one, and it shrinks back toward that button
   when closed (deleting: tips over and drops). The new ones are centred too, but have an × button
   the original doesn't have, other sizes, and don't swing from or shrink back to their button.
3. Today cards: the original grid always fills the view (3 columns, at least 7 rows; 4 columns
   past 21 habits), so cards are short (~100px) and many fit; names ellipsize (one line), with
   room on the right for the check/lock. New cards are fixed 2-row cells (168px), and long names
   run past the card's edge and over the metric icon.
4. Done cards: the original's check draws itself in with a spring, the card wiggles one way for
   done and the other for undone, and they all hop in a wave when the day is complete (with
   confetti). Cards rise in with a stagger when the view appears. Port all of it.
5. Sidebar: the original puts the Theme, Brightness and Screen cycle buttons in a row under the
   clock (5.5rem round, panel colours; Screen carries a timeout ring counting to screen-off).
   Sizes: weekday 2.75rem, day number 15rem, month 3rem, year 2.25rem, progress label 2.25rem,
   bar 1.375rem, clock 5.75rem; padding 4rem 3.25rem. The new sidebar is smaller and has no buttons.
6. Header: the original always shows the same buttons in the same places (+ is disabled, never
   removed). In the new app + disappears on Timeline, Device and Settings, so every tab moves.
   Main padding in the original: 3.25rem 3.5rem; title 3.25rem; buttons 6.5rem, gap 1.25rem.
7. Toasts (services/toast.svelte.js + overlays/toast.svelte): one at a time, at the bottom centre;
   outlined (.3rem, text-soft) on the page colour, 1.75rem text, no wrap; durations short 1.6s,
   normal 2.4s, long 3.6s, or sticky; optional action as a filled pill inside (Undo). The outline
   is a timeout ring counting down to when it goes. Pops in with a spring; leaves with a hop, tip
   and drop. Taps go through except on the action.
8. Timeout ring (controls/timeout_ring.js): not ported. It turns any element's own border into a
   countdown (measures its size and corner radius). Used by the toast, the lock button (time until
   "Lock them?"), the Screen button (time to screen-off), and the view buttons: the selected
   view's outline draws itself round as a ring, and the Today button fills slowly while the board
   is about to go back to Today by itself after idling.
9. Theme "Auto": in the original it follows the night time (Settings: Night). The new app follows
   the system's dark mode instead, so it was dark at 13:49.
10. Goals page vs the original's "Your habits": its cards show a week strip (a bar per weekday,
    filled on the habit's days, initials under them) and small tags for the unusual (every 2 weeks,
    starts later, high priority). The new cards only repeat the schedule text.
11. Calendar view: missing entirely. A month of day cards with progress rings (done/total, coloured
    by share), dashed outline on today, weekends a shade deeper, the streak ("N perfect days in a
    row"), and each day flips to show a dot per habit (a button flips them all like dominoes).
12. Settings: the original's sections are outlined (.3rem edge, radius 2rem, page background,
    padding 2.5rem 3rem, title 2.5rem), one under another, rising in with a stagger, with a note
    under each control. The new ones are white cards in two columns.
13. Device page cards: same as 12 (outlined sections, not white cards).
14. Everything tappable squishes when pressed (scale .9, springs back: `.squish`). Theme and lock
    icons spin in when they change. "No" is a shake (wrong PIN, missing name: the field turns red
    and shakes, its placeholder says what's needed, nothing else moves).
15. Editor (original habit editor): one column: Name + Priority (a round cycle button) on one row,
    Days pills (+ "Every day"), Repeat pills (Every week … Every 4 weeks), Visibility / Starts /
    Ends on one row, Colour swatches spread across, then Delete … Cancel/Add. Changes to an existing
    habit apply as you make them (Done instead of Save). The new editor's two columns wrap the day
    pills into three rows and look busier.
16. Idle: after 2 minutes without a touch, pop-ups close and the board goes back to Today (the
    Today button's ring fills meanwhile). Screen care shifts the whole stage a pixel or two hourly.
17. Easter eggs: day number nudges and flips after 5 quick taps and tickles the cards; sunrise for
    early birds; the clock shimmers at 11:11 and 22:22; night-owl remarks; 0000 "nice try".

## Asked for, to clarify with the user (2026-12-05)

- [x] Schedule patterns picked in a calendar pop-up: that version of the original was never committed
      (lost). Rebuilt from the user's description (2026-12-05): mark days lands / doesn't, the span from
      the first to the last mark repeats until the end day (ui/lib/schedule.js).
- [x] A colour wheel pop-up (lost with the schedule calendar): rebuilt like the clock dial, the palette
      round a dial (ui/components/controls/color_wheel.svelte), in both editors.

## Now

- [ ] Commit the rework on `rework` (nothing is committed yet).
- [ ] Build the user's real profile together (goals and meals) and load it with `troha --load-profile <file>` (core/src/profile.rs). Keep it out of git, and delete the file once loaded.
- [ ] Test data: `npm run dev:test` opens `dev_data/` (Test1's PIN 2468; goals from `dev_profiles/test1*.json`); delete `dev_data/` to start over.
- [ ] HTTPS for the phone page, with nothing done on the phone (the user's condition, 2026-12-08): only possible with a public domain (Let's Encrypt over a DNS challenge, key kept on the device). Waiting for the user's decision; until then plain HTTP, every message sealed end to end.

## Stage 8: packaging and install

- [ ] Bundles from `npm run tauri build`: `.deb` and AppImage for Linux x86-64 and ARM64, `.msi`/NSIS for Windows.
- [ ] ARM64 builds: cross-compile, or build on the Pi itself (document which).
- [ ] `scripts/install.sh` (Linux): detect the architecture, install the right bundle, desktop entry, optional kiosk autostart (start full screen at login).
- [ ] `install.sh`: brightness prerequisites: write access to `/sys/class/backlight` (udev rule), `i2c-dev` and `/dev/i2c-*` access for DDC/CI.
- [ ] `scripts/uninstall.sh`: remove the app; keep the data by default; deleting the data asks first and runs `troha --forget-device-secret`.
- [ ] `scripts/install.ps1` / `uninstall.ps1` (Windows), the same choices.
- [ ] readme: install, uninstall, where the data file and backups are, how to move to a new device (data file + recovery key).

## Hardware (needs the real device: Raspberry Pi + Waveshare 15.6" HDMI touchscreen)

The UI shows "TODO: not implemented yet" for these until they're written (`core/src/device.rs`).

- [ ] Brightness over DDC/CI for HDMI screens (`ddcutil setvcp 10 <0-100>`, or the ddc-hi crate).
- [ ] Brightness on Windows (WmiSetBrightness, or SetMonitorBrightness via dxva2).
- [ ] Screen off and on, Linux: `wlr-randr` (labwc on the Pi), `xset dpms` (X11), or `vcgencmd display_power`.
- [ ] Screen off and on, Windows: SC_MONITORPOWER.
- [ ] Try on the touchscreen: touch targets and sizes, the on-screen keyboard, night dimming, the waking tap after the screen goes black.
- [ ] The keyring on the Pi (is a Secret Service running in a kiosk session? otherwise the 0600 file fallback).
- [ ] Device page readings on the Pi (temperature sensor names, the SD card as the disk).

## Features agreed but not done yet

- [ ] Optional targets for a goal's value (e.g. "Weigh yourself" with a target weight), shown in its pop-up.
- [ ] A shorter first-run tour.
- [x] Easter eggs (2026-12-09, controllers/fun_controller): the day number swings, big words' letters rise (page titles too), the cards hop when the day is done, the profile's picture visits every minute or two, used or not, dimmed too (five routes: stroll, a card's corner, romp, drop, peek; it never holds the screen, and a touch makes it fade away); the screen takes no taps while the others play. (Also: confetti when a day is all done, 0000's "nice try".)
- [x] The sidebar's weekday breaks in two when it's long ("Wednesd / ay" at 1280×720) (2026-12-17: the Phone button moved to the row of round buttons under the clock).

## Later / maybe

- [ ] Export the data in plain form (CSV/JSON) after unlocking, for keeping or moving elsewhere.
- [ ] Archive instead of delete for goals and meals (deleting archives them already, kept for the days they were on; nothing shows the archived ones yet).
- [ ] A pause for a goal (dates it doesn't land, its streak kept), and a quiet mode for guests (private goals hidden from Today altogether): suggested 2026-12-08, not asked for yet.




---------------------------------

NEW ISSUES:
- [x] PHONE ICON BUTTON makes the day not fit and wrap in the lefgt side bar! (2026-12-17: it's last in the row of round buttons under the clock now; those are 4.75rem, so four fit.)
- [x] ADD A PROFILE DIALOG DOES NOT FIT ITS CONTENTS AND CLIP at the bottom of the screen! (2026-12-17: wider, pictures in two rows, Back and Set up side by side, the intro line gone; checked in 8 window shapes.)

