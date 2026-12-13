# LoTris <3

A neon falling-blocks puzzle game with glassy neon blocks, a synthwave backdrop, and a light-beam line clear. Open `index.html` in Firefox (or any modern browser, desktop or phone).
Live: https://tommyjarvis-a.github.io/lotris/

## Controls

**Keyboard**

| Key | Action |
|---|---|
| Left / Right | move |
| Down | soft drop |
| Space | hard drop |
| Up / X | rotate clockwise |
| Z / Ctrl | rotate counter-clockwise |
| C / Shift | hold |
| P / Esc | pause / resume |
| M | mute / unmute |
| Enter | start / retry |

**Touch (phones and tablets)** - the whole board area is the touch surface:

- **Swipe left / right**: moves the piece one column per cell-width of finger travel, continuously while you drag.
- **Tap**: rotate clockwise.
- **Swipe up**: hold the piece.
- **Tap and hold**: after a very short moment (about 0.15 s) the piece drops fast (about 20 rows per second) for as long as your finger stays down; lift to stop. Small finger drift does not count as a swipe.
- **Double tap** (two quick taps in the same spot): hard drop. The first tap still rotates instantly; the second one undoes that rotation and drops the piece.
- Small corner buttons: pause (bottom-left on phones, top-left on desktop) and sound (opposite corner).

Pinch-zoom, double-tap zoom, and page scrolling are disabled while playing.

## Graphics

The falling piece casts a soft coloured light on nearby blocks and the grid, blocks have soft drop shadows, and the well has an inner shadow. Hard drops and line clears flash with light. On browsers with WebGL a post-process pass adds bloom, a light vignette, faint scanlines and chromatic aberration, and a shockwave ripple on a 4-line clear; the static layers are cached and the shader pass only redraws when something changes. Without WebGL (or with ?nogl=1 in the address) the game keeps the plain 2D look.

## Stages (v1.2.0)

Every 10,000 points the game moves up a stage: 10k = stage 2 (FROST), 20k = 3 (EMBER), 30k = 4 (ABYSS), 40k = 5 (JEWEL), 50k = 6 (BLACKLIGHT, the last). At each swap the tile atlas, halos, board frame, panels and grid tint change, a STAGE N banner animation (16 frames, 0.89 s) plays and the existing level-up sound is reused. Each stage also multiplies the gravity interval on top of the level speed: x0.95, x0.90, x0.86, x0.82, x0.78 for stages 2-6 (never below 50 ms). The ghost piece, hold and next previews take the current stage's palette. A new game goes back to stage 1. The swap works in the WebGL path and in the 2D fallback (?nogl=1). Stage 1 art is unchanged.

Debug: add ?stage=N (1-6) to the URL to start a game already in that stage (it does not touch the score or the best score).

## Sound

Original music and sound effects (A minor, 120 BPM). A 40 second title loop plays on the title screen once you tap or press a key (browsers, and iOS in particular, only allow sound after a tap). During play a 2 minute 40 second loop runs in four layers (pads and bass, drums, arpeggios, lead): drums are in from level 1, arpeggios join at level 2 and the lead at level 3. The music also speeds up about 3% per level up to a maximum of 25% faster (all layers together, ramped over half a second); the title loop, the game-over sting and the sound effects keep their normal speed, and a new game starts at normal speed. Loops use sample-accurate looping, so there is no gap. Sound effects follow the game events (move, rotate, hold, soft and hard drop, lock, line clears, level up, pause, game over). The speaker button (or M) mutes everything; the choice is saved in this browser. Sound pauses when the tab is hidden. Browsers that can play Ogg get the ogg files, others (iOS Safari) get m4a.

## Changes in v1.2.1

- **Updates never reload a game in progress.** Before, a paused game counted as reloadable, and a hidden tab auto-pauses (an iPhone app switch), so coming back to the app after a release threw the game away. Now the update reload only happens on the title screen or the game-over screen (a playing *or* paused game is "in progress"). If an update is found at any other time it is deferred, with no request made, and is looked for again about 4 s after the next game over (long enough to read the score), unless a new game has been started by then. The loop guard (one reload per target version per session, none within 60 s) is unchanged.
- **Blank-board self-check works in WebKit.** The check used to read the 2D canvases back to find bright points to compare with the WebGL output, and that read came back all zeros in WebKit, so it never fired on iPhone. It now draws the board+fx composite into a small framebuffer the page owns (alpha forced to 1, so an all-zero readback is recognised as "readback unsupported" and not as an empty board), picks the bright points from that and compares them with the real drawing buffer in the same task as the draw. It samples about every 120 ms for a window of about 3 s after the board first has content (not 120 frames), tears the layer down after 3 blank samples in a row, keeps the layer if nothing can be read at all, and still falls back to the 2D read where the owned framebuffer is unavailable. `?glblank=1` still forces the fallback.
- **version.json 404:** a missing version.json is requested at most once per session, and not at all when the page is opened from disk (file://). The one console 404 for a missing file cannot be avoided from script.

## Updates

The page fetches `version.json` (never cached) on load, whenever the app becomes visible again and on `pageshow`. If the version there differs from the one baked into the page (`LOTRIS_VERSION` in update.js) it reloads once; it never reloads while a game is running or paused (only on the title and game-over screens; see v1.2.1 above), never twice for the same version in one session, and ignores network failures, so it works offline. All script, stylesheet, manifest, icon and asset URLs carry `?v=<version>` so a reload fetches the new files. There is no service worker. To release: bump `LOTRIS_VERSION`, `version.json` and the `?v=` strings together. `version.json` also records the parent commit (a commit cannot contain its own SHA).

To help diagnose graphics problems: `?nogl=1` forces the plain 2D look, and `?glblank=1` forces the post layer's blank-output self-check to fail so the automatic fallback can be seen.

## Phone layout

On narrow portrait screens (tested at 440x956 and 420x912 CSS px, device pixel ratio 3) the page becomes a compact top bar (HOLD, score / lines / level, NEXT x3) above the largest well that fits, sized with 100dvh and the safe-area insets. On tablets in portrait (tested at 820x1180) the desktop layout shrinks the board so the side panels stay on screen. The desktop layout is unchanged. Canvases are sized in device pixels, so they stay crisp at DPR 3. Best scores are kept in the browser under the same key as before, so earlier high scores carry over.

## Files

| File | What |
|---|---|
| index.html | page, board loop, overlays, keyboard |
| core.js | game logic (createGame()), no DOM; stage maths (stageForScore, stageSpeed, gravityInterval) and debugSetScore/debugSetStage |
| touch.js | createGestures(h): tap / double tap / tap-and-hold fast drop / swipe / swipe-up state machine (testable), and setupTouch(el, h) that feeds it pointer events |
| fx.js | createFx(canvas, opts): line-clear light beam, glass-shard and spark particles, shake and TETRIS! text, hard-drop and line-clear light flashes |
| layout.js | board sizing (desktop and phone) and crisp mini pieces |
| art.js | glass tile renderer: tile atlas, cached pre-scaled tiles, well grid, landing guide, glow under the falling piece, soft shadows, falling-piece light, cached static layer |
| stages.js | pure stage data (palettes, asset paths, banner schedule), createStageController() and createBanner() |
| stages.css | per-stage frame/panel/grid accents (body.stage-N) and the STAGE N banner overlay |
| art.css | fonts, synthwave background, neon board frame and panels |
| effects.css | well inner shadow, WebGL layer, 44 px corner-button tap targets |
| post.js | createPost(): WebGL bloom, vignette, scanlines, chromatic aberration and 4-line shockwave ripple. Every texture is defined from the start, the backing size is clamped to the GPU limits and a memory budget, and a runtime self-check (GL error, lost context, exception, or blank output while the board has content; time-window sampling that works in WebKit) tears the layer down to the plain 2D look |
| update.js | LOTRIS_VERSION (baked in), version compare, isIdlePhase() and createUpdater(): checks version.json on load, when the app becomes visible, on pageshow and after a game over, and reloads once if the deployed version differs and no game is in progress (loop guard in sessionStorage/localStorage) |
| version.json | the deployed version, read by update.js |
| audio.js | createAudio(env): music and sound effects on the Web Audio API (ogg, m4a fallback for iOS), unlocks on the first tap or key press, title loop, 4 gameplay layers that stack by level and speed up 3% per level, game-over sting, 15 sound-effect events, mute and volume saved in localStorage, pauses when the tab is hidden |
| audio/ | music (ogg + m4a) and sound effects (ogg + m4a), AUDIO_SPEC.md, manifest.json and the audio LICENSES.md |
| glue.js | wires touch, effects, corner buttons, M key and the touch/keyboard help text |
| mobile.css | phone layout, effect/overlay styles, corner buttons |
| manifest.webmanifest | home-screen name and icons |
| assets/ | tiles, line-clear beam and particles, backgrounds, frames, fonts, icons, wordmark (see LICENSES.md) |
| test.js, test.html | 2376 checks in node (2374 in test.html, which skips the two version.json file checks; includes the v1.2.0 stage tests and the v1.2.1 self-check and idle-update tests, many of them loops over level x stage and banner frames): game logic incl. all 28 SRS rotations, the touch gestures, the audio wiring (load, loops, layers, speed-up, sound effects, mute, tab visibility) against a mock AudioContext, the WebGL post layer self-check and fallback against a mock GL context, and the auto-update version compare and loop guard |

## Credits

- Code: written by qwen2.5-coder:14b, a local model running on Steven's own machine through Ollama, with Grok Bot as architect and reviewer (small hand fixes only).
- Art: original art by Grok Bot's Game Designer, made for this game.
- Music and sound effects: original work by Grok Bot's Game Sound, made for this game (see audio/LICENSES.md).
- Fonts: Orbitron and Oxanium, SIL Open Font License 1.1. Full details in LICENSES.md.
