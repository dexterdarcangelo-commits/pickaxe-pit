<p align="center">
  <img src="docs/banner.png" alt="Pickaxe Pit" width="100%">
</p>

<p align="center">
  <b>A touch physics mining toy for phones.</b><br>
  Swing real-feeling tools at a pixel-art rock wall, scoop the rubble into your pouch,<br>
  sell it at the rock trader, upgrade your gear and tunnel deeper.
</p>

<p align="center">
  <a href="https://dexterdarcangelo-commits.github.io/pickaxe-pit/"><b>▶ Play in your browser</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/dexterdarcangelo-commits/pickaxe-pit/releases/latest/download/pickaxe-pit.apk"><b>⬇ Download for Android</b></a>
  &nbsp;·&nbsp;
  <a href="#iphone-and-ipad"><b>📱 Play on iPhone</b></a>
</p>

<p align="center"><i>Made for phones and played sideways (landscape). Works offline once it has loaded.</i></p>

---

<p align="center">
  <img src="docs/screenshots/mine.jpg" alt="Digging a tunnel through the wall by lantern light" width="100%">
</p>

## What you do

1. **Dig.** Drag anywhere to move your tool. The pickaxe has weight: it lags, swings and bounces off hard rock, and only a real swing chips stone loose.
2. **Scoop.** Grab handfuls of rubble or shovel it into your drawstring pouch. Gold, emeralds and rubies glint in the wall.
3. **Sell.** Carry the pouch to the rock trader, sort the haul on the sorting table for a bonus, and spend it on upgrades.
4. **Go deeper.** Each new wall is a step further in. The rock gets darker and harder, and the finds get better.

## Features

- **Physics tools:** pickaxe, chisel, shovel, hand drill (watch the heat), rock vacuum, and dynamite you set into a chiselled canal.
- **Cracks and combos:** rare fault lines let one good hit shatter a whole chunk of wall.
- **A living wall:** fog you light up with lamps, gas pockets that hiss before they ignite, and water that seeps through.
- **Geode bench:** crack geodes by hand. Every hit can raise its tier, and there are skins and a collection to fill.
- **Sorting table:** drag, flick or sweep rocks into the right bins. Plain stone goes off the end into the lava, but so does any gold you miss.
- **Dinosaur museum:** free fossil pieces from the wall without breaking them, rebuild 36 skeletons across the eras, and read a real fact plaque for each one.
- **Upgrade tree:** one branch per tool or piece of gear, bought with coins and gems.
- **Synthesized sound and haptics**, a welcome-back payout, and your progress saved on the device.

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/shop.jpg" alt="The rock trader's stall"></td>
    <td><img src="docs/screenshots/drill.jpg" alt="Boring into dark rock with the hand drill"></td>
  </tr>
  <tr>
    <td align="center">The rock trader</td>
    <td align="center">The hand drill in deep rock</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sorting.jpg" alt="Sorting table with gold, dark rock and stone"></td>
    <td><img src="docs/screenshots/geode.jpg" alt="Cracking geodes on the bench"></td>
  </tr>
  <tr>
    <td align="center">The sorting table</td>
    <td align="center">Cracking geodes</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/museum.jpg" alt="A finished Tyrannosaurus skeleton in the museum"></td>
    <td><img src="docs/screenshots/upgrades.jpg" alt="The upgrade tree"></td>
  </tr>
  <tr>
    <td align="center">The museum</td>
    <td align="center">The upgrade tree</td>
  </tr>
</table>

## Privacy

No accounts, no ads, no personal data. Your save stays on your device. See the [privacy note](PRIVACY.md).

## For the developer: play-time stats

The game always keeps a local play-time log, shown in **Settings** (the wooden sign in the shop) and under **Dev → Play stats**: days played, sessions, average and longest session, and whether this device came back the next day and on day 7.

To see the same numbers for **all players**, switch on anonymous statistics:

1. Sign up at [aptabase.com](https://aptabase.com) (free up to 20,000 events a month) and create an app.
2. Copy its App Key (it looks like `A-EU-1234567890`; app keys are meant to be public).
3. In `js/meta.js`, set `const ANALYTICS_KEY = 'A-EU-…';` and push. Until then the game sends nothing.

Reading the numbers in the Aptabase dashboard:

- **Session length:** the `session` event, `seconds` and `length` properties.
- **Next-day return (D1):** `day_active` events with `day = 1`, divided by `first_open` events with `kind = new` from the day before. Day 7 works the same way with `day = 7`.
- **Tutorial funnel:** `tutorial` events by `step` and `result`.
- **How deep people get:** `depth` events.

Your own testing is marked as debug data (kept apart in the dashboard) whenever the Dev panel is open or the game runs from localhost.

## How to play on your phone

### Android

1. On your phone, tap **[Download for Android](https://github.com/dexterdarcangelo-commits/pickaxe-pit/releases/latest/download/pickaxe-pit.apk)**.
2. Open the downloaded `pickaxe-pit.apk`. If Android asks, allow your browser to install unknown apps.
3. Open **Pickaxe Pit** from your home screen. It runs full screen and offline.

New builds install over the old one and keep your save. Every build is listed on the [Releases page](https://github.com/dexterdarcangelo-commits/pickaxe-pit/releases).

You can also skip the APK: open the [browser version](https://dexterdarcangelo-commits.github.io/pickaxe-pit/) in Chrome and choose **Add to Home screen** or **Install app**.

### iPhone and iPad

1. Open **[the game](https://dexterdarcangelo-commits.github.io/pickaxe-pit/)** in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Open **Pickaxe Pit** from your home screen and turn the phone sideways.

It opens without Safari's bars, works offline after the first load, and keeps its own save. There is no App Store version yet (see below).

## For developers

The game is [`index.html`](index.html) (the page), [`css/style.css`](css/style.css) and the scripts in [`js/`](js), split by system (see [`CLAUDE.md`](CLAUDE.md) for which file holds what): a canvas, plain JavaScript and Web Audio, with no libraries and no build step. Open `index.html` in a browser to play.

Everything else wraps the game:

| Path | What it is |
| --- | --- |
| `manifest.webmanifest`, `sw.js`, `icons/` | Makes the website installable and playable offline. |
| `android/`, `ios/`, `capacitor.config.json` | [Capacitor](https://capacitorjs.com) app projects that bundle the game. |
| `.github/workflows/android.yml` | Builds the APK on every change to `main` and publishes it as a release. |

**Build the Android app yourself** (Node 24+, JDK 21, Android SDK):

```sh
npm ci
npm run sync          # copies the game into the apps
cd android && ./gradlew assembleRelease
```

**Build the iOS app** needs a Mac with Xcode 27 or newer: run `npm ci && npm run sync`, open `ios/App/App.xcodeproj` in Xcode, pick your team under Signing, and run it on your phone. A free Apple ID can install it on your own phone for 7 days at a time; the App Store or TestFlight needs a paid Apple Developer account.

**Signing.** APKs are signed with `android/pickaxe-pit-public.keystore`, a key that is public on purpose so every build installs over the last one. Before sharing widely or going to Google Play, make a private key and add it as the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`; the workflow uses it automatically. Switching keys means players uninstall once.

The bundled Pixelify Sans font is under the SIL Open Font License.
