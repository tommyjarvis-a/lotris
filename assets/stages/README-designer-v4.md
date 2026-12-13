# LoTris <3: stage palettes v4 (final direction: the original tile design, palette swap only)

v2 and v3 are untouched. No game code was edited and nothing was pushed.

## What changed vs stage 1
Nothing but the 7 piece colours (plus the frame/grid accent and banner colours, derived from each palette).
- The renderer is the stage-1 renderer. `src/tilegen.py` is called with no motif, glyph or tint, so shape, bevel, diagonal glass streaks, gloss, glow, halos and the locked/ghost/dim variants are identical to stage 1.
- `python3 src/fidelity.py` shows a max pixel difference of 0 against the shipped stage-1 tiles and halos.
- No marks, no face patterns, no rim tints.
- Palettes were chosen by mood, then tuned with a bounded search (`src/refine_palettes.py`) for more lightness and hue separation under deuteranopia/protanopia. Colours may move only a small amount (about 10 L*, 14 C*, 12 degrees of hue) from the hand-picked starts, so each keeps its mood.

## Palettes (I O T S Z J L)
| Stage | Name | Mood | I | O | T | S | Z | J | L | Frame accent / accent 2 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | NEON GLASS (original) | full-spectrum neon | #00f0ff | #ffe600 | #c040ff | #39ff14 | #ff2a6d | #2a7bff | #ff9a1f | #00f0ff / #ff2a6d |
| 2 | FROST | pastel ice: pale, airy, high-key | #bcf2fa | #f7ee84 | #ac99d0 | #a3f1b3 | #e28096 | #49a0fe | #e39664 | #bcf2fa / #e28096 |
| 3 | EMBER | forge heat: reds, golds and amber, with teal and blue counterpoints | #fff1c9 | #fae059 | #c71750 | #00b3a1 | #d52513 | #486df1 | #fd8200 | #fd8200 / #fae059 |
| 4 | ABYSS | deep sea: teals, ocean blues and seafoam, one coral | #4ffcdf | #cef663 | #7d85ed | #176f52 | #ff8b94 | #2d43de | #6cbbe2 | #4ffcdf / #7d85ed |
| 5 | JEWEL | cut gems: teal, topaz, amethyst, emerald, ruby, periwinkle, pearl | #18a3a0 | #e9a920 | #7f00d7 | #40bc67 | #b00846 | #6660cd | #eef3ff | #40bc67 / #e9a920 |
| 6 | BLACKLIGHT | UV party: violet, magenta and acid neons | #fbf8fd | #fcf443 | #e83bfc | #17e089 | #dc481e | #7500e3 | #6cb4e0 | #c060ff / #e83bfc |

## Colour-blind check (closest-pair ΔE, CIE76 on the mean colour of each locked tile, Machado severity 1.0)
Run `python3 src/cvd.py`; the visual check is mockups/07_colourblind_check.png.

| Stage | Normal | Deuteranopia | Protanopia |
|---|---|---|---|
| 1 | 31.6 | 4.3 | 3.5 |
| 2 FROST | 20.5 | 14.3 | 13.2 |
| 3 EMBER | 28.4 | 19.0 | 19.3 |
| 4 ABYSS | 27.3 | 15.3 | 16.2 |
| 5 JEWEL | 28.7 | 21.1 | 20.7 |
| 6 BLACKLIGHT | 25.0 | 19.8 | 20.5 |

All new stages separate the closest pair at least 3x better than stage 1. This comes from lightness spread (L* from about 32 to 77) plus hue. With no piece marks, the shapes still tell pieces apart as before.

## Files (same layout as v2)
- **stageN/tiles/** (N = 2 to 6):
  - tiles128.webp: drop-in, SLOT 136, PAD 4, TILE 128, columns IOTSZJL, rows active/locked/ghost/dim (also .png and tiles128.json)
  - halos192.webp (and .png)
  - 256 px masters tile_{K}_{variant}.png, halo_{K}.png (384 px)
  - atlas_tiles.png/.webp/.json
  - contact_sheet_128px.png
- **stageN/well_frame_9slice@3x.png, panel_9slice@3x.png:** the stage-1 frame generator re-run in each stage's accent colours (same 96/72 px slices).
- **stage-accents.css:** body.stage-N rules for the frame, labels, glows and corner buttons, plus --stage-grid and --stage-grid-dot for the grid hairlines.
- **fx/stage_banner_N.png / @2x / .svg:** "STAGE N" plus the stage name in the wordmark construction, coloured to each palette.
- **fx/stage_up_N_q85.webp** (lossless .webp, .png and _frames/) and **fx/stage_up.json:** 16-frame banner animation as in v2.
- **mockups/** and **mockups/jpg/** (under 600 KB each):
  - 01 six stages side by side at 1:1 phone pixels
  - 02 six full phone screens
  - 03 and 04 phone in-game shots (Ember, Jewel)
  - 05 desktop 1440x900 (Abyss)
  - 07 colour-blind sheet
  - 08 banners
  - 09 tile sheets
- **src/:** tilegen.py, stages_cfg.py (palettes), refine_palettes.py and optimize_palettes.py (palette search), cvd.py, fidelity.py, build.py, banner.py, render_mockups.py, compose.py, palprev.py.
- **mockup-src/:** repo copies with each stage's files swapped in, used only for screenshots.

## Integration (as v2)
Copy stageN/tiles/tiles128.webp and halos192.webp plus the two 9-slices into assets/stages/stageN/. Add a stage switch to art.js that swaps atlas.src and halos.src, then clears the cache and redraws. Add the stage-accents.css rules and set body.className = 'stage-' + n. Use --stage-grid and --stage-grid-dot in gridCanvas() instead of the hard-coded cyan, and add the stage to gridCache.key. Play fx/stage_up_N on the swap, as in v2.

## Known issues
- **FROST:** this is the softest set by design (pastel). It has the lowest CVD separation of the five (14.3/13.2), though still well above stage 1.
- **Whites and pastels:** EMBER's I, JEWEL's L and BLACKLIGHT's I are near-white. Each has no other near-white in its own stage, but they may look slightly grey against the glass streaks.
- **Desktop shots:** the mockup frame and panels carry the stage accent, but the page background art stays the stage-1 background (unchanged, as before).
- **Mockup grid hairlines:** in the mockup copies only, art.js was patched to use the stage accent. Dev makes this change in the real game.
