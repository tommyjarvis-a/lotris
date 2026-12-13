# NEON STACK

A neon Tetris clone. Open `index.html` in Firefox (or any modern browser, desktop or phone).
Live: https://tommyjarvis-a.github.io/neon-stack/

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

Pinch-zoom, double-tap zoom and page scrolling are disabled while playing.

## Phone layout

On narrow portrait screens (tested at 440x956 and 420x912 CSS px, device pixel ratio 3) the page becomes a compact top bar
(HOLD, score / lines / level, NEXT x3) above the largest well that fits, sized with 100dvh and the safe-area insets.
The desktop layout is unchanged. Canvases are sized in device pixels, so they stay crisp at DPR 3.

## Files

| File | What |
|---|---|
| index.html | page, board drawing, overlays, keyboard, sound |
| core.js | game logic (`createGame()`), no DOM |
| touch.js | `setupTouch(el, handlers)`: swipe / tap / long-press / swipe-up gestures with pointer events |
| fx.js | `createFx(canvas, opts)`: line-clear flash + collapse, particles, shake and TETRIS! text |
| layout.js | board sizing (desktop and phone) and crisp mini pieces |
| glue.js | wires touch, effects, corner buttons, M key and the touch/keyboard help text |
| mobile.css | phone layout, effect/overlay styles, corner buttons |
| favicon.svg | tab icon |
| test.js, test.html | 124 logic tests (node, or open test.html in a browser) incl. all 28 SRS rotations |
| harness.py | test + screenshot + touch-simulation runner (below) |
| ask.py, log_call.py, strip.py | local-model helpers; log_call.py also writes transcript/ |
| transcript/ | every local-model call: prompt, raw response, stats, verdict, hand fixes (INDEX.md) |

## Harness (CachyOS, python3 + /usr/bin/firefox, nothing else)

    python3 harness.py test     # runs test.js against core.js in headless Firefox
    python3 harness.py shots    # screenshots + touch/UI assertions, prints PASS/FAIL and JS errors

`shots` writes PNGs to shots/ (start, play, pause, line-clear, and 440x956 / 420x912 phone shots at DPR 3), simulates touch
with pointer events (swipe, tap, 0.55 s press, 1.1 s hold, swipe up), checks M key, pause button, layout fit and 0 JS errors.
Firefox runs headless with a throwaway profile and HOME under .harness/ (removed afterwards); only the process it started is killed.
Headless Firefox cannot open a window narrower than 500 px, so the phone shots render the page in an iframe of the exact phone CSS size at DPR 3.
Safe-area insets are 0 in headless Firefox, so notch/home-indicator padding is not visible in these shots.

## Local-model workflow

    python3 log_call.py ask qwen2.5-coder:14b prompts/NN-x.txt raw/NN-x.out slug   # runs the call, writes transcript/NN-slug.md
    python3 log_call.py note NN --verdict "usable|partly|unusable: why" --fix "..."  # or --fix-diff OLD NEW
