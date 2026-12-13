/* dust.js - LoTris landing dust (v1.4.1). Self-contained: when a piece locks, dust puffs out sideways from both sides of its base.
   Variants: A = chunky pixel dust, B = soft painted smoke, C = neon dust tinted by the piece colour.
   Hooks: one <script> tag in index.html (after settings.js, before settings-ui.js). This file adds its own "Landing dust" row to the
   developer settings table, wraps window.onNeonEvent to hear 'lock' (a hard drop locks too and emits 'lock' first), and draws on its
   own overlay canvas inside .well.
   ?dust=a|b|c|off in the URL overrides the saved choice (for captures); LotrisDust.setVariant('a'|'b'|'c'|'off'|null) does the same from JS. */
(function (root) {
'use strict';

// ======================= Tuning (edit here) =======================
var TUNE = {
  DURATION: 360,        // ms a puff lives (about 300-400)
  COUNT: 3,             // puffs per bottom cell
  EDGE_BONUS: 3,        // extra puffs at the piece's left and right outer edges
  SPREAD: 1.9,          // how far (in cells) a puff travels sideways over its life
  RISE: 0.35,           // how far (in cells) a puff drifts up
  SIZE: 0.42,           // puff size as a fraction of a cell (start)
  GROW: 1.1,            // how much bigger a puff gets over its life (B and C)
  ALPHA: 0.9,           // peak opacity
  MAX_PUFFS: 12,        // simultaneous landings kept (pool size = MAX_PUFFS * PER_LANDING)
  PER_LANDING: 40,      // particle slots per landing
  PIXEL_STEPS: 6,       // A: number of stepped positions / fade steps
  PIXEL_GRID: 0.125     // A: positions snap to this fraction of a cell
};
// ==================================================================

var VARIANTS = ['off', 'a', 'b', 'c'];
var DEFAULT = 'a';
var DEV_DEF = { key: 'landingDust', label: 'Landing dust', group: 'Look', min: null, max: null, step: null, def: DEFAULT, when: 'live', unit: '', type: 'choice', choices: VARIANTS.slice(), labels: { off: 'Off', a: 'A Pixel', b: 'B Smoke', c: 'C Neon' } };

// ---- Developer-menu row: add it to the settings table (settings.js) before settings-ui.js builds the list ----
function registerDev(S) {
  if (!S || !S.DEV_DEFS) return false;
  for (var i = 0; i < S.DEV_DEFS.length; i++) if (S.DEV_DEFS[i].key === DEV_DEF.key) return true;
  S.DEV_DEFS.push(DEV_DEF);
  return true;
}

function normVariant(v) {
  if (typeof v !== 'string') return null;
  v = v.toLowerCase();
  return VARIANTS.indexOf(v) !== -1 ? v : null;
}
function urlVariant(search) {
  var m = /[?&]dust=([^&#]*)/.exec(search || '');
  return m ? normVariant(decodeURIComponent(m[1])) : null;
}
// Active variant: override > saved dev choice; always 'off' when Visual effects is off or the OS asks for reduced motion.
function effectiveVariant(saved, override, fxOn, reducedMotion) {
  if (fxOn === false || reducedMotion === true) return 'off';
  return override || normVariant(saved) || DEFAULT;
}

// Bottom-most cell of each column of a piece: [{x, y, left, right}], left/right true on the outer edges. y is a board row (0..21).
function baseCells(cells) {
  var byCol = {}, cols = [], out = [], i;
  for (i = 0; i < cells.length; i++) {
    var x = cells[i][0], y = cells[i][1];
    if (!(x in byCol)) { byCol[x] = y; cols.push(x); } else if (y > byCol[x]) byCol[x] = y;
  }
  cols.sort(function (a, b) { return a - b; });
  for (i = 0; i < cols.length; i++) out.push({ x: cols[i], y: byCol[cols[i]], left: i === 0, right: i === cols.length - 1 });
  return out;
}

// ---- Particle pool: fixed size, allocated once, reused ----
var KEYS = ['x', 'y', 'vx', 'vy', 'size', 'life', 'age', 'side', 'r', 'g', 'b', 'variant', 'active'];
function createPool(n) {
  var p = { n: n, used: 0 };
  for (var k = 0; k < KEYS.length; k++) p[KEYS[k]] = new Float32Array(n);
  return p;
}

function hexRgb(hex, out) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) { out[0] = 220; out[1] = 220; out[2] = 230; return out; }
  out[0] = parseInt(hex.slice(1, 3), 16); out[1] = parseInt(hex.slice(3, 5), 16); out[2] = parseInt(hex.slice(5, 7), 16);
  return out;
}
var _rgb = [0, 0, 0];

// Fill free pool slots with one landing. Coordinates are in board cells (rows 0..21, the top 2 are hidden).
function spawnLanding(pool, cells, variant, color, rnd) {
  rnd = rnd || Math.random;
  if (variant === 'off' || !cells || !cells.length) return 0;
  var base = baseCells(cells), made = 0, v = VARIANTS.indexOf(variant);
  var rgb = variant === 'c' ? hexRgb(color, _rgb) : variant === 'b' ? hexRgb('#d8cfc2', _rgb) : hexRgb('#e2e8f0', _rgb);
  for (var i = 0; i < base.length; i++) {
    var c = base[i];
    var outerEdge = c.left || c.right;
    var n = TUNE.COUNT + (outerEdge ? TUNE.EDGE_BONUS : 0);
    for (var j = 0; j < n; j++) {
      // direction: outer edges push outward; inner bottom cells push to the nearer side, alternating when centred
      var dir;
      if (c.left && !c.right) dir = -1;
      else if (c.right && !c.left) dir = 1;
      else dir = (j % 2 ? 1 : -1);
      var slot = -1;
      for (var s = 0; s < pool.n; s++) { var q = (pool.used + s) % pool.n; if (!pool.active[q]) { slot = q; break; } }
      if (slot < 0) return made;
      pool.used = (slot + 1) % pool.n;
      var edge = dir < 0 ? c.x : c.x + 1;
      pool.active[slot] = 1;
      pool.x[slot] = edge + dir * rnd() * 0.15;
      pool.y[slot] = Math.min(c.y + 1, 22) - 0.10 - rnd() * 0.14;   // along the bottom edge
      pool.vx[slot] = dir * TUNE.SPREAD * (outerEdge ? 1 : 0.7) * (0.55 + rnd() * 0.6);
      pool.vy[slot] = -TUNE.RISE * (0.4 + rnd() * 1.0);
      pool.size[slot] = TUNE.SIZE * (0.7 + rnd() * 0.6) * (outerEdge ? 1.15 : 1);
      pool.life[slot] = TUNE.DURATION * (0.8 + rnd() * 0.2);
      pool.age[slot] = 0;
      pool.side[slot] = dir;
      pool.r[slot] = rgb[0]; pool.g[slot] = rgb[1]; pool.b[slot] = rgb[2];
      pool.variant[slot] = v;
      made++;
    }
  }
  return made;
}

function countActive(pool) { var n = 0; for (var i = 0; i < pool.n; i++) if (pool.active[i]) n++; return n; }
function clearPool(pool) { for (var i = 0; i < pool.n; i++) pool.active[i] = 0; }

// Advance by dt ms. Returns the number still alive.
function stepPool(pool, dt) {
  var alive = 0;
  for (var i = 0; i < pool.n; i++) {
    if (!pool.active[i]) continue;
    pool.age[i] += dt;
    if (pool.age[i] >= pool.life[i]) { pool.active[i] = 0; continue; }
    alive++;
  }
  return alive;
}

// Position of particle i at its current age, in cells. Reused result array [x, y, t].
var _pos = [0, 0, 0];
function posOf(pool, i) {
  var t = pool.age[i] / pool.life[i];
  var e = 1 - (1 - t) * (1 - t);           // ease out: fast push, then slow
  var x, y;
  if (pool.variant[i] === 1) {             // A: stepped motion on a pixel grid
    var st = Math.floor(t * TUNE.PIXEL_STEPS) / TUNE.PIXEL_STEPS;
    var es = 1 - (1 - st) * (1 - st);
    var g = TUNE.PIXEL_GRID;
    x = Math.round((pool.x[i] + pool.vx[i] * es) / g) * g;
    y = Math.round((pool.y[i] + pool.vy[i] * es) / g) * g;
  } else {
    x = pool.x[i] + pool.vx[i] * e;
    y = pool.y[i] + pool.vy[i] * e - (pool.variant[i] === 2 ? 0.3 * t * t : 0);   // B smoke curls up late
  }
  _pos[0] = x; _pos[1] = y; _pos[2] = t;
  return _pos;
}

var api = { TUNE: TUNE, DEV_DEF: DEV_DEF, VARIANTS: VARIANTS, registerDev: registerDev, normVariant: normVariant, urlVariant: urlVariant, effectiveVariant: effectiveVariant, baseCells: baseCells, createPool: createPool, spawnLanding: spawnLanding, countActive: countActive, clearPool: clearPool, stepPool: stepPool, posOf: posOf };

if (typeof module !== 'undefined' && module.exports) {
  try { registerDev(require('./settings.js')); } catch (e) {}
  module.exports = api;
}
if (typeof window === 'undefined' || typeof document === 'undefined') return;

// ======================= Browser =======================
var S = window.LotrisSettings;
registerDev(S);

var pool = createPool(TUNE.MAX_PUFFS * TUNE.PER_LANDING);
var override = urlVariant(location.search);
var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
var canvas = null, ctx = null, raf = 0, last = 0, cell = 24, dpr = 1, sprites = {}, drawn = false;

function savedChoice() {
  try {
    if (window.lotrisSettings && window.lotrisSettings.dev) return window.lotrisSettings.dev().landingDust;
    if (S) return S.loadDev(window.localStorage).landingDust;
  } catch (e) {}
  return DEFAULT;
}
function fxOn() {
  try {
    if (window.lotrisSettings && window.lotrisSettings.perf) return window.lotrisSettings.perf().fx !== false;
    if (S) return S.loadPerf(window.localStorage, false).fx !== false;
  } catch (e) {}
  return true;
}
function current() { return effectiveVariant(savedChoice(), override, fxOn(), !!mq.matches); }

function ensureCanvas() {
  if (canvas) return true;
  var fxEl = document.getElementById('fx');
  if (!fxEl || !fxEl.parentNode) return false;
  canvas = document.createElement('canvas');
  canvas.id = 'dustFx';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:3;';
  fxEl.parentNode.appendChild(canvas);
  ctx = canvas.getContext('2d');
  return !!ctx;
}

function syncSize() {
  var b = document.getElementById('board');
  if (!b || !ensureCanvas()) return false;
  dpr = window.devicePixelRatio || 1;
  cell = (b.clientWidth || b.width / dpr) / 10;
  var W = Math.round(cell * 10 * dpr), H = Math.round(cell * 20 * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = cell * 10 + 'px'; canvas.style.height = cell * 20 + 'px'; sprites = {}; }
  return true;
}

// Soft round sprite for B / C, made once per colour and size. kind 3 = smoke, 2 = neon.
function sprite(kind, r, g, b) {
  var key = kind + ':' + r + ',' + g + ',' + b;
  if (sprites[key]) return sprites[key];
  var px = Math.max(16, Math.ceil(cell * dpr * 2));
  var c = document.createElement('canvas'); c.width = px; c.height = px;
  var x = c.getContext('2d'), h = px / 2;
  var grd = x.createRadialGradient(h, h, 0, h, h, h);
  if (kind === 2) {
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.35, 'rgba(' + r + ',' + g + ',' + b + ',0.8)');
    grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  } else {
    grd.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.75)');
    grd.addColorStop(0.55, 'rgba(' + Math.round(r * 0.92) + ',' + Math.round(g * 0.9) + ',' + Math.round(b * 0.9) + ',0.38)');
    grd.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  }
  x.fillStyle = grd; x.fillRect(0, 0, px, px);
  sprites[key] = c;
  return c;
}

function draw() {
  if (!syncSize()) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cell * 10, cell * 20);
  drawn = false;
  for (var i = 0; i < pool.n; i++) {
    if (!pool.active[i]) continue;
    var p = posOf(pool, i), t = p[2], v = pool.variant[i];
    var px = p[0] * cell, py = (p[1] - 2) * cell;
    if (py < -cell || py > cell * 21) continue;
    drawn = true;
    var a;
    if (v === 1) {
      // A: chunky pixel dust, square, stepped fade
      var steps = TUNE.PIXEL_STEPS;
      a = TUNE.ALPHA * (1 - Math.floor(t * steps) / steps);
      var s = Math.max(2, Math.round(pool.size[i] * cell * (t < 0.5 ? 1 : 0.66) / dpr));   // crisp device pixels, chunky at any DPR
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgb(' + pool.r[i] + ',' + pool.g[i] + ',' + pool.b[i] + ')';
      ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s);
      if (s > 3) { ctx.globalAlpha = a * 0.55; ctx.fillStyle = '#8f9bb3'; ctx.fillRect(Math.round(px - s / 2 + 1), Math.round(py + s / 2 - Math.max(1, s / 3)), s - 1, Math.max(1, Math.round(s / 3))); }
    } else if (v === 2) {
      // B: soft painted smoke, wispy (stretched sideways), warm grey
      a = TUNE.ALPHA * 0.8 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t * 0.3);
      var sz = pool.size[i] * cell * (1.6 + TUNE.GROW * 1.8 * t);
      ctx.globalAlpha = Math.max(0, a);
      ctx.drawImage(sprite(3, pool.r[i], pool.g[i], pool.b[i]), px - sz * 0.8, py - sz * 0.5, sz * 1.6, sz);
    } else {
      // C: neon dust in the piece colour with a faint glow
      a = TUNE.ALPHA * (1 - t) * (t < 0.12 ? t / 0.12 : 1);
      var sc = pool.size[i] * cell * (1.2 + TUNE.GROW * t) * 1.6;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, a) * 0.45;
      ctx.drawImage(sprite(2, pool.r[i], pool.g[i], pool.b[i]), px - sc, py - sc, sc * 2, sc * 2);
      ctx.globalAlpha = Math.max(0, a);
      ctx.drawImage(sprite(2, pool.r[i], pool.g[i], pool.b[i]), px - sc * 0.45, py - sc * 0.45, sc * 0.9, sc * 0.9);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  ctx.globalAlpha = 1;
}

function clearCanvas() {
  if (ctx && drawn) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; }
}

function paused() { var g = window.game; return !!(g && g.state && g.state.paused); }

function frame(now) {
  raf = 0;
  var dt = Math.min(50, now - last); last = now;
  if (current() === 'off') { clearPool(pool); clearCanvas(); return; }
  if (paused()) { if (countActive(pool)) raf = requestAnimationFrame(frame); return; }   // frozen while paused
  var alive = stepPool(pool, dt);
  draw();
  if (alive) raf = requestAnimationFrame(frame); else clearCanvas();
}

function kick() {
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
}

function onLock() {
  var v = current();
  if (v === 'off') return;
  var g = window.game;
  if (!g || !g.state || !g.state.current || paused()) return;
  var cur = g.state.current, cells;
  try { cells = g.getCells(cur); } catch (e) { return; }
  var color = '#ffffff';
  try { if (typeof colors !== 'undefined' && colors[cur.type]) color = colors[cur.type]; } catch (e) {}
  if (spawnLanding(pool, cells, v, color, Math.random)) kick();
}

// Hear game events by wrapping the page's handler (glue.js sets window.onNeonEvent).
function hook() {
  var prev = window.onNeonEvent;
  if (prev && prev.__dust) return;
  var wrapped = function (name, data) {
    if (prev) prev(name, data);
    if (name === 'lock') onLock();
    else if (name === 'gameover') { clearPool(pool); clearCanvas(); }
  };
  wrapped.__dust = true;
  window.onNeonEvent = wrapped;
}

function relabel() {
  // friendly names on the dev-menu row (stored values stay off/a/b/c)
  var btn = document.getElementById('dev_landingDust');
  if (!btn) return;
  var out = btn.querySelector('.sw-v');
  var fix = function () { var l = DEV_DEF.labels[btn.dataset.value]; if (out && l && out.textContent !== l.toUpperCase()) out.textContent = l.toUpperCase(); };
  fix();
  btn.addEventListener('click', function () { setTimeout(fix, 0); });
  if (window.MutationObserver && out) new MutationObserver(fix).observe(out, { childList: true, characterData: true, subtree: true });
}

if (mq.addEventListener) mq.addEventListener('change', function () { if (mq.matches) { clearPool(pool); clearCanvas(); } });

function boot() { hook(); relabel(); ensureCanvas(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

api.setVariant = function (v) { override = v == null ? urlVariant(location.search) : normVariant(v); if (current() === 'off') { clearPool(pool); clearCanvas(); } return current(); };
api.getVariant = current;
api.stats = function () { return { active: countActive(pool), variant: current(), saved: savedChoice(), override: override }; };
api.canvas = function () { return canvas; };
window.LotrisDust = api;
})(this);
