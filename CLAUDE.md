# Pickaxe Pit: where things are

The game is `index.html` (page markup, HUD, dialogs), `css/style.css`, and the plain scripts in `js/`.
No bundler and no modules: every `js/` file is a classic `<script>` that shares **one global scope**, loaded
in the order `index.html` lists them (that order is the order the code used to run in when it was one file).
Read only the file(s) for the system you're changing; grep `js/` for a name to find where it's defined.

## Rules when editing
- Top-level code runs at load, so a file may only *call* functions from its own or earlier files at load time.
  Code inside functions, handlers and the frame loop can use anything. A new file goes in `index.html`'s list
  and in `sw.js`'s `FILES` (bump `CACHE` there too).
- The game loop's first frame is requested at the very end of `js/test-hooks.js`, after every file has loaded.
  Don't start it earlier: a frame can run between two files.
- Version bump: change `id="ver">vNN` in `index.html` **and** every `?v=NN` on its `<script>`/`<link>` tags
  (they bust phone caches), e.g. `sed -i 's/?v=63"/?v=64"/g; s/id="ver">v63/id="ver">v64/' index.html`.
- CSP is in `index.html`'s `<meta>`: scripts load from `'self'`; keep it that way (no CDNs).
- `window.__pit` (test/dev hooks for headless checks) lives in `js/test-hooks.js`.
- Dexter wants low token use: verify with headless Playwright checks, no screenshots unless asked; don't spend
  turns watching the APK build (GitHub Actions builds it on every merge to `main`).

## File map (load order)
| File | System |
| --- | --- |
| `css/style.css` | All styling: HUD, dialogs, pixel font, screens |
| `js/core.js` | Canvas setup, constants, noise, world generation (`genWorld`, `setDepth`, materials, grid) |
| `js/world-extras.js` | Shop room layout (left of the mine), fog of war (v61), cave background |
| `js/pick-tools.js` | Contact helpers, pickaxe rigid body, tool defs, **save data** (`save`, `persist`, `SAVE_KEY`), pixel-art tool sprites |
| `js/rocks.js` | Loose rocks and dust |
| `js/sound.js` | Synthesised Web Audio SFX (`sfx`), mute |
| `js/fossils.js` | Skeleton bone-shape rasteriser (`rasterSpecies`) |
| `js/fossil-skeletons.js` | Skeletons built bone by bone (v50) |
| `js/fossil-plaques.js` | Museum fact plaques and sources (v44) |
| `js/fossil-wall.js` | Skeleton pieces buried in the wall (one skeleton per depth, v64), bone sense, digging them free |
| `js/fractures.js` | Pickaxe critical hits / cracks |
| `js/pouch.js` | Pouch/sack physics, gem pocket, sifting mesh |
| `js/input.js` | Pointer/touch input, tool belt |
| `js/workshop.js` | Skill tree (upgrades screen) |
| `js/museum.js` | Museum halls, case zoom, bone tray |
| `js/sorting.js` | Sorting table: input, simulation, lava trough, drawing |
| `js/geodes.js` | Geode buying/rolling, bench screen input/sim/drawing |
| `js/geode-shell.js` | Geode shell 2 px cell sim, collection book, pixel icons, shop crate; **HUD button wiring** (store/museum/sort/nav) |
| `js/simulation.js` | Dev tools (money, wipe, depth), main physics step |
| `js/power-tools.js` | Drill (heat), vacuum hose, dynamite |
| `js/render.js` | Mine rendering, pixel-art sack |
| `js/shop-draw.js` | Shop stall and lava pit drawing |
| `js/hazards.js` | Gas pockets, jets, leaked-gas cloud `gasF` (v64), water seeps and the flooding pit (`wVol`, `waterPour`, v67) |
| `js/loop.js` | Frame loop (`frame`, `tick`, `recover`), adaptive graphics, `resize`, welcome-back payout |
| `js/meta.js` | Play-time stats / analytics (`ANALYTICS_KEY`), tutorial, settings sign, story goal (v63), dig map + lift (v64), stall dynamite button + tool tip cards (v67) |
| `js/minecart.js` | Mine cart at the end of a finished depth, the cart ride between depths (v65) |
| `js/test-hooks.js` | `window.__pit` hooks, then starts the game loop |

Other: `sw.js` (offline cache), `manifest.webmanifest`, `icons/`, `scripts/copy-web.mjs` (copies the game into
`www/` for Capacitor), `android/`, `ios/`, `.github/workflows/android.yml` (APK build).
