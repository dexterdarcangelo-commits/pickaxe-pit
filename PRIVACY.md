# Pickaxe Pit privacy note

_Last updated: December 10, 2026_

Pickaxe Pit is a single-player game with no accounts, no ads, no in-app purchases and no chat.

## What stays on your device

Your save (coins, tools, depth, museum, settings) and a small play-time log (how many days and sessions you've played, and for how long) are kept in your browser's or the app's local storage. They never leave your device. **Settings → Delete my save** erases both.

## What the game may send

By default the game sends nothing.

If anonymous play statistics are switched on in a release (the developer adds an [Aptabase](https://aptabase.com) app key), the game sends a few anonymous events so the developer can see how long people play and whether they come back:

| Event | What it contains |
| --- | --- |
| `first_open` | that this is a first start (`new`, or `update` for an existing player) |
| `day_active` | which day since your first play this is (day 0, 1, 2 … 14, then ranges) |
| `session` | how long one play session lasted, which session number it was (in ranges), current depth |
| `tutorial` | which tutorial step was finished or skipped |
| `depth` | a new deepest depth reached |
| `analytics` | that you switched the stats off |

Every event also carries the game version, the platform (web, installed web app, Android or iOS) and the language setting (for example `en-US`).

What is **not** sent: your name, email, contacts, location, photos, advertising ID, device ID, or your save. The game makes up a new random session number each time it starts and never stores it, so two sessions can't be linked together.

Aptabase receives your IP address when the event arrives (every internet request does). According to [Aptabase's own description](https://aptabase.com/docs), the IP is used only to work out the country and is not stored, and a daily-changing anonymous hash is used to count unique users. See Aptabase's privacy policy for details.

**You can switch the statistics off at any time** in Settings (the wooden sign in the shop). When you do, anything waiting to be sent is deleted.

## Permissions (Android)

The Android app asks for one permission, **Internet**, which is only used for the anonymous statistics above when they are switched on. It does not ask for location, camera, microphone, contacts or storage access.

## Children

The game doesn't knowingly collect personal information from anyone, including children.

## Contact

Questions: open an issue at https://github.com/dexterdarcangelo-commits/pickaxe-pit/issues
