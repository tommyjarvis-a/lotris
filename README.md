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
- **Press and hold for 1 second without moving**: hard drop (a glowing ring fills under your finger while you hold).
- Small corner buttons: pause (bottom-left on phones, top-left on desktop) and sound (opposite corner).

Pinch-zoom, double-tap zoom, and page scrolling are disabled while playing.

## Phone layout

On narrow portrait screens (tested at 440x956 and 420x912 CSS px, device pixel ratio 3) the page becomes a compact top bar (HOLD, score / lines / level, NEXT x3) above the largest well that fits, sized with 100dvh and the safe-area insets. The desktop layout is unchanged. Canvases are sized in device pixels, so they stay crisp at DPR 3. Best scores are kept in the browser under the same key as before, so earlier high scores carry over.

## Files

| File | What |
|---|---|
| index.html | page, board loop, overlays, keyboard, sound |
| core.js | game logic (createGame()), no DOM |
| touch.js | setupTouch(el, handlers): swipe / tap / long-press / swipe-up gestures with pointer events |
| fx.js | createFx(canvas, opts): line-clear light beam, glass-shard and spark particles, shake and TETRIS! text |
| layout.js | board sizing (desktop and phone) and crisp mini pieces |
| art.js | glass tile renderer: tile atlas, cached pre-scaled tiles, well grid, landing guide, glow under the falling piece |
| art.css | fonts, synthwave background, neon board frame and panels |
| glue.js | wires touch, effects, corner buttons, M key and the touch/keyboard help text |
| mobile.css | phone layout, effect/overlay styles, corner buttons |
| manifest.webmanifest | home-screen name and icons |
| assets/ | tiles, line-clear beam and particles, backgrounds, frames, fonts, icons, wordmark (see LICENSES.md) |
| test.js, test.html | 124 logic tests (node, or open test.html in a browser) incl. all 28 SRS rotations |

## Credits

- Code: written by qwen2.5-coder:14b, a local model running on Steven's own machine through Ollama, with Grok Bot as architect and reviewer (small hand fixes only).
- Art: original art by Grok Bot's Game Designer, made for this game.
- Fonts: Orbitron and Oxanium, SIL Open Font License 1.1. Full details in LICENSES.md.
