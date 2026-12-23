/* backgrounds.js - LotrisBG: animated, low-contrast backdrops for LoTris <3 (MOCKUP, not wired into the game).
   Plain canvas 2D, no libraries. One fixed full-viewport canvas behind everything (z-index -1, pointer-events none).
   API:
     LotrisBG.list()                      -> [{id, name}]
     LotrisBG.start(id, container?, opts?) -> starts one background. container = element/selector, or omitted to create
                                            <div id="lotris-bg"> fixed behind everything. opts: {avoid: '.well', fps: 30, intensity: 0.7}
     LotrisBG.stop()                      -> stops, removes the canvas and listeners, frees layers
     LotrisBG.setIntensity(0..1)          -> motion amount / event rate (0 = almost still)
     LotrisBG.setReducedMotion(true|false|null) -> force a static frame (null = follow prefers-reduced-motion)
     LotrisBG.current(), LotrisBG.stats(), LotrisBG.resetStats(), LotrisBG.setFps(n)
     LotrisBG.setManual(bool) + LotrisBG.step(ms) -> deterministic stepping (capture/testing only)
     LotrisBG.setLight(id, 0..3), LotrisBG.light() -> per-scene light strength (glows, mist, flashes); defaults in LIGHT
     LotrisBG.ready()                     -> true once the current scene's painted layers have loaded
     LotrisBG.register(bg)                -> add a background: {id, name, stillT, init(E), resize(E), frame(E), destroy(E)}
   E (passed to every hook): {ctx, w, h, dpr, sc, t, dt, intensity, reduced, avoid:{x,y,w,h}, portrait}
*/
(function (root) {
  'use strict';
  var REG = [], BY = {};
  var JP = '"Noto Sans CJK JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Noto Serif CJK JP",sans-serif';
  var S = { bg: null, canvas: null, ctx: null, box: null, ownBox: false, raf: 0, last: 0, intensity: 0.7, fps: 30,
    reducedOverride: null, mq: null, manual: false, avoidSel: null, stats: { n: 0, sum: 0, max: 0 }, E: null, timers: [] };

  // ---------- helpers ----------
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var MEM = { n: 0, px: 0 };
  function layer(w, h, s) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s)); MEM.n++; MEM.px += c.width * c.height; var g = c.getContext('2d'); g.setTransform(s, 0, 0, s, 0, 0); return { c: c, g: g, w: w, h: h, s: s }; }
  function free(L) { if (L && L.c && L.c.width > 1) { MEM.n--; MEM.px -= L.c.width * L.c.height; L.c.width = 1; L.c.height = 1; } }
  function glow(rgb, a0, soft) { var r = 64, L = layer(r * 2, r * 2, 1), g = L.g, gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a0 + ')'); gr.addColorStop(soft || 0.22, 'rgba(' + rgb + ',' + (a0 * 0.42) + ')');
    gr.addColorStop(0.6, 'rgba(' + rgb + ',' + (a0 * 0.08) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return L.c; }
  function blob(g, x, y, r, rgba0, rgba1) { var gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba0); gr.addColorStop(1, rgba1); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  function vgrad(g, y0, y1, stops) { var gr = g.createLinearGradient(0, y0, 0, y1); for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]); return gr; }
  // 1 well away from the board, down to 0.2 over it (used to keep anything bright away from the play area)
  function dim(E, x, y, pad) { var A = E.avoid; pad = pad || 50; var dx = Math.max(A.x - x, 0, x - (A.x + A.w)), dy = Math.max(A.y - y, 0, y - (A.y + A.h)); return 0.2 + 0.8 * clamp(Math.sqrt(dx * dx + dy * dy) / pad, 0, 1); }
  function inAvoid(E, x, y, m) { var A = E.avoid; m = m || 0; return x > A.x - m && x < A.x + A.w + m && y > A.y - m && y < A.y + A.h + m; }
  // random x beside the board (desktop), or near the screen edges when the board fills the width (phone)
  function sideX(E, r, m) { var A = E.avoid; m = m || 16; var L = A.x - m, R = E.w - (A.x + A.w) - m;
    if (L < 50 && R < 50) return r() < 0.5 ? r() * E.w * 0.12 : E.w * (0.88 + r() * 0.12);
    L = Math.max(L, 0); R = Math.max(R, 0); var u = r() * (L + R); return u < L ? u : A.x + A.w + m + (u - L); }
  function pickOutside(E, r, y0, y1, m) { var x, y; for (var i = 0; i < 14; i++) { x = r() * E.w; y = lerp(y0, y1, r()); if (!inAvoid(E, x, y, m || 20)) return [x, y]; } return [sideX(E, r), y]; }
  // visible zones: top strip above the board, the side margins, the strip below the board
  /* FRAMING: where each scene's hero elements sit, per viewport class.
     Viewport classes (E.vp): 'phone' (portrait, width <= 500), 'tabletPortrait', 'tabletLandscape', 'landscape', 'desktop'.
     Each entry: { hero: '<anchor name>', scale: <multiplier>, ... } plus named anchors.
     Anchors are resolved against the live layout: the board rect (E.avoid) and the viewport, so they follow the
     top strip, side margins and bottom bar wherever the layout puts them.
       'topStrip'      centre of the strip above the board          'topLeft' / 'topRight'  its left / right part
       'sideLeft' / 'sideRight'  the margins beside the board       'bottomStrip'  below the board
       'leftMargin' / 'rightMargin'  beside the board, vertically centred (desktop / iPad landscape)
       'default'       leave the background's own placement
     x, y (0..1 fractions of the anchor's zone) and dx, dy (px) offset an anchor.
     New art plugs in by calling LotrisBG.setFraming(id, vp, {...}) and reading E.framing (or framing(E, id)) in resize(). */
  var FRAMING = {
    koi:    { phone: { ax: 0.5, ay: 0 }, tabletPortrait: { ax: 0.5, ay: 0.25 }, tabletLandscape: { ax: 0.5, ay: 0.45 }, landscape: { ax: 0.5, ay: 0.45 }, desktop: { ax: 0.5, ay: 0.45 } },
    city:   { phone: { ax: 0.5, ay: 0, storm: 'topStrip' }, tabletPortrait: { ax: 0.5, ay: 0.1, storm: 'topRight' }, tabletLandscape: { ax: 0.5, ay: 0.3, storm: 'leftMargin' }, landscape: { ax: 0.5, ay: 0.3, storm: 'leftMargin' }, desktop: { ax: 0.5, ay: 0.3, storm: 'leftMargin' } },
    bamboo: { phone: { ax: 0.55, ay: 0.2 }, tabletPortrait: { ax: 0.5, ay: 0.3 }, tabletLandscape: { ax: 0.5, ay: 0.4 }, landscape: { ax: 0.5, ay: 0.4 }, desktop: { ax: 0.5, ay: 0.4 } },
    alley:  { phone: { ax: 0.5, ay: 0.3, lanterns: 'edges' }, tabletPortrait: { ax: 0.5, ay: 0.3, lanterns: 'edges' }, tabletLandscape: { ax: 0.5, ay: 0.35, lanterns: 'margins' }, landscape: { ax: 0.5, ay: 0.35, lanterns: 'margins' }, desktop: { ax: 0.5, ay: 0.35, lanterns: 'margins' } },
    shrine: { phone: { ax: 0.5, ay: -0.08, zoom: 0.62, extend: true }, tabletPortrait: { ax: 0.5, ay: 0.15 }, tabletLandscape: { ax: 0.5, ay: 0.35 }, landscape: { ax: 0.5, ay: 0.35 }, desktop: { ax: 0.5, ay: 0.35 } },
    fuji:   { phone: { ax: 0.5, ay: 0.1 }, tabletPortrait: { ax: 0.5, ay: 0.2 }, tabletLandscape: { ax: 0.5, ay: 0.35 }, landscape: { ax: 0.5, ay: 0.35 }, desktop: { ax: 0.5, ay: 0.35 } }
  };
  /* Painted framing keys: ax, ay = where the cover-fit crop of the painted bed sits (0 keeps the left/top edge, 1 the
     right/bottom edge); zoom (default 1) enlarges the bed; city.storm = anchor for the storm flash; alley.lanterns =
     'edges' (hang over the board's top corners, visible through the 55% fill) or 'margins' (beside the board). */
  function framing(E, id) { var f = FRAMING[id] || {}, v = f[E.vp] || f.desktop || {}; E.framing = v; return v; }
  // anchor -> {x, y} in CSS px
  function anchor(E, name, o) { var A = E.avoid, w = E.w, h = E.h, p, z;
    o = o || {};
    switch (name) {
      case 'topStrip': z = [0, 0, w, Math.max(A.y, 1)]; p = [0.5, 0.5]; break;
      case 'topLeft': z = [0, 0, w, Math.max(A.y, 1)]; p = [0.2, 0.4]; break;
      case 'topRight': z = [0, 0, w, Math.max(A.y, 1)]; p = [0.84, 0.35]; break;
      case 'bottomStrip': z = [0, A.y + A.h, w, Math.max(h - A.y - A.h, 1)]; p = [0.5, 0.5]; break;
      case 'sideLeft': case 'leftMargin': z = [0, 0, Math.max(A.x, 1), h]; p = [0.45, 0.5]; break;
      case 'sideRight': case 'rightMargin': z = [A.x + A.w, 0, Math.max(w - A.x - A.w, 1), h]; p = [0.55, 0.5]; break;
      default: return { x: w / 2, y: h / 2, w: w, h: h }; }
    return { x: z[0] + z[2] * (o.x != null ? o.x : p[0]) + (o.dx || 0), y: z[1] + z[3] * (o.y != null ? o.y : p[1]) + (o.dy || 0), w: z[2], h: z[3] }; }
  function zonePoint(E, r, zone) { var A = E.avoid, w = E.w, h = E.h;
    if (zone === 'top' && A.y > 50) return [lerp(0.04, 0.96, r()) * w, lerp(0.08, 0.92, r()) * A.y];
    if (zone === 'bottom' && h - (A.y + A.h) > 40) return [lerp(0.05, 0.95, r()) * w, lerp(A.y + A.h + 6, h - 6, r())];
    var left = A.x, right = w - (A.x + A.w);
    if (zone === 'side' && Math.max(left, right) > 30) { var useL = right < 30 || (left >= 30 && r() < 0.5); return useL ? [lerp(0.1, 0.85, r()) * left, lerp(0.1, 0.9, r()) * h] : [A.x + A.w + lerp(0.15, 0.9, r()) * right, lerp(0.1, 0.9, r()) * h]; }
    return null; }
  function stars(g, r, w, h, n, y1, a) { for (var i = 0; i < n; i++) { var x = r() * w, y = Math.pow(r(), 1.4) * h * y1, s = r() < 0.08 ? 1.4 : 0.8; g.fillStyle = 'rgba(210,220,255,' + (a * (0.25 + 0.75 * r())) + ')'; g.fillRect(x, y, s, s); } }
  function twinkles(E, list) { var c = E.ctx; for (var i = 0; i < list.length; i++) { var s = list[i], a = s.a * (0.45 + 0.55 * Math.sin(E.t * s.f + s.p)) * dim(E, s.x, s.y, 40); if (a <= 0.01) continue; c.fillStyle = 'rgba(220,228,255,' + a.toFixed(3) + ')'; c.fillRect(s.x, s.y, s.s, s.s); } }
  function mkTwinkles(E, r, n, y1) { var L = []; for (var i = 0; i < n; i++) L.push({ x: r() * E.w, y: Math.pow(r(), 1.3) * E.h * y1, s: r() < 0.3 ? 1.6 : 1.1, a: 0.25 + r() * 0.35, f: 0.4 + r() * 0.9, p: r() * 6.28 }); return L; }
  // wide cloud/mist strip that wraps horizontally
  function strip(E, cw, ch, n, rad, col, seed, bands) { var L = layer(cw, ch, Math.min(E.dpr, 1.5)), g = L.g, r = rng(seed);
    for (var i = 0; i < n; i++) { var x = r() * cw, b = bands ? bands[(r() * bands.length) | 0] : r(), y = clamp(b * ch + (r() - 0.5) * ch * 0.35, 0, ch), rr = lerp(rad[0], rad[1], r()), sx = lerp(1.6, 3.2, r());
      for (var k = -1; k <= 1; k++) { var xx = x + k * cw; if (xx + rr * sx < 0 || xx - rr * sx > cw) continue; g.save(); g.translate(xx, y); g.scale(sx, 1); blob(g, 0, 0, rr, col(r), 'rgba(0,0,0,0)'); g.restore(); } }
    return L; }
  function drawStrip(c, L, off, y, a) { var x = -((off % L.w) + L.w) % L.w; c.globalAlpha = a; c.drawImage(L.c, x, y, L.w, L.h); c.drawImage(L.c, x + L.w, y, L.w, L.h); c.globalAlpha = 1; }
  function vsign(g, x, y, sw, word, rgb, a, panel) { var n = word.length, cs = sw * 0.7, sh = n * cs * 1.12 + cs * 0.55;
    g.save(); g.fillStyle = panel || 'rgba(8,4,14,0.92)'; g.fillRect(x, y, sw, sh);
    g.strokeStyle = 'rgba(' + rgb + ',' + (a * 0.7) + ')'; g.lineWidth = Math.max(1, sw * 0.05); g.strokeRect(x + 1, y + 1, sw - 2, sh - 2);
    g.font = '700 ' + cs.toFixed(1) + 'px ' + JP; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(' + rgb + ',' + a + ')'; g.shadowBlur = sw * 0.45;
    g.fillStyle = 'rgba(' + rgb + ',' + a + ')'; for (var i = 0; i < n; i++) g.fillText(word[i], x + sw / 2, y + cs * 0.85 + i * cs * 1.12); g.restore(); return sh; }

  // ---------- core ----------
  function reduced() { return S.reducedOverride != null ? !!S.reducedOverride : !!(S.mq && S.mq.matches); }
  function measureAvoid(w, h) { var el = S.avoidSel && document.querySelector(S.avoidSel);
    if (el) { var r = el.getBoundingClientRect(); if (r.width > 10 && r.height > 10) { var b = S.box.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; } }
    var aw = Math.min(w * 0.9, h * 0.42), ah = h * 0.8; return { x: (w - aw) / 2, y: (h - ah) / 2, w: aw, h: ah }; }
  function doResize(force) { if (!S.bg) return; var w = S.box.clientWidth || root.innerWidth, h = S.box.clientHeight || root.innerHeight;
    var dpr = Math.min(2, root.devicePixelRatio || 1), av = measureAvoid(w, h), E = S.E;
    if (!force && E.w === w && E.h === h && E.dpr === dpr && Math.abs(E.avoid.x - av.x) < 2 && Math.abs(E.avoid.y - av.y) < 2 && Math.abs(E.avoid.w - av.w) < 2 && Math.abs(E.avoid.h - av.h) < 2) return;
    S.canvas.width = Math.round(w * dpr); S.canvas.height = Math.round(h * dpr);
    E.w = w; E.h = h; E.dpr = dpr; E.avoid = av; E.portrait = h > w * 1.15; E.vp = (h > w * 1.15) ? (w <= 500 ? 'phone' : 'tabletPortrait') : (w <= 1400 && h <= 1000 && w < 1400 ? (w >= 1000 ? 'tabletLandscape' : 'landscape') : 'desktop'); E.phone = E.vp === 'phone'; E.sc = clamp(Math.min(w, h) / 800, 0.45, 1.5); E.vig = null;
    S.bg.resize(E); render(0); }
  function vignette(E) { var c = E.ctx, A = E.avoid;
    if (S.opts0.boardDim != null && +S.opts0.boardDim <= 0) return;
    if (!E.vig) { var rx = A.w * 0.8 + 60; var dm = S.opts0.boardDim != null ? +S.opts0.boardDim : 1; E.vig = { cx: A.x + A.w / 2, cy: A.y + A.h / 2, rx: rx, sy: (A.h * 0.62 + 60) / rx };
      var g = c.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx); g.addColorStop(0, 'rgba(2,2,8,' + (0.62 * dm).toFixed(3) + ')'); g.addColorStop(0.55, 'rgba(2,2,8,' + (0.45 * dm).toFixed(3) + ')'); g.addColorStop(1, 'rgba(2,2,8,0)'); E.vig.g = g; }
    var V = E.vig; c.save(); c.translate(V.cx, V.cy); c.scale(1, V.sy); c.fillStyle = V.g; c.fillRect(-V.rx, -V.rx, V.rx * 2, V.rx * 2); c.restore(); }
  function render(dt) { var E = S.E; E.reduced = reduced(); E.intensity = S.intensity;
    if (E.reduced) { E.t = S.bg.stillT || 10; dt = 0; } E.dt = dt; E.t += dt;
    var c = S.ctx; c.setTransform(E.dpr, 0, 0, E.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    var t0 = performance.now(); S.bg.frame(E); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; vignette(E);
    var ms = performance.now() - t0; if (dt > 0) { S.stats.n++; S.stats.sum += ms; if (ms > S.stats.max) S.stats.max = ms; } }
  function loop(now) { S.raf = 0; if (!S.bg || S.manual || document.hidden || reduced()) return; schedule();
    if (!S.last) { S.last = now; return; } var el = now - S.last; if (el < 1000 / S.fps - 3) return; S.last = now; render(Math.min(el, 100) / 1000); }
  function schedule() { if (!S.raf && !S.manual && S.bg) S.raf = root.requestAnimationFrame(loop); }
  function onVis() { if (document.hidden) { if (S.raf) root.cancelAnimationFrame(S.raf); S.raf = 0; } else { S.last = 0; schedule(); } }
  var rzT = 0; function onResize() { clearTimeout(rzT); rzT = setTimeout(function () { doResize(false); }, 120); }
  function onMq() { if (!S.bg) return; render(0); S.last = 0; schedule(); }

  function start(id, container, opts) { stop(); opts = opts || {}; var bg = BY[id] || REG[0];
    if (typeof container === 'string') container = document.querySelector(container);
    if (!container) { container = document.createElement('div'); container.id = 'lotris-bg'; container.setAttribute('aria-hidden', 'true');
      container.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;background:#05040e;';
      document.body.insertBefore(container, document.body.firstChild); S.ownBox = true; } else S.ownBox = false;
    S.box = container; S.avoidSel = opts.avoid || null; S.opts0 = opts; if (opts.fps) S.fps = opts.fps; if (opts.intensity != null) S.intensity = clamp(+opts.intensity, 0, 1);
    var cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none;';
    container.appendChild(cv); S.canvas = cv; S.ctx = cv.getContext('2d', { alpha: false }); S.bg = bg;
    S.E = { ctx: S.ctx, t: 0, dt: 0, w: 0, h: 0, dpr: 1, sc: 1, avoid: { x: 0, y: 0, w: 0, h: 0 }, intensity: S.intensity, reduced: false };
    S.mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (S.mq && S.mq.addEventListener) S.mq.addEventListener('change', onMq);
    document.addEventListener('visibilitychange', onVis); root.addEventListener('resize', onResize); root.addEventListener('orientationchange', onResize);
    S.timers.push(setInterval(function () { if (!document.hidden) doResize(false); }, 1500)); // board moved (layout settles, panels, rotation)
    bg.init(S.E); doResize(true); S.last = 0; schedule(); return bg.id; }
  function stop() { if (S.raf) root.cancelAnimationFrame(S.raf); S.raf = 0; S.timers.forEach(clearInterval); S.timers = [];
    document.removeEventListener('visibilitychange', onVis); root.removeEventListener('resize', onResize); root.removeEventListener('orientationchange', onResize);
    if (S.mq && S.mq.removeEventListener) S.mq.removeEventListener('change', onMq);
    if (S.bg && S.bg.destroy) S.bg.destroy(S.E); if (S.canvas) { S.canvas.width = 1; S.canvas.height = 1; S.canvas.remove(); }
    if (S.ownBox && S.box) S.box.remove(); S.bg = null; S.canvas = null; S.ctx = null; S.box = null; S.E = null; }
  function register(bg) { if (!BY[bg.id]) REG.push(bg); BY[bg.id] = bg; }

  root.LotrisBG = {
    list: function () { var order = ['koi', 'city', 'bamboo', 'alley', 'shrine', 'fuji']; return REG.slice().sort(function (x, y) { return order.indexOf(x.id) - order.indexOf(y.id); }).map(function (b) { return { id: b.id, name: b.name }; }); },
    start: start, stop: stop, register: register,
    current: function () { return S.bg ? S.bg.id : null; },
    setIntensity: function (v) { S.intensity = clamp(+v || 0, 0, 1); if (S.bg && reduced()) render(0); },
    setReducedMotion: function (v) { S.reducedOverride = v == null ? null : !!v; if (S.bg) { render(0); S.last = 0; schedule(); } },
    setFps: function (n) { S.fps = clamp(n | 0, 10, 60); },
    framing: function () { return JSON.parse(JSON.stringify(FRAMING)); },
    setFraming: function (id, vp, spec) { FRAMING[id] = FRAMING[id] || {}; FRAMING[id][vp] = Object.assign({}, FRAMING[id][vp] || {}, spec); if (S.bg && S.bg.id === id) { S.bg.resize(S.E); render(0); } },
    viewport: function () { return S.E ? S.E.vp : null; },
    anchor: function (name, o) { return S.E ? anchor(S.E, name, o) : null; },
    light: function () { return Object.assign({}, LIGHT); },
    setLight: function (id, v) { if (LIGHT[id] == null) return; LIGHT[id] = clamp(+v || 0, 0, 3); if (S.bg && S.bg.id === id) render(0); },
    ready: function () { var ks = Object.keys(IMG); return ks.length > 0 && ks.every(function (k) { return IMG[k]._ok || IMG[k]._err; }); },
    stats: function () { return { frames: S.stats.n, avgMs: S.stats.n ? S.stats.sum / S.stats.n : 0, maxMs: S.stats.max, layersCreated: MEM.n, layerMB: +(MEM.px * 4 / 1048576).toFixed(1), mainMB: S.canvas ? +(S.canvas.width * S.canvas.height * 4 / 1048576).toFixed(1) : 0 }; },
    resetStats: function () { S.stats = { n: 0, sum: 0, max: 0 }; },
    setManual: function (m) { S.manual = !!m; if (!m) { S.last = 0; schedule(); } else if (S.raf) { root.cancelAnimationFrame(S.raf); S.raf = 0; } },
    step: function (ms) { if (S.bg) render((ms || 33.3) / 1000); },
    _util: { rng: rng, layer: layer, glow: glow, dim: dim }
  };


  // =============== PAINTED SCENES (art: AI-generated paintings made for LoTris; code only layers + animates) ===============
  /* LIGHT: one number per scene that scales every added light (window/neon/lantern glows, mist, clouds, storm flash,
     caustics). 1 = as tuned for the 55% board. Lower = calmer behind the pieces. Change here or LotrisBG.setLight(id, v). */
  var LIGHT = { koi: 1, city: 1, bamboo: 1, alley: 0.8, shrine: 1, fuji: 1 };
  var LIGHTS = {"city":{"portrait":[[0.9771,0.4695,0.0044,"w","255,152,155"],[0.978,0.4769,0.0059,"w","255,148,137"],[0.9704,0.4818,0.0038,"w","255,132,122"],[0.9781,0.4792,0.005,"w","255,142,133"],[0.9889,0.4801,0.0054,"w","255,149,142"],[0.9701,0.4848,0.0067,"w","255,151,137"],[0.9784,0.485,0.0089,"w","255,153,137"],[0.9889,0.4848,0.0054,"w","255,144,135"],[0.972,0.4892,0.0054,"w","255,145,133"],[0.9771,0.4895,0.0083,"w","255,145,130"],[0.9864,0.4893,0.0074,"w","255,143,131"],[0.9642,0.4955,0.0044,"w","255,145,143"],[0.9701,0.4944,0.0067,"w","255,148,135"],[0.9781,0.4947,0.0044,"w","255,155,137"],[0.9875,0.4945,0.005,"w","255,143,133"],[0.9625,0.4987,0.0067,"w","255,142,137"],[0.9699,0.4984,0.0054,"w","255,150,139"],[0.9773,0.4993,0.0104,"w","255,155,136"],[0.9875,0.4989,0.005,"w","255,145,134"],[0.9601,0.5039,0.0044,"w","255,139,134"],[0.9698,0.5037,0.0044,"w","255,153,138"],[0.9778,0.5026,0.0059,"w","255,148,132"],[0.9875,0.5027,0.0044,"w","255,144,128"],[0.9597,0.5082,0.0054,"w","255,150,144"],[0.9703,0.5076,0.0077,"w","255,155,138"],[0.9771,0.5081,0.0077,"w","255,151,136"],[0.9861,0.5082,0.0054,"w","255,140,125"],[0.9611,0.5129,0.0063,"w","255,153,142"],[0.9712,0.5136,0.0059,"w","255,155,136"],[0.9799,0.5145,0.0031,"w","255,147,128"],[0.9861,0.5129,0.0054,"w","255,148,134"],[0.9608,0.5174,0.0067,"w","255,147,136"],[0.9712,0.5175,0.008,"w","255,152,135"],[0.9773,0.5178,0.0077,"w","255,152,132"],[0.9861,0.5164,0.0038,"w","255,132,122"],[0.9599,0.5226,0.0063,"w","255,147,136"],[0.9712,0.5224,0.008,"w","255,149,131"],[0.9607,0.5268,0.0074,"w","255,139,131"],[0.9674,0.5273,0.0031,"w","255,137,119"],[0.9778,0.5273,0.0031,"w","255,143,125"],[0.9847,0.527,0.0054,"w","255,148,135"],[0.9583,0.5309,0.0044,"w","255,133,130"],[0.9695,0.5321,0.0083,"w","255,153,136"],[0.9762,0.5319,0.0059,"w","255,144,129"],[0.9847,0.5319,0.005,"w","255,134,123"],[0.4049,0.5383,0.0031,"w","255,205,154"],[0.9648,0.5365,0.0038,"w","255,147,129"],[0.971,0.5356,0.0059,"w","255,152,134"],[0.9759,0.5354,0.0038,"w","255,145,127"],[0.9841,0.5364,0.0059,"w","255,136,123"],[0.4042,0.5395,0.0054,"w","255,215,160"],[0.5007,0.5412,0.0044,"w","255,196,144"],[0.9569,0.5414,0.005,"w","255,141,133"],[0.9642,0.5409,0.005,"w","255,150,132"],[0.9696,0.5414,0.0092,"w","255,147,128"],[0.9767,0.5414,0.005,"w","255,148,128"],[0.9833,0.541,0.0054,"w","255,144,133"],[0.9569,0.5457,0.0054,"w","255,144,134"],[0.9698,0.546,0.0074,"w","255,155,134"],[0.9833,0.5457,0.0054,"w","255,138,133"],[0.5,0.5512,0.0031,"w","255,189,155"],[0.9569,0.5492,0.0038,"w","255,137,131"],[0.9653,0.55,0.0031,"w","255,150,136"],[0.9691,0.5496,0.0063,"w","255,151,133"],[0.9556,0.5551,0.0031,"w","255,152,146"],[0.9696,0.5536,0.0059,"w","255,156,145"],[0.4898,0.5607,0.0038,"w","255,202,158"],[0.5014,0.5594,0.0038,"w","255,203,152"],[0.9625,0.5586,0.005,"w","255,149,138"],[0.3688,0.5707,0.0031,"w","255,211,173"],[0.4764,0.5824,0.0031,"w","255,201,165"],[0.251,0.5893,0.0044,"w","255,211,163"],[0.3514,0.5882,0.0074,"w","255,191,142"],[0.4465,0.5871,0.0031,"w","255,196,157"],[0.7861,0.5887,0.0059,"w","255,202,152"],[0.25,0.591,0.0031,"w","255,200,153"],[0.6785,0.593,0.0031,"w","255,203,164"],[0.4465,0.5969,0.0031,"w","255,178,139"],[0.6531,0.5983,0.005,"w","255,193,139"],[0.4472,0.6086,0.0038,"w","255,209,163"],[0.4972,0.6078,0.0067,"w","255,181,118"],[0.4471,0.6103,0.0074,"w","255,202,143"],[0.45,0.6107,0.0038,"w","255,197,146"],[0.4972,0.6094,0.0038,"w","255,192,146"],[0.2189,0.6161,0.005,"w","255,173,123"],[0.2285,0.6168,0.0031,"w","255,188,150"],[0.9838,0.6161,0.0038,"w","255,195,143"],[0.4458,0.6188,0.0038,"w","255,175,152"],[0.4507,0.6188,0.0031,"w","255,188,156"],[0.5972,0.6195,0.0031,"w","255,197,161"],[0.6114,0.62,0.005,"w","255,195,159"],[0.5229,0.6254,0.0031,"w","255,209,178"],[0.6278,0.6271,0.0044,"w","255,183,128"],[0.7197,0.6266,0.005,"w","255,193,151"],[0.6201,0.6281,0.0031,"w","255,191,158"],[0.6285,0.6291,0.0044,"w","255,194,155"],[0.2069,0.6355,0.0031,"w","255,171,158"],[0.3644,0.634,0.0054,"w","255,204,151"],[0.531,0.649,0.0038,"w","255,194,141"],[0.8611,0.6488,0.0031,"w","255,196,162"],[0.7132,0.6516,0.0031,"w","255,191,161"],[0.8903,0.6539,0.0031,"w","255,183,132"],[0.6676,0.6578,0.0038,"w","255,194,150"],[0.9767,0.6647,0.005,"w","255,186,149"],[0.2949,0.6677,0.0038,"w","255,191,143"],[0.3431,0.6789,0.0031,"w","255,202,168"],[0.4456,0.6767,0.005,"w","255,196,160"],[0.3231,0.687,0.0038,"w","255,198,148"],[0.3258,0.6877,0.005,"w","255,176,129"],[0.334,0.6859,0.0044,"w","255,197,164"],[0.5951,0.6871,0.0031,"w","255,204,173"],[0.6301,0.6901,0.0038,"w","255,203,161"],[0.2042,0.6995,0.0054,"w","255,204,153"],[0.3458,0.7055,0.0031,"w","255,188,151"],[0.3319,0.7098,0.0031,"w","255,174,140"],[0.3338,0.7099,0.0038,"w","255,176,147"],[0.3477,0.7086,0.0038,"w","255,186,164"],[0.5465,0.7092,0.0044,"w","255,196,153"],[0.5514,0.7113,0.0031,"w","255,198,150"],[0.0627,0.7153,0.0067,"w","255,203,153"],[0.2631,0.7156,0.0067,"w","255,185,140"],[0.5477,0.7128,0.0038,"w","255,186,137"],[0.5521,0.7145,0.0054,"w","255,197,156"],[0.0338,0.7206,0.0038,"w","255,192,137"],[0.0562,0.7197,0.0044,"w","255,207,151"],[0.2569,0.718,0.0038,"w","255,185,125"],[0.2639,0.7176,0.0031,"w","255,181,147"],[0.6306,0.7211,0.0038,"w","255,214,158"],[0.0333,0.7227,0.0038,"w","255,175,122"],[0.6296,0.7222,0.0059,"w","255,205,148"],[0.2,0.7285,0.0031,"w","255,188,157"],[0.7837,0.7379,0.0044,"w","255,190,141"],[0.7799,0.7414,0.0031,"w","255,195,157"],[0.9653,0.7531,0.0038,"w","255,181,129"],[0.7219,0.7768,0.0044,"w","255,175,129"],[0.7255,0.7758,0.0038,"w","255,187,141"],[0.9174,0.7738,0.0031,"w","255,198,173"],[0.7257,0.7785,0.0044,"w","255,180,130"],[0.7771,0.7793,0.0031,"w","255,193,178"],[0.8479,0.7902,0.0031,"w","255,199,156"],[0.9569,0.791,0.0031,"w","255,197,149"],[0.959,0.7914,0.0031,"w","255,181,138"],[0.9606,0.7924,0.0038,"w","255,186,145"],[0.963,0.8001,0.0077,"w","255,184,124"],[0.981,0.7983,0.0054,"w","255,187,130"],[0.987,0.8005,0.0038,"w","255,179,117"],[0.9611,0.8016,0.005,"w","255,175,115"],[0.9808,0.8037,0.007,"w","255,172,115"],[0.9863,0.8023,0.0054,"w","255,172,114"],[0.9812,0.8062,0.0031,"w","255,185,134"],[0.9556,0.8238,0.005,"w","255,193,141"],[0.9558,0.8265,0.0077,"w","255,195,137"],[0.9585,0.8267,0.0059,"w","255,196,140"],[0.9854,0.8336,0.0044,"w","255,202,148"],[0.9521,0.8367,0.0044,"w","255,200,158"],[0.9799,0.8374,0.0054,"w","255,202,155"],[0.9861,0.8375,0.0086,"w","255,197,147"],[0.9789,0.8409,0.0109,"w","255,184,128"],[0.9864,0.8414,0.005,"w","255,180,128"],[0.8986,0.8973,0.0031,"w","255,190,151"],[0.4064,0.457,0.005,"n","146,211,255"],[0.3122,0.4625,0.0044,"n","234,181,255"],[0.0355,0.5201,0.0102,"n","255,146,244"],[0.0497,0.5196,0.0147,"n","255,143,242"],[0.0333,0.5277,0.007,"n","255,151,253"],[0.0337,0.6122,0.0077,"n","126,203,255"],[0.0491,0.6132,0.008,"n","129,202,255"],[0.0638,0.6126,0.0111,"n","108,205,255"],[0.0638,0.6199,0.0099,"n","118,206,255"],[0.0646,0.6288,0.0113,"n","112,200,255"],[0.9388,0.6763,0.0074,"n","248,167,255"],[0.9231,0.7086,0.005,"n","249,159,255"],[0.9375,0.7045,0.005,"n","247,166,255"],[0.934,0.7148,0.0044,"n","245,163,255"]],"landscape":[[0.0208,0.2219,0.0028,"w","255,180,137"],[0.0234,0.2205,0.0025,"w","255,187,149"],[0.0076,0.2301,0.0022,"w","255,183,159"],[0.0109,0.2287,0.0022,"w","255,205,169"],[0.0164,0.2271,0.0025,"w","255,188,167"],[0.0212,0.2253,0.0028,"w","255,180,135"],[0.0238,0.2257,0.0018,"w","255,194,159"],[0.0577,0.2358,0.0028,"w","255,209,172"],[0.027,0.2903,0.0018,"w","255,201,167"],[0.0285,0.3083,0.0018,"w","255,194,137"],[0.0714,0.3352,0.0022,"w","255,208,173"],[0.0238,0.3611,0.0018,"w","255,210,159"],[0.9207,0.3882,0.0018,"w","255,214,178"],[0.957,0.4174,0.0018,"w","255,200,152"],[0.1324,0.4306,0.0025,"w","255,194,142"],[0.0217,0.4481,0.0028,"w","255,185,147"],[0.1159,0.4551,0.0022,"w","255,202,162"],[0.1184,0.4542,0.0018,"w","255,209,169"],[0.123,0.4542,0.0018,"w","255,200,161"],[0.1326,0.4546,0.0022,"w","255,203,151"],[0.1371,0.4545,0.0025,"w","255,208,174"],[0.0763,0.4653,0.0022,"w","255,195,138"],[0.925,0.4616,0.0022,"w","255,199,150"],[0.9633,0.4604,0.0018,"w","255,198,149"],[0.0173,0.4716,0.0038,"w","255,217,158"],[0.0195,0.4718,0.0022,"w","255,220,171"],[0.0738,0.4667,0.0018,"w","255,182,125"],[0.0859,0.4667,0.0018,"w","255,192,140"],[0.1229,0.4713,0.0022,"w","255,202,162"],[0.1289,0.4713,0.0022,"w","255,208,160"],[0.1058,0.4856,0.0028,"w","255,193,155"],[0.1146,0.4847,0.0022,"w","255,208,162"],[0.118,0.4854,0.0018,"w","255,207,157"],[0.1254,0.4854,0.0025,"w","255,200,156"],[0.0191,0.4944,0.0018,"w","255,199,160"],[0.0309,0.4931,0.0018,"w","255,198,158"],[0.0724,0.494,0.0022,"w","255,204,160"],[0.0781,0.4924,0.0018,"w","255,200,156"],[0.0859,0.4936,0.0035,"w","255,195,146"],[0.9281,0.4938,0.0018,"w","255,195,172"],[0.9082,0.5049,0.0018,"w","255,200,169"],[0.9099,0.5037,0.0022,"w","255,197,158"],[0.0315,0.5134,0.0031,"w","255,215,166"],[0.0664,0.5097,0.0022,"w","255,205,176"],[0.0305,0.519,0.0022,"w","255,215,166"],[0.9771,0.5233,0.0025,"w","255,197,168"],[0.0304,0.5298,0.0041,"w","255,206,153"],[0.0359,0.5312,0.0018,"w","255,206,170"],[0.1895,0.5278,0.0018,"w","255,192,150"],[0.9776,0.5255,0.0022,"w","255,188,161"],[0.0297,0.5562,0.0018,"w","255,199,144"],[0.0305,0.559,0.0018,"w","255,208,163"],[0.8605,0.584,0.0018,"w","255,168,167"],[0.8188,0.6146,0.0018,"w","255,208,165"],[0.2684,0.6188,0.0018,"w","255,197,159"],[0.3857,0.619,0.0022,"w","255,216,168"],[0.6977,0.6188,0.0018,"w","255,208,175"],[0.819,0.6231,0.0022,"w","255,203,165"],[0.9195,0.6382,0.0018,"w","255,209,163"],[0.9168,0.6431,0.0018,"w","255,203,161"],[0.8867,0.6507,0.0018,"w","255,210,172"],[0.4352,0.6688,0.0018,"w","255,200,165"],[0.8836,0.6722,0.0018,"w","255,197,159"],[0.9061,0.6696,0.0038,"w","255,195,151"],[0.9125,0.6708,0.0018,"w","255,219,180"],[0.9169,0.6717,0.0028,"w","255,191,147"],[0.919,0.6704,0.0022,"w","255,205,155"],[0.4502,0.6764,0.0025,"w","255,184,139"],[0.9168,0.6778,0.0018,"w","255,196,171"],[0.9191,0.6764,0.0018,"w","255,199,162"],[0.4812,0.6894,0.0022,"w","255,181,149"],[0.4978,0.6882,0.0035,"w","255,204,167"],[0.6719,0.6868,0.0018,"w","255,206,137"],[0.8661,0.6977,0.0022,"w","255,207,178"],[0.9121,0.7049,0.004,"w","255,198,153"],[0.9161,0.7046,0.0022,"w","255,196,156"],[0.381,0.7208,0.0033,"w","255,205,172"],[0.9242,0.7454,0.0033,"w","255,201,145"],[0.9238,0.7518,0.0033,"w","255,199,147"],[0.925,0.7632,0.0025,"w","255,190,133"],[0.4323,0.7778,0.0028,"w","255,203,151"],[0.9191,0.7847,0.0018,"w","255,206,176"],[0.3299,0.8102,0.0022,"w","255,175,109"],[0.275,0.8236,0.0022,"w","255,180,118"],[0.2773,0.8229,0.0025,"w","255,167,96"],[0.266,0.8292,0.0018,"w","255,178,107"],[0.275,0.8267,0.0035,"w","255,177,99"],[0.3172,0.8296,0.0045,"w","255,191,118"],[0.3211,0.8312,0.0018,"w","255,194,129"],[0.3172,0.8366,0.0022,"w","255,193,121"],[0.3211,0.834,0.0018,"w","255,205,143"],[0.3008,0.8458,0.0018,"w","255,187,126"],[0.8676,0.8465,0.0025,"w","255,154,151"],[0.4278,0.8517,0.0028,"w","255,207,164"],[0.8535,0.85,0.0018,"w","255,164,161"],[0.8654,0.8565,0.0022,"w","255,153,177"],[0.1887,0.8639,0.0018,"w","255,181,114"],[0.5695,0.8632,0.0018,"w","255,189,170"],[0.8641,0.8622,0.0025,"w","255,155,172"],[0.1883,0.8715,0.0025,"w","255,177,109"],[0.8633,0.8681,0.0018,"w","255,166,185"],[0.025,0.8812,0.0018,"w","255,195,144"],[0.1671,0.8782,0.0041,"w","255,187,119"],[0.1705,0.8788,0.0056,"w","255,184,111"],[0.1746,0.8786,0.0048,"w","255,181,110"],[0.1896,0.8799,0.0043,"w","255,180,107"],[0.1936,0.8799,0.0052,"w","255,183,101"],[0.1991,0.8803,0.0028,"w","255,192,125"],[0.8605,0.8781,0.0028,"w","255,177,168"],[0.8648,0.8814,0.0028,"w","255,164,170"],[0.1676,0.8847,0.0031,"w","255,171,98"],[0.1704,0.8853,0.004,"w","255,192,124"],[0.1746,0.8865,0.0041,"w","255,198,139"],[0.1798,0.8864,0.0028,"w","255,193,126"],[0.1898,0.8868,0.004,"w","255,176,103"],[0.1944,0.8839,0.0033,"w","255,195,127"],[0.1998,0.8853,0.0038,"w","255,177,103"],[0.1508,0.8924,0.0018,"w","255,192,134"],[0.1667,0.8961,0.0038,"w","255,194,141"],[0.1722,0.8943,0.0038,"w","255,197,136"],[0.1746,0.8953,0.006,"w","255,197,135"],[0.1802,0.8964,0.0052,"w","255,190,116"],[0.1894,0.8957,0.0035,"w","255,176,105"],[0.1992,0.8958,0.0022,"w","255,163,82"],[0.0596,0.9049,0.0035,"w","255,186,122"],[0.0611,0.9056,0.0025,"w","255,181,115"],[0.1723,0.9007,0.0018,"w","255,201,147"],[0.1745,0.9019,0.0043,"w","255,187,111"],[0.18,0.9033,0.006,"w","255,187,111"],[0.1906,0.9016,0.0033,"w","255,176,96"],[0.1723,0.9083,0.0018,"w","255,201,150"],[0.1746,0.9083,0.0025,"w","255,176,101"],[0.1895,0.9094,0.0028,"w","255,206,142"],[0.0619,0.9299,0.004,"w","255,192,129"],[0.4859,0.944,0.0022,"w","255,200,162"],[0.3059,0.9569,0.0018,"w","255,200,152"],[0.6719,0.9619,0.0028,"w","255,194,142"],[0.499,0.9704,0.0022,"w","255,211,141"],[0.832,0.3687,0.0033,"n","242,173,255"],[0.8402,0.3668,0.0038,"n","255,164,221"],[0.8373,0.3825,0.0033,"n","252,171,255"],[0.8307,0.3972,0.0025,"n","255,175,251"],[0.8387,0.4516,0.0033,"n","241,156,255"],[0.857,0.5222,0.0025,"n","255,154,204"],[0.8633,0.5221,0.0052,"n","255,145,212"],[0.8614,0.5282,0.0038,"n","255,151,225"],[0.783,0.5519,0.0028,"n","255,182,247"],[0.8635,0.5503,0.005,"n","238,143,255"],[0.8058,0.565,0.0028,"n","131,190,255"],[0.8624,0.5626,0.0072,"n","255,146,239"],[0.8581,0.572,0.0031,"n","255,151,238"],[0.8628,0.5723,0.0048,"n","255,154,216"]]},"bamboo":{"portrait":[[0.831,0.7059,0.0054,"l","255,247,149"],[0.835,0.7046,0.008,"l","255,243,146"],[0.2142,0.7451,0.0141,"l","255,186,100"],[0.174,0.7537,0.0162,"l","255,197,107"],[0.1813,0.7537,0.0086,"l","255,206,121"],[0.2153,0.7536,0.0205,"l","255,194,105"],[0.227,0.7533,0.0128,"l","255,191,104"],[0.2535,0.769,0.0054,"l","255,211,150"],[0.8536,0.7789,0.005,"l","255,244,167"],[0.1285,0.9055,0.0054,"l","255,247,121"],[0.123,0.9073,0.0059,"l","255,245,110"],[0.1296,0.9074,0.0097,"l","255,244,140"],[0.8218,0.9312,0.0059,"l","255,251,143"]],"landscape":[[0.9342,0.4458,0.0025,"l","255,235,130"],[0.7598,0.6924,0.0025,"l","255,181,94"],[0.7805,0.6878,0.0028,"l","255,184,106"],[0.7833,0.6906,0.005,"l","255,202,113"],[0.8002,0.6913,0.0033,"l","255,181,95"],[0.7615,0.7014,0.0087,"l","255,183,91"],[0.7805,0.6993,0.0035,"l","255,191,107"],[0.7836,0.6987,0.0075,"l","255,207,112"],[0.7927,0.7027,0.0089,"l","255,197,105"],[0.7987,0.7007,0.0052,"l","255,188,98"],[0.849,0.6972,0.0043,"l","255,233,135"],[0.7866,0.7109,0.0047,"l","255,200,116"],[0.7922,0.7106,0.006,"l","255,195,106"],[0.8616,0.7428,0.0028,"l","255,231,112"],[0.8527,0.758,0.0025,"l","255,231,114"],[0.7154,0.7697,0.0043,"l","255,239,131"],[0.8555,0.7885,0.0056,"l","255,230,130"],[0.7236,0.7921,0.0031,"l","255,247,132"],[0.7116,0.8373,0.0031,"l","255,240,136"],[0.6785,0.8486,0.0025,"l","255,246,152"],[0.8027,0.8704,0.0031,"l","255,238,140"]]},"alley":{"portrait":[[0.0665,0.3134,0.0189,"l","255,94,66"],[0.6674,0.3137,0.0109,"l","255,145,109"],[0.0994,0.3251,0.0074,"l","255,98,78"],[0.6554,0.3262,0.0074,"l","255,117,95"],[0.0686,0.3333,0.0283,"l","255,134,90"],[0.0868,0.3335,0.0291,"l","255,95,59"],[0.1447,0.3552,0.0296,"l","255,96,63"],[0.1956,0.3559,0.0118,"l","255,87,64"],[0.1957,0.3765,0.0133,"l","255,102,72"],[0.2595,0.3783,0.0226,"l","255,82,56"],[0.9229,0.3772,0.0302,"l","255,137,90"],[0.1645,0.3875,0.0294,"l","255,96,63"],[0.2418,0.3878,0.0296,"l","255,143,99"],[0.8451,0.3879,0.0311,"l","255,135,88"],[0.2425,0.3987,0.0306,"l","255,117,79"],[0.4452,0.3988,0.0111,"l","255,89,105"],[0.7857,0.4002,0.0256,"l","255,85,56"],[0.9101,0.3963,0.0133,"l","255,88,59"],[0.3371,0.4106,0.0242,"l","255,96,70"],[0.7231,0.412,0.0162,"l","255,96,66"],[0.8635,0.4091,0.0247,"l","255,90,62"],[0.6839,0.4249,0.0092,"l","255,95,71"],[0.3227,0.4286,0.0174,"l","255,91,64"],[0.7708,0.4268,0.0083,"l","255,85,56"],[0.4355,0.4514,0.0186,"l","255,122,108"],[0.5594,0.4565,0.0124,"l","255,137,123"],[0.5803,0.5598,0.0089,"l","255,166,139"],[0.6719,0.5756,0.0124,"l","255,151,122"],[0.6713,0.5952,0.0247,"l","255,160,119"],[0.6832,0.5977,0.0124,"l","255,150,112"],[0.6731,0.6504,0.0131,"l","255,128,104"],[0.7113,0.6505,0.0231,"l","255,155,118"],[0.3255,0.6631,0.0099,"l","255,122,103"],[0.7727,0.6719,0.0122,"l","255,134,100"],[0.7147,0.6837,0.0086,"l","255,150,142"],[0.7839,0.7032,0.0181,"l","255,132,102"],[0.9393,0.814,0.0221,"l","255,132,98"],[0.9417,0.8232,0.0179,"l","255,118,92"],[0.9262,0.8389,0.0097,"l","255,123,98"],[0.1471,0.8588,0.0215,"l","255,128,99"],[0.3251,0.2209,0.0097,"n","255,154,246"],[0.3076,0.2298,0.0097,"n","255,154,245"],[0.3243,0.2281,0.008,"n","255,159,240"],[0.3449,0.2473,0.007,"n","251,171,255"],[0.7614,0.247,0.0074,"n","197,125,255"],[0.7881,0.2463,0.0089,"n","207,128,255"],[0.7599,0.2607,0.008,"n","206,131,255"],[0.3126,0.2678,0.0077,"n","255,154,237"],[0.3442,0.2668,0.0094,"n","244,167,255"],[0.7748,0.2663,0.0186,"n","213,119,255"],[0.7847,0.2665,0.0111,"n","223,136,255"],[0.3398,0.2845,0.0063,"n","255,164,244"],[0.6064,0.369,0.0115,"n","255,153,251"],[0.4833,0.409,0.0054,"n","255,142,251"],[0.457,0.6202,0.0111,"n","255,162,238"],[0.4079,0.6806,0.0094,"n","134,209,255"],[0.4073,0.698,0.0133,"n","131,210,255"],[0.3403,0.7864,0.0074,"n","255,144,249"],[0.3403,0.7927,0.0126,"n","255,146,255"],[0.354,0.7979,0.0063,"n","255,149,255"]],"landscape":[[0.8161,0.1104,0.009,"l","255,62,47"],[0.8241,0.1275,0.0124,"l","255,65,48"],[0.0832,0.188,0.0083,"l","255,92,68"],[0.0923,0.2048,0.0151,"l","255,57,37"],[0.103,0.2051,0.0084,"l","255,54,40"],[0.7628,0.2162,0.0052,"l","255,91,86"],[0.0605,0.2428,0.0145,"l","255,70,42"],[0.0815,0.242,0.0169,"l","255,135,80"],[0.0925,0.2421,0.0165,"l","255,113,67"],[0.1041,0.2426,0.0147,"l","255,69,43"],[0.0606,0.2617,0.0153,"l","255,81,45"],[0.071,0.2617,0.0159,"l","255,79,46"],[0.1502,0.2653,0.0082,"l","255,52,35"],[0.169,0.2814,0.0171,"l","255,75,45"],[0.7254,0.2802,0.0135,"l","255,96,77"],[0.1046,0.3003,0.0124,"l","255,56,38"],[0.7235,0.2946,0.0056,"l","255,71,64"],[0.1806,0.3201,0.0161,"l","255,77,45"],[0.2129,0.3202,0.0175,"l","255,77,45"],[0.2233,0.3207,0.0155,"l","255,64,40"],[0.1486,0.3381,0.0127,"l","255,62,38"],[0.2236,0.3398,0.0164,"l","255,95,54"],[0.2665,0.3452,0.0061,"l","255,58,47"],[0.1801,0.3529,0.0072,"l","255,66,47"],[0.2236,0.3586,0.0158,"l","255,89,52"],[0.2238,0.375,0.0122,"l","255,59,37"],[0.9554,0.399,0.0144,"l","255,56,38"],[0.8376,0.4399,0.0119,"l","255,65,50"],[0.9356,0.4525,0.0084,"l","255,61,53"],[0.946,0.4537,0.0146,"l","255,58,41"],[0.9645,0.4521,0.0076,"l","255,47,35"],[0.8143,0.4944,0.0166,"l","255,67,50"],[0.8237,0.4909,0.0064,"l","255,50,43"],[0.6767,0.5195,0.0053,"l","255,75,58"],[0.705,0.5147,0.0172,"l","255,118,78"],[0.1033,0.5344,0.0048,"l","255,172,120"],[0.7122,0.5282,0.004,"l","255,68,53"],[0.4955,0.5498,0.0056,"l","255,129,116"],[0.6917,0.866,0.0048,"l","255,143,140"],[0.1602,0.9788,0.0041,"l","255,168,116"],[0.3425,0.245,0.0035,"n","227,132,255"],[0.3395,0.2578,0.0035,"n","233,151,255"],[0.7731,0.2641,0.0068,"n","105,229,255"],[0.757,0.2913,0.0078,"n","112,237,255"],[0.7656,0.2922,0.0083,"n","102,229,255"],[0.78,0.2934,0.0067,"n","108,230,255"],[0.7642,0.3076,0.0089,"n","104,237,255"],[0.781,0.3071,0.0066,"n","114,232,255"],[0.7906,0.3053,0.0061,"n","118,243,255"],[0.3602,0.3258,0.0038,"n","237,155,255"],[0.7556,0.3258,0.0065,"n","111,232,255"],[0.7658,0.3225,0.0057,"n","102,233,255"],[0.7727,0.3206,0.007,"n","112,234,255"],[0.5951,0.5371,0.004,"n","247,150,255"],[0.8931,0.5558,0.004,"n","255,121,219"],[0.8938,0.5918,0.0038,"n","255,143,228"],[0.3785,0.8919,0.0068,"n","232,143,255"],[0.3703,0.9058,0.0064,"n","231,138,255"],[0.7792,0.9408,0.0035,"n","54,201,255"],[0.7718,0.9914,0.0059,"n","64,214,255"]]},"shrine":{"portrait":[[0.7844,0.2994,0.0044,"l","255,188,155"],[0.7397,0.309,0.007,"l","255,190,149"],[0.7562,0.3132,0.0054,"l","255,181,166"],[0.8122,0.6297,0.0128,"l","255,183,125"],[0.8252,0.6297,0.0054,"l","255,180,122"],[0.8124,0.6336,0.0086,"l","255,191,135"],[0.8257,0.6336,0.0054,"l","255,180,119"],[0.5942,0.6853,0.005,"l","255,186,133"],[0.601,0.683,0.0089,"l","255,202,146"],[0.6131,0.6842,0.0074,"l","255,188,135"],[0.6008,0.6881,0.005,"l","255,205,146"],[0.4825,0.7375,0.0089,"l","255,192,135"],[0.4927,0.7381,0.0102,"l","255,191,138"],[0.5008,0.7382,0.0086,"l","255,189,132"],[0.4826,0.7422,0.0044,"l","255,174,121"],[0.5206,0.7613,0.0059,"l","255,193,157"],[0.2141,0.7934,0.0141,"l","255,178,112"],[0.2229,0.7931,0.007,"l","255,185,121"],[0.2467,0.7927,0.0092,"l","255,183,120"],[0.2521,0.7936,0.0102,"l","255,168,104"],[0.2125,0.8004,0.013,"l","255,195,131"],[0.2238,0.8015,0.0097,"l","255,195,128"],[0.2463,0.8015,0.0074,"l","255,201,147"],[0.2528,0.801,0.0139,"l","255,189,119"],[0.2166,0.8052,0.0077,"l","255,186,122"],[0.2229,0.8055,0.0054,"l","255,179,114"],[0.2465,0.8051,0.0063,"l","255,190,124"],[0.2517,0.8048,0.005,"l","255,183,115"],[0.2144,0.8145,0.005,"l","255,194,151"],[0.2719,0.8125,0.005,"l","255,204,170"]],"landscape":[[0.7562,0.4368,0.0025,"l","255,198,140"],[0.7606,0.4371,0.0087,"l","255,196,126"],[0.7623,0.4844,0.0025,"l","255,196,150"],[0.7206,0.4911,0.0043,"l","255,203,143"],[0.894,0.6072,0.0061,"l","255,175,111"],[0.8944,0.6179,0.0083,"l","255,179,112"],[0.8787,0.6283,0.0081,"l","255,192,114"],[0.631,0.6475,0.0048,"l","255,192,135"],[0.6431,0.6447,0.0075,"l","255,191,122"],[0.9223,0.6424,0.0025,"l","255,203,101"],[0.636,0.6545,0.0035,"l","255,204,143"],[0.8646,0.6769,0.0031,"l","255,197,104"],[0.9036,0.6869,0.0033,"l","255,214,149"],[0.8348,0.7049,0.0025,"l","255,210,133"],[0.8373,0.7044,0.0048,"l","255,209,129"],[0.8554,0.7014,0.0038,"l","255,200,134"],[0.9013,0.704,0.0038,"l","255,217,146"],[0.8156,0.7201,0.0031,"l","255,216,165"],[0.8068,0.7269,0.0031,"l","255,204,166"],[0.8186,0.7233,0.0025,"l","255,220,164"],[0.8424,0.7247,0.0025,"l","255,217,152"],[0.8481,0.7293,0.004,"l","255,219,155"],[0.1297,0.7467,0.0057,"l","255,184,109"],[0.1372,0.7538,0.0075,"l","255,197,120"],[0.1172,0.7674,0.0025,"l","255,209,138"],[0.1366,0.7684,0.0078,"l","255,192,115"],[0.1406,0.7667,0.0028,"l","255,188,122"],[0.7602,0.7669,0.0028,"l","255,205,177"],[0.777,0.7672,0.0028,"l","255,200,175"],[0.7532,0.7892,0.0038,"l","255,207,170"],[0.0746,0.7996,0.0064,"l","255,184,128"],[0.7311,0.8142,0.0028,"l","255,203,168"],[0.7383,0.8143,0.0033,"l","255,206,175"],[0.7224,0.8423,0.0048,"l","255,200,164"],[0.7379,0.8444,0.0025,"l","255,203,184"],[0.7055,0.8713,0.0041,"l","255,205,171"],[0.2248,0.8836,0.0028,"l","255,197,158"],[0.2461,0.8819,0.0054,"l","255,200,163"],[0.2536,0.8803,0.0031,"l","255,201,169"],[0.2612,0.8784,0.0057,"l","255,197,157"]]},"fuji":{"portrait":[[0.3092,0.6389,0.005,"l","255,187,146"],[0.7338,0.6858,0.0054,"l","255,178,139"],[0.7361,0.6855,0.0044,"l","255,165,128"],[0.734,0.6889,0.0044,"l","255,173,159"],[0.2281,0.7157,0.0083,"l","255,168,127"],[0.2289,0.7227,0.005,"l","255,162,133"],[0.1149,0.7854,0.0126,"l","255,161,126"],[0.1912,0.8244,0.0102,"l","255,162,127"],[0.8287,0.8257,0.0077,"l","255,145,114"],[0.1906,0.8321,0.0067,"l","255,184,139"],[0.195,0.8291,0.0059,"l","255,165,126"],[0.8284,0.8316,0.0137,"l","255,172,120"],[0.8342,0.8317,0.0097,"l","255,153,109"],[0.191,0.8359,0.0044,"l","255,173,142"],[0.8294,0.8413,0.007,"l","255,166,135"],[0.8306,0.8453,0.0044,"l","255,159,141"],[0.1611,0.8875,0.0104,"l","255,150,114"],[0.1595,0.8942,0.0169,"l","255,168,117"],[0.1674,0.8941,0.0077,"l","255,149,104"],[0.1606,0.9038,0.0067,"l","255,180,140"],[0.1597,0.9076,0.0054,"l","255,163,133"]],"landscape":[[0.6586,0.6892,0.0028,"l","255,197,159"],[0.5086,0.6993,0.0025,"l","255,196,155"],[0.6137,0.7059,0.0025,"l","255,191,145"],[0.6135,0.7137,0.0033,"l","255,191,159"],[0.7058,0.7287,0.0038,"l","255,195,156"],[0.6537,0.7438,0.0025,"l","255,201,165"],[0.7045,0.7395,0.0033,"l","255,186,155"],[0.7785,0.754,0.0061,"l","255,193,151"],[0.7779,0.7661,0.0035,"l","255,185,157"],[0.2369,0.7828,0.0047,"l","255,198,162"],[0.138,0.8103,0.007,"l","255,188,145"],[0.1424,0.8117,0.0067,"l","255,189,143"],[0.7227,0.8158,0.006,"l","255,186,139"],[0.7266,0.816,0.0025,"l","255,182,147"],[0.7226,0.8229,0.0057,"l","255,189,143"],[0.7266,0.8222,0.0028,"l","255,190,149"],[0.1987,0.844,0.0052,"l","255,183,142"],[0.1986,0.8526,0.0093,"l","255,189,140"],[0.2035,0.8518,0.0048,"l","255,182,144"],[0.1991,0.8726,0.0033,"l","255,191,159"],[0.3246,0.8736,0.0035,"l","255,190,160"],[0.3195,0.884,0.0031,"l","255,191,162"],[0.3238,0.8822,0.009,"l","255,188,143"],[0.3289,0.8835,0.0056,"l","255,185,133"],[0.3235,0.8922,0.0062,"l","255,198,147"],[0.3289,0.8919,0.005,"l","255,194,142"],[0.3246,0.9116,0.0041,"l","255,193,147"]]}};   // light points found in each painting (u, v, radius, kind, rgb)
  function assetBase() { var b = root.LOTRIS_BG_ASSETS || 'assets/scenes/'; return b.charAt(b.length - 1) === '/' ? b : b + '/'; }
  var IMG = {};
  function img(p) { if (IMG[p]) return IMG[p]; var im = new Image(); im.decoding = 'async';
    im.onload = function () { im._ok = true; if (S.bg && S.E && S.E.w && (reduced() || S.manual)) render(0); }; im.onerror = function () { im._err = true; };
    im.src = assetBase() + p + '?v=1.7.0'; IMG[p] = im; return im; }
  function ok(im) { return im && im._ok; }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function inA(E, x, y, m) { return inAvoid(E, x, y, m); }
  // the large tier only loads on big / high-DPR screens
  function bedName(E, sid) { var dw = E.w * E.dpr, dh = E.h * E.dpr;
    if (E.h > E.w * 1.1) return sid + '_portrait_' + (dh > 1800 || dw > 1100 ? '1440' : '900') + '.webp';
    return sid + '_landscape_' + (dw > 2200 || dh > 1300 ? '4096' : '2048') + '.webp'; }
  function fitBed(E, im, fr) { var z = fr.zoom || 1, s = Math.max(E.w / im.naturalWidth, E.h / im.naturalHeight) * z, bw = im.naturalWidth * s, bh = im.naturalHeight * s;
    return { x: (E.w - bw) * (fr.ax != null ? fr.ax : 0.5), y: (E.h - bh) * (fr.ay != null ? fr.ay : 0.5), w: bw, h: bh }; }
  var GLOWS = {}; function glowC(rgb) { return GLOWS[rgb] || (GLOWS[rgb] = glow(rgb, 1, 0.3)); }
  function drawGlow(c, rgb, x, y, R, a) { if (a <= 0.004) return; c.globalAlpha = Math.min(1, a); c.drawImage(glowC(rgb), x - R, y - R, R * 2, R * 2); }
  // additive texture band (fog, clouds): 1/4-res buffer, pre-scaled tile, vertical soft mask, refreshed at 15 fps
  function band(E, st, key, tex, o) { var im = IMG[tex]; if (!ok(im)) return; var B = st.fx[key];
    if (!B) { var cw = Math.ceil(E.w / 4), ch = Math.ceil(E.h / 4); B = st.fx[key] = { c: cv(cw, ch), m: cv(cw, ch), n: 0 }; B.g = B.c.getContext('2d');
      var tw = Math.max(8, Math.round(o.tile / 4)), th = Math.round(tw * im.naturalHeight / im.naturalWidth), tc = cv(tw, th); tc.getContext('2d').drawImage(im, 0, 0, tw, th); B.tw = tw; B.th = th; B.pat = B.g.createPattern(tc, 'repeat');
      var mg = B.m.getContext('2d'), y0 = o.y0 / 4, y1 = o.y1 / 4, gr = mg.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = gr; mg.fillRect(0, 0, cw, ch);
      if (o.calm) { var A = E.avoid; mg.globalCompositeOperation = 'destination-out'; mg.fillStyle = 'rgba(0,0,0,' + o.calm + ')'; mg.fillRect(A.x / 4, A.y / 4, A.w / 4, A.h / 4); } }
    if ((B.n++ & 1) === 0 || !E.dt) { var g = B.g, ox = ((E.t * o.vx / 4) % B.tw + B.tw) % B.tw, oy = ((E.t * (o.vy || 0) / 4) % B.th + B.th) % B.th;
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, B.c.width, B.c.height); g.save(); g.translate(ox - B.tw, oy - B.th); g.fillStyle = B.pat; g.fillRect(0, 0, B.c.width + B.tw * 2, B.c.height + B.th * 2); g.restore();
      g.globalCompositeOperation = 'destination-in'; g.drawImage(B.m, 0, 0); g.globalCompositeOperation = 'source-over'; }
    var c = E.ctx; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, o.a); c.drawImage(B.c, 0, 0, E.w, E.h); c.restore(); }
  // ripple distortion of part of the painting (lake reflection, wet pavement): horizontal slices with a moving offset
  function reflect(E, st, v0, amp) { var c = E.ctx, B = st.bedC, d = E.dpr, y0 = Math.max(0, Math.round(st.fit.y + v0 * st.fit.h)), step = 5, t = E.t;
    for (var y = y0; y < E.h; y += step) { var k = (y - y0) / (E.h - y0 + 1), dx = (Math.sin(y * 0.09 - t * 1.7) * 0.7 + Math.sin(y * 0.031 + t * 0.8) * 0.5) * amp * (0.35 + 0.65 * k);
      c.drawImage(B, Math.round((10 + dx) * d), y * d, B.width - 20 * d, step * d, 10, y, E.w - 20, step); } }
  function lightsAt(st, sid) { var L = (LIGHTS[sid] || {})[st.ori] || [], f = st.fit, out = [];
    for (var i = 0; i < L.length; i++) out.push({ x: f.x + L[i][0] * f.w, y: f.y + L[i][1] * f.h, r: Math.max(2, L[i][2] * f.w), k: L[i][3], rgb: L[i][4], p: (i * 2.399) % 6.28, on: (i * 7) % 5 !== 0, nx: (i * 1.37) % 3 });
    return out; }
  function drawLights(E, st, Lm) { var c = E.ctx, t = E.t, L = st.lights, i; c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < L.length; i++) { var q = L[i], a, R = q.r * 2.2, inb = inA(E, q.x, q.y, 0) ? 0.6 : 1;
      if (q.k === 'w') { if (E.dt) { q.nx -= E.dt; if (q.nx < 0) { q.on = !q.on; q.nx = q.on ? 2 + Math.random() * 9 : 0.4 + Math.random() * 3; } } a = q.on ? 0.32 : 0.0; R = q.r * 2.6; }
      else if (q.k === 'n') { var fl = Math.sin(t * 13 + q.p) * Math.sin(t * 7.3 + q.p * 2); a = fl > 0.82 ? 0.1 : 0.42; R = q.r * 3; }
      else { a = 0.26 + 0.1 * Math.sin(t * 1.3 + q.p); R = q.r * 3.2; }
      drawGlow(c, q.rgb, q.x, q.y, R, a * Lm * inb); }
    c.restore(); c.globalAlpha = 1; }
  function rain(E, st, n, a, len) { var c = E.ctx, w = E.w, h = E.h, i, R = st.rain;
    if (!R) { R = st.rain = []; var r = rng(17); for (i = 0; i < n; i++) R.push({ x: r() * w, y: r() * h, l: lerp(len * 0.6, len, r()), v: lerp(520, 820, r()) }); }
    c.strokeStyle = 'rgba(175,195,235,' + a.toFixed(3) + ')'; c.lineWidth = 1; c.beginPath();
    for (i = 0; i < R.length; i++) { var d = R[i]; if (E.dt) { d.y += d.v * E.dt; d.x -= d.v * E.dt * 0.1; if (d.y > h + 20) { d.y = -20; d.x = Math.random() * (w + 40); } } c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * 0.1, d.y - d.l); }
    c.stroke(); }
  function swing(c, im, x, y, h, top, ang, a, flip) { var w = h * im.naturalWidth / im.naturalHeight; c.save(); c.translate(x, y); c.rotate(ang); if (flip) c.scale(-1, 1); c.globalAlpha = a; c.drawImage(im, -w / 2, top ? 0 : -h, w, h); c.restore(); }
  function petals(E, st, n, a) { var pe = IMG['koi_petals.webp'], c = E.ctx, i; if (!ok(pe)) return;
    if (!st.pet) { st.pet = []; var r = rng(23); for (i = 0; i < n; i++) st.pet.push({ x: r() * E.w, y: r() * E.h, s: lerp(6, 11, r()) * Math.max(0.8, E.sc), vy: lerp(14, 26, r()), vx: lerp(4, 12, r()), a: r() * 6.28, va: lerp(-1.2, 1.2, r()), p: r() * 6.28 }); }
    var pw = pe.naturalWidth * 0.22, ph = pe.naturalHeight * 0.22;
    for (i = 0; i < st.pet.length; i++) { var P = st.pet[i]; if (E.dt) { P.y += P.vy * E.dt; P.x += (P.vx + Math.sin(E.t * 0.9 + P.p) * 10) * E.dt; P.a += P.va * E.dt; if (P.y > E.h + 12 || P.x > E.w + 12) { P.y = -10; P.x = Math.random() * E.w * 0.9; } }
      c.save(); c.translate(P.x, P.y); c.rotate(P.a); c.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(E.t * 1.6 + P.p))); c.globalAlpha = (inA(E, P.x, P.y) ? 0.6 : 0.9) * a; c.drawImage(pe, 0, 0, pw, ph, -P.s / 2, -P.s / 2, P.s, P.s); c.restore(); } c.globalAlpha = 1; }
  function fireflies(E, st, n, Lm) { var c = E.ctx, i; if (!st.ff) { st.ff = []; var r = rng(41); for (i = 0; i < n; i++) { var p = r() < 0.7 ? pickOutside(E, r, E.h * 0.15, E.h, 10) : [r() * E.w, lerp(0.3, 1, r()) * E.h]; st.ff.push({ x: p[0], y: p[1], p: r() * 6.28, f: lerp(0.6, 1.4, r()) }); } }
    c.save(); c.globalCompositeOperation = 'lighter';
    for (i = 0; i < st.ff.length; i++) { var F = st.ff[i], b = Math.max(0, Math.sin(E.t * F.f + F.p)), x = F.x + Math.sin(E.t * 0.3 + F.p) * 14, y = F.y + Math.cos(E.t * 0.23 + F.p) * 10;
      drawGlow(c, '190,255,140', x, y, 9 * Math.max(0.8, E.sc), b * 0.75 * Lm); drawGlow(c, '240,255,210', x, y, 2.2, b * Lm); }
    c.restore(); c.globalAlpha = 1; }
  function vToY(st, v) { return st.fit.y + v * st.fit.h; }

  function painted(def) { var st = null;
    return { id: def.id, name: def.name, stillT: def.stillT || 8,
      init: function () { st = null; (def.preload || []).forEach(img); },
      resize: function (E) { var fr = framing(E, def.id); st = { fr: fr, ori: E.h > E.w * 1.1 ? 'portrait' : 'landscape', bed: img(bedName(E, def.id)), bedC: null, fit: null, fx: {}, ready: false }; },
      frame: function (E) { var c = E.ctx; c.fillStyle = def.base || '#05040e'; c.fillRect(0, 0, E.w, E.h); var bed = st.bed; if (!ok(bed)) return;
        if (!st.bedC) { st.fit = fitBed(E, bed, st.fr); st.bedC = cv(E.w * E.dpr, E.h * E.dpr); var bg = st.bedC.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.setTransform(E.dpr, 0, 0, E.dpr, 0, 0);
          if (st.fr.extend && (st.fit.w < E.w - 0.5 || st.fit.h < E.h - 0.5)) { // zoomed-out bed: fill the uncovered edges with a blurred, cover-fitted copy, feathered into the sharp bed
            var F = st.fit, cs = Math.max(E.w / bed.naturalWidth, E.h / bed.naturalHeight) * 1.08, cw = bed.naturalWidth * cs, ch = bed.naturalHeight * cs;
            bg.save(); bg.filter = 'blur(14px)'; bg.drawImage(bed, (E.w - cw) / 2, (E.h - ch) / 2, cw, ch); bg.restore();
            var lay = cv(E.w * E.dpr, E.h * E.dpr), lg = lay.getContext('2d'); lg.setTransform(E.dpr, 0, 0, E.dpr, 0, 0); lg.imageSmoothingQuality = 'high'; lg.drawImage(bed, F.x, F.y, F.w, F.h);
            lg.globalCompositeOperation = 'destination-in'; var fe = 36, m;
            if (F.x > 0.5) { m = lg.createLinearGradient(F.x, 0, F.x + fe, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); lg.fillStyle = m; lg.fillRect(0, 0, E.w, E.h); }
            if (F.x + F.w < E.w - 0.5) { m = lg.createLinearGradient(F.x + F.w, 0, F.x + F.w - fe, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); lg.fillStyle = m; lg.fillRect(0, 0, E.w, E.h); }
            if (F.y > 0.5) { m = lg.createLinearGradient(0, F.y, 0, F.y + fe); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); lg.fillStyle = m; lg.fillRect(0, 0, E.w, E.h); }
            if (F.y + F.h < E.h - 0.5) { m = lg.createLinearGradient(0, F.y + F.h, 0, F.y + F.h - fe); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); lg.fillStyle = m; lg.fillRect(0, 0, E.w, E.h); }
            bg.drawImage(lay, 0, 0, E.w, E.h); }
          else bg.drawImage(bed, st.fit.x, st.fit.y, st.fit.w, st.fit.h);
          st.lights = lightsAt(st, def.id); if (def.setup) def.setup(E, st); }
        c.drawImage(st.bedC, 0, 0, E.w, E.h); def.draw(E, st, LIGHT[def.id] != null ? LIGHT[def.id] : 1); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; },
      destroy: function () {
        if (st) {
          if (st.bedC) { st.bedC.width = 1; st.bedC.height = 1; st.bedC = null; }
          if (st.fx) {
            for (var k in st.fx) {
              var b = st.fx[k];
              if (b && b.c) { b.c.width = 1; b.c.height = 1; }
              if (b && b.m) { b.m.width = 1; b.m.height = 1; }
            }
          }
          st = null;
        }
      } }; }

  // 2. CITY: rooftop skyline in the rain. Window flicker, drifting clouds, storm flash beside the board, optional rain (?bgrain=1)
  register(painted({ id: 'city', name: 'City Storm', base: '#07061a', preload: ['clouds.jpg', 'lightning.jpg'],
    setup: function (E, st) { st.flash = { next: 3 + Math.random() * 4, t: -1 }; },
    draw: function (E, st, Lm) { var c = E.ctx, f = st.flash, por = st.ori === 'portrait';
      band(E, st, 'clouds', 'clouds.jpg', { y0: vToY(st, -0.05), y1: vToY(st, por ? 0.36 : 0.42), tile: E.w * 1.4, vx: 6, a: 0.35 * Lm, calm: 0.4 });
      drawLights(E, st, Lm);
      if (!E.reduced && E.dt) { f.next -= E.dt; if (f.next < 0) { var an = anchor(E, st.fr.storm || 'topStrip', { x: lerp(0.2, 0.8, Math.random()) }); f.t = 0; f.x = an.x; f.y = an.y; f.next = 6 + Math.random() * 8; } }
      if (f.t >= 0) { f.t += E.dt; var q = f.t, a = q < 0.05 ? q / 0.05 : Math.exp(-(q - 0.05) * 6) + (q > 0.22 ? 0.6 * Math.exp(-(q - 0.22) * 9) : 0); if (q > 1.4) f.t = -1;
        c.save(); c.globalCompositeOperation = 'lighter'; drawGlow(c, '170,150,255', f.x, f.y, Math.max(E.w, E.h) * 0.35, a * 0.35 * Lm);
        var lg = IMG['lightning.jpg']; if (ok(lg)) { var lh = E.h * 0.38, lw = lh * lg.naturalWidth / lg.naturalHeight; c.globalAlpha = Math.min(1, a * 0.85 * Lm); c.drawImage(lg, f.x - lw / 2, Math.max(-lh * 0.15, f.y - lh * 0.5), lw, lh); } c.restore(); }
      if (root.LOTRIS_BG_RAIN) rain(E, st, E.portrait ? 70 : 140, 0.16 * Lm, 16); } }));

  // 3. BAMBOO: misty grove. Foreground stalks sway, mist drifts, fireflies, lantern glow
  register(painted({ id: 'bamboo', name: 'Bamboo Grove', base: '#03100c', preload: ['fog.jpg', 'bamboo_stalk1.webp', 'bamboo_stalk2.webp'],
    draw: function (E, st, Lm) { var c = E.ctx, A = E.avoid, t = E.t, I = E.intensity;
      band(E, st, 'fog', 'fog.jpg', { y0: E.h * 0.35, y1: E.h * 1.05, tile: 700 * Math.max(0.7, E.sc), vx: 9, a: 0.28 * Lm, calm: 0.35 });
      drawLights(E, st, Lm); fireflies(E, st, E.portrait ? 14 : 24, Lm);
      var s1 = IMG['bamboo_stalk1.webp'], s2 = IMG['bamboo_stalk2.webp']; if (ok(s1) && ok(s2)) { var hh = E.h * 1.12, side = Math.max(A.x, E.w - A.x - A.w), sx = side > 160 ? side * 0.35 : 6;
        var sw = function (p) { return (Math.sin(t * 0.55 + p) * 0.012 + Math.sin(t * 1.4 + p * 2) * 0.004) * (0.4 + I); };
        swing(c, s1, sx, E.h + 10, hh, false, sw(0), 0.92, false); swing(c, s2, E.w - sx, E.h + 10, hh * 0.96, false, sw(2), 0.92, true); } } }));

  // 4. ALLEY: rainy izakaya alley. Rain, swaying lanterns, puddle shimmer, neon flicker
  register(painted({ id: 'alley', name: 'Rainy Alley', base: '#0a0610', preload: ['fog.jpg', 'alley_lantern1.webp', 'alley_lantern2.webp', 'alley_lantern3.webp'],
    setup: function (E, st) { var A = E.avoid, w = E.w, k = Math.max(0.85, E.sc), L = [];
      if (st.fr.lanterns === 'margins' && (A.x > 120 || w - A.x - A.w > 120)) { var lm = A.x, rm = w - A.x - A.w;
        [[0.3, 0, 1], [0.7, 0.06, 0.85], [0.5, 0.3, 0.75]].forEach(function (q, i) { L.push({ x: lm * q[0], y: E.h * q[1] - 10, h: 210 * k * q[2], im: i % 3 }); L.push({ x: A.x + A.w + rm * (1 - q[0]), y: E.h * q[1] - 10, h: 210 * k * q[2], im: (i + 1) % 3 }); }); }
      else { var y = Math.max(0, A.y - 28); // phone / tablet portrait: hang over the board's top corners, under the HUD gap, seen through the 55% fill
        L.push({ x: Math.max(16, A.x + 8), y: y, h: 120 * k, im: 0 }, { x: Math.min(w - 16, A.x + A.w - 8), y: y, h: 120 * k, im: 1 }, { x: A.x + A.w * 0.2, y: y - 6, h: 84 * k, im: 2 }, { x: A.x + A.w * 0.8, y: y - 6, h: 84 * k, im: 0 }); }
      st.lan = L; },
    draw: function (E, st, Lm) { var c = E.ctx, t = E.t, I = E.intensity, i;
      reflect(E, st, st.ori === 'portrait' ? 0.58 : 0.62, 2.2);
      drawLights(E, st, Lm);
      band(E, st, 'fog', 'fog.jpg', { y0: E.h * 0.25, y1: E.h * 0.8, tile: 520 * Math.max(0.7, E.sc), vx: 5, vy: -9, a: 0.12 * Lm, calm: 0.5 });
      for (i = 0; i < st.lan.length; i++) { var q = st.lan[i], im = IMG['alley_lantern' + (q.im + 1) + '.webp']; if (!ok(im)) continue; var ang = (Math.sin(t * 1.1 + i * 1.9) * 0.05 + Math.sin(t * 2.3 + i) * 0.015) * (0.4 + I);
        c.save(); c.globalCompositeOperation = 'lighter'; drawGlow(c, '255,110,60', q.x + Math.sin(ang) * q.h * 0.6, q.y + q.h * 0.62, q.h * 0.75, (0.3 + 0.05 * Math.sin(t * 2 + i)) * Lm); c.restore();
        swing(c, im, q.x, q.y, q.h, true, ang, 1, false); }
      rain(E, st, E.portrait ? 80 : 160, 0.2 * Math.min(1.5, Lm), 18); } }));

  // 5. SHRINE: torii on a moonlit hill. Falling sakura, mist, lantern glow
  register(painted({ id: 'shrine', name: 'Moon Shrine', base: '#070818', preload: ['fog.jpg', 'koi_petals.webp'],
    draw: function (E, st, Lm) { band(E, st, 'fog', 'fog.jpg', { y0: vToY(st, 0.3), y1: vToY(st, 0.85), tile: 640 * Math.max(0.7, E.sc), vx: 7, a: 0.22 * Lm, calm: 0.35 });
      drawLights(E, st, Lm); petals(E, st, E.portrait ? 16 : 28, 1); } }));

  // 6. FUJI: Fuji across the lake. Drifting clouds, floating lanterns, rippled reflection
  register(painted({ id: 'fuji', name: 'Mt. Fuji', base: '#060718', preload: ['clouds.jpg', 'fuji_lantern1.webp', 'fuji_lantern2.webp', 'fuji_lantern3.webp', 'fuji_lantern4.webp'],
    setup: function (E, st) { var r = rng(61), por = st.ori === 'portrait', v0 = por ? 0.6 : 0.64; st.v0 = v0; st.fl = [];
      for (var i = 0; i < (E.portrait ? 6 : 9); i++) st.fl.push({ u: lerp(0.08, 0.92, r()), v: lerp(v0 + 0.06, 0.97, r()), vu: lerp(-0.004, 0.004, r()), im: i % 4, p: r() * 6.28 }); },
    draw: function (E, st, Lm) { var c = E.ctx, t = E.t, i, por = st.ori === 'portrait', f = st.fit;
      reflect(E, st, por ? 0.575 : 0.625, por ? 4.5 : 3.2);
      band(E, st, 'clouds', 'clouds.jpg', { y0: vToY(st, por ? 0.24 : 0.28), y1: vToY(st, por ? 0.5 : 0.56), tile: E.w * 1.3, vx: 5, a: 0.3 * Lm, calm: 0.3 });
      drawLights(E, st, Lm);
      for (i = 0; i < st.fl.length; i++) { var q = st.fl[i], im = IMG['fuji_lantern' + (q.im + 1) + '.webp']; if (!ok(im)) continue; if (E.dt) { q.u += q.vu * E.dt; if (q.u < 0.03 || q.u > 0.97) q.vu = -q.vu; }
        var x = f.x + q.u * f.w, y = f.y + q.v * f.h + Math.sin(t * 0.8 + q.p) * 1.5, k = (q.v - st.v0) / (1 - st.v0), s = lerp(10, 26, k) * Math.max(0.85, E.sc);
        c.save(); c.globalCompositeOperation = 'lighter'; drawGlow(c, '255,170,80', x, y, s * 1.6, (0.35 + 0.08 * Math.sin(t * 2.1 + q.p)) * Lm); drawGlow(c, '255,150,70', x, y + s * 1.1, s * 1.1, 0.18 * Lm); c.restore();
        c.globalAlpha = 0.35; c.save(); c.translate(x, y + s * 0.95); c.scale(1, -0.6); c.drawImage(im, -s / 2, -s * 0.5, s, s); c.restore(); c.globalAlpha = 1; c.drawImage(im, x - s / 2, y - s * 0.5, s, s); } } }));

  // 1. KOI (painted, from the style test)
  register((function () { var st = null;
    var KOI = ['koi_kohaku', 'koi_yamabuki', 'koi_showa', 'koi_ogon'];
    function bedFor(E) { var dev = E.w * E.dpr, deh = E.h * E.dpr;
      if (E.h > E.w * 1.1) return deh > 1800 || dev > 1100 ? 'bed_portrait_1440.webp' : 'bed_portrait_900.webp';
      return dev > 2200 || deh > 1300 ? 'bed_landscape_4096.webp' : 'bed_landscape_2048.webp'; }
    function shadowOf(im) { var s = 0.25, c = cv(im.naturalWidth * s + 8, im.naturalHeight * s + 8), g = c.getContext('2d');
      g.drawImage(im, 4, 4, im.naturalWidth * s, im.naturalHeight * s); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(0,6,10)'; g.fillRect(0, 0, c.width, c.height);
      var c2 = cv(c.width / 3, c.height / 3); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); return c2; }
    function mkKoi(E, r, i) { var k = E.sc, L = (E.portrait ? lerp(78, 100, r()) : lerp(110, 150, r())) * Math.max(0.8, k);
      var x = lerp(0.15, 0.85, r()) * E.w, y = lerp(0.1, 0.9, r()) * E.h, hd = r() * 6.28, n = 10, sp = [];
      for (var j = 0; j < n; j++) sp.push({ x: x - Math.cos(hd) * j * L / (n - 1), y: y - Math.sin(hd) * j * L / (n - 1) });
      return { L: L, n: n, sp: sp, seg: L / (n - 1), hd: hd, v: lerp(16, 26, r()) * Math.max(0.8, k), p: r() * 6.28, p2: r() * 6.28, wf: lerp(2.0, 3.0, r()), img: KOI[i % KOI.length] }; }
    function stepKoi(E, f) { var dt = E.dt, w = E.w, h = E.h, x = f.sp[0].x, y = f.sp[0].y, m = f.L * 0.6, sp = f.v * (0.4 + 0.8 * E.intensity);
      f.hd += (0.35 * Math.sin(E.t * 0.11 + f.p) + 0.2 * Math.sin(E.t * 0.29 + f.p2)) * dt;
      var want = null; if (x < m || x > w - m || y < m || y > h - m) want = Math.atan2(h / 2 - y + Math.sin(f.p) * h * 0.3, w / 2 - x);
      if (want != null) { var d = Math.atan2(Math.sin(want - f.hd), Math.cos(want - f.hd)); f.hd += d * dt * 1.1; }
      var hh = f.hd + Math.sin(E.t * f.wf + f.p) * 0.16; f.sp[0].x += Math.cos(hh) * sp * dt; f.sp[0].y += Math.sin(hh) * sp * dt;
      for (var i = 1; i < f.n; i++) { var a = f.sp[i - 1], b = f.sp[i], dx = b.x - a.x, dy = b.y - a.y, dl = Math.sqrt(dx * dx + dy * dy) || 1; b.x = a.x + dx / dl * f.seg; b.y = a.y + dy / dl * f.seg; } }
    // draw a head-right sprite bent along the spine: one vertical slice per spine segment
    function drawBent(c, im, f, ox, oy, scaleH) { var iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight, n = f.n - 1, sw = iw / n, dh = f.L * ih / iw * (scaleH || 1);
      for (var i = 0; i < n; i++) { var a = f.sp[i], b = f.sp[i + 1], ang = Math.atan2(a.y - b.y, a.x - b.x), mx = (a.x + b.x) / 2 + ox, my = (a.y + b.y) / 2 + oy;
        c.save(); c.translate(mx, my); c.rotate(ang); c.drawImage(im, iw - (i + 1) * sw, 0, sw, ih, -f.seg / 2 - 0.6, -dh / 2, f.seg + 1.2, dh); c.restore(); } }
    function zones(E, r) { var A = E.avoid, w = E.w, h = E.h, pts = [];
      var top = A.y, bot = h - (A.y + A.h), left = A.x, right = w - (A.x + A.w);
      if (top > 60) { pts.push([w * 0.12, top * 0.55], [w * 0.88, top * 0.4]); } else { pts.push([w * 0.1, h * 0.1], [w * 0.9, h * 0.08]); }
      if (left > 160) { pts.push([left * 0.45, h * 0.35], [left * 0.6, h * 0.78]); } if (right > 160) { pts.push([w - right * 0.5, h * 0.25], [w - right * 0.45, h * 0.7]); }
      if (bot > 50) pts.push([w * 0.8, h - bot * 0.5]); else pts.push([w * 0.92, h * 0.93]);
      return pts; }
    return { id: 'koi', name: 'Koi Pond', stillT: 6,
      init: function (E) { st = null; KOI.forEach(function (k) { img(k + '.webp'); }); ['pad1', 'pad2', 'pad3', 'pad5', 'lotus1', 'lotus2', 'bud', 'petals', 'reeds'].forEach(function (k) { img('koi_' + k + '.webp'); }); img('koi_caustics.jpg'); },
      resize: function (E) { var r = rng(51), k = E.sc, i, pts;
        st = { bed: img(bedName(E, 'koi')), bedC: null, rip: [], nextRip: 0.5, koi: [], pads: [], petals: [], cz: null, shadows: {} };
        for (i = 0; i < (E.portrait ? 4 : 6); i++) st.koi.push(mkKoi(E, r, i));
        pts = zones(E, r); var padImgs = ['pad1', 'lotus1', 'pad3', 'pad2', 'lotus2', 'pad5', 'bud'];
        for (i = 0; i < pts.length; i++) { var lot = padImgs[i % padImgs.length].indexOf('pad') < 0; st.pads.push({ ax: pts[i][0], ay: pts[i][1], s: (lot ? 46 : 58) * Math.max(0.8, k) * (E.portrait ? 1 : 1.25) * lerp(0.85, 1.15, r()), im: padImgs[i % padImgs.length], a: r() * 6.28, p: r() * 6.28, lot: lot });
          if (!lot && r() < 0.6) st.pads.push({ ax: pts[i][0] + lerp(-40, 40, r()) * k, ay: pts[i][1] + lerp(25, 45, r()) * k, s: 34 * Math.max(0.8, k), im: 'pad4' === 'x' ? 'pad4' : 'pad2', a: r() * 6.28, p: r() * 6.28 }); }
        for (i = 0; i < (E.portrait ? 7 : 12); i++) st.petals.push({ x: r() * E.w, y: r() * E.h, a: r() * 6.28, va: lerp(-0.3, 0.3, r()), s: lerp(7, 11, r()) * Math.max(0.8, k), vx: lerp(3, 7, r()) * k, vy: lerp(-1.5, 2, r()) * k, p: r() * 6.28 });
        st.reeds = [{ x: 0, y: E.h, flip: false, hh: E.h * (E.portrait ? 0.3 : 0.42) }, { x: E.w, y: E.h, flip: true, hh: E.h * (E.portrait ? 0.24 : 0.36) }, { x: E.w, y: 0, flip: true, top: true, hh: E.h * (E.portrait ? 0.16 : 0.3) }];
        // caustics buffer at ~1/3 res with a mask that keeps the light mostly in the shallow edges
        var cw = Math.ceil(E.w / 4), ch = Math.ceil(E.h / 4); st.cz = { c: cv(cw, ch), m: cv(cw, ch) }; st.cz.g = st.cz.c.getContext('2d');
        var mg = st.cz.m.getContext('2d'), A = E.avoid, gr = mg.createRadialGradient((A.x + A.w / 2) / 4, (A.y + A.h / 2) / 4, 0, (A.x + A.w / 2) / 4, (A.y + A.h / 2) / 4, Math.max(cw, ch) * 0.62);
        gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); mg.fillStyle = gr; mg.fillRect(0, 0, cw, ch); },
      frame: function (E) { var c = E.ctx, w = E.w, h = E.h, dt = E.dt, I = E.intensity, k = E.sc, i, t = E.t;
        c.fillStyle = '#04121a'; c.fillRect(0, 0, w, h);
        var bed = st.bed; if (ok(bed)) { // static bed, pre-scaled once into a device-res layer
          if (!st.bedC) { var an = framing(E, 'koi'), s = Math.max(w / bed.naturalWidth, h / bed.naturalHeight), bw = bed.naturalWidth * s, bh = bed.naturalHeight * s;
            st.bedC = cv(w * E.dpr, h * E.dpr); var bg = st.bedC.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.setTransform(E.dpr, 0, 0, E.dpr, 0, 0); bg.drawImage(bed, (w - bw) * an.ax, (h - bh) * an.ay, bw, bh); }
          c.drawImage(st.bedC, 0, 0, w, h); }
        // koi (under the surface): soft shadow, then the bent sprite
        for (i = 0; i < st.koi.length; i++) { var f = st.koi[i], im = IMG[f.img + '.webp']; if (dt) stepKoi(E, f); if (!ok(im)) continue;
          var sh = st.shadows[f.img] || (st.shadows[f.img] = shadowOf(im)); var hx = f.sp[3].x, hy = f.sp[3].y, under = inA(E, hx, hy, 10);
          var ta = Math.atan2(f.sp[0].y - f.sp[f.n - 1].y, f.sp[0].x - f.sp[f.n - 1].x), smx = (f.sp[0].x + f.sp[f.n - 1].x) / 2, smy = (f.sp[0].y + f.sp[f.n - 1].y) / 2;
          c.save(); c.translate(smx + 9 * k, smy + 14 * k); c.rotate(ta); c.globalAlpha = 0.4; c.drawImage(sh, -f.L * 0.52, -f.L * 0.52 * sh.height / sh.width, f.L * 1.04, f.L * 1.04 * sh.height / sh.width); c.restore();
          c.globalAlpha = 1; drawBent(c, im, f, 0, 0); }
        // caustics: two scrolling copies of a painted caustic tile, masked, added at low strength
        var ca = IMG['koi_caustics.jpg']; if (ok(ca)) { var z = st.cz, g = z.g, cw = z.c.width, ch = z.c.height;
          if (!z.t1) { var tile = function (sz) { var tc = cv(sz, sz); tc.getContext('2d').drawImage(ca, 0, 0, sz, sz); return g.createPattern(tc, 'repeat'); }; z.T1 = Math.round(512 * 0.32 * 0.75); z.T2 = Math.round(512 * 0.45 * 0.75); z.t1 = tile(z.T1); z.t2 = tile(z.T2); z.n = 0; }
          if ((z.n++ & 1) === 0 || !dt) { // caustics refresh at 15 fps into a 1/4-res buffer: two pre-scaled tiles, translate-only pattern fills
            var o1 = t * 3, o2 = t * 2;
            g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch); g.globalCompositeOperation = 'lighter';
            g.save(); g.globalAlpha = 0.55; g.translate(o1 % z.T1 - z.T1, (o1 * 0.5) % z.T1 - z.T1); g.fillStyle = z.t1; g.fillRect(0, 0, cw + z.T1 * 2, ch + z.T1 * 2); g.restore();
            g.save(); g.globalAlpha = 0.45; g.translate(-(o2 % z.T2), (o2 * 0.8) % z.T2 - z.T2); g.fillStyle = z.t2; g.fillRect(0, 0, cw + z.T2 * 2, ch + z.T2 * 2); g.restore();
            g.globalCompositeOperation = 'destination-in'; g.drawImage(z.m, 0, 0); g.globalCompositeOperation = 'source-over'; }
          c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.22 * LIGHT.koi * (0.5 + 0.5 * I); c.drawImage(z.c, 0, 0, w, h); c.restore(); }
        // ripple rings
        if (!E.reduced) { st.nextRip -= dt * (0.5 + I); if (st.nextRip <= 0) { var rx = Math.random() * w, ry = Math.random() * h; if (inA(E, rx, ry, -20) && Math.random() < 0.7) { rx = Math.random() < 0.5 ? w * 0.08 : w * 0.92; } st.rip.push({ x: rx, y: ry, a: 0, R: lerp(30, 70, Math.random()) * Math.max(0.8, k) }); st.nextRip = 1.4 + Math.random() * 2; } }
        for (i = st.rip.length - 1; i >= 0; i--) { var q = st.rip[i]; q.a += dt / 4.5; if (q.a >= 1) { st.rip.splice(i, 1); continue; }
          var e = 1 - Math.pow(1 - q.a, 2), al = 0.22 * Math.pow(1 - q.a, 1.4); c.lineWidth = 1.4; c.strokeStyle = 'rgba(190,225,240,' + al.toFixed(3) + ')';
          c.beginPath(); c.ellipse(q.x, q.y, q.R * e, q.R * e * 0.92, 0, 0, 6.29); c.stroke(); c.beginPath(); c.ellipse(q.x, q.y, q.R * e * 0.66, q.R * e * 0.6, 0, 0, 6.29); c.stroke(); }
        // floating pads and lotus: anchored in the visible zones, bob and turn slowly
        for (i = 0; i < st.pads.length; i++) { var d = st.pads[i], pim = IMG['koi_' + d.im + '.webp']; if (!ok(pim)) continue;
          var px = d.ax + Math.sin(t * 0.07 + d.p) * 8 * k, py = d.ay + Math.cos(t * 0.05 + d.p) * 5 * k, ar = pim.naturalHeight / pim.naturalWidth;
          c.save(); c.translate(px + 6 * k, py + 9 * k); c.globalAlpha = 0.35; c.fillStyle = '#000a10'; c.beginPath(); c.ellipse(0, 0, d.s * 0.48, d.s * ar * 0.45, 0, 0, 6.29); c.fill(); c.restore();
          c.save(); c.translate(px, py); c.rotate(d.a + Math.sin(t * 0.04 + d.p) * 0.15); c.globalAlpha = 0.93; c.drawImage(pim, -d.s / 2, -d.s * ar / 2, d.s, d.s * ar); c.restore(); }
        // drifting petals (a small piece of the painted petal sprite)
        var pe = IMG['koi_petals.webp']; if (ok(pe)) { var pw = pe.naturalWidth, ph = pe.naturalHeight;
          for (i = 0; i < st.petals.length; i++) { var P = st.petals[i]; P.x += (P.vx + Math.sin(t * 0.3 + P.p) * 2) * dt; P.y += P.vy * dt; P.a += P.va * dt; if (P.x > w + 20) { P.x = -20; P.y = Math.random() * h; }
            c.save(); c.translate(P.x, P.y); c.rotate(P.a); c.globalAlpha = inA(E, P.x, P.y) ? 0.55 : 0.85; c.drawImage(pe, 0, 0, pw * 0.22, ph * 0.22, -P.s / 2, -P.s / 2, P.s, P.s); c.restore(); } }
        // foreground reeds: sway around their base
        var re = IMG['koi_reeds.webp']; if (ok(re)) { var rar = re.naturalWidth / re.naturalHeight;
          for (i = 0; i < st.reeds.length; i++) { var R = st.reeds[i], rh = R.hh, rw = rh * rar, sw = Math.sin(t * 0.6 + i * 1.7) * 0.025 * (0.4 + I) + Math.sin(t * 1.3 + i) * 0.008;
            c.save(); c.translate(R.x, R.y); if (R.top) c.scale(1, -1); if (R.flip) c.scale(-1, 1); c.rotate(sw); c.globalAlpha = 0.9; c.drawImage(re, -rw * 0.25, -rh, rw, rh); c.restore(); } }
        c.globalAlpha = 1;
      },
      destroy: function () { st = null; } };
  })());


  // =============== v1.7.0: 30-WORLD PALETTES, SHUFFLE BAG, PREFETCH & 24 NEW WORLDS ===============
  var PALETTES = {
    city: ['#68D8FF', '#B874FF', '#FF6BA8'],
    bamboo: ['#54E0A4', '#C8F47A', '#349872'],
    alley: ['#FF5A92', '#44E4FF', '#FFB84C'],
    shrine: ['#FF7458', '#FFD078', '#A658D8'],
    fuji: ['#FF9C6E', '#6AD0FF', '#F2D8A0'],
    koi: ['#4CE0D8', '#FF9858', '#FFE07A'],
    las_vegas: ['#F6C448', '#EC40AA', '#30D6E8'],
    haunted_house: ['#60C478', '#8060AA', '#D6DED6'],
    amusement_park: ['#F0A848', '#E26E8C', '#1E2A60'],
    gritty_block: ['#E88C30', '#3A3836', '#8C462C'],
    deep_sea: ['#40E2EC', '#0E6E82', '#EC8CBE'],
    volcanic_cavern: ['#D63020', '#F47824', '#282424'],
    retro_arcade: ['#8C4ADA', '#4AEC82', '#F444A8'],
    space_nebula: ['#DA42AE', '#30347C', '#ECF0F8'],
    egypt_pyramids: ['#DEA848', '#264A9C', '#D0767E'],
    tiki_night: ['#F2882E', '#26BAB6', '#DA384C'],
    cyber_highway: ['#A6F436', '#7C3EE0', '#22262C'],
    rainforest_ruins: ['#26945C', '#BA986C', '#F4CE62'],
    arctic_aurora: ['#40E89A', '#8A66D0', '#E4EEF6'],
    medieval_tavern: ['#E88630', '#70442A', '#F6CA5E'],
    steampunk_clocktower: ['#D2A244', '#4E9C8A', '#44484E'],
    wild_west_town: ['#C4663E', '#B8926A', '#4E2E56'],
    sunken_galleon: ['#226058', '#846844', '#ECBA4A'],
    mushroom_forest: ['#9E56EA', '#B6EC4C', '#222A5C'],
    venetian_canal: ['#24727E', '#CE924E', '#DE6A80'],
    retro_drive_in: ['#D43640', '#F2EAD6', '#304880'],
    alien_crystal_desert: ['#E83AB2', '#22222A', '#3EDAD8'],
    rooftop_jazz: ['#842A40', '#E2B04E', '#1C2852'],
    alpine_chalet: ['#3870A8', '#E89840', '#EAF0F8'],
    synthwave_canyon: ['#F47C3A', '#F240A4', '#3E1C6A']
  };

  function hexToRgbStr(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!isFinite(n)) return '255,255,255';
    return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  }

  // Fisher-Yates shuffle bag with guaranteed no immediate repeat across reshuffle boundaries
  function createShuffleBag(ids, rnd) {
    var source = (ids && ids.length ? ids.slice() : REG.map(function (b) { return b.id; }));
    var rand = typeof rnd === 'function' ? rnd : Math.random;
    var bag = [];
    var last = null;
    function refill() {
      bag = source.slice();
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
      }
      if (bag.length > 1 && last !== null && bag[0] === last) {
        var swapIdx = 1 + Math.floor(rand() * (bag.length - 1));
        var t2 = bag[0]; bag[0] = bag[swapIdx]; bag[swapIdx] = t2;
      }
    }
    function next() {
      if (bag.length === 0) refill();
      var id = bag.shift();
      last = id;
      return id;
    }
    function peek() {
      if (bag.length === 0) refill();
      return bag[0];
    }
    function reset(currentId) {
      last = currentId != null ? currentId : null;
      bag = [];
      refill();
      if (currentId != null && bag.length > 1) {
        var idx = bag.indexOf(currentId);
        if (idx !== -1) { bag.splice(idx, 1); last = currentId; }
      }
    }
    function remaining() { return bag.length; }
    refill();
    return { next: next, peek: peek, reset: reset, remaining: remaining };
  }

  function prefetchScene(id) {
    if (!id || !BY[id] || typeof Image === 'undefined') return null;
    var w = (S.E && S.E.w) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
    var h = (S.E && S.E.h) || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800;
    var dpr = (S.E && S.E.dpr) || (typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1);
    var name = bedName({ w: w, h: h, dpr: dpr }, id);
    img(name);
    return name;
  }

  root.LotrisBG.createShuffleBag = createShuffleBag;
  root.LotrisBG.prefetch = prefetchScene;
  root.LotrisBG.palette = function (id) { return (PALETTES[id] || PALETTES.koi).slice(); };
  root.LotrisBG.PALETTES = PALETTES;

  // ---------- Lightweight procedural effect helpers for the 24 new worlds ----------
  function edgePos(E, r, yMin, yMax) {
    var side = r() < 0.5 ? 0 : 1;
    var x = side === 0 ? r() * Math.max(40, E.avoid.x + 24) : lerp(Math.min(E.w - 40, E.avoid.x + E.avoid.w - 24), E.w, r());
    return [x, lerp(yMin, yMax, r())];
  }

  function driftParticles(E, st, key, count, rgbs, o) {
    var P = st.fx[key];
    if (!P) {
      P = st.fx[key] = [];
      var r = rng(o.seed || 71);
      for (var i = 0; i < count; i++) {
        var pos = o.edgesOnly ? edgePos(E, r, E.h * (o.y0 || 0), E.h * (o.y1 || 1)) : [r() * E.w, lerp(o.y0 || 0, o.y1 || 1, r()) * E.h];
        P.push({ x: pos[0], y: pos[1], vx: lerp(o.vx0 || -8, o.vx1 || 8, r()), vy: lerp(o.vy0 || -24, o.vy1 || -8, r()),
          s: lerp(o.s0 || 2, o.s1 || 5, r()) * Math.max(0.8, E.sc), p: r() * 6.28, f: lerp(0.8, 2.2, r()), c: rgbs[i % rgbs.length] });
      }
    }
    var c = E.ctx, dt = E.dt, t = E.t, I = 0.4 + E.intensity * 0.8;
    c.save();
    if (o.add !== false) c.globalCompositeOperation = 'lighter';
    for (var j = 0; j < P.length; j++) {
      var q = P[j];
      if (dt && !E.reduced) {
        q.x += (q.vx + Math.sin(t * q.f + q.p) * (o.sway || 8)) * dt * I;
        q.y += q.vy * dt * I;
        if (q.y < -16) { q.y = E.h + 12; q.x = Math.random() * E.w; }
        if (q.y > E.h + 16) { q.y = -12; q.x = Math.random() * E.w; }
        if (q.x < -16) q.x = E.w + 12;
        if (q.x > E.w + 16) q.x = -12;
      }
      var tw = o.twinkle ? (0.45 + 0.55 * Math.sin(t * q.f * 2.1 + q.p)) : 1;
      var a = (o.alpha || 0.45) * tw * dim(E, q.x, q.y, 60);
      if (o.bubble) {
        c.strokeStyle = 'rgba(' + q.c + ',' + (a * 0.85).toFixed(3) + ')';
        c.lineWidth = 1; c.beginPath(); c.arc(q.x, q.y, q.s, 0, 6.283); c.stroke();
      } else {
        drawGlow(c, q.c, q.x, q.y, q.s * 2.4, a);
      }
    }
    c.restore(); c.globalAlpha = 1;
  }

  function twinkleDots(E, st, key, count, rgbs, o) {
    var D = st.fx[key];
    if (!D) {
      D = st.fx[key] = [];
      var r = rng(o.seed || 97);
      for (var i = 0; i < count; i++) {
        var pos = o.edgesOnly ? edgePos(E, r, E.h * (o.y0 || 0), E.h * (o.y1 || 0.7)) : [r() * E.w, lerp(o.y0 || 0, o.y1 || 0.5, r()) * E.h];
        D.push({ x: pos[0], y: pos[1], s: lerp(o.s0 || 2.5, o.s1 || 6, r()) * Math.max(0.8, E.sc), p: r() * 6.28, f: lerp(o.f0 || 1.2, o.f1 || 3.4, r()), c: rgbs[i % rgbs.length] });
      }
    }
    var c = E.ctx, t = E.t;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var j = 0; j < D.length; j++) {
      var q = D[j];
      var wave = o.chase ? (Math.sin(t * 4 - j * 0.7) > 0.2 ? 1 : 0.18) : (0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(t * q.f + q.p), 2));
      drawGlow(c, q.c, q.x, q.y, q.s * 2.5, (o.alpha || 0.5) * wave * dim(E, q.x, q.y, 45));
    }
    c.restore(); c.globalAlpha = 1;
  }

  function softWisps(E, st, key, count, rgb, o) {
    var W = st.fx[key];
    if (!W) {
      W = st.fx[key] = [];
      var r = rng(o.seed || 131);
      for (var i = 0; i < count; i++) {
        W.push({ x: r() * E.w, y: lerp(o.y0 || 0.55, o.y1 || 0.98, r()) * E.h,
          rx: lerp(E.w * 0.12, E.w * 0.26, r()), ry: lerp(28, 70, r()),
          vx: lerp(o.vx0 || 6, o.vx1 || 18, r()), vy: lerp(o.vy0 || -3, o.vy1 || 0, r()), p: r() * 6.28 });
      }
    }
    var c = E.ctx, dt = E.dt, t = E.t;
    c.save(); c.globalCompositeOperation = o.add ? 'lighter' : 'source-over';
    for (var j = 0; j < W.length; j++) {
      var q = W[j];
      if (dt && !E.reduced) {
        q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.x > E.w + q.rx) q.x = -q.rx;
        if (q.x < -q.rx) q.x = E.w + q.rx;
        if (q.y < E.h * (o.y0 || 0.4) - q.ry) q.y = E.h * (o.y1 || 0.98) + q.ry * 0.5;
      }
      var a = (o.alpha || 0.11) * (0.75 + 0.25 * Math.sin(t * 0.6 + q.p)) * (inA(E, q.x, q.y, 10) ? 0.45 : 1);
      c.save(); c.translate(q.x, q.y); c.scale(1, q.ry / Math.max(1, q.rx));
      drawGlow(c, rgb, 0, 0, q.rx, a);
      c.restore();
    }
    c.restore(); c.globalAlpha = 1;
  }

  function glowPulses(E, st, anchors, rgbs, o) {
    var c = E.ctx, t = E.t;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < anchors.length; i++) {
      var a0 = anchors[i], x = a0[0] * E.w, y = a0[1] * E.h, rad = (a0[2] || 0.08) * Math.min(E.w, E.h);
      var f = o.flicker ? (0.65 + 0.35 * Math.sin(t * (7.5 + i * 1.9) + i * 2.1) * Math.cos(t * 3.7 + i)) : (0.65 + 0.35 * Math.sin(t * (1.2 + i * 0.4) + i * 1.7));
      drawGlow(c, rgbs[i % rgbs.length], x, y, rad, (o.alpha || 0.36) * f * dim(E, x, y, 40));
    }
    c.restore(); c.globalAlpha = 1;
  }

  function lightStreaks(E, st, key, count, rgbs, o) {
    var S2 = st.fx[key];
    if (!S2) {
      S2 = st.fx[key] = [];
      var r = rng(o.seed || 211);
      for (var i = 0; i < count; i++) {
        S2.push({ side: i % 2 === 0 ? -1 : 1, u: r(), spd: lerp(0.28, 0.62, r()), c: rgbs[i % rgbs.length] });
      }
    }
    var c = E.ctx, dt = E.dt;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var j = 0; j < S2.length; j++) {
      var q = S2[j];
      if (dt && !E.reduced) { q.u += q.spd * dt; if (q.u > 1) q.u -= 1; }
      var y0 = E.h * lerp(o.yTop || 0.56, 1.02, q.u * q.u);
      var y1 = E.h * lerp(o.yTop || 0.56, 1.02, Math.min(1, (q.u + 0.14) * (q.u + 0.14)));
      var x0 = E.w * 0.5 + q.side * E.w * lerp(0.08, 0.52, q.u);
      var x1 = E.w * 0.5 + q.side * E.w * lerp(0.08, 0.56, Math.min(1, q.u + 0.14));
      c.strokeStyle = 'rgba(' + q.c + ',' + ((o.alpha || 0.35) * Math.sin(q.u * Math.PI)).toFixed(3) + ')';
      c.lineWidth = 1.5 + q.u * 2.5;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    c.restore(); c.globalAlpha = 1;
  }

  function spotlights(E, rgbs, Lm) {
    var c = E.ctx, t = E.t;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 2; i++) {
      var ox = i === 0 ? E.w * 0.08 : E.w * 0.92, oy = E.h * 0.95;
      var ang = (i === 0 ? -0.95 : -2.19) + Math.sin(t * (0.42 + i * 0.13) + i * 1.9) * 0.32;
      var len = Math.max(E.w, E.h) * 1.05;
      var x1 = ox + Math.cos(ang - 0.05) * len, y1 = oy + Math.sin(ang - 0.05) * len;
      var x2 = ox + Math.cos(ang + 0.05) * len, y2 = oy + Math.sin(ang + 0.05) * len;
      var gr = c.createLinearGradient(ox, oy, (x1 + x2) / 2, (y1 + y2) / 2);
      gr.addColorStop(0, 'rgba(' + rgbs[i % rgbs.length] + ',' + (0.14 * Lm).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + rgbs[i % rgbs.length] + ',0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(ox, oy); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill();
    }
    c.restore();
  }

  function auroraCurtains(E, rgbs, Lm) {
    var c = E.ctx, t = E.t;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var b = 0; b < 3; b++) {
      var yBase = E.h * (0.1 + b * 0.08);
      var gr = c.createLinearGradient(0, yBase - 45, 0, yBase + 75);
      gr.addColorStop(0, 'rgba(' + rgbs[b % rgbs.length] + ',0)');
      gr.addColorStop(0.5, 'rgba(' + rgbs[b % rgbs.length] + ',' + (0.13 * Lm).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + rgbs[b % rgbs.length] + ',0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(0, yBase + 75);
      for (var x = 0; x <= E.w + 40; x += 40) {
        var y = yBase + Math.sin(x * 0.008 + t * (0.45 + b * 0.14) + b * 1.8) * 24 + Math.cos(x * 0.017 - t * 0.3) * 10;
        c.lineTo(x, y);
      }
      c.lineTo(E.w, yBase + 95); c.lineTo(0, yBase + 95); c.closePath(); c.fill();
    }
    c.restore();
  }

  function shootingStar(E, st, rgb, Lm) {
    var ss = st.fx.ss || (st.fx.ss = { next: 2.5, t: -1, x: 0, y: 0, vx: 0, vy: 0 });
    if (E.dt && !E.reduced) {
      ss.next -= E.dt;
      if (ss.next <= 0) { ss.t = 0; ss.x = lerp(E.w * 0.1, E.w * 0.8, Math.random()); ss.y = lerp(E.h * 0.04, E.h * 0.22, Math.random()); ss.vx = 280; ss.vy = 95; ss.next = 5 + Math.random() * 6; }
      if (ss.t >= 0) { ss.t += E.dt; ss.x += ss.vx * E.dt; ss.y += ss.vy * E.dt; if (ss.t > 0.7) ss.t = -1; }
    }
    if (ss.t >= 0) {
      var c = E.ctx, a = Math.sin((ss.t / 0.7) * Math.PI) * 0.75 * Lm;
      c.save(); c.globalCompositeOperation = 'lighter';
      var gr = c.createLinearGradient(ss.x, ss.y, ss.x - 65, ss.y - 22);
      gr.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.strokeStyle = gr; c.lineWidth = 2; c.beginPath(); c.moveTo(ss.x, ss.y); c.lineTo(ss.x - 65, ss.y - 22); c.stroke();
      c.restore();
    }
  }

  // Register all 24 new worlds with their manifest palettes & context-specific animated effects
  var NEW_WORLDS = [
    { id: 'las_vegas', name: 'Las Vegas Strip', base: '#0f1222', draw: function (E, st, Lm) {
      var p = PALETTES.las_vegas.map(hexToRgbStr);
      spotlights(E, p, Lm);
      twinkleDots(E, st, 'mq', E.portrait ? 18 : 30, p, { edgesOnly: true, y0: 0.15, y1: 0.82, chase: true, alpha: 0.45 * Lm, seed: 101 });
      driftParticles(E, st, 'fm', 16, [p[2], '255,255,255'], { edgesOnly: true, y0: 0.78, y1: 1.0, vy0: -26, vy1: -10, s0: 2, s1: 4, alpha: 0.28 * Lm, seed: 102 });
    }},
    { id: 'haunted_house', name: 'Haunted Manor', base: '#1c221d', draw: function (E, st, Lm) {
      var p = PALETTES.haunted_house.map(hexToRgbStr);
      softWisps(E, st, 'fog', 8, p[0], { y0: 0.72, y1: 0.98, vx0: 7, vx1: 16, alpha: 0.14 * Lm, add: true, seed: 103 });
      glowPulses(E, st, [[0.14, 0.34, 0.055], [0.86, 0.42, 0.045]], ['255,210,120', p[1]], { flicker: true, alpha: 0.42 * Lm });
      driftParticles(E, st, 'bats', 5, ['18,22,26'], { y0: 0.05, y1: 0.28, vx0: 18, vx1: 38, vy0: -4, vy1: 4, s0: 3, s1: 5, alpha: 0.4, add: false, seed: 104 });
    }},
    { id: 'amusement_park', name: 'Midnight Carnival', base: '#0c1122', draw: function (E, st, Lm) {
      var p = PALETTES.amusement_park.map(hexToRgbStr);
      var c = E.ctx, cx = E.w * 0.12, cy = E.h * 0.42, R = Math.min(E.w, E.h) * 0.16;
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 12; i++) { var a = E.t * 0.35 + i * (6.283 / 12); drawGlow(c, p[i % 2], cx + Math.cos(a) * R, cy + Math.sin(a) * R, 7, 0.38 * Lm); }
      c.restore();
      driftParticles(E, st, 'sp', 18, [p[0], p[1]], { edgesOnly: true, y0: 0.45, y1: 0.95, vy0: -22, vy1: -8, twinkle: true, alpha: 0.38 * Lm, seed: 105 });
      twinkleDots(E, st, 'fw', 8, [p[0], p[1], '255,245,220'], { edgesOnly: true, y0: 0.06, y1: 0.28, s0: 5, s1: 11, f0: 0.6, f1: 1.4, alpha: 0.25 * Lm, seed: 106 });
    }},
    { id: 'gritty_block', name: 'Gritty City Block', base: '#221d18', draw: function (E, st, Lm) {
      var p = PALETTES.gritty_block.map(hexToRgbStr);
      glowPulses(E, st, [[0.1, 0.28, 0.1], [0.9, 0.32, 0.1]], [p[0], p[0]], { flicker: true, alpha: 0.34 * Lm });
      softWisps(E, st, 'stm', 7, '215,210,200', { y0: 0.72, y1: 0.98, vx0: -4, vx1: 8, vy0: -14, vy1: -6, alpha: 0.1 * Lm, add: true, seed: 107 });
      twinkleDots(E, st, 'bk', 12, [p[0], p[2]], { edgesOnly: true, y0: 0.2, y1: 0.6, s0: 4, s1: 8, alpha: 0.22 * Lm, seed: 108 });
    }},
    { id: 'deep_sea', name: 'Abyssal Bioluminescence', base: '#061722', draw: function (E, st, Lm) {
      var p = PALETTES.deep_sea.map(hexToRgbStr);
      driftParticles(E, st, 'plk', E.portrait ? 20 : 32, [p[0], p[2]], { y0: 0.05, y1: 0.98, vx0: -6, vx1: 6, vy0: -10, vy1: 6, twinkle: true, alpha: 0.42 * Lm, seed: 109 });
      driftParticles(E, st, 'bub', 16, [p[0]], { edgesOnly: true, y0: 0.1, y1: 1.0, vy0: -32, vy1: -14, s0: 2, s1: 5, bubble: true, alpha: 0.38 * Lm, seed: 110 });
      glowPulses(E, st, [[0.12, 0.32, 0.07], [0.88, 0.56, 0.07]], [p[2], p[0]], { alpha: 0.28 * Lm });
    }},
    { id: 'volcanic_cavern', name: 'Volcanic Magma Cavern', base: '#221c1b', draw: function (E, st, Lm) {
      var p = PALETTES.volcanic_cavern.map(hexToRgbStr);
      driftParticles(E, st, 'emb', E.portrait ? 22 : 36, [p[1], p[0], '255,220,120'], { edgesOnly: true, y0: 0.25, y1: 1.0, vy0: -42, vy1: -16, sway: 14, twinkle: true, alpha: 0.52 * Lm, seed: 111 });
      glowPulses(E, st, [[0.1, 0.85, 0.14], [0.9, 0.82, 0.14], [0.14, 0.48, 0.08]], [p[0], p[1], p[1]], { alpha: 0.28 * Lm });
    }},
    { id: 'retro_arcade', name: 'Retro 80s Arcade', base: '#140922', draw: function (E, st, Lm) {
      var p = PALETTES.retro_arcade.map(hexToRgbStr);
      twinkleDots(E, st, 'arc', 22, p, { edgesOnly: true, y0: 0.18, y1: 0.86, chase: true, alpha: 0.42 * Lm, seed: 112 });
      glowPulses(E, st, [[0.1, 0.5, 0.09], [0.9, 0.5, 0.09]], [p[1], p[2]], { flicker: true, alpha: 0.26 * Lm });
      driftParticles(E, st, 'dm', 14, [p[0], p[1]], { y0: 0.1, y1: 0.9, vy0: -6, vy1: 6, alpha: 0.24 * Lm, seed: 113 });
    }},
    { id: 'space_nebula', name: 'Deep Space Nebula', base: '#120f21', draw: function (E, st, Lm) {
      var p = PALETTES.space_nebula.map(hexToRgbStr);
      softWisps(E, st, 'neb', 6, p[0], { y0: 0.12, y1: 0.72, vx0: 3, vx1: 8, alpha: 0.1 * Lm, add: true, seed: 114 });
      twinkleDots(E, st, 'str', E.portrait ? 24 : 42, [p[2], p[0], '180,210,255'], { y0: 0.02, y1: 0.85, s0: 1.4, s1: 3.2, alpha: 0.55 * Lm, seed: 115 });
      shootingStar(E, st, p[2], Lm);
    }},
    { id: 'egypt_pyramids', name: 'Egyptian Pyramids at Dusk', base: '#201a22', draw: function (E, st, Lm) {
      var p = PALETTES.egypt_pyramids.map(hexToRgbStr);
      softWisps(E, st, 'snd', 7, p[0], { y0: 0.72, y1: 0.98, vx0: 16, vx1: 30, alpha: 0.1 * Lm, add: true, seed: 116 });
      glowPulses(E, st, [[0.88, 0.74, 0.075], [0.84, 0.76, 0.05]], [p[0], '255,150,70'], { flicker: true, alpha: 0.44 * Lm });
      twinkleDots(E, st, 'est', 18, ['255,245,220', p[0]], { y0: 0.02, y1: 0.36, s0: 1.2, s1: 2.6, alpha: 0.45 * Lm, seed: 117 });
    }},
    { id: 'tiki_night', name: 'Tropical Tiki Night', base: '#081d22', draw: function (E, st, Lm) {
      var p = PALETTES.tiki_night.map(hexToRgbStr);
      if (st.bedC) reflect(E, st, 0.76, 2.2);
      glowPulses(E, st, [[0.11, 0.52, 0.07], [0.89, 0.52, 0.07]], [p[0], p[2]], { flicker: true, alpha: 0.44 * Lm });
      driftParticles(E, st, 'tk', 18, [p[0], '255,230,130'], { edgesOnly: true, y0: 0.35, y1: 0.85, vy0: -20, vy1: -6, twinkle: true, alpha: 0.42 * Lm, seed: 118 });
    }},
    { id: 'cyber_highway', name: 'Cyberpunk Highway', base: '#151122', draw: function (E, st, Lm) {
      var p = PALETTES.cyber_highway.map(hexToRgbStr);
      lightStreaks(E, st, 'ch', 12, [p[0], p[1]], { yTop: 0.52, alpha: 0.36 * Lm, seed: 119 });
      rain(E, st, E.portrait ? 55 : 100, 0.13 * Lm, 14);
      glowPulses(E, st, [[0.1, 0.3, 0.08], [0.9, 0.32, 0.08]], [p[0], p[1]], { alpha: 0.22 * Lm });
    }},
    { id: 'rainforest_ruins', name: 'Rainforest Ruins', base: '#1c221d', draw: function (E, st, Lm) {
      var p = PALETTES.rainforest_ruins.map(hexToRgbStr);
      softWisps(E, st, 'rm', 7, p[0], { y0: 0.48, y1: 0.94, vx0: 5, vx1: 12, alpha: 0.12 * Lm, add: true, seed: 120 });
      driftParticles(E, st, 'rff', 20, [p[2], '190,255,150'], { edgesOnly: true, y0: 0.2, y1: 0.9, vy0: -10, vy1: 10, twinkle: true, alpha: 0.45 * Lm, seed: 121 });
    }},
    { id: 'arctic_aurora', name: 'Arctic Aurora', base: '#101722', draw: function (E, st, Lm) {
      var p = PALETTES.arctic_aurora.map(hexToRgbStr);
      auroraCurtains(E, p, Lm);
      driftParticles(E, st, 'asnw', E.portrait ? 24 : 40, [p[2]], { y0: 0, y1: 1, vx0: -10, vx1: 14, vy0: 14, vy1: 32, s0: 1.5, s1: 3.5, alpha: 0.36 * Lm, seed: 122 });
    }},
    { id: 'medieval_tavern', name: 'Medieval Tavern', base: '#221508', draw: function (E, st, Lm) {
      var p = PALETTES.medieval_tavern.map(hexToRgbStr);
      glowPulses(E, st, [[0.11, 0.62, 0.11], [0.89, 0.56, 0.09], [0.16, 0.36, 0.05]], [p[0], p[2], p[2]], { flicker: true, alpha: 0.42 * Lm });
      driftParticles(E, st, 'tdm', 18, [p[2], p[0]], { y0: 0.2, y1: 0.92, vy0: -10, vy1: -2, alpha: 0.3 * Lm, seed: 123 });
    }},
    { id: 'steampunk_clocktower', name: 'Steampunk Clocktower', base: '#221e1c', draw: function (E, st, Lm) {
      var p = PALETTES.steampunk_clocktower.map(hexToRgbStr);
      var c = E.ctx, gx = E.w * 0.12, gy = E.h * 0.36, gr = Math.min(E.w, E.h) * 0.08;
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(' + p[0] + ',' + (0.24 * Lm).toFixed(3) + ')'; c.lineWidth = 2;
      c.translate(gx, gy); c.rotate(E.t * 0.22); c.beginPath(); c.arc(0, 0, gr, 0, 6.283); c.stroke();
      for (var i = 0; i < 8; i++) { var a = i * 0.785; c.beginPath(); c.moveTo(Math.cos(a) * gr * 0.75, Math.sin(a) * gr * 0.75); c.lineTo(Math.cos(a) * gr * 1.15, Math.sin(a) * gr * 1.15); c.stroke(); }
      c.restore();
      softWisps(E, st, 'spst', 6, '235,235,240', { y0: 0.4, y1: 0.85, vx0: -10, vx1: -3, vy0: -18, vy1: -8, alpha: 0.11 * Lm, add: true, seed: 124 });
      twinkleDots(E, st, 'spl', 10, [p[0], p[1]], { edgesOnly: true, y0: 0.2, y1: 0.8, alpha: 0.38 * Lm, seed: 125 });
    }},
    { id: 'wild_west_town', name: 'Wild West Ghost Town', base: '#221521', draw: function (E, st, Lm) {
      var p = PALETTES.wild_west_town.map(hexToRgbStr);
      softWisps(E, st, 'wwd', 7, p[1], { y0: 0.74, y1: 0.98, vx0: 14, vx1: 28, alpha: 0.1 * Lm, add: true, seed: 126 });
      glowPulses(E, st, [[0.14, 0.54, 0.065], [0.86, 0.58, 0.055]], [p[0], '255,205,125'], { flicker: true, alpha: 0.38 * Lm });
    }},
    { id: 'sunken_galleon', name: 'Sunken Galleon', base: '#0a2120', draw: function (E, st, Lm) {
      var p = PALETTES.sunken_galleon.map(hexToRgbStr);
      driftParticles(E, st, 'sgb', 18, ['175,235,230'], { edgesOnly: true, y0: 0.08, y1: 1.0, vy0: -28, vy1: -12, s0: 2, s1: 4.5, bubble: true, alpha: 0.36 * Lm, seed: 127 });
      driftParticles(E, st, 'sgs', 16, [p[1], p[0]], { y0: 0.1, y1: 0.95, vx0: -8, vx1: 8, vy0: -4, vy1: 6, alpha: 0.24 * Lm, seed: 128 });
      glowPulses(E, st, [[0.86, 0.44, 0.08]], [p[2]], { alpha: 0.38 * Lm });
    }},
    { id: 'mushroom_forest', name: 'Enchanted Mushroom Forest', base: '#0d1222', draw: function (E, st, Lm) {
      var p = PALETTES.mushroom_forest.map(hexToRgbStr);
      driftParticles(E, st, 'msp', E.portrait ? 22 : 34, [p[0], p[1]], { y0: 0.15, y1: 0.98, vy0: -18, vy1: -6, sway: 12, twinkle: true, alpha: 0.46 * Lm, seed: 129 });
      glowPulses(E, st, [[0.12, 0.68, 0.09], [0.88, 0.64, 0.09], [0.16, 0.44, 0.06]], [p[0], p[1], p[0]], { alpha: 0.3 * Lm });
    }},
    { id: 'venetian_canal', name: 'Venetian Canal at Night', base: '#182220', draw: function (E, st, Lm) {
      var p = PALETTES.venetian_canal.map(hexToRgbStr);
      if (st.bedC) reflect(E, st, 0.68, 2.4);
      glowPulses(E, st, [[0.11, 0.38, 0.065], [0.89, 0.4, 0.065], [0.84, 0.62, 0.05]], [p[1], p[2], p[1]], { flicker: true, alpha: 0.38 * Lm });
    }},
    { id: 'retro_drive_in', name: 'Retro Drive-In', base: '#121722', draw: function (E, st, Lm) {
      var p = PALETTES.retro_drive_in.map(hexToRgbStr);
      var c = E.ctx, fl = 0.8 + 0.2 * Math.sin(E.t * 17) * Math.cos(E.t * 9);
      c.save(); c.globalCompositeOperation = 'lighter';
      var gr = c.createLinearGradient(E.w * 0.96, E.h * 0.72, E.w * 0.74, E.h * 0.28);
      gr.addColorStop(0, 'rgba(' + p[1] + ',' + (0.14 * fl * Lm).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + p[1] + ',0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(E.w * 0.96, E.h * 0.72); c.lineTo(E.w * 0.72, E.h * 0.22); c.lineTo(E.w * 0.86, E.h * 0.38); c.closePath(); c.fill();
      c.restore();
      twinkleDots(E, st, 'din', 12, [p[0], p[1]], { edgesOnly: true, y0: 0.35, y1: 0.75, chase: true, alpha: 0.38 * Lm, seed: 130 });
      driftParticles(E, st, 'dff', 14, ['230,255,150'], { edgesOnly: true, y0: 0.45, y1: 0.92, vy0: -8, vy1: 8, twinkle: true, alpha: 0.36 * Lm, seed: 131 });
    }},
    { id: 'alien_crystal_desert', name: 'Alien Crystal Desert', base: '#141222', draw: function (E, st, Lm) {
      var p = PALETTES.alien_crystal_desert.map(hexToRgbStr);
      glowPulses(E, st, [[0.12, 0.62, 0.1], [0.88, 0.58, 0.1], [0.16, 0.42, 0.06], [0.84, 0.4, 0.06]], [p[0], p[2], p[2], p[0]], { alpha: 0.34 * Lm });
      driftParticles(E, st, 'acd', 22, [p[0], p[2]], { y0: 0.15, y1: 0.95, vy0: -14, vy1: -4, twinkle: true, alpha: 0.42 * Lm, seed: 132 });
    }},
    { id: 'rooftop_jazz', name: 'Rooftop Jazz Lounge', base: '#1d1822', draw: function (E, st, Lm) {
      var p = PALETTES.rooftop_jazz.map(hexToRgbStr);
      twinkleDots(E, st, 'rjl', 18, [p[1], '255,235,190'], { y0: 0.04, y1: 0.24, s0: 2.5, s1: 5, alpha: 0.48 * Lm, seed: 133 });
      softWisps(E, st, 'rjs', 6, '220,210,225', { y0: 0.5, y1: 0.92, vx0: 5, vx1: 12, vy0: -10, vy1: -4, alpha: 0.09 * Lm, add: true, seed: 134 });
      glowPulses(E, st, [[0.12, 0.72, 0.07], [0.88, 0.72, 0.07]], [p[1], p[0]], { alpha: 0.32 * Lm });
    }},
    { id: 'alpine_chalet', name: 'Alpine Snowstorm Chalet', base: '#0a1522', draw: function (E, st, Lm) {
      var p = PALETTES.alpine_chalet.map(hexToRgbStr);
      driftParticles(E, st, 'ach', E.portrait ? 28 : 48, [p[2]], { y0: 0, y1: 1, vx0: 10, vx1: 28, vy0: 18, vy1: 40, s0: 1.5, s1: 3.8, alpha: 0.42 * Lm, seed: 135 });
      glowPulses(E, st, [[0.14, 0.6, 0.07], [0.86, 0.62, 0.07]], [p[1], p[1]], { flicker: true, alpha: 0.38 * Lm });
      softWisps(E, st, 'acsm', 4, p[2], { y0: 0.18, y1: 0.42, vx0: 10, vx1: 20, vy0: -8, vy1: -3, alpha: 0.09 * Lm, add: true, seed: 136 });
    }},
    { id: 'synthwave_canyon', name: 'Synthwave Canyon', base: '#130822', draw: function (E, st, Lm) {
      var p = PALETTES.synthwave_canyon.map(hexToRgbStr);
      lightStreaks(E, st, 'swc', 12, [p[1], p[0]], { yTop: 0.56, alpha: 0.38 * Lm, seed: 137 });
      twinkleDots(E, st, 'sws', 22, ['255,245,255', p[1], p[0]], { y0: 0.02, y1: 0.38, s0: 1.2, s1: 2.8, alpha: 0.45 * Lm, seed: 138 });
    }}
  ];

  for (var wi = 0; wi < NEW_WORLDS.length; wi++) {
    LIGHT[NEW_WORLDS[wi].id] = 1;
    register(painted(NEW_WORLDS[wi]));
  }

  if (typeof module !== 'undefined') module.exports = root.LotrisBG;

})(typeof window !== 'undefined' ? window : this);
