# Neon Stack

Neon Stack is a neon-themed falling-block puzzle game (a Tetris-style clone) that runs in any modern web browser, on desktop or touch devices.

**Play online:** https://tommyjarvis-a.github.io/neon-stack/

Press **Enter**, or click/tap, to start.

## Controls

| Action | Keyboard |
| --- | --- |
| Move left / right | Left / Right arrow |
| Soft drop | Down arrow |
| Hard drop | Space |
| Rotate clockwise | Up arrow or X |
| Rotate counter-clockwise | Z or Ctrl |
| Hold piece | C or Shift |
| Pause / resume | P or Esc |
| Start / retry | Enter (or click/tap the overlay) |

**Touch:** on the first touch, on-screen buttons appear below the board: ◀, ▶, ⟳ (rotate), ▼ (soft drop) and HOLD.

The game pauses automatically when the tab is hidden.

## Files

- `index.html`: the game (canvas, overlays, sound)
- `core.js`: the pure game logic, with no DOM code
- `test.js`: 21 logic tests for `core.js`
- `test.html`: runs the logic tests in the browser

## Running the tests

Open [test.html](https://tommyjarvis-a.github.io/neon-stack/test.html) in a browser. It shows each failure (if any) and a final `pass N fail N` line. The tests also run in Node:

```sh
node -e "require('./core.js'); require('./test.js')"
```

## Credits

The game code was written by Steven's local model, qwen2.5-coder:14b.
