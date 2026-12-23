/* vdust.js - LoTris volumetric air-cushion landing dust. Three concepts on top of the v1.4.4 landing dust:
   v1 = Heavy Pressurized Cushion (warm layered smoke, weight), v2 = Neon Shockwave Plume (piece-colour neon punch),
   v3 = Sumi-e Ink & Mist (painterly, slower curls, condensation on the lens).
   Each: air squeezed out sideways from under the piece's bottom footprint, layered volumetric cloud sprites, exponential air drag,
   counter-rotating curl-up at the edges, scaling with drop distance and piece width, upward deflection at walls / neighbouring stacks,
   a brief impact compression flash, micro board settle on heavy hard drops, a procedural Web Audio air-cushion + thud cue, and a very
   subtle near-camera lens layer.
   Hooks: one <script> tag in index.html (after dust.js). Wraps window.onNeonEvent for 'lock' / 'harddrop' / 'gameover'. Draws on its own
   overlay canvases (board layer inside .well, lens layer fixed over the viewport).
   Select: ?dust=v1|v2|v3 (also current|a|b|c|off = baseline), ?lens=0 turns the lens layer off. The dev menu gets an "Air cushion" row.
   JS: LotrisVDust.setConcept('v1'|'v2'|'v3'|'current'|null), setLens(bool), setSound(bool), trigger(...) for previews. */
(function (root) {
'use strict';

// ======================= Tuning (edit here) =======================
var TUNE = {
  POOL: 192,              // fixed particle slots
  LIFE_V1: 760,           // ms a puff lives
  LIFE_V2: 600,
  LIFE_V3: 1150,
  DRAG_V1: 6.2,           // 1/s exponential air drag on horizontal speed
  DRAG_V2: 7.5,
  DRAG_V3: 3.8,
  JET_SPEED: 7.5,         // cells/s initial sideways speed at full strength
  JET_REACH_BOOST: 1.0,
  PUFFS_PER_SIDE: 5,      // base puff count per open side
  BUOYANCY: 0.55,         // cells/s^2 upward drift once slowed
  CURL_UP: 1.35,          // cells/s upward vortex speed at the outer edge
  SPIN: 2.6,              // rad/s sprite rotation (counter-rotating: left CCW, right CW)
  SIZE0: 0.50,            // start size (cells) - squashed jet
  GROW: 1.7,             // size multiplier growth over life
  SQUASH: 0.55,           // vertical squash at birth (flat jet)
  ALPHA: 0.88,
  WALL_UP: 6.0,           // cells/s upward speed when deflected by a wall/stack
  NORMAL_STRENGTH: 0.34,  // strength of a normal (gravity) lock
  SOFT_STRENGTH: 0.42,    // strength when the player was soft-dropping
  FLASH_MS: 90,           // impact compression flash
  STREAK_MS: 70,          // hard-drop downward compression streak (about 2-4 frames)
  PRECUE_ROWS: 2,         // soft-drop pre-impact cue when within this many rows of the landing
  SETTLE_PX: 2.0,         // max micro board settle (px) on heavy hard drops
  SETTLE_MS: 170,
  LENS_V1_MS: 1500,
  LENS_V2_MS: 170,
  LENS_V3_MS: 1900,
  LENS_ALPHA: 1.0,        // master scale of the lens layer
  SOUND_GAIN: 0.55        // master scale of the air-cushion audio layer
};
// ==================================================================

var CONCEPTS = ['v1', 'v2', 'v3'];
var DEV_DEF = { key: 'airCushion', label: 'Air cushion (volumetric dust prototype)', group: 'Look', min: null, max: null, step: null, def: 'v3', when: 'live', unit: '', type: 'choice',
  choices: ['current', 'v1', 'v2', 'v3'], labels: { current: 'Current', v1: '1 Cushion', v2: '2 Neon', v3: '3 Ink' } };

function registerDev(S) {
  if (!S || !S.DEV_DEFS) return false;
  for (var i = 0; i < S.DEV_DEFS.length; i++) if (S.DEV_DEFS[i].key === DEV_DEF.key) return true;
  S.DEV_DEFS.push(DEV_DEF);
  return true;
}
function normConcept(v) {
  if (typeof v !== 'string') return null;
  v = v.toLowerCase();
  if (CONCEPTS.indexOf(v) !== -1) return v;
  if (v === 'current' || v === 'a' || v === 'b' || v === 'c' || v === 'off') return 'current';
  return null;
}
function urlParam(search, name) {
  var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(search || '');
  return m ? decodeURIComponent(m[1]) : null;
}

// Bottom footprint: lowest cell in each column, sorted by x.
function footprint(cells) {
  var byCol = {}, cols = [], out = [], i;
  for (i = 0; i < cells.length; i++) {
    var x = cells[i][0], y = cells[i][1];
    if (!(x in byCol)) { byCol[x] = y; cols.push(x); } else if (y > byCol[x]) byCol[x] = y;
  }
  cols.sort(function (a, b) { return a - b; });
  for (i = 0; i < cols.length; i++) out.push({ x: cols[i], y: byCol[cols[i]] });
  return out;
}

// Is a side blocked? dir -1 left, +1 right. board[y][x] truthy = occupied. The piece's own cells don't count (checked after lock).
function sideBlocked(board, cells, fp, dir) {
  if (!fp.length) return false;
  var edge = dir < 0 ? fp[0] : fp[fp.length - 1];
  var nx = edge.x + dir;
  if (nx < 0 || nx > 9) return true;                  // board wall
  var rows = [edge.y, edge.y + 1];                     // beside the base cell and beside the surface under it
  for (var r = 0; r < rows.length; r++) {
    var y = rows[r];
    if (y < 0 || y > 21 || !board || !board[y]) continue;
    if (!board[y][nx]) continue;
    var own = false;
    for (var i = 0; i < cells.length; i++) if (cells[i][0] === nx && cells[i][1] === y) own = true;
    if (!own) return true;
  }
  return false;
}

// Strength 0..1: hard drop scales with distance, normal lock gentle, soft drop a bit more.
function strengthFor(hard, dist, soft) {
  if (hard) return Math.min(1, 0.45 + 0.55 * Math.min(1, dist / 15));
  return soft ? TUNE.SOFT_STRENGTH : TUNE.NORMAL_STRENGTH;
}

// ---- Particle pool (fixed, allocated once) ----
var KEYS = ['on', 'x', 'y', 'vx', 'vy', 'age', 'life', 'size', 'rot', 'spin', 'side', 'kind', 'seed', 'blk', 'w', 'ci'];
function createPool(n) {
  var p = { n: n, cursor: 0 };
  for (var k = 0; k < KEYS.length; k++) p[KEYS[k]] = new Float32Array(n);
  return p;
}
function alloc(p) {
  for (var s = 0; s < p.n; s++) { var q = (p.cursor + s) % p.n; if (!p.on[q]) { p.cursor = (q + 1) % p.n; return q; } }
  return -1;
}
function clearPool(p) { for (var i = 0; i < p.n; i++) p.on[i] = 0; }
function countActive(p) { var n = 0; for (var i = 0; i < p.n; i++) if (p.on[i]) n++; return n; }

function rnd32(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// Spawn one landing. info: {cells, board, hard, dist, soft, concept}. Coordinates in board cells (row 0..21).
function spawnLanding(p, info, rnd) {
  rnd = rnd || Math.random;
  var cells = info.cells, fp = footprint(cells);
  if (!fp.length) return 0;
  var ci = CONCEPTS.indexOf(info.concept); if (ci < 0) ci = 0;
  var life = ci === 1 ? TUNE.LIFE_V2 : ci === 2 ? TUNE.LIFE_V3 : TUNE.LIFE_V1;
  var str = strengthFor(info.hard, info.dist || 0, info.soft);
  var width = fp.length;
  var lb = sideBlocked(info.board, cells, fp, -1), rb = sideBlocked(info.board, cells, fp, 1);
  var made = 0, sides = [-1, 1];
  var vol = 0.65 + 0.35 * Math.min(width, 4) / 4 * 1.6;   // wider footprint = more air displaced
  for (var s = 0; s < 2; s++) {
    var dir = sides[s], blocked = dir < 0 ? lb : rb, other = dir < 0 ? rb : lb;
    var edge = dir < 0 ? fp[0] : fp[fp.length - 1];
    var n = Math.round(TUNE.PUFFS_PER_SIDE * (0.55 + 0.45 * str) * vol * (width >= 3 ? 1.15 : 1));
    if (blocked) n = Math.max(2, Math.round(n * 0.8));
    if (other && !blocked) n = Math.round(n * 1.3);          // more pressure vents out the open side
    var share = other && !blocked ? 1.2 : 1;
    var x0 = dir < 0 ? edge.x : edge.x + 1;
    var surf = Math.min(edge.y + 1, 22);                      // landing surface line
    for (var j = 0; j < n; j++) {
      var q = alloc(p); if (q < 0) return made;
      var f = n > 1 ? j / (n - 1) : 0;
      p.on[q] = 1; p.ci[q] = ci; p.side[q] = dir; p.blk[q] = blocked ? 1 : 0;
      p.x[q] = x0 + dir * (0.05 + rnd() * 0.25) - dir * f * 0.3;
      p.y[q] = surf - 0.12 - rnd() * 0.16;
      var sp = TUNE.JET_SPEED * (0.35 + 0.65 * str) * (0.7 + rnd() * 0.55) * (width >= 3 ? 1.12 : width === 1 ? 0.85 : 1) * share;
      if (blocked) {
        p.vx[q] = dir * sp * 0.22;
        p.vy[q] = -TUNE.WALL_UP * (0.35 + 0.65 * str) * (0.6 + rnd() * 0.6);
      } else {
        p.vx[q] = dir * sp;
        p.vy[q] = -0.15 - rnd() * 0.3;
      }
      p.age[q] = -rnd() * 25;
      p.life[q] = life * (0.8 + rnd() * 0.35) * (0.8 + 0.2 * str);
      p.size[q] = TUNE.SIZE0 * (0.75 + rnd() * 0.5) * (0.75 + 0.45 * str) * (0.85 + 0.15 * width);
      p.rot[q] = rnd() * 6.283;
      p.spin[q] = -dir * TUNE.SPIN * (0.6 + rnd() * 0.8) * (ci === 2 ? 0.6 : 1);
      p.kind[q] = 0;
      p.seed[q] = Math.floor(rnd() * 4);
      p.w[q] = width;
      made++;
    }
    // under-piece squeeze: a couple of flat puffs sliding out from under the middle of wide pieces
    if (width >= 3) {
      for (var k = 0; k < 2; k++) {
        var q2 = alloc(p); if (q2 < 0) return made;
        var mid = fp[Math.floor(fp.length / 2)];
        p.on[q2] = 1; p.ci[q2] = ci; p.side[q2] = dir; p.blk[q2] = blocked ? 1 : 0;
        p.x[q2] = mid.x + 0.5 + dir * (0.3 + k * 0.5); p.y[q2] = Math.min(mid.y + 1, 22) - 0.1;
        p.vx[q2] = dir * TUNE.JET_SPEED * (0.25 + 0.5 * str); p.vy[q2] = blocked ? -1.2 : -0.1;
        p.age[q2] = 0; p.life[q2] = life * 0.8;
        p.size[q2] = TUNE.SIZE0 * 0.9 * (0.7 + 0.5 * str); p.rot[q2] = rnd() * 6.28; p.spin[q2] = -dir * TUNE.SPIN * 0.5;
        p.kind[q2] = 1; p.seed[q2] = Math.floor(rnd() * 4); p.w[q2] = width; made++;
      }
    }
  }
  return made;
}

// Integrate by dt ms with exponential drag, buoyancy and curl-up.
function stepPool(p, dt) {
  var s = dt / 1000, alive = 0;
  for (var i = 0; i < p.n; i++) {
    if (!p.on[i]) continue;
    p.age[i] += dt;
    if (p.age[i] >= p.life[i]) { p.on[i] = 0; continue; }
    if (p.age[i] < 0) { alive++; continue; }
    alive++;
    var ci = p.ci[i];
    var drag = ci === 1 ? TUNE.DRAG_V2 : ci === 2 ? TUNE.DRAG_V3 : TUNE.DRAG_V1;
    var k = Math.exp(-drag * s);
    p.vx[i] *= k;
    var t = p.age[i] / p.life[i];
    var slow = 1 - Math.min(1, Math.abs(p.vx[i]) / 2.5);          // 0 fast .. 1 slowed
    if (p.blk[i]) {
      p.vy[i] *= Math.exp(-1.5 * s);
      p.vy[i] -= TUNE.CURL_UP * 0.45 * s;                           // keeps creeping up the seam
      p.vx[i] += -p.side[i] * 0.5 * slow * s;                       // rolls back over the top into a curl
    } else {
      p.vy[i] *= Math.exp(-3.0 * s);
      p.vy[i] -= (TUNE.BUOYANCY * 0.6 + TUNE.CURL_UP * slow * (0.3 + 0.7 * t)) * s * (ci === 2 ? 0.8 : 1);
    }
    p.x[i] += p.vx[i] * s;
    p.y[i] += p.vy[i] * s;
    p.rot[i] += p.spin[i] * (0.3 + 0.7 * slow) * s;
  }
  return alive;
}

var api = { TUNE: TUNE, DEV_DEF: DEV_DEF, CONCEPTS: CONCEPTS, registerDev: registerDev, normConcept: normConcept, footprint: footprint, sideBlocked: sideBlocked, strengthFor: strengthFor, createPool: createPool, spawnLanding: spawnLanding, stepPool: stepPool, countActive: countActive, clearPool: clearPool };
if (typeof module !== 'undefined' && module.exports) {
  try { registerDev(require('./settings.js')); } catch (e) {}
  module.exports = api;
}
if (typeof window === 'undefined' || typeof document === 'undefined') return;

// ======================= Browser =======================
var S = window.LotrisSettings;
registerDev(S);

var pool = createPool(TUNE.POOL);
var lensPool = createPool(24);
var override = null, lensOn = urlParam(location.search, 'lens') !== '0', soundOn = urlParam(location.search, 'dsound') !== '0';
var urlC = normConcept(urlParam(location.search, 'dust'));
if (urlC) override = urlC;
var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
var canvas = null, ctx = null, lens = null, lctx = null, raf = 0, last = 0, cell = 24, dpr = 1, sprites = null;
var flash = { on: 0, age: 0, x0: 0, x1: 0, y: 0, str: 0, hard: 0, top: 0, ci: 0, color: '' };
var precue = { on: 0 };
var settle = { on: 0, age: 0, amp: 0, el: null };
var lensFx = { on: 0, age: 0, life: 1, str: 0, ci: 0, color: '', cx: 0.5, cy: 0.8 };
var lensSprites = null;

function savedConcept() {
  try {
    if (window.lotrisSettings && window.lotrisSettings.dev) return normConcept(window.lotrisSettings.dev().airCushion) || 'current';
    if (S) return normConcept(S.loadDev(window.localStorage).airCushion) || 'current';
  } catch (e) {}
  return 'v3';   // bundled default: Concept 3, Sumi-e Ink & Mist (Steven)
}
function fxOn() {
  try {
    if (window.lotrisSettings && window.lotrisSettings.perf) return window.lotrisSettings.perf().fx !== false;
    if (S) return S.loadPerf(window.localStorage, false).fx !== false;
  } catch (e) {}
  return true;
}
function motionOk() { return fxOn() && !mq.matches; }
function concept() { if (!motionOk()) return 'current'; return override || savedConcept(); }

// When a concept is active the baseline dust is silenced through its own override; otherwise it follows its normal rules.
var baseSilenced = false;
function syncBaseline() {
  var D = window.LotrisDust; if (!D) return;
  var c = concept();
  if (c !== 'current') { if (D.getVariant() !== 'off') D.setVariant('off'); baseSilenced = true; }
  else if (baseSilenced) { baseSilenced = false; D.setVariant(null); }
}

function ensureCanvas() {
  if (canvas) return true;
  var fxEl = document.getElementById('fx');
  if (!fxEl || !fxEl.parentNode) return false;
  canvas = document.createElement('canvas'); canvas.id = 'vdustFx'; canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:3;';
  fxEl.parentNode.appendChild(canvas);
  ctx = canvas.getContext('2d');
  lens = document.createElement('canvas'); lens.id = 'vdustLens'; lens.setAttribute('aria-hidden', 'true');
  lens.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:40;';
  document.body.appendChild(lens);
  lctx = lens.getContext('2d');
  return !!ctx;
}
function syncSize() {
  var b = document.getElementById('board');
  if (!b || !ensureCanvas()) return false;
  dpr = window.devicePixelRatio || 1;
  cell = (b.clientWidth || b.width / dpr) / 10;
  var W = Math.round(cell * 10 * dpr), H = Math.round(cell * 20 * dpr);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = cell * 10 + 'px'; canvas.style.height = cell * 20 + 'px'; }
  var lres = Math.min(dpr, 1.5);   // the lens layer is soft/out of focus, so it is drawn at reduced resolution
  var lw = Math.round(window.innerWidth * lres), lh = Math.round(window.innerHeight * lres);
  if (lens.width !== lw || lens.height !== lh) { lens.width = lw; lens.height = lh; }
  if (!sprites) buildSprites();
  return true;
}

// ---- Sprites: multi-lobe cloud textures baked once at startup (3 layers: shadow body, mid body, lit rim), 4 shape seeds ----
var SP = 96;
// safe gradient radius: createRadialGradient throws IndexSizeError on a negative or non-finite radius
function gradR(r) { r = +r; return (isFinite(r) && r > 0) ? r : 0.01; }
function lobeCloud(seed) {
  var r = rnd32(seed * 7919 + 17), lobes = [], n = 7;
  lobes.push({ x: 0, y: 0, r: 0.30 });
  for (var i = 0; i < n; i++) {
    var a = (i / n) * 6.283 + r() * 0.6, d = 0.14 + r() * 0.12;
    lobes.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, r: 0.15 + r() * 0.1 });
  }
  return lobes;
}
function mkCanvas() { var c = document.createElement('canvas'); c.width = SP; c.height = SP; return c; }
function paintLobes(c, lobes, dx, dy, scale, color, alpha, blur) {
  var x = c.getContext('2d');
  x.save();
  if (blur) x.filter = 'blur(' + blur + 'px)';
  for (var i = 0; i < lobes.length; i++) {
    var L = lobes[i], cx = SP / 2 + (L.x + dx) * SP, cy = SP / 2 + (L.y + dy) * SP, rr = L.r * SP * scale;
    var g = x.createRadialGradient(cx, cy, 0, cx, cy, gradR(rr));
    g.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
    g.addColorStop(0.55, 'rgba(' + color + ',' + alpha * 0.55 + ')');
    g.addColorStop(1, 'rgba(' + color + ',0)');
    x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
  }
  x.restore();
}
// tint a white/grey sprite: returns a coloured copy (multiply + keep alpha)
function tinted(src, col) {
  var c = mkCanvas(), x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, SP, SP);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0);
  return c;
}
function buildSprites() {
  var t0 = performance.now();
  sprites = { shapes: [], v1: [], v3: [], neon: {}, bokeh: null, drop: null };
  for (var s = 0; s < 4; s++) {
    var lobes = lobeCloud(s + 1);
    // shadow under-body: darker, slightly lower
    var sh = mkCanvas(); paintLobes(sh, lobes, 0, 0.06, 1.02, '38,32,40', 0.55, 3);
    // mid body
    var mid = mkCanvas(); paintLobes(mid, lobes, 0, 0, 1.0, '255,255,255', 0.62, 2.2);
    // lit rim: smaller lobes shifted up-left
    var rim = mkCanvas(); paintLobes(rim, lobes, -0.05, -0.09, 0.62, '255,255,255', 0.7, 2.5);
    sprites.v1.push({ sh: sh, mid: tinted(mid, '#efe3d2'), rim: tinted(rim, '#fff6e6') });
    sprites.v3.push({ sh: tinted(sh, '#8d93a8'), mid: tinted(mid, '#cfd3dc'), rim: tinted(rim, '#f2f4f8'), ink: tinted(mid, '#2a2d3a') });
    sprites.shapes.push({ sh: sh, mid: mid, rim: rim });
  }
  // bokeh disc for near-camera motes
  var b = mkCanvas(), bx = b.getContext('2d'), g = bx.createRadialGradient(SP / 2, SP / 2, 0, SP / 2, SP / 2, gradR(SP / 2));
  g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.7, 'rgba(255,255,255,0.42)'); g.addColorStop(0.9, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  bx.fillStyle = g; bx.fillRect(0, 0, SP, SP); sprites.bokeh = b;
  // micro droplet: translucent disc with specular rim
  var d = mkCanvas(), dx2 = d.getContext('2d');
  var g2 = dx2.createRadialGradient(SP / 2, SP / 2, 0, SP / 2, SP / 2, gradR(SP * 0.42));
  g2.addColorStop(0, 'rgba(210,230,255,0.10)'); g2.addColorStop(0.8, 'rgba(190,215,245,0.16)'); g2.addColorStop(0.95, 'rgba(235,245,255,0.55)'); g2.addColorStop(1, 'rgba(235,245,255,0)');
  dx2.fillStyle = g2; dx2.fillRect(0, 0, SP, SP);
  dx2.fillStyle = 'rgba(255,255,255,0.85)'; dx2.beginPath(); dx2.arc(SP * 0.38, SP * 0.36, SP * 0.07, 0, 6.29); dx2.fill();
  sprites.drop = d;
  api.spriteBakeMs = performance.now() - t0;
}
function neonSprite(color) {
  if (sprites.neon[color]) return sprites.neon[color];
  var arr = [];
  for (var s = 0; s < 4; s++) {
    var base = sprites.shapes[s];
    arr.push({ sh: tinted(base.sh, color), mid: tinted(base.mid, color), rim: base.rim, glow: tinted(base.mid, color) });
  }
  sprites.neon[color] = arr;
  return arr;
}

function hexRgb(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length < 7) return [220, 220, 230];
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

var drawn = false, lensDrawn = false;
function draw() {
  if (!syncSize()) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(-cell, 0, cell * 12, cell * 20);
  drawn = false;
  var i, c = concept(), ci = CONCEPTS.indexOf(c);
  // impact compression flash / streak
  if (flash.on) {
    drawn = true;
    var ft = flash.age / TUNE.FLASH_MS, fa = Math.max(0, 1 - ft) * (0.35 + 0.5 * flash.str);
    var fy = (flash.y - 2) * cell, fx0 = flash.x0 * cell, fx1 = (flash.x1 + 1) * cell;
    var col = ci === 1 ? hexRgb(flash.color).join(',') : ci === 2 ? '210,220,235' : '255,236,205';
    var grd = ctx.createRadialGradient((fx0 + fx1) / 2, fy, 0, (fx0 + fx1) / 2, fy, gradR((fx1 - fx0) * 0.7 + cell * 0.5));
    grd.addColorStop(0, 'rgba(' + col + ',' + (ci === 1 ? fa * 0.9 : fa * 0.55) + ')');
    grd.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.save(); ctx.translate(0, 0); ctx.scale(1, 0.35);
    ctx.fillStyle = grd; ctx.fillRect(fx0 - cell, (fy) / 0.35 - cell * 2, fx1 - fx0 + cell * 2, cell * 4);
    ctx.restore();
    if (flash.hard && flash.age < TUNE.STREAK_MS) {
      // brief downward compression streaks from the falling silhouette
      var sa = (1 - flash.age / TUNE.STREAK_MS) * 0.35 * flash.str;
      ctx.fillStyle = 'rgba(' + col + ',' + sa + ')';
      var len = cell * (1.2 + 2.5 * flash.str);
      for (var sx = flash.x0; sx <= flash.x1; sx++) {
        var cxp = (sx + 0.5) * cell;
        var sg = ctx.createLinearGradient(0, fy - len, 0, fy);
        sg.addColorStop(0, 'rgba(' + col + ',0)'); sg.addColorStop(1, 'rgba(' + col + ',' + sa + ')');
        ctx.fillStyle = sg; ctx.fillRect(cxp - cell * 0.12, fy - len, cell * 0.24, len);
      }
    }
  }
  if (precue.on) {
    drawn = true;
    var pc = precue;
    ctx.fillStyle = 'rgba(235,230,220,' + (0.16 * pc.a) + ')';
    ctx.beginPath(); ctx.ellipse(((pc.x0 + pc.x1 + 1) / 2) * cell, (pc.surf - 2) * cell, (pc.x1 - pc.x0 + 1) * cell * 0.6, cell * 0.16, 0, 0, 6.29); ctx.fill();
  }
  for (i = 0; i < pool.n; i++) {
    if (!pool.on[i] || pool.age[i] < 0) continue;
    var t = pool.age[i] / pool.life[i];
    var k = pool.ci[i];
    var px = pool.x[i] * cell, py = (pool.y[i] - 2) * cell;
    if (py < -cell * 2 || py > cell * 22) continue;
    drawn = true;
    var grow = 1 + TUNE.GROW * Math.pow(t, 0.6) * (k === 2 ? 1.15 : 1);
    var sz = pool.size[i] * cell * grow * 2.4;
    var sq = TUNE.SQUASH + (1 - TUNE.SQUASH) * Math.min(1, t * 3.2);      // flat at birth, rounds out
    var a = TUNE.ALPHA * Math.min(1, t * 8 + 0.25) * Math.pow(1 - t, k === 2 ? 1.2 : 1.5);
    var seed = pool.seed[i] | 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pool.rot[i] * 0.35);
    ctx.scale(pool.side[i] < 0 ? -1 : 1, 1);
    if (k === 0) {
      var s1 = sprites.v1[seed];
      ctx.globalAlpha = a * 0.55; ctx.drawImage(s1.sh, -sz * 0.52, -sz * 0.5 * sq + sz * 0.06, sz * 1.04, sz * sq * 1.04);
      ctx.globalAlpha = a * 0.85; ctx.drawImage(s1.mid, -sz * 0.5, -sz * 0.5 * sq, sz, sz * sq);
      ctx.globalAlpha = a * 0.55 * (1 - t * 0.5); ctx.drawImage(s1.rim, -sz * 0.5, -sz * 0.5 * sq, sz, sz * sq);
    } else if (k === 1) {
      var s2 = neonSprite(flash.color || '#9ff6ff')[seed];
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.5; ctx.drawImage(s2.mid, -sz * 0.7, -sz * 0.7 * sq, sz * 1.4, sz * sq * 1.4);
      ctx.globalAlpha = a * 0.75; ctx.drawImage(s2.mid, -sz * 0.45, -sz * 0.45 * sq, sz * 0.9, sz * sq * 0.9);
      ctx.globalAlpha = a * 0.6 * (1 - t); ctx.drawImage(s2.rim, -sz * 0.32, -sz * 0.36 * sq, sz * 0.64, sz * sq * 0.64);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.35; ctx.drawImage(s2.sh, -sz * 0.5, -sz * 0.44 * sq + sz * 0.08, sz, sz * sq);
    } else {
      var s3 = sprites.v3[seed];
      ctx.globalAlpha = a * 0.28; ctx.drawImage(s3.ink, -sz * 0.56, -sz * 0.5 * sq + sz * 0.05, sz * 1.12, sz * sq * 1.08);
      ctx.globalAlpha = a * 0.62; ctx.drawImage(s3.mid, -sz * 0.5, -sz * 0.5 * sq, sz, sz * sq);
      ctx.globalAlpha = a * 0.4; ctx.drawImage(s3.rim, -sz * 0.5, -sz * 0.5 * sq, sz, sz * sq);
    }
    ctx.restore();
  }
  // v2: brief glow pulse on the landing row
  if (flash.on && flash.ci === 1 && flash.age < 180) {
    drawn = true;
    var ga = (1 - flash.age / 180) * 0.35 * (0.4 + 0.6 * flash.str);
    var rgb = hexRgb(flash.color);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + ga + ')';
    ctx.fillRect(0, (flash.y - 2) * cell - cell * 0.12, cell * 10, cell * 0.24);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}

function drawLens() {
  if (!lctx) return;
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  if (lensDrawn) lctx.clearRect(0, 0, lens.width, lens.height);
  lensDrawn = false;
  if (!lensOn || !lensFx.on) return;
  lensDrawn = true;
  var W = lens.width, H = lens.height, t = lensFx.age / lensFx.life, k = lensFx.ci, str = lensFx.str;
  var rgb = hexRgb(lensFx.color), i;
  var LA = TUNE.LENS_ALPHA;
  if (k === 0) {
    // faint warm haze film along the bottom and lower edges
    var ha = 0.075 * str * LA * Math.sin(Math.PI * Math.min(1, t * 1.1)) ;
    var g = lctx.createLinearGradient(0, H, 0, H * 0.72);
    g.addColorStop(0, 'rgba(236,214,180,' + ha + ')'); g.addColorStop(1, 'rgba(236,214,180,0)');
    lctx.fillStyle = g; lctx.fillRect(0, H * 0.72, W, H * 0.28);
  } else if (k === 1) {
    // brief radial pressure sheen + faint edge contrast pulse
    var pa = (1 - t) * (1 - t) * str * LA;
    var cx = lensFx.cx * W, cy = lensFx.cy * H;
    var rg = lctx.createRadialGradient(cx, cy, 0, cx, cy, gradR(Math.max(W, H) * (0.25 + 0.6 * t)));
    rg.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + 0.05 * pa + ')');
    rg.addColorStop(0.7, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + 0.02 * pa + ')');
    rg.addColorStop(1, 'rgba(0,0,0,' + 0.10 * pa + ')');
    lctx.fillStyle = rg; lctx.fillRect(0, 0, W, H);
  } else {
    // condensation sheen near the lower edges
    var ca = 0.06 * str * LA * Math.sin(Math.PI * Math.min(1, t * 1.05));
    var cg = lctx.createLinearGradient(0, H, 0, H * 0.7);
    cg.addColorStop(0, 'rgba(205,222,240,' + ca + ')'); cg.addColorStop(1, 'rgba(205,222,240,0)');
    lctx.fillStyle = cg; lctx.fillRect(0, H * 0.7, W, H * 0.3);
  }
  for (i = 0; i < lensPool.n; i++) {
    if (!lensPool.on[i]) continue;
    var lt = lensPool.age[i] / lensPool.life[i]; if (lt < 0) continue;
    var x = (lensPool.x[i] + lensPool.vx[i] * lt) * W, y = (lensPool.y[i] + lensPool.vy[i] * lt) * H;
    var s = lensPool.size[i] * Math.min(W, H) * (0.5 + 1.3 * lt) * dpr;
    if (lensPool.kind[i] === 3) {
      // droplet: stays put, evaporates
      s = lensPool.size[i] * Math.min(W, H) * dpr * (1 - lt * 0.3);
      lctx.globalAlpha = 0.55 * str * LA * Math.sin(Math.PI * Math.min(1, lt * 1.05));
      lctx.drawImage(sprites.drop, lensPool.x[i] * W - s / 2, lensPool.y[i] * H - s / 2, s, s);
    } else if (k === 1) {
      lctx.globalCompositeOperation = 'lighter';
      lctx.globalAlpha = 0.28 * str * LA * (1 - lt);
      var ns = neonSprite(lensFx.color || '#9ff6ff')[lensPool.seed[i] | 0];
      lctx.drawImage(sprites.bokeh, x - s / 2, y - s / 2, s * 0.6, s * 0.6);
      lctx.globalCompositeOperation = 'source-over';
    } else if (k === 2) {
      var ms = sprites.v3[lensPool.seed[i] | 0];
      lctx.globalAlpha = 0.13 * str * LA * Math.sin(Math.PI * lt);
      lctx.drawImage(ms.mid, x - s, y - s * 0.6, s * 2, s * 1.2);
    } else {
      lctx.globalAlpha = 0.22 * str * LA * Math.sin(Math.PI * lt);
      lctx.drawImage(sprites.bokeh, x - s / 2, y - s / 2, s, s);
    }
  }
  lctx.globalAlpha = 1;
}

function spawnLens(ci, str, color, cxBoard, cyBoard) {
  if (!lensOn || str < 0.3) return;
  var life = ci === 1 ? TUNE.LENS_V2_MS : ci === 2 ? TUNE.LENS_V3_MS : TUNE.LENS_V1_MS;
  var hardish = Math.max(0, (str - 0.3) / 0.7);
  lensFx.on = 1; lensFx.age = 0; lensFx.life = ci === 1 ? life : Math.max(life, 1500) * (ci === 2 ? 1 : 1); lensFx.str = hardish; lensFx.ci = ci; lensFx.color = color;
  var b = document.getElementById('board').getBoundingClientRect();
  lensFx.cx = (b.left + (cxBoard / 10) * b.width) / window.innerWidth;
  lensFx.cy = (b.top + ((cyBoard - 2) / 20) * b.height) / window.innerHeight;
  clearPool(lensPool);
  var n = Math.round((ci === 1 ? 7 : 5) * (0.5 + 0.5 * hardish)), i, q;
  for (i = 0; i < n; i++) {
    q = alloc(lensPool); if (q < 0) break;
    lensPool.on[q] = 1; lensPool.kind[q] = k0(ci); lensPool.seed[q] = i % 4;
    lensPool.x[q] = lensFx.cx + (Math.random() - 0.5) * 0.25; lensPool.y[q] = lensFx.cy + (Math.random() - 0.5) * 0.08;
    var ang = Math.random() * 6.283;
    lensPool.vx[q] = Math.cos(ang) * (0.15 + Math.random() * 0.25); lensPool.vy[q] = Math.sin(ang) * 0.12 + 0.08;
    lensPool.size[q] = (ci === 1 ? 0.025 : 0.05) + Math.random() * 0.05;
    lensPool.age[q] = 0; lensPool.life[q] = lensFx.life * (0.7 + Math.random() * 0.3);
  }
  if (ci === 2) {
    for (i = 0; i < 14; i++) {
      q = alloc(lensPool); if (q < 0) break;
      lensPool.on[q] = 1; lensPool.kind[q] = 3; lensPool.seed[q] = i % 4;
      var side = i % 3;
      if (side === 0) { lensPool.x[q] = Math.random() * 0.25; lensPool.y[q] = 0.7 + Math.random() * 0.28; }
      else if (side === 1) { lensPool.x[q] = 0.75 + Math.random() * 0.25; lensPool.y[q] = 0.7 + Math.random() * 0.28; }
      else { lensPool.x[q] = Math.random(); lensPool.y[q] = 0.9 + Math.random() * 0.09; }
      lensPool.size[q] = 0.006 + Math.random() * 0.014;
      lensPool.age[q] = -Math.random() * 200; lensPool.life[q] = lensFx.life * (0.75 + Math.random() * 0.25);
    }
  }
}
function k0(ci) { return ci; }
function stepLens(dt) {
  if (lensFx.on) { lensFx.age += dt; if (lensFx.age >= lensFx.life) lensFx.on = 0; }
  var alive = 0;
  for (var i = 0; i < lensPool.n; i++) {
    if (!lensPool.on[i]) continue;
    lensPool.age[i] += dt;
    if (lensPool.age[i] >= lensPool.life[i]) { lensPool.on[i] = 0; continue; }
    alive++;
  }
  return alive || lensFx.on;
}

function clearAll() {
  clearPool(pool); clearPool(lensPool); flash.on = 0; lensFx.on = 0; precue.on = 0;
  if (ctx && drawn) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; }
  if (lctx && lensDrawn) { lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, lens.width, lens.height); lensDrawn = false; }
  endSettle();
}
function paused() { var g = window.game; return !!(g && g.state && g.state.paused); }

// micro board settle: 1-2 px downward spring-back (on the canvases inside .well, not .container which the hard-drop shake uses)
function settleEls() { var w = document.querySelector('.well'); return w ? w.querySelectorAll('canvas') : []; }
function endSettle() { if (settle.on) { var els = settleEls(); for (var i = 0; i < els.length; i++) els[i].style.translate = ''; settle.on = 0; } }
function stepSettle(dt) {
  if (!settle.on) return 0;
  settle.age += dt;
  var t = settle.age / TUNE.SETTLE_MS;
  if (t >= 1) { endSettle(); return 0; }
  var y = settle.amp * Math.sin(Math.PI * t) * (1 - t * 0.4);
  var els = settleEls();
  for (var i = 0; i < els.length; i++) els[i].style.translate = '0 ' + y.toFixed(2) + 'px';
  return 1;
}

// ---- audio: procedural air cushion + weighted thud, respecting SFX volume and mute ----
var actx = null, noiseBuf = null, soundLog = [];
function audioPrefs() {
  var p = { muted: false, sfx: 1 };
  try { var a = window.lotrisAudio || window.audio; if (a && a.isMuted) p.muted = !!a.isMuted(); } catch (e) {}
  try { var v = JSON.parse(localStorage.getItem('lotris.audio') || 'null'); if (v) { if (v.muted === true) p.muted = true; if (typeof v.sfx === 'number') p.sfx = Math.max(0, Math.min(1, v.sfx)); } } catch (e) {}
  return p;
}
function ensureAudio() {
  if (actx) return actx;
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  actx = new AC();
  noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
  var d = noiseBuf.getChannelData(0), s = 12345;
  for (var i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
  return actx;
}
function unlockAudio() { var c = ensureAudio(); if (c && c.state === 'suspended') c.resume(); }
['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, unlockAudio, { passive: true, capture: true }); });

// Schedule one cue at time t0 on context c, output node out. Used live and for offline rendering of the preview clips.
function scheduleCue(c, out, ci, str, width, t0) {
  var w = 0.7 + 0.3 * Math.min(width, 4) / 4 * 1.4;
  var g0 = TUNE.SOUND_GAIN * (0.25 + 0.75 * str) * w;
  var nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0), s = 777 + ci;
  for (var i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
  function noise(type, f0, f1, dur, gain, q) {
    var src = c.createBufferSource(); src.buffer = nb;
    var flt = c.createBiquadFilter(); flt.type = type; flt.Q.value = q || 0.8;
    flt.frequency.setValueAtTime(f0, t0); flt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(gain, t0 + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(gn); gn.connect(out); src.start(t0); src.stop(t0 + dur + 0.05);
  }
  function tone(type, f0, f1, dur, gain, delay) {
    var o = c.createOscillator(); o.type = type; var st = t0 + (delay || 0);
    o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f1, st + dur);
    var gn = c.createGain(); gn.gain.setValueAtTime(0.0001, st); gn.gain.exponentialRampToValueAtTime(gain, st + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, st + dur);
    o.connect(gn); gn.connect(out); o.start(st); o.stop(st + dur + 0.05);
  }
  if (ci === 0) {          // v1: tight low-end air whoosh + pneumatic thump
    noise('lowpass', 900, 180, 0.22 + 0.1 * str, 0.55 * g0, 1.2);
    tone('sine', 95 + 20 * (1 - w), 42, 0.20 + 0.08 * str, 0.9 * g0);
    tone('triangle', 160, 70, 0.06, 0.25 * g0);
  } else if (ci === 1) {  // v2: punchy sub-bass whoosh + crisp synth-air hiss
    tone('sine', 120, 38, 0.24, 1.0 * g0);
    noise('highpass', 2500, 6000, 0.12 + 0.06 * str, 0.28 * g0, 0.7);
    noise('bandpass', 600, 200, 0.16, 0.35 * g0, 1.5);
  } else {                // v3: soft resonant taiko-like thump + breathy air rush
    tone('sine', 78, 50, 0.38, 0.8 * g0);
    tone('sine', 156, 100, 0.18, 0.18 * g0);
    noise('bandpass', 1400, 500, 0.42, 0.32 * g0, 0.6);
  }
}
function playCue(ci, str, width) {
  if (!soundOn) return;
  // AUDIO_SPEC 6b: Concept 3 (v3) uses the sampled sfx_mist_puff (played by audio.js on landing) instead of the procedural ci === 2 cue
  if (ci === 2) { soundLog.push({ t: performance.now(), ci: ci, str: str, width: width, mist: true }); return; }
  soundLog.push({ t: performance.now(), ci: ci, str: str, width: width });
  var p = audioPrefs(); if (p.muted || p.sfx <= 0) return;
  var c = ensureAudio(); if (!c || c.state !== 'running') return;
  // Audio Polish v2 hook: route the air-cushion layer through the game's sfxBus (-> masterLimiter) with the shared column pan
  var L = null, col = null;
  try {
    var api = window.LotrisAudio;
    if (api && api.controller && api.controller.externalLayer) {
      if (lastLandCols) col = (lastLandCols[0] + lastLandCols[lastLandCols.length - 1]) / 2;
      L = api.controller.externalLayer(col == null ? {} : { x: col });
    }
  } catch (e) { L = null; }
  if (L && L.ctx && L.ctx.state === 'running') {
    scheduleCue(L.ctx, L.out, ci, str, width, L.ctx.currentTime + 0.005);   // sfx volume + mute are applied by the game's sfx / master gains
    sharedBusLog.push({ shared: true, x: col, pan: L.pan });
    return;
  }
  var out = c.createGain(); out.gain.value = p.sfx * 0.9; out.connect(c.destination);
  scheduleCue(c, out, ci, str, width, c.currentTime + 0.005);
  sharedBusLog.push({ shared: false });
}
var sharedBusLog = [], lastLandCols = null;

// ---- frame loop ----
function frame(now) {
  raf = 0;
  var dt = Math.min(50, now - last); last = now;
  if (concept() === 'current') { clearAll(); return; }
  if (paused()) { raf = requestAnimationFrame(frame); return; }
  var alive = stepPool(pool, dt);
  if (flash.on) { flash.age += dt; if (flash.age > Math.max(TUNE.FLASH_MS, 180)) flash.on = 0; else alive++; }
  var la = stepLens(dt); if (la) alive++;
  if (stepSettle(dt)) alive++;
  draw();
  drawLens();
  updatePrecue();
  if (precue.on) alive++;
  if (alive) raf = requestAnimationFrame(frame); else { clearAll(); watch(); }
}
function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

// pre-impact cue: while soft-dropping fast and 1..2 rows above the landing, a faint flattened haze under the piece
var softHeld = false, lastSoftAt = -1e9;
window.addEventListener('keydown', function (e) { var k = e.key.toLowerCase(); if (k === 'arrowdown' || k === 's') { softHeld = true; lastSoftAt = performance.now(); } }, true);
window.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); if (k === 'arrowdown' || k === 's') softHeld = false; }, true);
function updatePrecue() {
  precue.on = 0;
  var c = concept(); if (c === 'current' || c === 'v2') return;
  if (!(softHeld || performance.now() - lastSoftAt < 120)) return;
  var g = window.game; if (!g || !g.state || !g.state.current || paused() || g.state.gameOver) return;
  try {
    var cur = g.state.current, gy = g.ghostY(), gap = gy - cur.y;
    if (gap < 1 || gap > TUNE.PRECUE_ROWS) return;
    var fp = footprint(g.getCells({ type: cur.type, x: cur.x, y: gy, rot: cur.rot }));
    precue.on = 1; precue.x0 = fp[0].x; precue.x1 = fp[fp.length - 1].x; precue.surf = fp[fp.length - 1].y + 1; precue.a = 1 - (gap - 1) / TUNE.PRECUE_ROWS * 0.5;
  } catch (e) {}
}
var watching = 0;
function watch() {
  if (watching) return;
  watching = 1;
  var f = function () { watching = 0; if (concept() === 'current') return; updatePrecue(); if (precue.on) { draw(); kick(); } else { if (drawn && !countActive(pool)) { ctx && ctx.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } if (softHeld) { watching = 1; requestAnimationFrame(f); } } };
  requestAnimationFrame(f);
}
window.addEventListener('keydown', function () { if (!watching) watch(); }, true);

// ---- events ----
var pending = null, lastLand = null;
function onLock() {
  var g = window.game;
  if (!g || !g.state || !g.state.current) return;
  var cur = g.state.current, cells;
  try { cells = g.getCells(cur).map(function (c) { return [c[0], c[1]]; }); } catch (e) { return; }
  var board = g.state.board.map(function (r) { return r.slice(); });
  var color = '#ffffff';
  try { if (typeof colors !== 'undefined' && colors[cur.type]) color = colors[cur.type]; } catch (e) {}
  var soft = softHeld || performance.now() - lastSoftAt < 150;
  pending = { cells: cells, board: board, color: color, soft: soft, type: cur.type, top: Math.min.apply(null, cells.map(function (c) { return c[1]; })) };
  // harddrop is emitted synchronously after lock() returns; resolve on a microtask so the distance is known
  Promise.resolve().then(resolve);
}
function resolve() {
  if (!pending) return;
  var L = pending; pending = null;
  syncBaseline();
  var c = concept();
  if (c === 'current' || paused()) return;
  var ci = CONCEPTS.indexOf(c);
  land(L, c, ci);
}
function land(L, c, ci) {
  spawnLanding(pool, { cells: L.cells, board: L.board, hard: L.hard, dist: L.dist, soft: L.soft, concept: c }, Math.random);
  var fp = footprint(L.cells);
  lastLandCols = fp.map(function (f) { return f.x; });
  var str = strengthFor(L.hard, L.dist || 0, L.soft);
  flash.on = 1; flash.age = 0; flash.x0 = fp[0].x; flash.x1 = fp[fp.length - 1].x; flash.y = Math.max.apply(null, fp.map(function (f) { return f.y; })) + 1;
  flash.str = str; flash.hard = L.hard ? 1 : 0; flash.ci = ci; flash.color = L.color;
  if (L.hard && (L.dist || 0) >= 4 && motionOk()) { settle.on = 1; settle.age = 0; settle.amp = TUNE.SETTLE_PX * Math.min(1, L.dist / 15) * (ci === 1 ? 0.8 : ci === 2 ? 0.6 : 1); }
  spawnLens(ci, str, L.color, (fp[0].x + fp[fp.length - 1].x + 1) / 2, flash.y);
  playCue(ci, str, fp.length);
  lastLand = { concept: c, hard: !!L.hard, dist: L.dist || 0, width: fp.length, left: sideBlocked(L.board, L.cells, fp, -1), right: sideBlocked(L.board, L.cells, fp, 1), str: str };
  kick();
}
function hook() {
  var prev = window.onNeonEvent;
  if (prev && prev.__vdust) return;
  var wrapped = function (name, data) {
    if (prev) prev(name, data);
    if (name === 'lock') onLock();
    else if (name === 'harddrop') { if (pending) { pending.hard = true; pending.dist = data || 0; } }
    else if (name === 'gameover') { pending = null; clearAll(); }
  };
  wrapped.__vdust = true;
  window.onNeonEvent = wrapped;
}
if (mq.addEventListener) mq.addEventListener('change', function () { syncBaseline(); if (!motionOk()) clearAll(); });

function relabel() {
  var btn = document.getElementById('dev_airCushion');
  if (btn) {
    var out = btn.querySelector('.sw-v');
    var fix = function () { var l = DEV_DEF.labels[btn.dataset.value]; if (out && l && out.textContent !== l.toUpperCase()) out.textContent = l.toUpperCase(); syncBaseline(); };
    fix();
    btn.addEventListener('click', function () { setTimeout(fix, 0); });
    if (window.MutationObserver && out) new MutationObserver(fix).observe(out, { childList: true, characterData: true, subtree: true });
  }
  // the baseline Landing dust row: keep it silenced while a concept is on
  var lb = document.getElementById('dev_landingDust');
  if (lb) lb.addEventListener('click', function () { setTimeout(syncBaseline, 0); });
}
function boot() { hook(); ensureCanvas(); syncSize(); relabel(); syncBaseline(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

api.setConcept = function (v) { override = v == null ? urlC : normConcept(v); syncBaseline(); if (concept() === 'current') clearAll(); return concept(); };
api.getConcept = concept;
api.setLens = function (b) { lensOn = !!b; if (!lensOn) { lensFx.on = 0; clearPool(lensPool); drawLens(); } return lensOn; };
api.getLens = function () { return lensOn; };
api.setSound = function (b) { soundOn = !!b; return soundOn; };
api.scheduleCue = scheduleCue;
api.soundLog = soundLog;
api.lastLand = function () { return lastLand; };
api.stats = function () { return { active: countActive(pool), concept: concept(), lens: lensOn, bakeMs: api.spriteBakeMs }; };
api.audioState = function () { return actx ? actx.state : 'none'; };
api.sharedBusLog = sharedBusLog;
window.LotrisVDust = api;
})(this);
