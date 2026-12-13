# LoTris <3 — Audio spec for Dev

Everything here is waiting for Steven's approval. **Don't wire it in until he OKs `preview.html`.** The game code was not touched.

- **Key:** A minor. The E major chord (harmonic minor) is the dominant. The SFX use A-minor and A-pentatonic notes, so they sit in key with the music.
- **Gameplay track:** 120 BPM, 4/4, 80 bars = exactly **160.000 s** (7,680,000 samples at 48 kHz).
  Form: Intro (8 bars) → A theme (16) → B lift (16) → A′ theme + harmony (16) → C breakdown/build (8) → B′ (16, octave lead, 16th bass). The last bar is an E chord that resolves into bar 1.
  Chords: A = Am–F–C–G, B = Dm–F–C–G–Dm–F–E–E, C = F–G–Am–Am–F–G–E–E. The main motif is E–A–B–C, rising 5-1-2-3. It recurs in the lead, title, start, TETRIS and level-up sounds.
- **Title loop:** 96 BPM, 16 bars = **40.000 s**. It plays the breakdown motif on bells, then the theme on a soft lead.
- **Game-over sting:** 3.6 s. The motif falls (C–B–A–E) over F → Am, then a tape-stop dive.

## Files (all in `music/` and `sfx/`, each as .ogg (Vorbis) and .m4a (AAC-LC), 48 kHz)
Use `.ogg` where `canPlayType('audio/ogg; codecs="vorbis"')` is truthy, otherwise `.m4a`. iOS Safari needs the m4a.
Full list with lengths, LUFS, peaks, sizes and loop points: `manifest.json`. Measurements: `qa/measurements.tsv`.

### Music
| id | purpose | loopStart / loopEnd (s) | LUFS | size m4a |
|---|---|---|---|---|
| music_game_full | full gameplay mix (simple mode) | 0.5 / 160.5 | −16.0 | 2.0 MB |
| music_game_L1_pads_bass | stem: pads + arpeggiated bass | 0.5 / 160.5 | −20.7 | 1.65 MB |
| music_game_L2_drums | stem: gated-reverb drums | 0.5 / 160.5 | −21.7 | 1.72 MB |
| music_game_L3_arps | stem: 16th arps, ping-pong delay | 0.5 / 160.5 | −24.2 | 1.66 MB |
| music_game_L4_lead | stem: lead melody, harmony, octave | 0.5 / 160.5 | −21.2 | 1.54 MB |
| music_title_loop | title / start overlay | 0.5 / 40.5 | −16.5 | 0.69 MB (128 kbps for a cleaner AAC seam) |
| music_gameover_sting | one-shot after game over | – | −15.0 | 0.04 MB |

- **The four stems are the same length and sample-aligned.** They sum exactly to `music_game_full` at −16 LUFS.
- **Loop padding:** every loop file has **0.5 s of circular padding** on each side. The first 0.5 s is the end of the loop and the last 0.5 s is its start.
  - Always loop with an `AudioBufferSourceNode`: `loop = true`, `loopStart = 0.5`, `loopEnd = 0.5 + loopSeconds`.
  - Start playback at offset 0.5.
  - The padding absorbs encoder priming and decoder delay up to ±24,000 samples. If a decoder doesn't trim AAC priming (about 1024–2112 samples), the loop window still contains exactly one period of identical audio, so it stays seamless.
  - Measured decoder offset here (ffmpeg): 0 samples for both m4a and ogg.
- **Don't use `<audio loop>`.** It would loop the padding too and isn't gapless.
- **Sizes:** music totals 9.13 MB (m4a) and 7.81 MB (ogg). The game downloads only one format.
  - Stem mode: about 7.5 MB per format, including the title, sting and SFX.
  - Full-mix-only mode: about 2.9 MB.
  - Suggestion: load the title and SFX first, then L1 + L2, then L3/L4 in the background. Use `music_game_full` on slow connections.

### Stem fade-in rules (level = `g.state.level`, 10 lines per level, no cap; gravity reaches its 50 ms floor at level 12)
| state | L1 pads+bass | L2 drums | L3 arps | L4 lead |
|---|---|---|---|---|
| title overlay | title loop only | | | |
| Level 1 | 1 | 1 | 0 | 0 |
| Level 2 | 1 | 1 | 1 | 0 |
| Level 3+ | 1 | 1 | 1 | 1 |
| paused | all stems ×0.35, optional lowpass 800 Hz | | | |
| game over | fade all stems to 0 over 0.3 s, then play music_gameover_sting after 0.25 s | | | |

- Start all four stems with the same `when` and offset 0.5 and keep them running. Fade with `gain.setTargetAtTime(v, now, 0.6)` (about 2 s fades) on the `levelup` event.
- Changes can land anywhere; the layers are designed to fit at any point.
- Level 1+2 is quieter (about −18.3 LUFS) than the full stack (−16). That's intentional: the music builds.
- Optional danger variant: not delivered. If wanted later, raise L2/L3 by +2 dB when the stack is above 15 of 20 rows. That's a cheap version needing no new files.

### SFX (rank 1 = most important; the loudness hierarchy is baked into the files, so play them all at volume 1.0 × SFX slider)
| id (variations) | trigger in source | volume | voices / cooldown | random pitch |
|---|---|---|---|---|
| sfx_tetris | `case 'clear'` with `data.count === 4` (index.html attachEvents, about line 344) | 1.0 | 1 | 0 |
| sfx_levelup | `case 'levelup'` (line 357) | 1.0 | 1 | 0 |
| sfx_clear_3 / _2 / _1 | `case 'clear'`, count 3 / 2 / 1 | 1.0 | 2 | 0 |
| sfx_gameover | `case 'gameover'` (line 361); sting follows | 1.0 | 1 | 0 |
| sfx_start | `startGame()` (line 379) | 1.0 | 1 / 0.3 s | 0 |
| sfx_harddrop_01–03 | `case 'harddrop'` (line 353), replaces `tone(120…)` | 1.0 | 2 / 50 ms | ±0.8 st |
| sfx_pause / sfx_resume | keydown `p`/`escape` (line 502), `#pauseBtn` (glue.js), `pauseOverlay` click, visibilitychange | 1.0 | 1 / 150 ms | 0 |
| sfx_lock_01–04 | `case 'lock'` (line 341), replaces `tone(90…)`. **Skip it when the lock came from a hard drop.** | 1.0 | 2 / 30 ms | ±0.8 st |
| sfx_hold | game event `'hold'` (core.js hold()); replaces `tone(220…)` in keydown c/shift and glue.js hold | 1.0 | 1 / 100 ms | 0 |
| sfx_rotate_01–04 | event `'rotate'` (core.js rotate()); replaces `tone(440…)` in keydown up/x/z/control and glue.js rotate | 0.9 | 2 / 30 ms | ±1 st |
| sfx_move_01–04 | event `'move'` (core.js tryMove()); replaces `tone(220…)` in keydown left/right and glue.js left/right | 0.9 | 2 / 30 ms | ±1 st |
| sfx_softdrop_01–04 | keydown `arrowdown` (line 478), only when `g.softDrop()` returns true | 0.8 | 1 / 45 ms | ±1 st |

**Wiring notes**
- **Use the game events, not key handlers.** core.js already emits `move`, `rotate`, `hold`, `lock`, `harddrop`, `clear`, `levelup` and `gameover` through `game.onEvent`. The key handlers play `tone()` even when a move is blocked; game events fire only on success.
  - Remove the old `tone()` calls in index.html keydown and glue.js touch handlers.
  - Soft drop has no event, so play it from the handler when `g.softDrop()` returns true.
- **Hard drop order:** `hardDrop()` emits `lock` → `clear` → (`levelup`) → `harddrop`, all in one call stack.
  - Set `window._hd = true` before `g.hardDrop()` in the keydown `' '` case and in glue.js `hardDrop`, and set it back to false after.
  - In `case 'lock'`, skip sfx_lock when `_hd` is true.
- **Clear + level up together:** delay sfx_levelup by 0.35 s so the clear chime lands first. If it's a TETRIS, delay it 0.6 s.
- **Variations:** pick at random with no immediate repeat. Apply pitch as `playbackRate = 2 ** (semis / 12)` and ±1 dB random gain on varied groups.
- **Voices:** when over the cap, steal the oldest.
- **Ducking:** duck music −4 dB for 400 ms under sfx_tetris and sfx_levelup (optional).

## iOS unlock, mute and volumes
- **Unlock:** create or resume the AudioContext on the first `pointerdown`/`touchend`/`keydown`. The existing `ensureAudio()` and glue.js listener already do this.
  - Then fetch and `decodeAudioData` each file once and cache the AudioBuffers.
  - Start the title loop only after the context is `running`.
  - Some iOS versions need a silent 1-sample buffer started inside the gesture.
- **Busses:** `master → musicGain (0.7) → destination` and `sfxGain (0.9)`.
  - Mute is on the M key (the corner mute button was removed). `toggleMute()` should set `master.gain` to 0 or 1 (ramp 30 ms) and save it to localStorage.
  - Suggested defaults: Music 70 %, SFX 90 %. If Options sliders are added later, map them to musicGain and sfxGain and save them.
- **visibilitychange:** `actx.suspend()` when hidden and `resume()` on return. The game already auto-pauses.

## Minimal loader / loop snippet
```js
const EXT = new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
const buf = {};
async function load(id, dir) {
  const r = await fetch(`audio/${dir}/${id}.${EXT}`);
  buf[id] = await actx.decodeAudioData(await r.arrayBuffer());
}
function playLoop(id, when, gainNode, loopSec) {
  const s = actx.createBufferSource();
  s.buffer = buf[id];
  s.loop = true;
  s.loopStart = 0.5;
  s.loopEnd = 0.5 + loopSec;              // 160 gameplay, 40 title
  s.connect(gainNode);
  s.start(when, 0.5);
  return s;
}
// stems: const t = actx.currentTime + 0.1; STEMS.forEach((id, i) => playLoop(id, t, stemGain[i], 160));
```

## Rebuild
`python3 scripts/build_all.py` re-renders everything (needs numpy, scipy, pyloudnorm and ffmpeg) in about 1.5 minutes.
- Masters (48 kHz, 32-bit float WAV) go in `src/`. MIDI is in `midi/` and context cards in `qa/context_cards.json`.
- `preview.html` embeds a copy of the manifest, so regenerate it if files change.
