// audio.js - LoTris <3 sound: music (title loop, 4 gameplay stems, game-over sting) and sound effects on the Web Audio API.
// Written in pieces by the local model (see transcript/27..); node/browser both load it.
// createAudio(env) -> controller; the rest are pure helpers that the tests use.
(function (root) {
  'use strict';
  const MUSIC_VOL = 0.7, SFX_VOL = 0.9;    // bus levels from AUDIO_SPEC.md
  const STORE_KEY = 'lotris.audio';        // localStorage: { muted, music, sfx }

  const PAD = 0.5;                 // seconds of padding at both ends of every loop file
  const GAME_LOOP = 160, TITLE_LOOP = 40;
  const STEMS = ['music_game_L1_pads_bass', 'music_game_L2_drums', 'music_game_L3_arps', 'music_game_L4_lead'];
  const TITLE = 'music_title_loop', STING = 'music_gameover_sting';
  const STING_JP = 'music_gameover_sting_jp';   // Audio Polish v2: game-over sting for scores B and C
  // Audio Polish v2: shared stack-height tension loops (key-agnostic), loaded with the default set
  const TENSION = { warning: 'music_tension_warning_loop', critical: 'music_tension_critical_loop' };
  const TENSION_LOOP = { warning: 384000 / 48000, critical: 213333 / 48000 };

  // ---- Music scores ----
  // A, B and C are all shipped (v1.3.1). ids = { title, stems (4 ids, layer order pads/bass, drums, arps, lead), sting, gameLoop, titleLoop }
  // (loop lengths in seconds, without the 0.5 s padding; they default to GAME_LOOP / TITLE_LOOP). Files are audio/music/<id>.ogg and .m4a.
  // Audio Polish v2: B and C get the new Japanese game-over sting music_gameover_sting_jp (their title screen still loops their own pads/bass stem).
  // B and C are only fetched when picked (or when a saved choice is restored), never on a default load. audio/manifest.json "scores" mirrors this table (a test checks it).
  const B_STEMS = ['music_scoreBjp_L1_pads_bass', 'music_scoreBjp_L2_drums', 'music_scoreBjp_L3_arps', 'music_scoreBjp_L4_lead'];
  const C_STEMS = ['music_scoreCjp_L1_pads_bass', 'music_scoreCjp_L2_drums', 'music_scoreCjp_L3_arps', 'music_scoreCjp_L4_lead'];
  const D_STEMS = ['music_scoreD_L1_pads_bass', 'music_scoreD_L2_drums', 'music_scoreD_L3_arps', 'music_scoreD_L4_lead'];
  const E_STEMS = ['music_scoreE_L1_pads_bass', 'music_scoreE_L2_drums', 'music_scoreE_L3_arps', 'music_scoreE_L4_lead'];
  const F_STEMS = ['music_scoreF_L1_pads_bass', 'music_scoreF_L2_drums', 'music_scoreF_L3_arps', 'music_scoreF_L4_lead'];
  const SCORES = {
    A: { label: 'A', name: 'Neon Heart', display: 'A — Neon Heart', approved: true, ids: { title: TITLE, stems: STEMS, sting: STING, gameLoop: GAME_LOOP, titleLoop: TITLE_LOOP } },
    B: { label: 'B', name: 'Koi Pond Nocturne', display: 'B — Koi Pond Nocturne', approved: true, ids: { title: B_STEMS[0], stems: B_STEMS, sting: STING_JP, gameLoop: 7168000 / 48000, titleLoop: 7168000 / 48000 } },
    C: { label: 'C', name: 'Neon Rain Alley', display: 'C — Neon Rain Alley', approved: true, ids: { title: C_STEMS[0], stems: C_STEMS, sting: STING_JP, gameLoop: 7372800 / 48000, titleLoop: 7372800 / 48000 } },
    // v1.8.0: arcade scores D, E and F (same 4-stem additive layout; title loops the L1 stem; arcade game-over sting like A). Lazy-loaded when played.
    D: { label: 'D', name: 'Korobeiniki Arcade', display: 'D — Korobeiniki Arcade', approved: true, ids: { title: D_STEMS[0], stems: D_STEMS, sting: STING, gameLoop: 4608000 / 48000, titleLoop: 4608000 / 48000 } },
    E: { label: 'E', name: 'Sugar Plum Arcade', display: 'E — Sugar Plum Arcade', approved: true, ids: { title: E_STEMS[0], stems: E_STEMS, sting: STING, gameLoop: 4320000 / 48000, titleLoop: 4320000 / 48000 } },
    F: { label: 'F', name: 'Bach Menuet Arcade', display: 'F — Bach Menuet Arcade', approved: true, ids: { title: F_STEMS[0], stems: F_STEMS, sting: STING, gameLoop: 4160000 / 48000, titleLoop: 4160000 / 48000 } }
  };

  function hasScore(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SCORES, id); }

  function scoreIds(id) {
    if (!hasScore(id) || !SCORES[id].ids) {
      return SCORES.A.ids;
    }
    return SCORES[id].ids;
  }

  function listScores() {
    return Object.keys(SCORES).map(id => ({
      id,
      label: SCORES[id].label,
      name: SCORES[id].name,
      display: SCORES[id].display || (SCORES[id].label + ' — ' + SCORES[id].name),
      approved: SCORES[id].approved === true
    }));
  }

  // the second argument is the old ?scores=all preview flag: ignored now that every score is approved (kept so old callers do nothing odd)
  function sanitizeScore(id, unlocked) {
    if (hasScore(id) && (SCORES[id].approved === true || unlocked)) {
      return id;
    }
    return 'A';
  }

  function groupsFor(ids, extra) {
    return [
      [ids.title, ids.sting].filter(Boolean).concat(extra || [], [TENSION.warning, TENSION.critical]),
      [ids.stems[0], ids.stems[1]],
      [ids.stems[2], ids.stems[3]]
    ];
  }

  // TODO A: SFX table. One entry per event id. Fields: files (array of file ids), vol (0..1), voices (max at once), cd (cooldown seconds between plays), pitch (random pitch range in semitones, +/-), db (random gain range in dB, +/-).
  // File ids: single files are 'sfx_<id>'; harddrop has sfx_harddrop_01..03; lock, rotate, move and softdrop each have _01.._04 variations.
  // Values (id: vol, voices, cd, pitch, db):
  //   tetris 1,1,0,0,0 | levelup 1,1,0,0,0 | clear_3 1,2,0,0,0 | clear_2 1,2,0,0,0 | clear_1 1,2,0,0,0 | gameover 1,1,0,0,0 | start 1,1,0.3,0,0
  //   harddrop 1,2,0.05,0.8,1 | pause 1,1,0.15,0,0 | resume 1,1,0.15,0,0 | lock 1,2,0.03,0.8,1 | hold 1,1,0.1,0,0
  //   rotate 0.9,2,0.03,1,1 | move 0.9,2,0.03,1,1 | softdrop 0.8,1,0.045,1,1
  const SFX = {
    tetris: { files: ['sfx_tetris'], vol: 1, voices: 1, cd: 0, pitch: 0, db: 0 },
    levelup: { files: ['sfx_levelup'], vol: 1, voices: 1, cd: 0, pitch: 0, db: 0 },
    clear_3: { files: ['sfx_clear_3'], vol: 1, voices: 2, cd: 0, pitch: 0, db: 0 },
    clear_2: { files: ['sfx_clear_2'], vol: 1, voices: 2, cd: 0, pitch: 0, db: 0 },
    clear_1: { files: ['sfx_clear_1'], vol: 1, voices: 2, cd: 0, pitch: 0, db: 0 },
    gameover: { files: ['sfx_gameover'], vol: 1, voices: 1, cd: 0, pitch: 0, db: 0 },
    start: { files: ['sfx_start'], vol: 1, voices: 1, cd: 0.3, pitch: 0, db: 0 },
    harddrop: { files: ['sfx_harddrop_01', 'sfx_harddrop_02', 'sfx_harddrop_03'], vol: 1, voices: 2, cd: 0.05, pitch: 0.8, db: 1 },
    pause: { files: ['sfx_pause'], vol: 1, voices: 1, cd: 0.15, pitch: 0, db: 0 },
    resume: { files: ['sfx_resume'], vol: 1, voices: 1, cd: 0.15, pitch: 0, db: 0 },
    lock: { files: ['sfx_lock_01', 'sfx_lock_02', 'sfx_lock_03', 'sfx_lock_04'], vol: 1, voices: 2, cd: 0.03, pitch: 0.8, db: 1 },
    hold: { files: ['sfx_hold'], vol: 1, voices: 1, cd: 0.1, pitch: 0, db: 0 },
    rotate: { files: ['sfx_rotate_01', 'sfx_rotate_02', 'sfx_rotate_03', 'sfx_rotate_04'], vol: 0.9, voices: 2, cd: 0.03, pitch: 1, db: 1 },
    move: { files: ['sfx_move_01', 'sfx_move_02', 'sfx_move_03', 'sfx_move_04'], vol: 0.9, voices: 2, cd: 0.03, pitch: 1, db: 1 },
    softdrop: { files: ['sfx_softdrop_01', 'sfx_softdrop_02', 'sfx_softdrop_03', 'sfx_softdrop_04'], vol: 0.75, voices: 1, cd: 0.055, pitch: 0.8, db: 0.8 },
    // Audio Polish v2 (unified across every level and score: no per-level / per-score SFX palettes)
    harddrop_beam: { files: ['sfx_harddrop_beam'], vol: 0.8, voices: 2, cd: 0.05, pitch: 0.6, db: 0.8 },
    dust_puff: { files: ['sfx_dust_puff_01', 'sfx_dust_puff_02', 'sfx_dust_puff_03'], vol: 0.55, voices: 2, cd: 0.05, pitch: 1, db: 1 },
    danger_release: { files: ['sfx_danger_release'], vol: 0.95, voices: 1, cd: 0.4, pitch: 0, db: 0 },
    stage_banner: { files: ['sfx_stage_banner'], vol: 0.85, voices: 1, cd: 0.5, pitch: 0, db: 0 },
    menu_nav: { files: ['sfx_menu_nav'], vol: 0.75, voices: 2, cd: 0.04, pitch: 0.5, db: 0.5 },
    menu_select: { files: ['sfx_menu_select'], vol: 0.85, voices: 2, cd: 0.06, pitch: 0, db: 0 },
    score_switch: { files: ['sfx_score_switch'], vol: 0.9, voices: 1, cd: 0.08, pitch: 0, db: 0 },
    // Section 6b: Sumi-e Ink & Mist landing SFX for volumetric dust Concept 3 (v3); replaces dust_puff and the vdust v3 procedural cue while v3 is active.
    // Unified across every level and music score.
    mist_puff: { files: ['sfx_mist_puff_01', 'sfx_mist_puff_02', 'sfx_mist_puff_03', 'sfx_mist_puff_04'], vol: 1.0, voices: 2, cd: 0.04, pitch: 0, db: 0 },
    // v1.7.0: 10,000-point stage transition stingers (7 subtle variations, open A-E-B voicing unified across all 30 worlds & 3 scores)
    stage_transition: {
      files: ['sfx_stage_transition_01', 'sfx_stage_transition_02', 'sfx_stage_transition_03', 'sfx_stage_transition_04', 'sfx_stage_transition_05', 'sfx_stage_transition_06', 'sfx_stage_transition_07'],
      vol: 1.0,
      voices: 1,
      cd: 0.8,
      pitch: 0,
      db: 0
    }
  };

  // Section 6b gain / playbackRate scaling. dist = hard-drop distance in rows.
  function mistPuffParams(hard, dist) {
    if (!hard) return { gain: 0.42, rate: 1.06 };            // plain or soft-drop lock
    const d = Math.max(0, Math.min(20, dist || 0));
    if (d <= 14) { const u = d / 14; return { gain: 0.55 + 0.37 * u, rate: 1.00 - 0.14 * u }; }
    const u = (d - 14) / 6;          return { gain: 0.92 + 0.06 * u, rate: 0.86 - 0.02 * u };
  }

  // ---- Audio Polish v2: shared danger state, panning, combo pitch, ducking ----
  const DANGER = {
    WARN_ENTER: 13, WARN_EXIT: 11, CRIT_ENTER: 17, CRIT_EXIT: 15,
    none: { lpf: 20000, dip: 1, loop: null, loopGain: 0, lockSemis: 0 },
    warning: { lpf: 6000, dip: 0.794, loop: 'warning', loopGain: 0.72, fade: 0.45, lpfRamp: 0.4, lockSemis: 0.75 },
    critical: { lpf: 3000, dip: 0.708, loop: 'critical', loopGain: 0.78, fade: 0.3, lpfRamp: 0.3, lockSemis: 1.75 }
  };
  const DANGER_RANK = { none: 0, warning: 1, critical: 2 };
  // same hysteresis as vfx-polish.js nextDanger(): prev 'none'|'warning'|'critical', height 0..20 (visible rows from the bottom)
  function nextDanger(prev, height, reset) {
    if (reset) return 'none';
    const D = DANGER;
    if (prev === 'critical') {
      if (height > D.CRIT_EXIT) return 'critical';
      return height <= D.WARN_EXIT ? 'none' : 'warning';
    }
    if (prev === 'warning') {
      if (height >= D.CRIT_ENTER) return 'critical';
      return height <= D.WARN_EXIT ? 'none' : 'warning';
    }
    if (height >= D.CRIT_ENTER) return 'critical';
    if (height >= D.WARN_ENTER) return 'warning';
    return 'none';
  }
  // highest occupied cell among the 20 visible rows (board rows 2..21), counted from the bottom (0 = empty, 20 = full)
  function stackHeight(board) {
    if (!board || !board.length) return 0;
    const rows = board.length, top = Math.max(0, rows - 20);
    for (let y = top; y < rows; y++) {
      for (let x = 0; x < board[y].length; x++) if (board[y][x]) return rows - y;
    }
    return 0;
  }
  // normalized stereo pan from a piece centre column x (0..9), limited to +/-0.3
  function panForColumn(x) {
    if (typeof x !== 'number' || !isFinite(x)) return 0;
    return Math.max(-0.3, Math.min(0.3, ((x - 4.5) / 4.5) * 0.3));
  }
  // centre column of a set of [x, y] cells
  function centerColumn(cells) {
    if (!cells || !cells.length) return null;
    const xs = cells.map(c => Array.isArray(c) ? c[0] : (c && typeof c.x === 'number' ? c.x : NaN)).filter(v => typeof v === 'number' && isFinite(v));
    if (!xs.length) return null;
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  }
  function comboSemis(combo) {
    return Math.min(Math.max(0, (combo | 0) - 1), 7);   // first clear of a streak stays in key; +1 st from the 2nd consecutive clear, cap +7
  }
  const DUCK = {
    tetris: { depth: 0.562, attack: 0.02, hold: 0.26, release: 0.32 },
    levelup: { depth: 0.596, attack: 0.025, hold: 0.3, release: 0.35 },
    gameover: { depth: 0.501, attack: 0.03, hold: 0.4, release: 0.4 },
    stage_transition: { depth: 0.531, attack: 0.015, hold: 0.55, release: 0.55 }
  };
  const LIMITER = { threshold: -1.5, knee: 3.0, ratio: 12.0, attack: 0.002, release: 0.080 };

  // TODO B: return 'ogg' if canPlay('audio/ogg; codecs="vorbis"') is truthy and not the string 'no', otherwise 'm4a'. canPlay is a function taking a mime type.
  function pickFormat(canPlay) {
    return canPlay('audio/ogg; codecs="vorbis"') && canPlay('audio/ogg; codecs="vorbis"') !== 'no' ? 'ogg' : 'm4a';
  }

  // TODO C: id 'music_x' -> 'audio/music/music_x.' + ext ; id 'sfx_x' -> 'audio/sfx/sfx_x.' + ext
  function urlFor(id, ext) {
    return id.startsWith('music_') ? `audio/music/${id}.${ext}` : `audio/sfx/${id}.${ext}`;
  }

  // TODO D: array of the 4 stem gains for a game level. L1 and L2 always 1; L3 is 1 from level 2 up (else 0); L4 is 1 from level 3 up (else 0). If paused is true, multiply every value by 0.35.
  function stemTargets(level, paused) {
    const base = [1, 1, level >= 2 ? 1 : 0, level >= 3 ? 1 : 0];
    return paused ? base.map(gain => gain * 0.35) : base;
  }

  // TODO E: random index in [0, n) that is never equal to last when n > 1. rnd() returns a float in [0,1). If n <= 1 return 0. last may be -1 (none yet).
  function pickVariant(n, last, rnd) {
    if (n <= 1) return 0;
    let index = Math.floor(rnd() * n);
    if (index === last) index = (index + 1) % n;
    return index;
  }

  // TODO F: playbackRate for a pitch shift in semitones: 2 ** (semis / 12)
  function semisToRate(semis) {
    return 2 ** (semis / 12);
  }

  // TODO G: map a game event to the sounds to play. st is a plain object { lastClear: 0, hardDrop: false } that you may modify. Return an array of { id, delay } (id is an SFX table key, delay in seconds).
  // Rules:
  //  'clear': set st.lastClear = data.count; count 4 -> id 'tetris', 3 -> 'clear_3', 2 -> 'clear_2', 1 -> 'clear_1' (delay 0).
  //  'levelup': id 'levelup'; delay is 0.6 if st.lastClear === 4, else 0.35 if st.lastClear > 0, else 0.
  //  'lock': set st.lastClear = 0; return [] when st.hardDrop is true, otherwise id 'lock'.
  //  'gameover', 'harddrop', 'move', 'rotate', 'hold', 'start', 'pause', 'resume', 'softdrop': the same id, delay 0.
  //  any other name: [].
  function planEvent(name, data, st) {
    switch (name) {
      case 'clear':
        st.lastClear = data.count;
        return [{ id: data.count === 4 ? 'tetris' : `clear_${data.count}`, delay: 0 }];
      case 'levelup':
        return [{ id: 'levelup', delay: st.lastClear === 4 ? 0.6 : st.lastClear > 0 ? 0.35 : 0 }];
      case 'lock':
        st.lastClear = 0;
        return st.hardDrop ? [] : [{ id: 'lock', delay: 0 }];
      case 'gameover':
      case 'harddrop':
      case 'move':
      case 'rotate':
      case 'hold':
      case 'start':
      case 'pause':
      case 'resume':
      case 'softdrop':
        return [{ id: name, delay: 0 }];
      default:
        return [];
    }
  }

  // ctx: AudioContext. fetchFn: fetch-like function (url) -> Promise<Response>. ext: 'ogg' or 'm4a'. urlFor(id, ext) already exists and returns the url.
  function createLoader(ctx, fetchFn, ext) {
    const bufs = {}, pending = {}, failed = {};

    // TODO A: load(id) returns a Promise that resolves to the decoded AudioBuffer, or to null if anything fails (never rejects, never logs).
    //  - already in bufs: resolve with it. already in pending: return that same promise (no second fetch).
    //  - otherwise pending[id] = fetchFn(urlFor(id, ext)); if !response.ok throw; get response.arrayBuffer(); decode with
    //    new Promise((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); })   (callback form, because old Safari has no promise form)
    //  - on success: bufs[id] = buffer; delete pending[id]; resolve the buffer. On failure: failed[id] = true; delete pending[id]; resolve null.
    function load(id) {
      if (bufs[id]) {
        return Promise.resolve(bufs[id]);
      }
      if (pending[id]) {
        return pending[id];
      }
      const promise = new Promise((resolve) => {
        fetchFn(urlFor(id, ext))
          .then(response => {
            if (!response.ok) {
              throw new Error('Network response was not ok');
            }
            return response.arrayBuffer();
          })
          .then(arrayBuffer => {
            return new Promise((res, rej) => {
              const p = ctx.decodeAudioData(arrayBuffer, res, rej);
              if (p && p.catch) {
                p.catch(rej);
              }
            });
          })
          .then(buffer => {
            bufs[id] = buffer;
            delete pending[id];
            resolve(buffer);
          })
          .catch(() => {
            failed[id] = true;
            delete pending[id];
            resolve(null);
          });
      });
      pending[id] = promise;
      return promise;
    }

    function get(id) { return bufs[id] || null; }

    // TODO B: loadGroups(groups, onLoaded) loads the groups one after another; the ids inside one group load in parallel (Promise.all of load()). groups is an array of arrays of ids.
    // After each id finishes with a non-null buffer, call onLoaded(id, buffer) if onLoaded is given. Returns a Promise that resolves when all groups are done. Use async/await.
    async function loadGroups(groups, onLoaded) {
      for (const group of groups) {
        const loads = group.map(id => load(id));
        const buffers = await Promise.all(loads);
        for (let i = 0; i < group.length; i++) {
          if (buffers[i] && onLoaded) {
            onLoaded(group[i], buffers[i]);
          }
        }
      }
    }

    // TODO C: status() returns { loaded: Object.keys(bufs), failed: Object.keys(failed) }
    function status() {
      return {
        loaded: Object.keys(bufs),
        failed: Object.keys(failed)
      };
    }

    return { load, get, loadGroups, status };
  }

  // ctx: AudioContext. out: the destination AudioNode. buffers: { get(id) -> AudioBuffer or null }. rnd: () => float in [0,1).
  // Uses the existing SFX table (SFX[id] = { files, vol, voices, cd, pitch, db }), pickVariant(n, last, rnd) and semisToRate(semis).
  function createSfx(ctx, out, buffers, rnd) {
    const lastAt = {};    // id -> start time (ctx time) of the last play
    const lastPick = {};  // id -> index of the last variation used
    const voices = {};    // id -> array of { src, end } currently playing, oldest first

    // Audio Polish v2: opts = { pan (-1..1), semis (extra pitch), vol (gain scale) }
    function play(id, delay, opts) {
      const cfg = SFX[id]; if (!cfg) return false;
      opts = opts || {};
      const t = ctx.currentTime + (delay || 0);

      if (lastAt[id] !== undefined && t - lastAt[id] < cfg.cd) return false;

      const i = pickVariant(cfg.files.length, lastPick[id] === undefined ? -1 : lastPick[id], rnd);
      const buf = buffers.get(cfg.files[i]);
      if (!buf) return false;
      lastPick[id] = i;

      const list = voices[id] || (voices[id] = []);
      for (let k = list.length - 1; k >= 0; k--) if (list[k].end <= t) list.splice(k, 1);
      while (list.length >= cfg.voices) {
        const { src } = list.shift();
        try { src.stop(); } catch (e) {}
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      const extra = (typeof opts.semis === 'number' && isFinite(opts.semis)) ? opts.semis : 0;
      const base = (typeof opts.rate === 'number' && isFinite(opts.rate) && opts.rate > 0) ? opts.rate : 1;   // Section 6b: explicit playbackRate
      const rate = base * semisToRate((rnd() * 2 - 1) * cfg.pitch + extra);
      src.playbackRate.value = rate;

      const g = ctx.createGain();
      g.gain.value = cfg.vol * Math.pow(10, ((rnd() * 2 - 1) * cfg.db) / 20) * ((typeof opts.vol === 'number' && isFinite(opts.vol)) ? Math.max(0, opts.vol) : 1);
      src.connect(g);
      let tail = g;
      if (typeof opts.pan === 'number' && isFinite(opts.pan) && opts.pan !== 0 && typeof ctx.createStereoPanner === 'function') {
        const pn = ctx.createStereoPanner();
        pn.pan.value = Math.max(-1, Math.min(1, opts.pan));
        g.connect(pn);
        tail = pn;
      }
      tail.connect(out);

      src.start(t);
      lastAt[id] = t;
      list.push({ src, end: t + buf.duration / rate });
      return true;
    }

    function stopAll() {
      for (const id in voices) {
        const list = voices[id];
        list.forEach(v => {
          try { v.src.stop(); } catch (e) {}
        });
        list.length = 0;
      }
    }

    return { play, stopAll };
  }

  const RATE_PER_LEVEL = 0.03, RATE_MAX = 1.25, RATE_RAMP = 0.5;

  // TODO A: rate for a level: Math.min(1 + RATE_PER_LEVEL * (Math.max(level, 1) - 1), RATE_MAX). Level 1 -> 1, level 2 -> 1.03, level 10 -> 1.27 capped to 1.25.
  // v1.4.1: the tempo step and cap can be changed at run time (developer settings). Defaults are the shipped +3% per level, cap 1.25.
  let ratePerLevel = RATE_PER_LEVEL, rateMax = RATE_MAX;
  function setTempoRule(step, cap) {
    ratePerLevel = (typeof step === 'number' && isFinite(step) && step >= 0) ? step : RATE_PER_LEVEL;
    rateMax = (typeof cap === 'number' && isFinite(cap) && cap >= 1) ? cap : RATE_MAX;
  }
  function rateForLevel(level) {
    return Math.min(1 + ratePerLevel * (Math.max(level, 1) - 1), rateMax);
  }

  // ctx is an AudioContext (only ctx.currentTime is used).
  function createMusicClock(ctx) {
    let anchorT = 0, anchorPos = 0;   // ctx time and music position (seconds of audio played) at the anchor
    let r0 = 1, r1 = 1, rampStart = 0, rampEnd = 0;   // the rate is r0 until rampStart, then changes linearly to r1 at rampEnd, then stays r1

    // TODO B: rateAt(t): the rate at ctx time t. t <= rampStart -> r0; t >= rampEnd -> r1; otherwise linear interpolation between r0 and r1.
    function rateAt(t) {
      if (t <= rampStart) {
        return r0;
      } else if (t >= rampEnd) {
        return r1;
      } else {
        return r0 + (r1 - r0) * (t - rampStart) / (rampEnd - rampStart);
      }
    }

    // TODO C: posAt(t), for t >= anchorT: anchorPos plus the integral of rateAt from anchorT to t. Compute it in three parts:
    //   part 1: from anchorT to min(t, rampStart) at constant rate r0 (only if that span is positive);
    //   part 2: from max(anchorT, rampStart) to min(t, rampEnd), a linear ramp: span * (rateAt(start) + rateAt(end)) / 2 (only if the span is positive);
    //   part 3: from max(anchorT, rampEnd) to t at constant rate r1 (only if that span is positive).
    function posAt(t) {
      let pos = anchorPos;
      const a = Math.min(t, rampStart) - anchorT;
      if (a > 0) pos += r0 * a;
      const s = Math.max(anchorT, rampStart), e = Math.min(t, rampEnd);
      if (e - s > 0) pos += (e - s) * (rateAt(s) + rateAt(e)) / 2;
      const s3 = Math.max(anchorT, rampEnd);
      if (t - s3 > 0) pos += r1 * (t - s3);
      return pos;
    }

    // TODO D: reset(rate): anchorT = ctx.currentTime; anchorPos = 0; r0 = r1 = rate; rampStart = rampEnd = anchorT.
    function reset(rate) {
      anchorT = ctx.currentTime;
      anchorPos = 0;
      r0 = r1 = rate;
      rampStart = rampEnd = anchorT;
    }

    // TODO E: rampTo(rate, secs): const now = ctx.currentTime; const pos = posAt(now); const cur = rateAt(now); then anchorT = now; anchorPos = pos; r0 = cur; r1 = rate; rampStart = now; rampEnd = now + secs.
    function rampTo(rate, secs) {
      const now = ctx.currentTime;
      const pos = posAt(now);
      const cur = rateAt(now);
      anchorT = now;
      anchorPos = pos;
      r0 = cur;
      r1 = rate;
      rampStart = now;
      rampEnd = now + secs;
    }

    // TODO F: position() returns posAt(ctx.currentTime); current() returns rateAt(ctx.currentTime); target() returns r1.
    function position() {
      return posAt(ctx.currentTime);
    }
    function current() {
      return rateAt(ctx.currentTime);
    }
    function target() {
      return r1;
    }

    return { reset, rampTo, position, current, target };
  }

  // ctx: AudioContext. out: the music gain node. buffers: { get(id) -> AudioBuffer or null }.
  // Existing helpers: PAD, GAME_LOOP, TITLE_LOOP, STEMS, TITLE, STING, RATE_RAMP, stemTargets(level, paused), rateForLevel(level), createMusicClock(ctx) -> { reset(rate), rampTo(rate, secs), position(), current(), target() }.
  function createMusic(ctx, out, buffers, ids0) {
    const clock = createMusicClock(ctx);
    let ids = ids0 || SCORES.A.ids;
    let want = 'none';          // 'none' | 'title' | 'game' | 'over'
    let level = 1, paused = false;
    const live = {};            // stem id -> { src, gain }
    let title = null;           // { src, gain, id } while the title loop plays
    const gameLoop = () => (ids && ids.gameLoop) || GAME_LOOP;
    const titleLoop = () => (ids && ids.titleLoop) || TITLE_LOOP;

    // TODO A: startLoop(buf, dest, loopSec, offset, rate): create a buffer source, set buffer, loop = true, loopStart = PAD, loopEnd = PAD + loopSec, playbackRate.value = rate, connect to dest, call src.start(ctx.currentTime, offset), return src.
    function startLoop(buf, dest, loopSec, offset, rate) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = PAD;
      src.loopEnd = PAD + loopSec;
      src.playbackRate.value = rate;
      src.connect(dest);
      src.start(ctx.currentTime, offset);
      return src;
    }

    // TODO B: fadeOut(node, secs): node is { src, gain }. now = ctx.currentTime. If secs <= 0: call node.src.stop() inside try/catch. Otherwise node.gain.gain.setTargetAtTime(0, now, secs / 3) and node.src.stop(now + secs + 0.05) inside try/catch.
    function fadeOut(node, secs) {
      const now = ctx.currentTime;
      if (secs <= 0) {
        try {
          node.src.stop();
        } catch (e) {}
      } else {
        node.gain.gain.setTargetAtTime(0, now, secs / 3);
        try {
          node.src.stop(now + secs + 0.05);
        } catch (e) {}
      }
    }

    // TODO C: stopTitle(secs): if title is set: fadeOut(title, secs) and set title = null.
    function stopTitle(secs) {
      if (title) {
        fadeOut(title, secs);
        title = null;
      }
    }

    // TODO D: stopStems(secs): for every key in live: fadeOut(live[key], secs) then delete live[key].
    function stopStems(secs) {
      for (const key in live) {
        fadeOut(live[key], secs);
        delete live[key];
      }
    }

    // TODO E: playTitle(): want = 'title'; stopStems(0.3); if title is already set return; const buf = buffers.get(TITLE); if (!buf) return (it will be started later by refresh()); create a gain node (gain.gain.value = 1), connect it to out; title = { src: startLoop(buf, gain, TITLE_LOOP, PAD, 1), gain }.
    function playTitle() {
      want = 'title';
      stopStems(0.3);
      if (title && title.id === ids.title) return;
      const buf = buffers.get(ids.title);
      if (!buf) return;          // the chosen score's title is not loaded yet: the old title keeps playing and refresh() swaps it in
      stopTitle(0.3);
      const gain = ctx.createGain();
      gain.gain.value = 1;
      gain.connect(out);
      title = { src: startLoop(buf, gain, titleLoop(), PAD, 1), gain, id: ids.title };
    }

    // TODO F: sting(): want = 'over'; stopStems(0.3); stopTitle(0.3); const buf = buffers.get(STING); if (!buf) return; create a buffer source with that buffer (no loop), connect it to out, and start it at ctx.currentTime + 0.25.
    function sting() {
      want = 'over';
      stopStems(0.3);
      stopTitle(0.3);
      const buf = ids.sting ? buffers.get(ids.sting) : null;
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      src.start(ctx.currentTime + 0.25);
    }

    // TODO G: stop(): want = 'none'; stopStems(0.3); stopTitle(0.3).
    function stop() {
      want = 'none';
      stopStems(0.3);
      stopTitle(0.3);
    }

    // TODO A: applyGains(tc): const now = ctx.currentTime; const t = stemTargets(level, paused); for each STEMS[i] that is in live: live[id].gain.gain.setTargetAtTime(t[i], now, tc).
    function applyGains(tc) {
      const now = ctx.currentTime;
      const t = stemTargets(level, paused);
      for (let i = 0; i < ids.stems.length; i++) {
        const id = ids.stems[i];
        if (live[id]) {
          live[id].gain.gain.setTargetAtTime(t[i], now, tc);
        }
      }
    }

    // TODO B: applyRate(src): keep this stem's playbackRate on the shared clock. const p = src.playbackRate; const now = ctx.currentTime; p.cancelScheduledValues(now); p.setValueAtTime(clock.current(), now); p.linearRampToValueAtTime(clock.target(), now + RATE_RAMP).
    function applyRate(src) {
      const p = src.playbackRate;
      const now = ctx.currentTime;
      p.cancelScheduledValues(now);
      p.setValueAtTime(clock.current(), now);
      p.linearRampToValueAtTime(clock.target(), now + RATE_RAMP);
    }

    // TODO C: refresh(): called whenever a new audio buffer has finished loading, and after playGame(). If want === 'title' call playTitle() and return. If want !== 'game' return.
    //  Otherwise for each STEMS[i] (id) that is not in live and has a buffer (buffers.get(id)): create a gain node with gain.gain.value = 0 and connect it to out;
    //  offset = PAD + (clock.position() % GAME_LOOP); src = startLoop(buf, gain, GAME_LOOP, offset, clock.current()); applyRate(src); live[id] = { src, gain };
    //  then, after the loop, if at least one stem was started call applyGains(0.15).
    //  (Starting late at that offset keeps a late-loaded stem in sync with the ones already playing.)
    function refresh() {
      if (want === 'title') {
        playTitle();
        return;
      }
      if (want !== 'game') return;

      let started = false;
      for (let i = 0; i < ids.stems.length; i++) {
        const id = ids.stems[i];
        if (!live[id]) {
          const buf = buffers.get(id);
          if (buf) {
            const gain = ctx.createGain();
            gain.gain.value = 0;
            gain.connect(out);
            const offset = PAD + (clock.position() % gameLoop());
            const src = startLoop(buf, gain, gameLoop(), offset, clock.current());
            applyRate(src);
            live[id] = { src, gain };
            started = true;
          }
        }
      }
      if (started) {
        applyGains(0.15);
      }
    }

    // TODO D: playGame(lvl): want = 'game'; level = lvl; paused = false; stopTitle(0.3); stopStems(0); clock.reset(rateForLevel(lvl)); refresh().
    function playGame(lvl) {
      want = 'game';
      level = lvl;
      paused = false;
      stopTitle(0.3);
      stopStems(0);
      clock.reset(rateForLevel(lvl));
      refresh();
    }

    // TODO E: setLevel(lvl): level = lvl. If want !== 'game' return. Otherwise clock.rampTo(rateForLevel(lvl), RATE_RAMP); call applyRate(live[id].src) for every stem in live; then applyGains(0.6).
    function setLevel(lvl) {
      level = lvl;
      if (want !== 'game') return;
      clock.rampTo(rateForLevel(lvl), RATE_RAMP);
      for (const id in live) {
        applyRate(live[id].src);
      }
      applyGains(0.6);
    }

    // TODO F: setPaused(p): paused = p; if want === 'game' call applyGains(0.1).
    function setPaused(p) {
      paused = p;
      if (want === 'game') {
        applyGains(0.1);
      }
    }

    // TODO G: state() returns { want, level, paused, rate: clock.target(), live: Object.keys(live), title: !!title }.
    function state() {
      return {
        want,
        level,
        paused,
        rate: clock.target(),
        live: Object.keys(live),
        title: !!title
      };
    }

    function setIds(newIds) {
      if (newIds && newIds.title && newIds.stems && newIds.stems.length === 4) {
        ids = newIds;
        if (want === 'title') playTitle();   // swaps to the new score's title now if it is loaded, otherwise when it finishes loading
      }
    }
    return { playTitle, playGame, setLevel, setPaused, sting, stop, refresh, state, setIds };
  }

  // ---- Audio Polish v2: window hooks (browser only) ----
  // Listens on window.onNeonEvent for the shared 'danger' events from vfx-polish.js and forwards menu sounds.
  let active = null;
  function installHooks() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    try {
      let current = window.onNeonEvent;
      const wrap = (prev) => {
        if (prev && prev.__audioPolish) return prev;
        const w = function (name, data) {
          if (prev) prev.apply(this, arguments);
          if (name === 'danger' && active) { try { active.event('danger', data); } catch (e) {} }
        };
        w.__audioPolish = true;
        w.__prev = prev;
        return w;
      };
      current = wrap(current);
      // keep our listener in the chain even if a later script replaces window.onNeonEvent without chaining
      Object.defineProperty(window, 'onNeonEvent', {
        configurable: true,
        get() { return current; },
        set(fn) { current = wrap(fn); }
      });
    } catch (e) {}
    bindUiSounds();
  }
  // menu / UI sounds from DOM events (no edits to title.js or menu.js needed)
  function bindUiSounds() {
    const NAV_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'];
    const overlayOpen = () => { const ov = document.getElementById('startOverlay'); return !!(ov && !ov.hidden && getComputedStyle(ov).display !== 'none'); };
    document.addEventListener('keydown', (e) => {
      if (!active || e.repeat || e.metaKey || e.altKey || e.ctrlKey) return;
      const k = String(e.key).toLowerCase();
      const pm = document.getElementById('pauseOverlay') || document.querySelector('.pause-menu');
      const pauseOpen = !!(pm && !pm.hidden && getComputedStyle(pm).display !== 'none');
      if (!overlayOpen() && !pauseOpen) return;
      if (NAV_KEYS.indexOf(k) >= 0) active.ui('nav');
      else if ((k === 'enter' || k === ' ') && (pauseOpen || document.body.dataset.overlay !== 'start' || (document.getElementById('startOverlay') || {}).dataset && document.getElementById('startOverlay').dataset.view !== 'title')) active.ui('select');
    }, { capture: true, passive: true });
    document.addEventListener('click', (e) => {
      if (!active || !e.target || !e.target.closest) return;
      if (e.target.closest('#scoreSelect .opt')) return;   // score switches are sounded by the selection observer below (covers clicks and keys)
      const b = e.target.closest('button');
      if (!b) return;
      if (b.closest('#levelSelect') || b.dataset.act || b.id === 'resumeBtn' || b.id === 'exitBtn' || b.id === 'devReset' || b.id === 'devCopy' || b.classList.contains('tv-switch')) active.ui('select');
    }, { capture: true, passive: true });
    // score changes from the keyboard (Left/Right on the music row) re-render the buttons: watch for a change of the selected score
    const start = () => {
      const sel = document.getElementById('scoreSelect');
      if (!sel || typeof MutationObserver === 'undefined') return;
      let last = null;
      const read = () => { const on = sel.querySelector('.opt.on'); return on ? on.dataset.score : null; };
      last = read();
      new MutationObserver(() => {
        const now = read();
        if (now && last && now !== last && active) active.ui('score');
        if (now) last = now;
      }).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }

  // env: { AudioContext, fetch, storage (localStorage-like), canPlayType(type) -> string, random() -> float in [0,1), onMute(muted) }
  // Existing helpers/constants: MUSIC_VOL = 0.7, SFX_VOL = 0.9, STORE_KEY = 'lotris.audio', TITLE, STING, STEMS, SFX, pickFormat(canPlay), planEvent(name, data, st),
  // createLoader(ctx, fetchFn, ext) -> { load, get, loadGroups(groups, onLoaded), status }, createMusic(ctx, out, buffers) -> { playTitle, playGame(level), setLevel, setPaused, sting, stop, refresh, state },
  // createSfx(ctx, out, buffers, rnd) -> { play(id, delay), stopAll }.
  function createAudio(env) {
    const ext = pickFormat(t => env.canPlayType(t));
    let ctx = null, master = null, musicGain = null, sfxGain = null, loader = null, music = null, sfx = null;
    // Audio Polish v2 buses
    let masterLimiter = null, musicDuckGain = null, musicLpf = null, musicDip = null, tensionBus = null;
    const tension = { warning: null, critical: null };   // live loop nodes { src, gain }
    let danger = 'none', dangerHeight = 0, dangerSource = 'fallback', extDangerSeen = false;
    let combo = 0, lockCleared = false, lockSeq = 0, hardDropDist = null, lastLockX = null;
    let levelupAt = -1e9;
    let stageTransitionAt = -1e9;
    let stageTransitionPrefetched = false;
    installHooks();
    let loading = false;
  let scene = 'title', level = 1;       // what the game last asked for: 'title' | 'game' | 'over'
    let scoreId = 'A';  // the chosen music score
    let musicOff = false;   // v1.8.0: true when the player picked MUSIC = OFF
    const st = { lastClear: 0, hardDrop: false };
    let prefs = loadPrefs();

    function loadPrefs() {
      try {
        const stored = env.storage.getItem(STORE_KEY);
        if (stored) {
          const v = JSON.parse(stored);
          return {
            muted: v.muted === true,
            music: Number.isFinite(v.music) ? Math.max(0, Math.min(1, v.music)) : 1,
            sfx: Number.isFinite(v.sfx) ? Math.max(0, Math.min(1, v.sfx)) : 1
          };
        }
      } catch (e) {}
      return { muted: false, music: 1, sfx: 1 };
    }

    function savePrefs() {
      try {
        env.storage.setItem(STORE_KEY, JSON.stringify(prefs));
      } catch (e) {}
    }

    function applyPrefs() {
      if (!ctx) return;
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(prefs.muted ? 0 : 1, now, 0.01);
      musicGain.gain.setTargetAtTime(musicOff ? 0 : MUSIC_VOL * prefs.music, now, 0.01);   // v1.8.0: MUSIC = OFF silences music only (FX keep playing)
      sfxGain.gain.setTargetAtTime(SFX_VOL * prefs.sfx, now, 0.01);
    }

    function startLoading() {
      if (loading) return;
      loading = true;
      const sfxIds = [].concat(...Object.keys(SFX).filter(k => k !== 'stage_transition').map(k => SFX[k].files));
      const groups = groupsFor(scoreIds(scoreId), sfxIds);
      groups.push(SFX.stage_transition.files.slice());
      loader.loadGroups(groups, () => music.refresh());
    }

    function prefetchStageTransition() {
      if (stageTransitionPrefetched || !loader) return false;
      stageTransitionPrefetched = true;
      loader.loadGroups([SFX.stage_transition.files.slice()]);
      return true;
    }

    function unlock() {
      try {
        if (!env.AudioContext) return 'unsupported';
        if (!ctx) {
          ctx = new env.AudioContext();
          master = ctx.createGain();
          // Audio Polish v2: safety limiter on the master output (all buses, including external layers routed to sfxBus)
          if (typeof ctx.createDynamicsCompressor === 'function') {
            masterLimiter = ctx.createDynamicsCompressor();
            for (const k in LIMITER) { try { masterLimiter[k].value = LIMITER[k]; } catch (e) {} }
            masterLimiter.connect(ctx.destination);
            master.connect(masterLimiter);
          } else {
            master.connect(ctx.destination);
          }
          musicGain = ctx.createGain();
          sfxGain = ctx.createGain();   // created right after musicGain: keeps the v1.4.4 node creation order (master, music, sfx)
          // music chain: stems -> musicLpf -> musicDip (danger dip) -> musicDuckGain (payoff ducking) -> musicGain (volume) -> master
          musicDuckGain = ctx.createGain();
          musicDuckGain.connect(musicGain);
          musicDip = ctx.createGain();
          musicDip.connect(musicDuckGain);
          if (typeof ctx.createBiquadFilter === 'function') {
            musicLpf = ctx.createBiquadFilter();
            musicLpf.type = 'lowpass';
            musicLpf.frequency.value = 20000;
            musicLpf.connect(musicDip);
          }
          musicGain.connect(master);
          sfxGain.connect(master);
          tensionBus = ctx.createGain();
          tensionBus.connect(master);
          loader = createLoader(ctx, env.fetch, ext);
          const view = { get: id => loader.get(id) };
          music = createMusic(ctx, musicLpf || musicDip, view, scoreIds(scoreId));
          sfx = createSfx(ctx, sfxGain, view, env.random);
          applyPrefs();
          startLoading();
          if (scene === 'title') music.playTitle();
          else if (scene === 'game') music.playGame(level);
        }
        if (ctx.state !== 'running') {
          const p = ctx.resume();
          if (p && p.catch) p.catch(() => {});
        }
        // iOS trick
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        return ctx.state;
      } catch (e) {
        return 'error';
      }
    }

    // TODO A: showTitle(): scene = 'title'; if (ctx && music) music.playTitle().
    function showTitle() {
      scene = 'title';
      resetDanger('restart');
      if (ctx && music) music.playTitle();
    }

    // TODO B: startGame(lvl): scene = 'game'; level = lvl || 1; st.lastClear = 0; st.hardDrop = false; if (ctx) { sfx.play('start', 0); music.playGame(level); }
    function startGame(lvl) {
      scene = 'game';
      resetDanger('restart');
      level = lvl || 1;
      st.lastClear = 0;
      st.hardDrop = false;
      if (ctx) {
        sfx.play('start', 0);
        music.playGame(level);
      }
    }

    // TODO C: event(name, data): a game event (move, rotate, hold, lock, harddrop, clear, levelup, gameover). if (!ctx) return.
    //  If name === 'levelup': level = data; music.setLevel(data).   If name === 'gameover': scene = 'over'; music.sting().
    //  Then plan = planEvent(name, data, st) and for each item call sfx.play(item.id, item.delay). (planEvent must always run, even when sounds are skipped, because it tracks state.)
    // ---------- Audio Polish v2 helpers ----------
    function gameRef() { try { return (typeof window !== 'undefined' && window.game) ? window.game : (env.game ? env.game() : null); } catch (e) { return null; } }
    function currentColumn() {
      const g = gameRef();
      try { if (g && g.state && g.state.current && g.state.current.type) return centerColumn(g.getCells(g.state.current)); } catch (e) {}
      return null;
    }
    function duck(kind) {
      const d = DUCK[kind];
      if (!d || !musicDuckGain) return;
      const p = musicDuckGain.gain, now = ctx.currentTime;
      try {
        const cur = p.value;
        p.cancelScheduledValues(now);
        p.setValueAtTime(cur, now);
        p.linearRampToValueAtTime(Math.min(cur, d.depth), now + d.attack);
        p.setValueAtTime(Math.min(cur, d.depth), now + d.attack + d.hold);
        p.linearRampToValueAtTime(1, now + d.attack + d.hold + d.release);
      } catch (e) {}
    }
    function startTension(kind, fade) {
      if (!ctx || tension[kind]) return;
      const buf = loader && loader.get(TENSION[kind]);
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + TENSION_LOOP[kind];
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain); gain.connect(tensionBus);
      src.start(ctx.currentTime, PAD);
      gain.gain.setTargetAtTime(DANGER[kind].loopGain, ctx.currentTime, fade / 3);
      tension[kind] = { src, gain };
    }
    function stopTension(kind, fade) {
      const n = tension[kind];
      if (!n) return;
      tension[kind] = null;
      const now = ctx.currentTime;
      try { n.gain.gain.cancelScheduledValues(now); n.gain.gain.setTargetAtTime(0, now, Math.max(fade, 0.01) / 3); } catch (e) {}
      try { n.src.stop(now + fade + 0.1); } catch (e) {}
    }
    // apply a danger state change to the music filter, dip, tension loops and (on release by line clear) the release cue
    function applyDanger(next, prev, reason) {
      if (!ctx) return;
      const released = DANGER_RANK[next] < DANGER_RANK[prev];
      const byClear = released && next === 'none' && reason !== 'pause' && reason !== 'restart' && reason !== 'gameover';
      const cfg = DANGER[next];
      if (byClear) {
        if (musicLpf) {
          const p = musicLpf.frequency, now = ctx.currentTime;
          try { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); if (p.exponentialRampToValueAtTime) p.exponentialRampToValueAtTime(20000, now + 0.22); else p.setTargetAtTime(20000, now, 0.073); } catch (e) {}
        }
        stopTension('warning', 0.25); stopTension('critical', 0.25);
        if (sfx) sfx.play('danger_release', 0);
      } else {
        const tc = (next === 'none') ? 0.1 : cfg.lpfRamp / 3;
        if (musicLpf) { try { const p = musicLpf.frequency; p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(cfg.lpf, ctx.currentTime, tc); } catch (e) {} }
        for (const k of ['warning', 'critical']) {
          if (cfg.loop === k) startTension(k, next === 'critical' ? 0.3 : 0.45);
          else stopTension(k, next === 'none' ? 0.2 : 0.3);
        }
      }
      if (musicDip) { try { musicDip.gain.setTargetAtTime(cfg.dip, ctx.currentTime, next === 'none' ? 0.08 : 0.12); } catch (e) {} }
    }
    function setDangerState(next, reason, height, source) {
      if (next !== 'none' && next !== 'warning' && next !== 'critical') return danger;
      const prev = danger;
      if (typeof height === 'number') dangerHeight = height;
      if (source) dangerSource = source;
      if (next === prev) return danger;
      danger = next;
      applyDanger(next, prev, reason);
      return danger;
    }
    function resetDanger(reason) {
      lockSeq++;
      combo = 0;
      setDangerState('none', reason, dangerHeight);
    }
    // fallback: evaluate the shared danger state ourselves on piece lock (after the synchronous clear), only when vfx-polish.js is not loaded
    function vfxOwnsDanger() {
      try { return extDangerSeen || (typeof window !== 'undefined' && !!window.LotrisVfxPolish); } catch (e) { return extDangerSeen; }
    }
    function fallbackEvalLock(seq) {
      if (seq !== lockSeq || vfxOwnsDanger()) return;
      const g = gameRef();
      if (!g || !g.state) return;
      if (g.state.gameOver || scene === 'over') { setDangerState('none', 'gameover', 0, 'fallback'); return; }
      if (g.state.paused) { setDangerState('none', 'pause', stackHeight(g.state.board), 'fallback'); return; }
      const h = stackHeight(g.state.board);
      setDangerState(nextDanger(danger, h, false), 'lock', h, 'fallback');
    }
    // external shared 'danger' events (vfx-polish.js emits them through window.onNeonEvent)
    function onDangerEvent(data) {
      extDangerSeen = true;
      if (!data) return;
      const next = data.state || data.danger;
      setDangerState(next, data.reason || 'lock', data.height, 'external');
    }
    // absolute dust-puff gains (before the table volume): ~0.40 on plain/soft locks, ~0.60 (0.55..0.65 by drop distance) on hard drops,
    // ~0.35 while the volumetric air-cushion (vdust.js) is active so the two layers blend instead of doubling
    function dustPuffGain(hard, dist) {
      let vdust = false;
      try { const V = typeof window !== 'undefined' ? window.LotrisVDust : null; vdust = !!(V && typeof V.getConcept === 'function' && V.getConcept() !== 'current'); } catch (e) {}
      if (vdust) return 0.35;
      if (!hard) return 0.40;
      const d = Math.max(0, Math.min(20, dist || 0));
      return 0.55 + 0.10 * (d / 20);
    }
    // Concept 3 active? (vdust.js loaded and its current concept is v3)
    function mistActive() {
      try { const V = typeof window !== 'undefined' ? window.LotrisVDust : null; return !!(V && typeof V.getConcept === 'function' && V.getConcept() === 'v3'); } catch (e) { return false; }
    }
    // one mist voice per landing, at the contact moment (same microtask as the dust puff), under lock / harddrop (+ beam)
    function playMistPuff(x, hard, dist) {
      if (!sfx) return false;
      const p = mistPuffParams(hard, dist);
      return sfx.play('mist_puff', 0, { pan: panForColumn(x), vol: p.gain / SFX.mist_puff.vol, rate: p.rate });
    }
    function playDustPuff(x, hard, dist) {
      if (!sfx) return false;
      return sfx.play('dust_puff', 0, { pan: panForColumn(x), vol: dustPuffGain(hard, dist) / SFX.dust_puff.vol });
    }
    function afterLock(seq, wasHard) {
      if (seq !== lockSeq) return;
      if (!lockCleared) combo = 0;
      // landing dust air puff: hard drops scale with distance; a plain lock is a 1-row settle
      const hard = wasHard || hardDropDist !== null;
      const dist = hard ? (hardDropDist || 0) : 1;
      if (scene === 'game') {
        if (mistActive()) playMistPuff(lastLockX, hard, dist);   // Concept 3 (v3): mist replaces the dust puff
        else playDustPuff(lastLockX, hard, dist);
      }
      fallbackEvalLock(seq);
    }

    function event(name, data) {
      if (name === 'danger') { onDangerEvent(data); return; }
      if (name === 'stage_prefetch') { prefetchStageTransition(); return; }
      if (name === 'lock') lastLockX = currentColumn();
      if (!ctx) return;
      if (name === 'stage_transition') {
        stageTransitionAt = ctx.currentTime;
        duck('stage_transition');
        sfx.play('stage_transition', 0);
        return;
      }
      if (name === 'levelup') {
        level = data;
        levelupAt = ctx.currentTime;
        music.setLevel(data);
        if ((ctx.currentTime - stageTransitionAt) < 0.2) return; // suppressed: 10k stage_transition stinger owns this moment
        duck('levelup');
      } else if (name === 'gameover') {
        scene = 'over';
        music.sting();
        duck('gameover');
        resetDanger('gameover');
      }
      if (name === 'lock') {
        lockCleared = false;
        hardDropDist = null;
        const seq = ++lockSeq;
        const wasHard = st.hardDrop;
        Promise.resolve().then(() => afterLock(seq, wasHard));
      } else if (name === 'harddrop') {
        hardDropDist = (typeof data === 'number') ? data : 0;
      } else if (name === 'clear') {
        lockCleared = true;
        combo++;
      }
      if (name === 'stage') {
        if ((ctx.currentTime - stageTransitionAt) < 0.2) return; // suppressed: 10k stage_transition stinger takes precedence
        // stage backdrop banner: +0.25 s when it comes with the level-up cue
        sfx.play('stage_banner', (ctx.currentTime - levelupAt) < 0.1 ? 0.25 : 0);
        return;
      }
      const plan = planEvent(name, data, st);
      plan.forEach(item => {
        let o;
        if (item.id === 'move') { o = { pan: panForColumn(currentColumn()) }; }
        else if (item.id === 'lock') { o = { pan: panForColumn(lastLockX), semis: DANGER[danger].lockSemis }; }
        else if (item.id === 'harddrop') { o = { pan: panForColumn(lastLockX) }; }
        else if (item.id === 'clear_1' || item.id === 'clear_2' || item.id === 'clear_3' || item.id === 'tetris') { o = { semis: comboSemis(combo) }; }
        sfx.play(item.id, item.delay, o);
        if (item.id === 'harddrop') sfx.play('harddrop_beam', item.delay, { pan: panForColumn(lastLockX) });
        if (item.id === 'tetris') duck('tetris');
      });
    }

    // TODO D: hardDrop(flag): st.hardDrop = !!flag.   softDrop(): if (ctx) sfx.play('softdrop', 0).
    function hardDrop(flag) {
      st.hardDrop = !!flag;
    }
    function softDrop() {
      if (ctx) sfx.play('softdrop', 0);
    }

    // TODO E: setPaused(p, quiet): if (!ctx) return; music.setPaused(p); if (!quiet) sfx.play(p ? 'pause' : 'resume', 0).
    function setPaused(p, quiet) {
      if (!ctx) return;
      music.setPaused(p);
      if (p) resetDanger('pause');   // Audio Polish v2: danger resets to 'none' on pause (no release cue)
      if (!quiet) sfx.play(p ? 'pause' : 'resume', 0);
    }

    // TODO F: isMuted() returns prefs.muted. setMuted(m): prefs.muted = !!m; savePrefs(); applyPrefs(); if (env.onMute) env.onMute(prefs.muted). toggleMute(): setMuted(!prefs.muted) and return prefs.muted.
    function isMuted() {
      return prefs.muted;
    }
    function setMuted(m) {
      prefs.muted = !!m;
      savePrefs();
      applyPrefs();
      if (env.onMute) env.onMute(prefs.muted);
    }
    function toggleMute() {
      setMuted(!prefs.muted);
      return prefs.muted;
    }

    // TODO G: setMusicVolume(v): prefs.music = Math.max(0, Math.min(1, Number(v) || 0)); savePrefs(); applyPrefs(). setSfxVolume(v): the same for prefs.sfx.
    function setMusicVolume(v) {
      prefs.music = Math.max(0, Math.min(1, Number(v) || 0));
      savePrefs();
      applyPrefs();
    }
    function setSfxVolume(v) {
      prefs.sfx = Math.max(0, Math.min(1, Number(v) || 0));
      savePrefs();
      applyPrefs();
    }

    // TODO H: onVisibility(hidden): if (!ctx) return. If hidden: const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}). If not hidden: const p = ctx.resume(); if (p && p.catch) p.catch(() => {}).
    function onVisibility(hidden) {
      if (!ctx) return;
      if (hidden) {
        const p = ctx.suspend();
        if (p && p.catch) p.catch(() => {});
      } else {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    }

    // TODO I: bindDom(doc): for each of 'pointerdown', 'touchend', 'keydown' call doc.addEventListener(type, () => { unlock(); }, { capture: true, passive: true }) (they stay registered, because iOS can suspend the context again). Also doc.addEventListener('visibilitychange', () => onVisibility(!!doc.hidden)).
    function bindDom(doc) {
      ['pointerdown', 'touchend', 'keydown'].forEach(type => {
        doc.addEventListener(type, () => { unlock(); }, { capture: true, passive: true });
      });
      doc.addEventListener('visibilitychange', () => onVisibility(!!doc.hidden));
    }

    // TODO J: status() returns { ext, state: ctx ? ctx.state : 'locked', muted: prefs.muted, music: prefs.music, sfx: prefs.sfx, loaded: loader ? loader.status().loaded : [], failed: loader ? loader.status().failed : [], engine: music ? music.state() : null }.
    function status() {
      return {
        ext,
        state: ctx ? ctx.state : 'locked',
        muted: prefs.muted,
        music: prefs.music,
        sfx: prefs.sfx,
        score: scoreId,
        loaded: loader ? loader.status().loaded : [],
        failed: loader ? loader.status().failed : [],
        engine: music ? music.state() : null
      };
    }

    function setScore(id, unlocked) {
        scoreId = sanitizeScore(id, unlocked);
        const ids = scoreIds(scoreId);
        if (music) music.setIds(ids);
        if (loader) loader.loadGroups(groupsFor(ids), () => { if (music) music.refresh(); });
        return scoreId;
      }
      function getScore() { return scoreId; }
      // v1.8.0: MUSIC = OFF (music bus silent, sound effects unaffected). Not persisted here: the menu options store the choice.
      function setMusicOff(off) { musicOff = !!off; applyPrefs(); return musicOff; }
      function isMusicOff() { return musicOff; }
      // v1.4.1: change the tempo ramp; the running music follows at once
      function setTempo(step, cap) {
        setTempoRule(step, cap);
        if (ctx && music && scene === 'game') music.setLevel(level);
      }
      // ---------- Audio Polish v2: public hooks ----------
      // UI sounds: kind 'nav' | 'select' | 'score' (also accepts the SFX ids)
      function ui(kind) {
        if (!ctx || !sfx) return false;
        const id = kind === 'nav' || kind === 'menu_nav' ? 'menu_nav' : kind === 'score' || kind === 'score_switch' ? 'score_switch' : kind === 'select' || kind === 'menu_select' ? 'menu_select' : null;
        return id ? sfx.play(id, 0) : false;
      }
      // Play any SFX table id with optional { pan, semis, vol, x (column, converted to pan) }
      function playSfx(id, opts) {
        if (!ctx || !sfx) return false;
        opts = Object.assign({}, opts || {});
        if (opts.pan === undefined && typeof opts.x === 'number') opts.pan = panForColumn(opts.x);
        return sfx.play(id, opts.delay || 0, opts);
      }
      function makePanner(pan) {
        if (typeof pan !== 'number' || !isFinite(pan) || typeof ctx.createStereoPanner !== 'function') return null;
        const pn = ctx.createStereoPanner();
        pn.pan.value = Math.max(-1, Math.min(1, pan));
        pn.connect(sfxGain);
        return pn;
      }
      // Buses for external layers (vdust.js air cushion). null until the first unlock created the AudioContext.
      function buses() {
        if (!ctx) return null;
        return { ctx, sfxBus: sfxGain, musicBus: musicGain, tensionBus, masterGain: master, masterLimiter: masterLimiter || master, musicDuckGain, destination: ctx.destination };
      }
      // Route an external node (created on our ctx) into sfxBus, optionally through a StereoPanner.
      // panOrX: { pan } or { x } (column -> +/-0.3 pan). Returns { ctx, input, panner, sfxBus } or null if audio is locked / node is from another context.
      function connectToSfxBus(node, panOrX) {
        if (!ctx || !node) return null;
        if (node.context && node.context !== ctx) return null;
        let pan = null;
        if (typeof panOrX === 'number') pan = panOrX;
        else if (panOrX && typeof panOrX.pan === 'number') pan = panOrX.pan;
        else if (panOrX && typeof panOrX.x === 'number') pan = panForColumn(panOrX.x);
        const pn = pan !== null ? makePanner(pan) : null;
        const input = pn || sfxGain;
        try { node.connect(input); } catch (e) { return null; }
        return { ctx, input, panner: pn, sfxBus: sfxGain };
      }
      // External layer helper: returns { ctx, out, pan } where out feeds sfxBus (-> masterLimiter). null if audio is not unlocked yet.
      function externalLayer(opts) {
        if (!ctx) return null;
        opts = opts || {};
        let pan = typeof opts.pan === 'number' ? opts.pan : (typeof opts.x === 'number' ? panForColumn(opts.x) : 0);
        const pn = makePanner(pan);
        return { ctx, out: pn || sfxGain, panner: pn, pan, sfxBus: sfxGain, masterLimiter: masterLimiter || master };
      }
      function dangerState() { return { state: danger, height: dangerHeight, source: vfxOwnsDanger() ? 'external' : 'fallback', combo }; }
      function polishStatus() {
        return { danger: dangerState(), limiter: !!masterLimiter, lpf: !!musicLpf, tension: { warning: !!tension.warning, critical: !!tension.critical }, buses: !!ctx };
      }
      const ctl = { unlock, showTitle, startGame, event, hardDrop, softDrop, setPaused, isMuted, setMuted, toggleMute, setMusicVolume, setSfxVolume, onVisibility, bindDom, status, setScore, getScore, setMusicOff, isMusicOff, listScores, setTempo,
        ui, playSfx, playMistPuff, mistActive, buses, connectToSfxBus, externalLayer, panForColumn, dangerState, polishStatus, resetDanger, prefetchStageTransition };
      active = ctl;
      api.controller = ctl;
      return ctl;
  }

  const api = { mistPuffParams, nextDanger, stackHeight, panForColumn, centerColumn, comboSemis, DANGER, DUCK, LIMITER, TENSION, STING_JP, SCORES, scoreIds, listScores, sanitizeScore, groupsFor, createAudio, createLoader, createMusic, createMusicClock, createSfx, SFX, STEMS, TITLE, STING, PAD, GAME_LOOP, TITLE_LOOP, RATE_PER_LEVEL, RATE_MAX, RATE_RAMP, pickFormat, urlFor, stemTargets, pickVariant, semisToRate, planEvent, rateForLevel, setTempoRule };
  root.LotrisAudio = api;
  root.createAudio = createAudio;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
