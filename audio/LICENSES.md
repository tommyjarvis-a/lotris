# LICENSES — LoTris <3 audio

All audio in this folder is **original work** made for Steven Moran's LoTris <3 by Game Sound (Grok Bot) on 2026-12-12. Steven owns it. It may be used on the public web, commercially, and modified freely.

| Asset | Source | Licence |
|---|---|---|
| All music (gameplay stems, full mix, title loop, game-over sting) | Original composition, written as code/MIDI in `scripts/music.py` (`midi/*.mid`), rendered with original numpy/scipy synthesis (PolyBLEP oscillators, filters, synthetic reverb impulse responses) | Original, owned by Steven Moran |
| All sound effects (`sfx/*`) | Original procedural synthesis in `scripts/sfx.py` (noise, sine/triangle/saw oscillators, synthetic glass partials, synthetic reverb) | Original, owned by Steven Moran |
| Reverb impulse responses | Generated from seeded noise in `scripts/synthlib.py` | Original |

**No third-party audio was used:** no samples, SoundFonts, loops or libraries. No Pixabay, no FreePD.
The melody and harmony are original and do not quote the traditional "Korobeiniki" Tetris theme or any other existing tune.

Tools (not shipped, only used to build): Python 3, NumPy (BSD), SciPy (BSD), pyloudnorm (MIT) and FFmpeg (LGPL/GPL, with libvorbis BSD-style and the native AAC encoder) for encoding. Tool licences don't attach to the output.
