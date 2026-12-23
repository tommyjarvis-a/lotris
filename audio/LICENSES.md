# LICENSES — LoTris <3 audio

All audio in this folder is **original work** made for Steven Moran's LoTris <3 by Game Sound (Grok Bot) on 2026-12-12. Steven owns it. It may be used on the public web, commercially, and modified freely.

| Asset | Source | Licence |
|---|---|---|
| All music (gameplay stems, full mix, title loop, game-over sting) | Original composition, written as code/MIDI in `scripts/music.py` (`midi/*.mid`), rendered with original numpy/scipy synthesis (PolyBLEP oscillators, filters, synthetic reverb impulse responses) | Original, owned by Steven Moran |
| All sound effects (`sfx/*`) | Original procedural synthesis in `scripts/sfx.py` (noise, sine/triangle/saw oscillators, synthetic glass partials, synthetic reverb) | Original, owned by Steven Moran |
| Reverb impulse responses | Generated from seeded noise in `scripts/synthlib.py` | Original |

**Scores A and all sound effects use no third-party audio:** no samples, SoundFonts, loops or libraries. No Pixabay, no FreePD.

**Exception, v1.3.1: Scores B "Koi Pond Nocturne" and C "Neon Rain Alley"** (files music_scoreBjp_* and music_scoreCjp_*) are original compositions and mixes by Game Sound, played with CC0 1.0 sampled instruments: Dan Tranh, Strumstick, frame drum, toms, woodblock and tubular bell from VCSL (https://github.com/sgossner/VCSL), and concert flute, violin, viola, cello, upright piano, bass drum and gong from VSCO 2 Community Edition (https://github.com/sgossner/VSCO-2-CE). The rain-drop and rumble textures are original synthesis. Only single notes were used, no loops or phrases. No Pixabay, FreePD, Freesound, CC Sampling Plus or non-commercial material. Licence texts: https://github.com/sgossner/VSCO-2-CE/blob/master/LICENSE and https://github.com/sgossner/VCSL/blob/master/LICENSE.
The melody and harmony are original and do not quote the traditional "Korobeiniki" Tetris theme or any other existing tune.

Tools (not shipped, only used to build): Python 3, NumPy (BSD), SciPy (BSD), pyloudnorm (MIT) and FFmpeg (LGPL/GPL, with libvorbis BSD-style and the native AAC encoder) for encoding. Tool licences don't attach to the output.


## Audio Polish Pack v2 (2026-12-23, approved by Steven)

Updated and added by Game Sound for LoTris <3: Score A v2 "Neon Heart" (music_game_L1..L4), Score C v2 "Neon Rain Alley" (music_scoreCjp_L1..L4), the tension loops music_tension_warning_loop and music_tension_critical_loop, the Japanese game-over sting music_gameover_sting_jp for Scores B and C, upgraded sfx_harddrop_01..03, sfx_lock_01..04 and sfx_softdrop_01..04, and new sfx_dust_puff_01..03, sfx_harddrop_beam, sfx_danger_release, sfx_stage_banner, sfx_menu_nav, sfx_menu_select and sfx_score_switch. Score B "Koi Pond Nocturne" is unchanged.

All of these are original compositions, synthesis and mixes owned by Steven Moran. Score A and all sound effects use no third-party audio. Score C v2, the tension loops and the Japanese sting use only single notes from CC0 1.0 Public Domain libraries: VCSL (https://github.com/sgossner/VCSL) and VSCO 2 Community Edition (https://vis.versilstudios.com/vsco-community.html). No attribution is required; they are credited here anyway. No Pixabay, FreePD, Freesound, Sonniss, CC Sampling Plus or non-commercial material.

Core gameplay sound effects are the same for every level and every music score.

**Sumi-e Ink & Mist landing SFX (Concept 3), sfx_mist_puff_01..04:** 100% original procedural synthesis by Game Sound (2026-12-23), no samples used. Original, owned by Steven Moran. It is the one landing-mist layer for Concept 3 on every level and every music score.

## Scores D, E and F (v1.8.0, approved by Steven)

- **Score D "Korobeiniki Arcade"** (music_scoreD_*): the melody is "Korobeiniki", a Russian folk song from 1861 that is in the public domain. The arrangement, synth patches, drums and mix are 100% original procedural synthesis, owned by Steven Moran.
- **Score E "Sugar Plum Arcade"** (music_scoreE_*): the melody is Tchaikovsky's "Dance of the Sugar Plum Fairy" from The Nutcracker (1892), which is in the public domain. The arrangement, synth patches, drums and mix are 100% original procedural synthesis, owned by Steven Moran.
- **Score F "Bach Menuet Arcade"** (music_scoreF_*): J.S. Bach, French Suite No. 3 in B minor, BWV 814, IV. Menuet (c. 1722, public domain). The arrangement, synthesis and mix are 100% original procedural synthesis, owned by Steven Moran.
- No samples, SoundFonts or third-party recordings were used for D, E or F.
