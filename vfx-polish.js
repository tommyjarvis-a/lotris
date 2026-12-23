/* vfx-polish.js - LoTris VFX polish pass (v1.5.0, on v1.4.4). Self-contained module.
   1 tapered hard-drop light ribbons   2 lock-in edge gleam (+ sparse seam micro-sparks)   3 row-tinted staggered line clears
   4 off-board callouts (desktop left margin / phone upper-left well pill)   5 restrained active-piece aura + 6% drop-column guide
   6 reactive board-frame rim energy + shared 'danger' state (none | warning | critical) emitted as 'danger' / 'stackheight' events.
   Hooks: one <link> (vfx-polish.css) and one <script> in index.html (after dust.js); two optional lines in fx.js
   (window.LotrisVfxPolish.replacesClears() makes fx.js skip its white beam sprites and its centre TETRIS! text).
   Everything else is done from here: wraps window.onNeonEvent (chains with dust.js / vdust.js), wraps window.fx.start / fx.flash,
   wraps the global drawBoard, and draws on its own canvases.
   ?vfx=off in the URL turns the pass off (for before/after captures). All new VFX are off when Visual effects is off or the OS asks for reduced motion. */
(function (root) {
'use strict';

// ======================= Tuning =======================
var TUNE = {
  RIBBON_MS: 180,        // hard-drop ribbon decay
  GLEAM_MS: 140,         // lock-in edge gleam
  SPARKS: 3,             // seam micro-sparks per lock (sparse: the landing dust owns the impact)
  CLEAR_MS: 340,         // a clear filament's own life
  STAGGER_MS: 20,        // top-to-bottom delay between cleared rows (15-25)
  GUIDE_ALPHA: 0.06,     // spec: ~6% (kept subtle; the active piece's own halo adds a little more)     // drop-column guide opacity
  AURA_ALPHA: 0.16,      // restrained active-piece aura
  CALLOUT_MS: 1300,
  RELIEF_MS: 520,        // release relief flash when leaving danger
  WARN_ENTER: 13, WARN_EXIT: 11, CRIT_ENTER: 17, CRIT_EXIT: 15
};
var PIECE_COLORS = { I: '#00f0ff', O: '#ffe600', T: '#c040ff', S: '#39ff14', Z: '#ff2a6d', J: '#2a7bff', L: '#ff9a1f' };
// ======================================================

// ---------- pure logic (also exported for node tests) ----------
// Stack height: highest occupied cell among the 20 visible rows (board rows 2..21), counted from the bottom (0 = empty, 20 = full).
function stackHeight(board) {
  if (!board || !board.length) return 0;
  var rows = board.length, top = Math.max(0, rows - 20);
  for (var y = top; y < rows; y++) {
    for (var x = 0; x < board[y].length; x++) if (board[y][x]) return rows - y;
  }
  return 0;
}
// Shared danger state with 2-row hysteresis. prev: 'none'|'warning'|'critical'. reset: pause / game over / restart -> 'none'.
function nextDanger(prev, height, reset) {
  if (reset) return 'none';
  var T = TUNE;
  if (prev === 'critical') {
    if (height > T.CRIT_EXIT) return 'critical';
    return height <= T.WARN_EXIT ? 'none' : 'warning';
  }
  if (prev === 'warning') {
    if (height >= T.CRIT_ENTER) return 'critical';
    return height <= T.WARN_EXIT ? 'none' : 'warning';
  }
  if (height >= T.CRIT_ENTER) return 'critical';
  if (height >= T.WARN_ENTER) return 'warning';
  return 'none';
}
var RANK = { none: 0, warning: 1, critical: 2 };

// Callouts for one lock. info: { count, tspin, mini, b2b, combo }  combo = consecutive clears so far (1 = first of a chain).
function calloutLines(info) {
  var out = [], n = info.count | 0;
  if (n <= 0) return out;
  var main;
  if (info.tspin) main = (info.mini ? 'MINI ' : '') + 'T-SPIN' + (n === 1 ? ' SINGLE' : n === 2 ? ' DOUBLE' : ' TRIPLE');
  else main = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'][Math.min(4, n)];
  if (info.b2b) out.push({ text: 'BACK-TO-BACK', kind: 'sub' });
  var kind = info.tspin ? 'tspin' : n === 4 ? 'tetris' : 'clear';
  out.push({ text: main, kind: kind, tier: kind === 'clear' ? Math.max(1, Math.min(3, n)) : 0 });
  if (info.combo >= 2) out.push({ text: 'COMBO \u00d7' + info.combo, kind: 'combo' });
  return out;
}
// v1.7.0: centered splash over the middle of the well/screen on both desktop and phone.
function calloutPlacement() {
  return 'center-splash';
}

// v1.7.0: 7 subtle randomized variations for the 10,000-point stage transition flash + particle burst (no immediate repeat)
var STAGE_TRANSITION_VARIANTS = [
  'radial_nova',
  'spiral_vortex',
  'prism_cross',
  'ascend_fountain',
  'halo_corona',
  'diamond_bloom',
  'aurora_surge'
];
function pickStageVariant(lastIdx, rnd) {
  var n = STAGE_TRANSITION_VARIANTS.length;
  var r = typeof rnd === 'function' ? rnd : Math.random;
  var idx = Math.floor(r() * n);
  if (idx === lastIdx) idx = (idx + 1) % n;
  return { index: idx, id: STAGE_TRANSITION_VARIANTS[idx] };
}
// VFX gate: everything new is off when Visual effects is off, the OS asks for reduced motion, or ?vfx=off.
function vfxAllowed(fxOn, reducedMotion, urlOff) {
  return fxOn !== false && reducedMotion !== true && !urlOff;
}
// Clear tier 1..5 (single..triple, tetris, t-spin) -> intensity.
function clearTier(count, tspin) {
  if (tspin) return 5;
  return Math.max(1, Math.min(4, count | 0));
}
// T-spin (3-corner rule) for a T piece at (px, py, rot); lastAction must be 'rotate'. Returns 0 none, 1 mini, 2 full.
function detectTSpin(board, piece, lastAction) {
  if (!piece || piece.type !== 'T' || lastAction !== 'rotate') return 0;
  var cx = piece.x + 1, cy = piece.y + 1;
  function occ(x, y) { if (x < 0 || x >= 10 || y >= board.length) return true; if (y < 0) return false; return !!board[y][x]; }
  var c = [occ(cx - 1, cy - 1), occ(cx + 1, cy - 1), occ(cx - 1, cy + 1), occ(cx + 1, cy + 1)];
  var n = c.filter(Boolean).length;
  if (n < 3) return 0;
  // front corners by rotation: 0 up, 1 right, 2 down, 3 left
  var front = [[0, 1], [1, 3], [2, 3], [0, 2]][piece.rot & 3];
  return (c[front[0]] && c[front[1]]) ? 2 : 1;
}
function hexRgb(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return [200, 220, 255];
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
function lighten(c, k) { return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)]; }
// Dominant colour of a cleared row (array of colour strings or ''), fallback cyan.
function dominantColor(cols) {
  var cnt = {}, best = null, bn = 0;
  for (var i = 0; i < cols.length; i++) { var c = cols[i]; if (!c) continue; cnt[c] = (cnt[c] || 0) + 1; if (cnt[c] > bn) { bn = cnt[c]; best = c; } }
  return best || '#00f0ff';
}

var api = { TUNE: TUNE, stackHeight: stackHeight, nextDanger: nextDanger, calloutLines: calloutLines, calloutPlacement: calloutPlacement,
  STAGE_TRANSITION_VARIANTS: STAGE_TRANSITION_VARIANTS, pickStageVariant: pickStageVariant,
  vfxAllowed: vfxAllowed, clearTier: clearTier, detectTSpin: detectTSpin, dominantColor: dominantColor };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window === 'undefined' || typeof document === 'undefined') return;

// ======================= Browser =======================
var urlOff = /[?&]vfx=off\b/.test(location.search);
var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
function fxOn() {
  try {
    if (window.lotrisSettings && window.lotrisSettings.perf) return window.lotrisSettings.perf().fx !== false;
    if (window.LotrisSettings) return window.LotrisSettings.loadPerf(window.localStorage, false).fx !== false;
  } catch (e) {}
  return true;
}
function active() { return vfxAllowed(fxOn(), !!mq.matches, urlOff); }

// ---------- canvases ----------
var well = null, inner = null, ictx = null, outer = null, octx = null, callout = null;
var cell = 24, dpr = 1, PAD = 0;
function ensureDom() {
  if (inner) return true;
  var fxEl = document.getElementById('fx');
  well = document.querySelector('.well');
  if (!fxEl || !well) return false;
  inner = document.createElement('canvas'); inner.id = 'vfxPolish'; inner.setAttribute('aria-hidden', 'true');
  inner.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:3;';
  fxEl.parentNode.appendChild(inner); ictx = inner.getContext('2d');
  outer = document.createElement('canvas'); outer.id = 'vfxPolishRim'; outer.setAttribute('aria-hidden', 'true');
  outer.style.cssText = 'position:absolute;pointer-events:none;z-index:5;';
  well.appendChild(outer); octx = outer.getContext('2d');
  callout = document.createElement('div'); callout.id = 'vfxCallout'; callout.setAttribute('aria-hidden', 'true');
  document.body.appendChild(callout);
  return !!ictx && !!octx;
}
function syncSize() {
  var b = document.getElementById('board');
  if (!b || !ensureDom()) return false;
  dpr = window.devicePixelRatio || 1;
  cell = (b.clientWidth || b.width / dpr) / 10;
  var W = Math.round(cell * 10 * dpr), H = Math.round(cell * 20 * dpr);
  if (inner.width !== W || inner.height !== H) { inner.width = W; inner.height = H; inner.style.width = cell * 10 + 'px'; inner.style.height = cell * 20 + 'px'; }
  PAD = Math.round(cell * 1.2);
  var OW = Math.round((cell * 10 + 2 * PAD) * dpr), OH = Math.round((cell * 20 + 2 * PAD) * dpr);
  if (outer.width !== OW || outer.height !== OH) {
    outer.width = OW; outer.height = OH;
    outer.style.width = (cell * 10 + 2 * PAD) + 'px'; outer.style.height = (cell * 20 + 2 * PAD) + 'px';
    outer.style.left = -PAD + 'px'; outer.style.top = -PAD + 'px';
  }
  return true;
}

// ---------- state ----------
var ribbons = [], gleams = [], sparks = [], clears = [], bleeds = [], pulses = [];
var lockInfo = null, lastAction = null, lastGame = null;
var combo = 0, lastDifficult = false;
var danger = 'none', dangerHeight = 0, relief = null, rimPulse = 0;
var raf = 0, lastT = 0, dirty = false;

function now() { return performance.now(); }
function paused() { var g = window.game; return !!(g && g.state && g.state.paused); }

// ---------- danger ----------
var emitting = false;
function emitOut(name, data) {
  if (typeof window.onNeonEvent !== 'function') return;
  emitting = true;
  try { window.onNeonEvent(name, data); } catch (e) {}
  emitting = false;
}
function setDanger(next, reason, height) {
  var prev = danger;
  dangerHeight = height;
  if (next === prev) return;
  danger = next;
  var released = RANK[next] < RANK[prev];
  if (released && active()) relief = { t: 0, from: prev };
  lastEmitChanged = true;
  emitOut('danger', { state: next, danger: next, prev: prev, height: height, rows: 20, reason: reason, relief: released });
  kick();
}
function evalDangerOnLock() {
  var g = window.game;
  if (!g || !g.state) return;
  if (g.state.gameOver) { setDanger('none', 'gameover', 0); return; }
  var h = stackHeight(g.state.board);
  lastEmitChanged = false;
  setDanger(nextDanger(danger, h, false), 'lock', h);
  // stackheight is reported on every lock (after any clear from that lock), even when the danger state did not change
  emitOut('stackheight', { height: h, rows: 20, danger: danger, changed: lastEmitChanged });
}
var lastEmitChanged = false;

// watch pause / game over / restart / title without touching existing code
var seen = { game: null, paused: false, over: false, overlay: '' };
function watchState() {
  var g = window.game, ov = document.body.dataset.overlay || '';
  if (!g || !g.state) return;
  var reason = null;
  if (g !== seen.game && seen.game !== null) reason = 'restart';
  else if (g.state.paused && !seen.paused) reason = 'pause';
  else if (g.state.gameOver && !seen.over) reason = 'gameover';
  else if ((ov === 'start' || ov === 'gameover') && ov !== seen.overlay) reason = ov === 'start' ? 'restart' : 'gameover';
  seen.game = g; seen.paused = !!g.state.paused; seen.over = !!g.state.gameOver; seen.overlay = ov;
  if (reason) {
    if (reason !== 'pause') { combo = 0; lastDifficult = false; ribbons = []; gleams = []; sparks = []; clears = []; bleeds = []; hideCallout(); }
    if (danger !== 'none') { var p = danger; danger = 'none'; relief = null; emitOut('stackheight', { height: stackHeight(g.state.board), rows: 20, danger: 'none', changed: true }); emitOut('danger', { state: 'none', danger: 'none', prev: p, height: stackHeight(g.state.board), rows: 20, reason: reason, relief: false }); }
    lastGame = g;
  }
}

// ---------- game events ----------
function onLock() {
  var g = window.game;
  if (!g || !g.state || !g.state.current) return;
  var cur = g.state.current, cells;
  try { cells = g.getCells(cur); } catch (e) { return; }
  var spin = 0;
  try { spin = detectTSpin(g.state.board, cur, lastAction); } catch (e) {}
  lockInfo = { cells: cells.map(function (c) { return [c[0], c[1]]; }), color: PIECE_COLORS[cur.type] || '#ffffff', type: cur.type, spin: spin,
    boardBefore: g.state.board.map(function (r) { return r.slice(); }), cleared: 0, hard: false };
  lastAction = 'lock';
  if (active() && syncSize()) {
    var vis = cells.filter(function (c) { return c[1] >= 2; });
    if (vis.length) gleams.push({ cells: vis.map(function (c) { return [c[0], c[1] - 2]; }), color: lockInfo.color, t: 0 });
    // sparse seam micro-sparks: at the outer bottom edges, hugging the seam
    var byCol = {};
    cells.forEach(function (c) { if (!(c[0] in byCol) || c[1] > byCol[c[0]]) byCol[c[0]] = c[1]; });
    var cols = Object.keys(byCol).map(Number).sort(function (a, b) { return a - b; });
    var spots = [[cols[0], -1], [cols[cols.length - 1] + 1, 1]];
    for (var s = 0; s < Math.min(TUNE.SPARKS, 2 + (cells.length > 3 ? 1 : 0)); s++) {
      var sp = spots[s % 2];
      sparks.push({ x: sp[0] + (s === 2 ? 0.5 : 0), y: byCol[s % 2 ? cols[cols.length - 1] : cols[0]] + 1 - 2, vx: sp[1] * (0.9 + Math.random() * 0.8), color: lockInfo.color, t: 0 });
    }
    kick();
  }
  // danger after this lock settles (after any line clear that follows synchronously)
  Promise.resolve().then(evalDangerOnLock);
}
function onHardDrop() {
  if (!lockInfo) return;
  lockInfo.hard = true;
  if (!active() || !syncSize()) return;
  var cells = lockInfo.cells;
  var cols = {}; cells.forEach(function (c) { cols[c[0]] = 1; });
  var xs = Object.keys(cols).map(Number).sort(function (a, b) { return a - b; });
  // group contiguous columns into runs; each run's ribbon ends at the top face of the piece in that run
  var runs = [], run = null;
  xs.forEach(function (x) {
    var top = Math.min.apply(null, cells.filter(function (c) { return c[0] === x; }).map(function (c) { return c[1]; }));
    if (run && x === run.x1 + 1) { run.x1 = x; run.tops.push(top); }
    else { run = { x0: x, x1: x, tops: [top] }; runs.push(run); }
  });
  runs.forEach(function (r) {
    var seam = Math.min.apply(null, r.tops) - 2;  // visible row of the piece's top face in this run
    if (seam <= 0) return;                         // nothing above the piece to draw in
    ribbons.push({ x0: r.x0, x1: r.x1, seam: seam, color: lockInfo.color, t: 0 });
  });
  kick();
}
function onClear(data) {
  if (!lockInfo) return;
  var rows = (data && data.rows) || [];
  lockInfo.cleared = rows.length;
  var n = rows.length;
  combo++;
  var difficult = n === 4 || (lockInfo.spin > 0 && n > 0);
  var b2b = difficult && lastDifficult;
  if (n > 0) lastDifficult = difficult;
  if (n > 0) showCallout(calloutLines({ count: n, tspin: lockInfo.spin > 0, mini: lockInfo.spin === 1, b2b: b2b, combo: combo }));
  if (!active() || !syncSize()) return;
  var vis = rows.filter(function (r) { return r >= 2; }).sort(function (a, b) { return a - b; });
  var tier = clearTier(n, lockInfo.spin > 0);
  vis.forEach(function (r, i) {
    var cols = lockInfo.boardBefore[r].map(function (c) { return c ? PIECE_COLORS[c] || '' : ''; });
    clears.push({ row: r - 2, cols: cols, dom: dominantColor(cols), tier: tier, t: -i * TUNE.STAGGER_MS, idx: i });
  });
  if (tier >= 3) bleeds.push({ rows: vis.map(function (r) { return r - 2; }), color: dominantColor(vis.reduce(function (a, r) { return a.concat(lockInfo.boardBefore[r].map(function (c) { return c ? PIECE_COLORS[c] || '' : ''; })); }, [])), tier: tier, t: 0 });
  if (tier >= 4 || combo >= 2) rimPulse = 1;
  kick();
}
function onLockEnd() {
  // called after the synchronous lock/clear/harddrop chain: a lock with no clear breaks the combo
  if (lockInfo && !lockInfo.cleared) combo = 0;
}

// ---------- callouts (v1.7.0 centered expanding splash) ----------
var calloutTimer = 0;
function hideCallout() { if (callout) { callout.classList.remove('show', 'vc-big'); callout.innerHTML = ''; } }
function showCallout(lines) {
  if (!fxOn() || urlOff || !lines.length || !ensureDom()) { return; }
  if (callout.parentNode !== document.body) document.body.appendChild(callout);
  var isBig = lines.some(function (l) { return l.kind === 'tetris' || l.kind === 'tspin'; });
  callout.className = 'center-splash';
  callout.style.left = '50%';
  callout.style.top = '45%';
  callout.style.right = '';
  callout.innerHTML = lines.map(function (l) {
    var cls = 'vc-line vc-' + l.kind + (l.tier ? ' vc-t' + l.tier : '');
    return '<div class="' + cls + '">' + l.text + '</div>';
  }).join('');
  void callout.offsetWidth; // force reflow so rapid back-to-back clears cleanly re-trigger the animation
  callout.classList.add('show');
  if (isBig) callout.classList.add('vc-big');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(function () { callout.classList.remove('show', 'vc-big'); }, isBig ? 1220 : 1020);
}

// ---------- v1.7.0: Grandiose 10,000-point Stage Transition Flash + Particle Burst (7 variations) ----------
var stCanvas = null, stCtx = null, stRaf = 0, stState = null, lastStageVar = -1;
function ensureStageCanvas() {
  if (stCanvas) return true;
  stCanvas = document.createElement('canvas');
  stCanvas.id = 'stageTransitionFx';
  stCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(stCanvas);
  stCtx = stCanvas.getContext('2d');
  return true;
}

function triggerStageTransition(opts) {
  opts = opts || {};
  var onPeak = typeof opts.onPeak === 'function' ? opts.onPeak : null;
  var palette = (opts.palette && opts.palette.length) ? opts.palette : ['#00f0ff', '#ffd27a', '#ff44aa'];
  var pick = pickStageVariant(lastStageVar);
  lastStageVar = pick.index;
  var variant = pick.id;

  // Respect Visual Effects toggle & prefers-reduced-motion: gentle quick flash + immediate swap, no heavy particles
  if (!active()) {
    if (onPeak) { try { onPeak(); } catch (e) {} }
    return { variant: variant, reduced: true };
  }

  ensureStageCanvas();
  var w = window.innerWidth || 1280, h = window.innerHeight || 800;
  var sdpr = Math.min(2, window.devicePixelRatio || 1);
  stCanvas.width = Math.max(1, Math.round(w * sdpr));
  stCanvas.height = Math.max(1, Math.round(h * sdpr));
  stCanvas.style.display = 'block';

  var cx = w * 0.5, cy = h * 0.48;
  var diag = Math.hypot(w, h) * 0.55;
  var rgbs = palette.map(hexRgb);
  var gold = [255, 240, 195];
  var white = [255, 255, 255];

  // Build 72-92 celebratory particles shaped by the chosen subtle variation
  var parts = [];
  var count = 78;
  for (var i = 0; i < count; i++) {
    var u = i / count;
    var ang, spd, size, col, shape;
    if (variant === 'spiral_vortex') {
      ang = u * Math.PI * 4 + (i % 2) * Math.PI;
      spd = diag * (0.28 + 0.62 * ((i * 7 % 17) / 17));
      shape = 'spark';
    } else if (variant === 'prism_cross') {
      var arm = Math.floor(u * 8);
      ang = arm * (Math.PI / 4) + (Math.random() - 0.5) * 0.16;
      spd = diag * (0.25 + 0.72 * Math.random());
      shape = 'diamond';
    } else if (variant === 'ascend_fountain') {
      ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.1;
      spd = diag * (0.32 + 0.65 * Math.random());
      shape = 'star';
    } else if (variant === 'halo_corona') {
      ang = u * Math.PI * 2;
      spd = diag * (0.42 + 0.38 * Math.random());
      shape = 'dot';
    } else if (variant === 'diamond_bloom') {
      ang = Math.floor(u * 12) * (Math.PI / 6) + (Math.random() - 0.5) * 0.12;
      spd = diag * (0.3 + 0.68 * Math.random());
      shape = 'diamond';
    } else if (variant === 'aurora_surge') {
      ang = (i % 2 === 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.1;
      spd = diag * (0.35 + 0.65 * Math.random());
      shape = 'spark';
    } else { // radial_nova
      ang = u * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
      spd = diag * (0.25 + 0.72 * Math.random());
      shape = (i % 3 === 0) ? 'diamond' : 'spark';
    }
    col = i % 5 === 0 ? white : (i % 3 === 0 ? gold : rgbs[i % rgbs.length]);
    size = 2.5 + Math.random() * 5.5;
    parts.push({
      x: cx, y: cy, px: cx, py: cy,
      vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      spin: (variant === 'spiral_vortex' ? 1.8 : 0),
      size: size, col: col, shape: shape,
      life: 0.72 + Math.random() * 0.55,
      tw: Math.random() * 6.28
    });
  }

  var rings = [
    { delay: 0, dur: 0.62, maxR: diag * 0.95, col: white, lw: 6 },
    { delay: variant === 'halo_corona' ? 0.05 : 0.09, dur: 0.82, maxR: diag * 1.12, col: rgbs[0], lw: 4 },
    { delay: 0.16, dur: 0.95, maxR: diag * 0.78, col: rgbs[1] || gold, lw: 2.5 }
  ];

  stState = {
    t0: performance.now(),
    last: performance.now(),
    dur: 1350,
    peakMs: 70,
    swapped: false,
    onPeak: onPeak,
    variant: variant,
    rgbs: rgbs,
    cx: cx, cy: cy, w: w, h: h, dpr: sdpr,
    parts: parts,
    rings: rings
  };

  if (stRaf) cancelAnimationFrame(stRaf);
  function stepStage(now) {
    if (!stState) return;
    var s = stState;
    var elapsed = now - s.t0;
    var dt = Math.min(0.05, Math.max(0.001, (now - s.last) / 1000));
    s.last = now;

    if (!s.swapped && elapsed >= s.peakMs) {
      s.swapped = true;
      if (s.onPeak) { try { s.onPeak(); } catch (e) {} }
    }

    var ctx = stCtx;
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.clearRect(0, 0, s.w, s.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    var sec = elapsed / 1000;
    // 1. Grandiose frame-0 flash peaking at ~70ms, decaying smoothly over 480ms
    if (sec < 0.52) {
      var fa = sec < 0.07 ? (sec / 0.07) : Math.pow(Math.max(0, 1 - (sec - 0.07) / 0.45), 2.1);
      var grad = ctx.createRadialGradient(s.cx, s.cy, 0, s.cx, s.cy, Math.max(s.w, s.h) * 0.85);
      grad.addColorStop(0, rgba(white, fa * 0.88));
      grad.addColorStop(0.35, rgba(lighten(s.rgbs[0], 0.45), fa * 0.62));
      grad.addColorStop(1, rgba(s.rgbs[1] || s.rgbs[0], fa * 0.28));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s.w, s.h);
    }

    // 2. Concentric shockwave rings (diamond-faceted for diamond_bloom)
    for (var ri = 0; ri < s.rings.length; ri++) {
      var rg = s.rings[ri];
      var rt = (sec - rg.delay) / rg.dur;
      if (rt <= 0 || rt >= 1) continue;
      var ease = 1 - Math.pow(1 - rt, 3);
      var rad = 18 + ease * rg.maxR;
      var ra = Math.pow(1 - rt, 1.6) * 0.85;
      ctx.strokeStyle = rgba(rg.col, ra);
      ctx.lineWidth = Math.max(1, rg.lw * (1 - rt * 0.7));
      ctx.beginPath();
      if (s.variant === 'diamond_bloom') {
        ctx.moveTo(s.cx, s.cy - rad);
        ctx.lineTo(s.cx + rad, s.cy);
        ctx.lineTo(s.cx, s.cy + rad);
        ctx.lineTo(s.cx - rad, s.cy);
        ctx.closePath();
      } else {
        ctx.arc(s.cx, s.cy, rad, 0, Math.PI * 2);
      }
      ctx.stroke();
    }

    // 3. Celebratory particle burst + sparkle trails
    var drag = Math.exp(-2.4 * dt);
    for (var pi = 0; pi < s.parts.length; pi++) {
      var p = s.parts[pi];
      var pt = sec / p.life;
      if (pt >= 1) continue;
      p.px = p.x; p.py = p.y;
      if (p.spin) {
        var ca = Math.cos(p.spin * dt), sa = Math.sin(p.spin * dt);
        var nvx = p.vx * ca - p.vy * sa, nvy = p.vx * sa + p.vy * ca;
        p.vx = nvx; p.vy = nvy;
      }
      p.vx *= drag; p.vy = p.vy * drag + 160 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      var pa = Math.pow(1 - pt, 1.4) * (0.65 + 0.35 * Math.sin(sec * 24 + p.tw));
      // Sparkle trail
      ctx.strokeStyle = rgba(p.col, pa * 0.65);
      ctx.lineWidth = Math.max(1, p.size * 0.55 * (1 - pt * 0.5));
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      // Core glint
      ctx.fillStyle = rgba(lighten(p.col, 0.35), pa);
      var sz = p.size * (1 - pt * 0.45);
      if (p.shape === 'diamond' || p.shape === 'star') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - sz * 1.3); ctx.lineTo(p.x + sz, p.y);
        ctx.lineTo(p.x, p.y + sz * 1.3); ctx.lineTo(p.x - sz, p.y);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    if (elapsed < s.dur) {
      stRaf = requestAnimationFrame(stepStage);
    } else {
      ctx.clearRect(0, 0, s.w, s.h);
      stCanvas.style.display = 'none';
      stState = null;
      stRaf = 0;
    }
  }
  stRaf = requestAnimationFrame(stepStage);
  return { variant: variant, reduced: false };
}

// ---------- drawing ----------
function drawInner() {
  var ctx = ictx, C = cell, W = C * 10, H = C * 20;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  var g = window.game;
  if (!active()) return;

  // 5: drop-column guide + restrained aura (only while playing and not paused)
  if (g && g.state && g.state.current && g.state.current.type && !g.state.paused && !g.state.gameOver && (document.body.dataset.overlay || '') === '') {
    try {
      var cur = g.state.current, pc = hexRgb(PIECE_COLORS[cur.type] || '#ffffff');
      var gy = g.ghostY();
      var cells = g.getCells(cur);
      if (gy !== null && gy > cur.y) {
        var colTop = {}, colBot = {};
        cells.forEach(function (c) { if (!(c[0] in colBot) || c[1] > colBot[c[0]]) colBot[c[0]] = c[1]; });
        var gc = g.getCells({ type: cur.type, rot: cur.rot, x: cur.x, y: gy });
        gc.forEach(function (c) { if (!(c[0] in colTop) || c[1] < colTop[c[0]]) colTop[c[0]] = c[1]; });
        Object.keys(colBot).forEach(function (k) {
          var x = +k, y0 = colBot[k] + 1 - 2, y1 = colTop[k] - 2;
          if (y1 <= y0) return;
          var grd = ctx.createLinearGradient(0, y0 * C, 0, y1 * C);
          grd.addColorStop(0, rgba(pc, TUNE.GUIDE_ALPHA));
          grd.addColorStop(1, rgba(pc, TUNE.GUIDE_ALPHA * 0.7));
          ctx.fillStyle = grd;
          ctx.fillRect(x * C + C * 0.12, Math.max(0, y0 * C), C * 0.76, (y1 - Math.max(0, y0)) * C);
        });
      }
      // aura: a soft halo hugging the active cells (drawn under nothing; the tiles themselves are untouched)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      cells.forEach(function (c) {
        if (c[1] < 2) return;
        var x = c[0] * C, y = (c[1] - 2) * C;
        var grd = ctx.createRadialGradient(x + C / 2, y + C / 2, C * 0.45, x + C / 2, y + C / 2, C * 0.95);
        grd.addColorStop(0, rgba(pc, TUNE.AURA_ALPHA));
        grd.addColorStop(1, rgba(pc, 0));
        ctx.fillStyle = grd;
        ctx.fillRect(x - C * 0.5, y - C * 0.5, C * 2, C * 2);
      });
      ctx.restore();
    } catch (e) {}
  }

  // 1: tapered hard-drop ribbons, confined to the piece's columns, ending at the piece's top face (the landing seam's top)
  ribbons.forEach(function (r) {
    var u = Math.min(1, r.t / TUNE.RIBBON_MS), a = Math.pow(1 - u, 1.6);
    var col = hexRgb(r.color), core = lighten(col, 0.75);
    var x = r.x0 * C, w = (r.x1 - r.x0 + 1) * C, yb = r.seam * C;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, 0, w, yb); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    // body: transparent at the top, brighter toward the seam, fading as it decays (shrinks upward slightly)
    var top = -yb * 0.15 * u;
    var grd = ctx.createLinearGradient(0, top, 0, yb);
    grd.addColorStop(0, rgba(col, 0));
    grd.addColorStop(0.55, rgba(col, 0.26 * a));
    grd.addColorStop(1, rgba(col, 0.62 * a));
    ctx.fillStyle = grd; ctx.fillRect(x, 0, w, yb);
    // fine bright core filaments, one per column, tapering (thin at top)
    for (var cx = r.x0; cx <= r.x1; cx++) {
      var mx = (cx + 0.5) * C;
      var fg = ctx.createLinearGradient(0, 0, 0, yb);
      fg.addColorStop(0, rgba(core, 0));
      fg.addColorStop(0.7, rgba(core, 0.5 * a));
      fg.addColorStop(1, rgba(core, 0.95 * a));
      ctx.fillStyle = fg;
      var wTop = Math.max(1, C * 0.04), wBot = Math.max(2, C * 0.13);
      ctx.beginPath();
      ctx.moveTo(mx - wTop / 2, 0); ctx.lineTo(mx + wTop / 2, 0); ctx.lineTo(mx + wBot / 2, yb); ctx.lineTo(mx - wBot / 2, yb);
      ctx.closePath(); ctx.fill();
    }
    // bright seam line right at the piece's top face
    ctx.fillStyle = rgba(core, 0.7 * a);
    ctx.fillRect(x + C * 0.08, yb - Math.max(1, C * 0.06), w - C * 0.16, Math.max(1, C * 0.06));
    ctx.restore();
  });

  // 2: lock-in edge gleam: razor-thin specular rim around just the newly locked cells (outer perimeter of the piece)
  gleams.forEach(function (gl) {
    var u = Math.min(1, gl.t / TUNE.GLEAM_MS);
    var a = u < 0.15 ? u / 0.15 : Math.pow(1 - (u - 0.15) / 0.85, 1.4);
    var col = lighten(hexRgb(gl.color), 0.6);
    var set = {}; gl.cells.forEach(function (c) { set[c[0] + ',' + c[1]] = 1; });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(1, C * 0.06);
    ctx.strokeStyle = rgba([255, 255, 255], 0.95 * a);
    ctx.shadowColor = rgba(col, 0.9 * a); ctx.shadowBlur = C * 0.25 * a;
    ctx.beginPath();
    gl.cells.forEach(function (c) {
      var x = c[0], y = c[1], X = x * C, Y = y * C, e = ctx.lineWidth / 2;
      if (!set[x + ',' + (y - 1)]) { ctx.moveTo(X, Y + e); ctx.lineTo(X + C, Y + e); }
      if (!set[x + ',' + (y + 1)]) { ctx.moveTo(X, Y + C - e); ctx.lineTo(X + C, Y + C - e); }
      if (!set[(x - 1) + ',' + y]) { ctx.moveTo(X + e, Y); ctx.lineTo(X + e, Y + C); }
      if (!set[(x + 1) + ',' + y]) { ctx.moveTo(X + C - e, Y); ctx.lineTo(X + C - e, Y + C); }
    });
    ctx.stroke();
    ctx.restore();
  });

  // seam micro-sparks (tiny, short, horizontal)
  sparks.forEach(function (s) {
    var u = s.t / 220; if (u >= 1) return;
    var a = 1 - u, col = lighten(hexRgb(s.color), 0.5);
    var x = (s.x + s.vx * u) * C, y = s.y * C;
    if (y < 0 || y > H) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(col, 0.8 * a);
    ctx.fillRect(x - C * 0.12, y - Math.max(0.5, C * 0.025), C * 0.24, Math.max(1, C * 0.05));
    ctx.restore();
  });

  // 3: row-tinted staggered clear filaments
  clears.forEach(function (c) {
    if (c.t < 0) return;
    var u = Math.min(1, c.t / TUNE.CLEAR_MS);
    var tier = c.tier;
    var peak = [0, 0.55, 0.66, 0.76, 0.86, 0.9][tier];
    var a = u < 0.12 ? u / 0.12 : Math.pow(1 - (u - 0.12) / 0.88, 1.5);
    var y = c.row * C, mid = y + C / 2;
    var thick = C * ([0, 0.16, 0.2, 0.24, 0.3, 0.3][tier]);
    // sweep: filament grows from the centre outward
    var grow = Math.min(1, u / 0.25), half = W / 2 * (0.35 + 0.65 * grow);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, y - C * 0.35, W, C * 1.7); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    // per-cell tinted glow band (each cell keeps its own colour)
    for (var x = 0; x < 10; x++) {
      var cc = hexRgb(c.cols[x] || c.dom);
      var X0 = x * C, X1 = (x + 1) * C;
      if (X1 < W / 2 - half || X0 > W / 2 + half) continue;
      var bg = ctx.createLinearGradient(0, mid - C * 0.5, 0, mid + C * 0.5);
      bg.addColorStop(0, rgba(cc, 0));
      bg.addColorStop(0.5, rgba(cc, peak * 0.55 * a));
      bg.addColorStop(1, rgba(cc, 0));
      ctx.fillStyle = bg;
      ctx.fillRect(Math.max(X0, W / 2 - half), mid - C * 0.5, Math.min(X1, W / 2 + half) - Math.max(X0, W / 2 - half), C);
    }
    // bright tinted core filament
    var cg = ctx.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0);
    var dm = lighten(hexRgb(c.dom), 0.55);
    cg.addColorStop(0, rgba(dm, 0));
    cg.addColorStop(0.2, rgba(dm, peak * a));
    cg.addColorStop(0.5, rgba(lighten(dm, 0.35), Math.min(0.92, peak + 0.05) * a));
    cg.addColorStop(0.8, rgba(dm, peak * a));
    cg.addColorStop(1, rgba(dm, 0));
    ctx.fillStyle = cg;
    ctx.fillRect(W / 2 - half, mid - thick / 2, half * 2, thick);
    ctx.restore();
  });
}

function drawOuter() {
  var ctx = octx, C = cell, P = PAD, W = C * 10, H = C * 20;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W + 2 * P, H + 2 * P);
  if (!active()) return;
  ctx.save();
  ctx.translate(P, P);
  ctx.globalCompositeOperation = 'lighter';

  // wall bleed for triple / tetris / t-spin: short tinted streaks just outside the left/right walls at the cleared rows
  bleeds.forEach(function (b) {
    var u = b.t / 380; if (u >= 1) return;
    var a = (1 - u) * (b.tier >= 4 ? 0.55 : 0.35), col = lighten(hexRgb(b.color), 0.4);
    var len = P * (0.5 + 0.5 * u) * (b.tier >= 4 ? 1 : 0.7);
    b.rows.forEach(function (r) {
      var y = r * C + C * 0.5;
      [-1, 1].forEach(function (side) {
        var x0 = side < 0 ? 0 : W;
        var grd = ctx.createLinearGradient(x0, 0, x0 + side * len, 0);
        grd.addColorStop(0, rgba(col, a)); grd.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = grd;
        ctx.fillRect(side < 0 ? -len : W, y - C * 0.12, len, C * 0.24);
      });
    });
  });

  // 6: reactive rim energy
  var playing = (document.body.dataset.overlay || '') === '' && !paused();
  var comboLvl = playing ? Math.min(5, Math.max(0, combo)) : 0;
  var d = playing ? danger : 'none';
  var lw = Math.max(1.5, C * 0.07);
  function edge(color, alpha, frac, width, blur) {
    if (alpha <= 0.005 || frac <= 0) return;
    var h = H * Math.min(1, frac), y0 = H - h;
    [-1, 1].forEach(function (side) {
      var x = side < 0 ? -lw * 0.8 : W + lw * 0.8;
      var grd = ctx.createLinearGradient(0, H, 0, y0);
      grd.addColorStop(0, rgba(color, alpha));
      grd.addColorStop(1, rgba(color, alpha * 0.15));
      ctx.strokeStyle = grd; ctx.lineWidth = width;
      ctx.shadowColor = rgba(color, alpha); ctx.shadowBlur = blur;
      ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x, y0); ctx.stroke();
    });
    ctx.shadowBlur = 0;
  }
  if (comboLvl >= 1) {
    var t = now() / 1000, breathe = 0.85 + 0.15 * Math.sin(t * 3);
    edge([120, 240, 255], Math.min(0.6, 0.10 + 0.09 * comboLvl) * breathe + 0.25 * rimPulse, 0.18 + 0.15 * comboLvl + 0.1 * rimPulse, lw, C * 0.35);
    // subtle exterior motes at 2x+
    if (comboLvl >= 2) {
      for (var m = 0; m < comboLvl * 2; m++) {
        var ph = (t * 0.25 + m * 0.37) % 1, side = m % 2 ? 1 : -1;
        var mx = side < 0 ? -lw * 2.2 - (m % 3) * C * 0.08 : W + lw * 2.2 + (m % 3) * C * 0.08;
        var my = H - ph * H * (0.18 + 0.15 * comboLvl);
        ctx.fillStyle = rgba([170, 245, 255], 0.35 * (1 - ph));
        ctx.beginPath(); ctx.arc(mx, my, Math.max(1, C * 0.05), 0, 6.2832); ctx.fill();
      }
    }
  }
  if (d === 'warning' || d === 'critical') {
    var pulse = 0.5 + 0.5 * Math.sin(now() / (d === 'critical' ? 140 : 320));
    if (d === 'warning') edge([255, 176, 64], 0.6 + 0.2 * pulse, 0.75, lw * 1.6, C * 0.55);
    else edge([255, 64, 96], 0.75 + 0.25 * pulse, 1, lw * 2.0, C * 0.7);
  }
  if (relief) {
    var ru = relief.t / TUNE.RELIEF_MS;
    if (ru < 1) {
      var ra = Math.sin(Math.PI * Math.min(1, ru)) * 0.6;
      ctx.strokeStyle = rgba([200, 255, 240], ra); ctx.lineWidth = lw * 1.2;
      ctx.shadowColor = rgba([160, 255, 230], ra); ctx.shadowBlur = C * 0.5;
      ctx.strokeRect(-lw, -lw, W + 2 * lw, H + 2 * lw);
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

// ---------- loop ----------
var frozen = false;
function step(dt) {
  if (frozen) return;
  var k;
  for (k = 0; k < ribbons.length; k++) ribbons[k].t += dt;
  ribbons = ribbons.filter(function (r) { return r.t < TUNE.RIBBON_MS; });
  for (k = 0; k < gleams.length; k++) gleams[k].t += dt;
  gleams = gleams.filter(function (r) { return r.t < TUNE.GLEAM_MS; });
  for (k = 0; k < sparks.length; k++) sparks[k].t += dt;
  sparks = sparks.filter(function (r) { return r.t < 220; });
  for (k = 0; k < clears.length; k++) clears[k].t += dt;
  clears = clears.filter(function (r) { return r.t < TUNE.CLEAR_MS; });
  for (k = 0; k < bleeds.length; k++) bleeds[k].t += dt;
  bleeds = bleeds.filter(function (r) { return r.t < 380; });
  if (relief) { relief.t += dt; if (relief.t >= TUNE.RELIEF_MS) relief = null; }
  rimPulse = Math.max(0, rimPulse - dt / 450);
}
function busy() { return ribbons.length || gleams.length || sparks.length || clears.length || bleeds.length || relief || rimPulse > 0; }
function frame(ts) {
  raf = 0;
  var dt = Math.min(50, ts - lastT); lastT = ts;
  watchState();
  if (!paused()) step(dt);
  if (!syncSize()) return;
  drawInner(); drawOuter();
  var live = busy() || danger !== 'none' || combo >= 1 || active();
  if (live || dirty) raf = requestAnimationFrame(frame);
}
function kick() { if (!raf) { lastT = now(); raf = requestAnimationFrame(frame); } }

// ---------- hooks ----------
function hookEvents() {
  var prev = window.onNeonEvent;
  if (prev && prev.__vfxPolish) return;
  var wrapped = function (name, data) {
    if (emitting) { if (prev) return prev(name, data); return; }   // our own danger/stackheight events skip our logic
    if (name === 'lock') { try { onLock(); } catch (e) {} }
    if (prev) prev(name, data);
    try {
      if (name === 'clear') onClear(data);
      else if (name === 'harddrop') onHardDrop();
      else if (name === 'rotate') lastAction = 'rotate';
      else if (name === 'move' || name === 'hold') lastAction = name;
      if (name === 'harddrop' || name === 'clear' || (name === 'lock' && !lockInfo)) {}
      if (name === 'gameover') { combo = 0; }
    } catch (e) {}
    if (name === 'lock' || name === 'harddrop' || name === 'clear') {
      // end of chain detection: harddrop emits after lock; clear emits inside lock. Defer.
      Promise.resolve().then(function () { if (name !== 'lock' || !lockInfo || !lockInfo.hard) onLockEnd(); });
    }
  };
  wrapped.__vfxPolish = true;
  window.onNeonEvent = wrapped;
}
function hookFx() {
  var fx = window.fx;
  if (!fx || fx.__vfxPolish) return;
  var os = fx.start, of = fx.flash;
  fx.start = function (rows, cols) {
    var hadText = false;
    var r = os.call(fx, rows, cols);
    return r;
  };
  fx.flash = function (o) {
    if (active() && o) {
      if (o.x0 != null) { return; }           // old faint hard-drop wash -> replaced by the tapered ribbon
      if (o.color === '#9ff6ff') { return; }  // old full-well clear wash -> replaced by tinted filaments
    }
    return of.call(fx, o);
  };
  fx.__vfxPolish = true;
}
function hookDraw() {
  if (typeof drawBoard !== 'function' || drawBoard.__vfxPolish) return;
  var base = drawBoard;
  var wrapped = function () { var r = base.apply(this, arguments); kick(); return r; };
  wrapped.__vfxPolish = true;
  drawBoard = wrapped;
}

window.LotrisVfxPolish = {
  TUNE: TUNE, api: api,
  active: active,
  replacesClears: function () { return active(); },
  danger: function () { return { state: danger, height: dangerHeight }; },
  combo: function () { return combo; },
  // capture aid: freeze/unfreeze the polish animations (and the fx canvas animations) at their current frame
  freeze: function (on) { frozen = on !== false; if (window.fx) window.fx.timeScale = frozen ? 0 : 1; return frozen; },
  counts: function () { return { ribbons: ribbons.length, gleams: gleams.length, clears: clears.length }; },
  calloutPlacement: calloutPlacement,
  triggerStageTransition: triggerStageTransition,
  showCallout: showCallout
};

function boot() {
  ensureDom(); hookEvents(); hookFx(); hookDraw();
  document.body.classList.toggle('vfx-polish', active());
  kick();
  // keep the centre-text suppression class in sync with the toggles
  setInterval(function () { document.body.classList.toggle('vfx-polish', active()); watchState(); if (!raf) kick(); }, 250);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
if (mq.addEventListener) mq.addEventListener('change', function () { document.body.classList.toggle('vfx-polish', active()); });
})(this);
