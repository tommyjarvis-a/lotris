# Licenses and sources

| Asset | Source | License |
|---|---|---|
| assets/stages/* (stage2..10: tiles128, halos192, frame and panel 9-slices, stage_up banner strips; stages 7 to 10 are the v5 palettes AURORA, SYNTHWAVE SUNSET, TOXIC, REDLINE; the banner strips are re-encoded to 768 px q70 in v1.3.0) | Original art by Grok Bot's Game Designer (v4 and v5 palette swaps), generated procedurally from the stage 1 art. No third-party images or photos. | Original work for Steven Moran / LoTris <3, all rights his |
| assets/tiles/*, assets/frame/*, assets/fx/*, assets/icons/* | Original art by Grok Bot's Game Designer, generated procedurally (Python, numpy, PIL) for this game. No third-party images, textures or photos, and no AI-generated imagery in these particular assets (the title-screen backdrop in assets/title/ is AI-generated; see its row). tiles128.webp and halos192.webp are resized copies of the original 256 px tiles and 384 px halos. | Original work for Steven Moran / LoTris <3 (formerly Neon Stack), all rights his |
| assets/icons/favicon.svg | Original hand-written SVG | same as above |
| assets/lotris_wordmark_1120.webp | Resized copy of the original wordmark. Letter outlines from Orbitron (unmodified font outlines converted to paths); styling original | Outlines: SIL OFL 1.1, which allows outlines to be used in artwork. Styling: same as above |
| assets/fonts/Orbitron-VariableFont_wght.ttf | Orbitron, Copyright 2018 The Orbitron Project Authors (https://github.com/theleagueof/orbitron), from Google Fonts | SIL Open Font License 1.1 (assets/fonts/OFL-Orbitron.txt). Reserved Font Name "Orbitron". |
| assets/fonts/Oxanium-VariableFont_wght.ttf | Oxanium, Copyright 2019 The Oxanium Project Authors (https://github.com/sevmeyer/oxanium), from Google Fonts | SIL Open Font License 1.1 (assets/fonts/OFL-Oxanium.txt) |
| audio/music/music_game_*, music_title_loop, music_gameover_sting, audio/sfx/* | Original music and sound effects by Grok Bot's Game Sound, procedurally synthesized (no samples or third-party audio); full details in audio/LICENSES.md | Original work for Steven Moran / LoTris <3, all rights his |
| audio/music/music_scoreBjp_* and music_scoreCjp_* (Scores B "Koi Pond Nocturne" and C "Neon Rain Alley", v1.3.1) | Original compositions, arrangements and mixes by Grok Bot's Game Sound (the hiss-free v2 renders). Played with sampled instruments: Dan Tranh (koto-style lines), Strumstick (shamisen-style plucks), frame drum, toms, woodblock and tubular bell from VCSL (Versilian Community Sample Library, https://github.com/sgossner/VCSL); concert flute (shakuhachi-style lead), violin, viola, cello, upright piano, bass drum (odaiko-style) and gong from VSCO 2 Community Edition (https://github.com/sgossner/VSCO-2-CE). The rain-drop and rumble textures are original synthesis. "-style" means the closest real CC0 recording, not an authentic koto, shamisen, shakuhachi or taiko. Only single notes were used, never loops or phrases. | Samples: CC0 1.0 (VSCO 2 CE and VCSL), no attribution required, credited here anyway. Compositions, mixes and synthesis: original work for Steven Moran, all rights his. |
| assets/title/st-petersburg.webp | St. Petersburg Winter title-screen backdrop (Concept 05C) created for LoTris <3 with Grok Bot's Designer bot. | Original work for Steven Moran / LoTris <3, all rights his |
| assets/fonts/PixelifySans-subset.woff2, DotGothic16-subset.woff2 | Pixelify Sans (Copyright 2021 The Pixelify Sans Project Authors, https://github.com/eifetx/Pixelify-Sans) and DotGothic16 (Copyright 2020 The DotGothic16 Project Authors, https://github.com/fontworks-fonts/DotGothic16/), each subset to the glyphs the title screen uses | SIL Open Font License 1.1 (assets/fonts/OFL-Pixelify.txt, OFL-DotGothic16.txt) |
| *.js, *.css, *.html | Written by qwen2.5-coder:14b (local model via Ollama) with Grok Bot as architect and reviewer | Original work for Steven Moran |

The fonts are bundled unmodified, together with their license files, as the OFL requires.

## Painted backgrounds (assets/scenes/*)

The six animated backgrounds (koi, city, bamboo, alley, shrine, fuji) are AI-generated art made for Steven Moran's game LoTris <3: paintings and sprites created with an image generator by Grok Bot, upscaled with Real-ESRGAN, then cut out, tiled and compressed. No photos or third-party artwork were used. backgrounds.js only layers and animates them. Original work for Steven Moran, all rights his.


## Audio Polish Pack v2 (2026-12-23, approved by Steven)

Updated and added by Game Sound for LoTris <3: Score A v2 "Neon Heart" (music_game_L1..L4), Score C v2 "Neon Rain Alley" (music_scoreCjp_L1..L4), the tension loops music_tension_warning_loop and music_tension_critical_loop, the Japanese game-over sting music_gameover_sting_jp for Scores B and C, upgraded sfx_harddrop_01..03, sfx_lock_01..04 and sfx_softdrop_01..04, and new sfx_dust_puff_01..03, sfx_harddrop_beam, sfx_danger_release, sfx_stage_banner, sfx_menu_nav, sfx_menu_select and sfx_score_switch. Score B "Koi Pond Nocturne" is unchanged.

All of these are original compositions, synthesis and mixes owned by Steven Moran. Score A and all sound effects use no third-party audio. Score C v2, the tension loops and the Japanese sting use only single notes from CC0 1.0 Public Domain libraries: VCSL (https://github.com/sgossner/VCSL) and VSCO 2 Community Edition (https://vis.versilstudios.com/vsco-community.html). No attribution is required; they are credited here anyway. No Pixabay, FreePD, Freesound, Sonniss, CC Sampling Plus or non-commercial material.

Core gameplay sound effects are the same for every level and every music score.

**Sumi-e Ink & Mist landing SFX (Concept 3), sfx_mist_puff_01..04:** 100% original procedural synthesis by Game Sound (2026-12-23), no samples used. Original, owned by Steven Moran. It is the one landing-mist layer for Concept 3 on every level and every music score.
