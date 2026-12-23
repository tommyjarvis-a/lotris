# LoTris <3

A neon falling-blocks puzzle game with glassy neon blocks, a synthwave backdrop, and a light-beam line clear. Open `index.html` in Firefox (or any modern browser, desktop or phone).
Live: https://tommyjarvis-a.github.io/lotris/

## Controls

**Keyboard**

| Key | Action |
|---|---|
| Left / Right or A / D | move |
| Down or S | soft drop (hold it: one row at once, then 20 rows per second) |
| Space | hard drop |
| Up, W or X | rotate clockwise |
| Z / Ctrl | rotate counter-clockwise |
| C / Shift | hold |
| P / Esc | pause menu / resume |
| M | mute / unmute |
| Enter | start / retry |

Since v1.3.2 WASD works like the arrow keys during play. On the title screen W / S pick the music score and A / D the start level, like Up / Down and Left / Right. The soft drop has its own repeat that does not depend on the operating system's key repeat: the first row drops on the key press, after 150 ms it drops a row every 50 ms (20 rows per second, the same as holding the touch screen DROP button) until you let go of Down / S (holding both is still one repeater), pause, or the window loses focus. A soft-dropped row still scores 1 point.

**Fix in v1.3.2: the falling piece no longer shows a stale or missing shape after you rotate it (Safari / WebKit with WebGL).** The rotation itself was always correct (the game state rotates every time). The WebGL post layer (post.js) copied the board canvas into its texture on the same frame the board was redrawn and then cleared its "board changed" flag. WebKit hands over the previous frame's pixels for that copy, so nothing uploaded the new frame afterwards: the screen kept the pre-rotation shape (or only the ghost) until something else changed the board, such as the next gravity step. The layer now keeps the board marked as changed for the next two frames after every change, so the fresh frame is always uploaded (post.js BOARD_UPLOADS). Chrome and Firefox were not affected. This bug is older than v1.3.x (it is in v1.2.1 as well). Pieces still spawn on the two hidden top rows, as before.

**Touch (phones and tablets)** - the whole board area is the touch surface:

- **Swipe left / right**: moves the piece one column per cell-width of finger travel, continuously while you drag.
- **Tap**: rotate clockwise.
- **Swipe up**: hold the piece.
- **Drop button** (v1.3.3): a neon DROP button on touch screens (coarse pointers only, shown while a game is running). Hold it to drop faster: one row at once, then 20 rows per second after 150 ms, exactly like holding Down / S (it uses the same repeater). Let go, pause, switch away or lose focus and it stops. It sits outside the board (under it on phones in portrait, at the bottom-right corner on tablets and in landscape), so it never triggers a swipe or a tap, and you can hold it with one thumb while swiping the board with the other. Size and position are variables at the top of dropbtn.css.
- **No instant drop on touch** (v1.3.3): double tap no longer hard-drops (two quick taps just rotate twice) and tap-and-hold no longer soft-drops (moving a piece around triggered it by accident). A press that stays put for more than 250 ms does nothing.
- Corner button: the three-bar pause-menu button (top-left, 48 px). The corner speaker/mute button was removed; mute is on the M key, and the Music and FX volume sliders are in Options and the pause menu.

Pinch-zoom, double-tap zoom, and page scrolling are disabled while playing.

## Graphics

The falling piece casts a soft coloured light on nearby blocks and the grid, blocks have soft drop shadows, and the well has an inner shadow. Hard drops and line clears flash with light. On browsers with WebGL a post-process pass adds bloom, a light vignette, faint scanlines and chromatic aberration, and a shockwave ripple on a 4-line clear; the static layers are cached and the shader pass only redraws when something changes. Without WebGL (or with ?nogl=1 in the address) the game keeps the plain 2D look.

## Levels (v1.3.0)

There are 10 levels, driven by the score: a new level every 10,000 points (level 10 at 90,000). Line clears score points but no longer change the level by themselves. Level 1 is the original speed (1000 ms per row); level 10 is 70% faster (588 ms). The speed of every level comes from one constant: `LOTRIS_CONFIG.MAX_SPEEDUP` in core.js (0.70), with `interval(n) = BASE_INTERVAL / (1 + MAX_SPEEDUP)^((n-1)/(LEVELS-1))` and a 50 ms floor. Change that one number (or LEVELS) and all ten levels rescale; level 1 always equals the base interval. There is no per-level speed table. The music keeps its tempo ramp (+3% per level, capped at 1.25).

Each level also has its own look (the old "stages"): at each level-up the tile atlas, halos, board frame, panels and grid tint change, a banner plays and the level-up sound is reused. The levels are 1 original, 2 FROST, 3 EMBER, 4 ABYSS, 5 JEWEL, 6 BLACKLIGHT, 7 AURORA, 8 SYNTHWAVE SUNSET, 9 TOXIC, 10 REDLINE (7 to 10 are the Designer's approved v5 palettes). The ghost piece, hold and next previews take the level's palette. A new game starts at the start level chosen on the title screen. The swap works in the WebGL path and in the 2D fallback (?nogl=1).

**Preloading.** While you play level n, the art of level n+1 (tiles, halos, frame, panel) and its banner strip are fetched and decoded in the background. A swap waits until all four images are decoded and keeps the old frame and fill on screen until then; if one fails the old look stays. The banner only starts once its strip is ready. Images of levels other than the current and next one are released. The banner strips were re-encoded (768 px wide, quality 70, about 0.2 MB each instead of 0.6 to 1.1 MB).

Debug: add ?stage=N (1-10) to the URL to start a game already at level N (it does not touch the best score). The old ?scores=all preview flag still does nothing harmful: since v1.3.1 B and C are selectable without it, so it is simply ignored.

## Performance options and developer settings (v1.4.1)

**Options > Performance** has two switches, both saved on the device (localStorage key `lotris.perf`):

- **Background animation**: off paints the city background once as a still frame (no 30 fps canvas loop) and stops the title screen's drifting blocks and rain. The first-run default follows the system's reduced-motion setting; after you touch the switch your choice wins.
- **Visual effects (shaders)**: off switches the WebGL pass off at once (no reload) and the game uses the plain 2D look, the same as `?nogl=1`. `?nogl=1` always wins over the switch.

On a computer with no GPU the animated background is the expensive part: measured in a software-rendered browser, the page went from 2 to 8 frames per second with everything on to 48 to 60 with the background animation off.

**Developer settings.** Options > About > tap the version number 7 times (within 1.5 s) unlocks a Developer settings button (the unlock is saved too). It lists: base gravity (ms per row at level 1), MAX_SPEEDUP, number of levels, points per level, soft-drop delay and rate, left/right repeat delay (0 = the system key repeat) and rate, lock delay, spawn row (hidden or visible), board opacity, background brightness, and the music tempo step and cap. Every row says LIVE (applies at once) or NEXT GAME (the number of levels). Values are saved in `lotris.dev`; **Reset to defaults** clears them and **Copy settings** puts the whole thing (version, performance and developer values) on the clipboard as JSON. The table of rows, ranges and defaults is in settings.js (DEV_DEFS). The speed of every level still comes from the formula `interval(n) = base / (1 + MAX_SPEEDUP)^((n-1)/(LEVELS-1))` with a 50 ms floor: no table.

## Pause menu (v1.3.0)

The three-bar button in the top-left corner (48 px, clear of the board and the HUD) pauses the game and opens a menu: Resume, Exit to title (saves the best score first), a music volume slider and an FX volume slider (both applied live and saved in localStorage), and the credit "Made by Steven Moran". P and Esc open and close it too. A paused game is never reloaded by the auto-update (the v1.2.1 rule).

## Title options (v1.3.0)

The title screen has a MUSIC select (scores A, B, C) and a START LEVEL select (1 to 10), like NES Tetris. Tap a button, or use the arrow keys (left/right = level, up/down = score). Both choices are saved in localStorage (`lotris.options`). Since v1.3.1 all three scores are playable: **A** Neon Heart (the original synthwave theme), **B** Koi Pond Nocturne (90 BPM, C# minor, a melancholic rainy koi pond with koto, shakuhachi and taiko-style parts) and **C** Neon Rain Alley (125 BPM, D Dorian, a driving rainy Tokyo alley with shamisen-style riffs and taiko). B and C are the hiss-free v2 renders from Game Sound. They use the same four layers as A (level 1 = pads/bass + drums, level 2 adds the arps, level 3 and up the lead), loop seamlessly (0.5 s padded loops of 149.333 s and 153.6 s), sit at about -16 LUFS when all four layers play, and follow the same tempo rule (+3% per level, capped at 1.25). B and C have no separate title loop or game-over sting: on the title screen they loop their own pads/bass stem, and at game over the music simply stops while the game-over effect plays. **Lazy loading:** B and C are fetched only when you pick them (4.8 MB of ogg for B and 5.3 MB for C; the m4a files that Safari uses are 6.0 MB and 6.3 MB), never on a default load, so the first-load payload is unchanged. The scores table lives in audio.js (SCORES) and is mirrored in audio/manifest.json (scores); a test checks that they match and that every file exists. To add another score, put its files in audio/music, add their entries to audio/manifest.json and add an entry to SCORES.

## Sound

Original music and sound effects (A minor, 120 BPM). A 40 second title loop plays on the title screen once you tap or press a key (browsers, and iOS in particular, only allow sound after a tap). During play a 2 minute 40 second loop runs in four layers (pads and bass, drums, arpeggios, lead): drums are in from level 1, arpeggios join at level 2 and the lead at level 3. The music also speeds up about 3% per level up to a maximum of 25% faster (all layers together, ramped over half a second); the title loop, the game-over sting and the sound effects keep their normal speed, and a new game starts at normal speed. Loops use sample-accurate looping, so there is no gap. Sound effects follow the game events (move, rotate, hold, soft and hard drop, lock, line clears, level up, pause, game over). M mutes everything; the choice is saved in this browser. Sound pauses when the tab is hidden. Browsers that can play Ogg get the ogg files, others (iOS Safari) get m4a.

## Changes in v1.2.1

- **Updates never reload a game in progress.** Before, a paused game counted as reloadable, and a hidden tab auto-pauses (an iPhone app switch), so coming back to the app after a release threw the game away. Now the update reload only happens on the title screen or the game-over screen (a playing *or* paused game is "in progress"). If an update is found at any other time it is deferred, with no request made, and is looked for again about 4 s after the next game over (long enough to read the score), unless a new game has been started by then. The loop guard (one reload per target version per session, none within 60 s) is unchanged.
- **Blank-board self-check works in WebKit.** The check used to read the 2D canvases back to find bright points to compare with the WebGL output, and that read came back all zeros in WebKit, so it never fired on iPhone. It now draws the board+fx composite into a small framebuffer the page owns (alpha forced to 1, so an all-zero readback is recognised as "readback unsupported" and not as an empty board), picks the bright points from that and compares them with the real drawing buffer in the same task as the draw. It samples about every 120 ms for a window of about 3 s after the board first has content (not 120 frames), tears the layer down after 3 blank samples in a row, keeps the layer if nothing can be read at all, and still falls back to the 2D read where the owned framebuffer is unavailable. `?glblank=1` still forces the fallback.
- **version.json 404:** a missing version.json is requested at most once per session, and not at all when the page is opened from disk (file://). The one console 404 for a missing file cannot be avoided from script.

## Updates

The page fetches `version.json` (never cached) on load, whenever the app becomes visible again and on `pageshow`. If the version there differs from the one baked into the page (`LOTRIS_VERSION` in update.js) it reloads once; it never reloads while a game is running or paused (only on the title and game-over screens; see v1.2.1 above), never twice for the same version in one session, and ignores network failures, so it works offline. All script, stylesheet, manifest, icon and asset URLs carry `?v=<version>` so a reload fetches the new files. There is no service worker. To release: bump `LOTRIS_VERSION`, `version.json` and the `?v=` strings together. `version.json` also records the parent commit (a commit cannot contain its own SHA).

To help diagnose graphics problems: `?nogl=1` forces the plain 2D look, and `?glblank=1` forces the post layer's blank-output self-check to fail so the automatic fallback can be seen.

## Phone layout

On narrow portrait screens (tested at 440x956 and 420x912 CSS px, device pixel ratio 3) the page becomes a compact top bar (HOLD, score / lines / level, NEXT x3) above the largest well that fits, sized with 100dvh and the safe-area insets. On tablets in portrait (tested at 820x1180) the desktop layout shrinks the board so the side panels stay on screen. The desktop layout is unchanged. Canvases are sized in device pixels, so they stay crisp at DPR 3. Best scores are kept in the browser under the same key as before, so earlier high scores carry over.

## Changes in v1.5.0

- **Audio Polish Pack v2:** upgraded Score A "Neon Heart" and rebuilt Score C "Neon Rain Alley" (D Dorian, 125 BPM), tension loops for the warning and critical stack heights, a Japanese game-over sting for Scores B and C, upgraded hard-drop, lock and soft-drop sounds, and new dust puff, hard-drop beam, danger release, stage banner, menu and score-switch sounds. Line-clear sounds rise in pitch on consecutive clears (the first clear stays in key). Core gameplay sounds are the same on every level and every music score.
- **VFX polish pass** (vfx-polish.js, vfx-polish.css).
- **Volumetric landing dust** (vdust.js): the developer setting "Air cushion" picks the landing dust style. The default is Concept 3, Sumi-e Ink & Mist, which plays the custom sfx_mist_puff_01..04 landing sounds (instead of the dust puff) on every level and score. ?dust=v1, ?dust=v2, ?dust=v3 and ?dust=current select a style directly.

## Files

| File | What |
|---|---|
| index.html | page, board loop, overlays, keyboard |
| core.js | game logic (createGame()), no DOM; LOTRIS_CONFIG (MAX_SPEEDUP, LEVELS, BASE_INTERVAL, 50 ms floor), levelForScore, levelInterval, startLevel option, debugSetScore/debugSetLevel |
| touch.js | createGestures(h): tap / swipe / swipe-up state machine (testable), setupTouch(el, h) that feeds it pointer events, the keyboard map and repeater (createKeyInput) and setupDropButton(el, keys), the touch DROP button |
| dropbtn.css | the DROP button: look, placement, safe areas, size and position variables at the top |
| fx.js | createFx(canvas, opts): line-clear light beam, glass-shard and spark particles, shake and TETRIS! text, hard-drop and line-clear light flashes |
| layout.js | board sizing (desktop and phone) and crisp mini pieces |
| art.js | glass tile renderer: tile atlas, cached pre-scaled tiles, well grid, landing guide, glow under the falling piece, soft shadows, falling-piece light, cached static layer |
| stages.js | pure level data (10 palettes, asset paths, banner schedule), createStageController() (with next-level preload) and createBanner() |
| menu.js, menu.css | title options (load/save, step functions) and the pause-menu state machine, plus their styles |
| stages.css | per-stage frame/panel/grid accents (body.stage-N) and the STAGE N banner overlay |
| art.css | fonts, neon board frame and panels |
| effects.css | well inner shadow, WebGL layer, 44 px corner-button tap targets |
| post.js | createPost(): WebGL bloom, vignette, scanlines, chromatic aberration and 4-line shockwave ripple. Every texture is defined from the start, the backing size is clamped to the GPU limits and a memory budget, and a runtime self-check (GL error, lost context, exception, or blank output while the board has content; time-window sampling that works in WebKit) tears the layer down to the plain 2D look |
| settings.js | LotrisSettings: the developer-settings table (DEV_DEFS), clamp / sanitize / load / save, the performance flags, mappers to the game, touch and tempo settings, the 7-tap counter. No DOM |
| settings-ui.js | the Performance switches, the About taps and the developer menu (DOM), and the window.lotrisSettings API |
| update.js | LOTRIS_VERSION (baked in), version compare, isIdlePhase() and createUpdater(): checks version.json on load, when the app becomes visible, on pageshow and after a game over, and reloads once if the deployed version differs and no game is in progress (loop guard in sessionStorage/localStorage) |
| version.json | `version` (read by update.js; the only field it uses), `tag` (vX.Y.Z of this release) and `parent` (full SHA of the commit the release was built on). A commit cannot contain its own SHA, so there is deliberately no `commit` field: resolve the release commit from the tag (`git rev-parse vX.Y.Z^{commit}`). Before v1.4.0 the `commit` field held the parent SHA, which was misleading. |
| audio.js | createAudio(env): music and sound effects on the Web Audio API (ogg, m4a fallback for iOS), unlocks on the first tap or key press, title loop, 4 gameplay layers that stack by level and speed up 3% per level, game-over sting, 15 sound-effect events, mute and volume saved in localStorage, pauses when the tab is hidden |
| audio/ | music (ogg + m4a) and sound effects (ogg + m4a), AUDIO_SPEC.md, manifest.json and the audio LICENSES.md |
| glue.js | wires touch, effects, corner buttons, M key and the touch/keyboard help text |
| dust.js | baseline landing dust |
| vdust.js | volumetric landing dust (Concepts 1 to 3, default Concept 3) and its lens layer |
| vfx-polish.js, vfx-polish.css | VFX polish pass |
| mobile.css | phone layout, effect/overlay styles, corner buttons |
| manifest.webmanifest | home-screen name and icons |
| assets/ | tiles, line-clear beam and particles, backgrounds, frames, fonts, icons, wordmark (see LICENSES.md) |
| test.js, test.html | 2888 checks in node (2645 in test.html, which skips the two version.json file checks and the node-only groups: file-on-disk checks and the preload sandbox): game logic incl. all 28 SRS rotations, the level maths (MAX_SPEEDUP rescaling, start level, thresholds), the 10-level stage data and assets, the preload sandbox (fake Image: no swap before all four images decode, failure keeps the old look, eviction), menu.js (options and pause menu), the audio scores hook, the touch gestures, the audio wiring against a mock AudioContext, the WebGL post layer self-check and fallback against a mock GL context, and the auto-update version compare and loop guard |

## Credits

- Code: written by qwen2.5-coder:14b, a local model running on Steven's own machine through Ollama, with Grok Bot as architect and reviewer (small hand fixes only).
- Art: original art by Grok Bot's Game Designer, made for this game.
- Music and sound effects: original work by Grok Bot's Game Sound, made for this game (see audio/LICENSES.md).
- Fonts: Orbitron and Oxanium, SIL Open Font License 1.1. Full details in LICENSES.md.
