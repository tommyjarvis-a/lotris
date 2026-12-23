/* LoTris title screen v1.7.0 — Concept 05C Holiday Console Monolith (St. Petersburg Winter).
   Handles title / worlds / options / how-to-play / about / credits views, live BEST & mute sync,
   and the falling snow + frosted-glass tetromino sky canvas. Loaded after glue.js. */
(function () {
  'use strict';
  const ov = document.getElementById('startOverlay');
  const cv = document.getElementById('tvFx');
  if (!ov || !cv) return;

  const views = {};
  ov.querySelectorAll('.tv-view').forEach(function (el) { views[el.dataset.v] = el; });
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  /* ---------------- views + keyboard/touch navigation ---------------- */
  let view = 'title', cur = 0, kbd = false, howtoReturn = 'title';
  const $ = function (id) { return document.getElementById(id); };
  const musicVol = $('tvMusicVol'), sfxVol = $('tvSfxVol'), musicOut = $('tvMusicVolOut'), sfxOut = $('tvSfxVolOut');
  const verEl = $('tvVersion');
  const titleVerTag = $('titleVerTag');
  const titleBestEl = $('titleBest');
  const muteBtn = $('titleMuteBtn');
  const topbar = ov.querySelector('.tv-topbar');
  const worldsGrid = $('worldsGrid');
  const worldsAutoBtn = $('worldsAutoBtn');
  const worldsBadge = $('titleWorldsBadge');

  if (typeof LOTRIS_VERSION !== 'undefined') {
    if (verEl) verEl.textContent = 'LoTris <3  v' + LOTRIS_VERSION;
    if (titleVerTag) titleVerTag.textContent = 'v' + LOTRIS_VERSION;
  }

  /* ---- Live BEST score sync ---- */
  function syncBest(val) {
    if (!titleBestEl) return;
    let n = Number(val);
    if (!isFinite(n)) {
      try { n = Number(localStorage.getItem('neonstack.best') || 0); } catch (e) { n = 0; }
    }
    if (!isFinite(n) || n < 0) n = 0;
    titleBestEl.textContent = Math.floor(n).toLocaleString();
  }
  window.lotrisTitleSyncBest = syncBest;
  syncBest();

  /* ---- Live mute button sync ---- */
  function syncMute(muted) {
    if (!muteBtn) return;
    let m = muted;
    if (typeof m !== 'boolean') {
      try { m = !!(typeof audio !== 'undefined' && audio.isMuted && audio.isMuted()); } catch (e) { m = false; }
    }
    muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
    muteBtn.setAttribute('aria-label', m ? 'Unmute audio' : 'Mute audio');
  }
  window.lotrisTitleSyncMute = syncMute;
  syncMute();

  if (topbar) {
    topbar.addEventListener('click', function (e) { e.stopPropagation(); });
  }
  if (muteBtn) {
    muteBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      try {
        if (typeof audio !== 'undefined' && audio.toggleMute) {
          const m = audio.toggleMute();
          syncMute(m);
        }
      } catch (err) {}
    });
  }

  /* ---- 30 Worlds picker sync ---- */
  function syncWorldsSelection() {
    if (!worldsGrid && !worldsAutoBtn) return;
    const mode = (typeof LotrisBG !== 'undefined' && LotrisBG.getMode) ? LotrisBG.getMode() : 'auto';
    if (worldsAutoBtn) {
      const isAuto = mode === 'auto';
      worldsAutoBtn.classList.toggle('on', isAuto);
      worldsAutoBtn.setAttribute('aria-pressed', isAuto ? 'true' : 'false');
    }
    if (worldsGrid) {
      worldsGrid.querySelectorAll('.tv-world-card').forEach(function (card) {
        const on = card.dataset.world === mode;
        card.classList.toggle('on', on);
        card.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const bgSelect = $('bgSelect');
    if (bgSelect && bgSelect.value !== mode) bgSelect.value = mode;
  }

  function selectWorld(id) {
    if (typeof LotrisBG !== 'undefined' && LotrisBG.setMode) {
      LotrisBG.setMode(id);
    }
    syncWorldsSelection();
  }

  function buildWorldsList() {
    if (!worldsGrid || typeof LotrisBG === 'undefined' || !LotrisBG.list) return;
    const list = LotrisBG.list();
    if (worldsBadge) worldsBadge.textContent = String(list.length);
    worldsGrid.textContent = '';
    list.forEach(function (scene, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tv-world-card';
      btn.dataset.world = scene.id;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');

      const sw = document.createElement('span');
      sw.className = 'tv-world-swatch';
      const col = (scene.palette && (scene.palette.accent || scene.palette.primary)) || '#2ee8ff';
      sw.style.background = col;
      sw.style.color = col;

      const num = document.createElement('span');
      num.className = 'tv-world-num';
      num.textContent = String(idx + 1).padStart(2, '0');

      const nm = document.createElement('span');
      nm.className = 'tv-world-name';
      nm.textContent = scene.name;

      btn.appendChild(sw);
      btn.appendChild(num);
      btn.appendChild(nm);
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        selectWorld(scene.id);
      });
      worldsGrid.appendChild(btn);
    });
    syncWorldsSelection();
  }

  if (worldsAutoBtn) {
    worldsAutoBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      selectWorld('auto');
    });
  }
  const bgSelectEl = $('bgSelect');
  if (bgSelectEl) {
    bgSelectEl.addEventListener('change', function () { syncWorldsSelection(); });
  }
  buildWorldsList();

  function items() {
    switch (view) {
      case 'title': return Array.from(views.title.querySelectorAll('.tv-menu .tv-btn'));
      case 'worlds': return [worldsAutoBtn, views.worlds.querySelector('[data-act=back]')].filter(Boolean);
      case 'setup': return [$('suPlay'), views.setup.querySelector('[data-act=back]')].filter(Boolean);
      case 'options': return [$('scoreSelect'), $('levelSelect'), $('bgSelect'), musicVol, sfxVol, $('perfBg'), $('perfFx'), views.options.querySelector('[data-act=howto]'), views.options.querySelector('[data-act=about]'), views.options.querySelector('[data-act=back]')].filter(Boolean);
      case 'about': return [views.about.querySelector('[data-act=back]')];
      default: return [views[view].querySelector('[data-act=back]')];
    }
  }
  function paintCursor() {
    ov.querySelectorAll('.tv-btn.cur, .cursor-ring').forEach(function (e) { e.classList.remove('cur', 'cursor-ring'); });
    if (!kbd) return;
    const it = items()[cur];
    if (!it) return;
    it.classList.add(it.classList.contains('tv-btn') ? 'cur' : 'cursor-ring');
    if (it.focus && (it.tagName === 'INPUT' || it.tagName === 'BUTTON' || it.tagName === 'SELECT')) { try { it.focus({ preventScroll: false }); } catch (e) {} }
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (it.scrollIntoView) it.scrollIntoView({ block: 'nearest' });
  }
  function syncSliders() {
    try {
      const st = audio.status();
      musicVol.value = String(Math.round(st.music * 100));
      sfxVol.value = String(Math.round(st.sfx * 100));
      musicOut.textContent = musicVol.value;
      sfxOut.textContent = sfxVol.value;
    } catch (e) {}
  }
  function setView(v) {
    if (!views[v]) return;
    if (v === 'howto') howtoReturn = (view === 'options') ? 'options' : 'title';
    view = v; cur = 0; kbd = false;
    ov.dataset.view = v;
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    if (v === 'options') syncSliders();
    if (v === 'worlds') {
      if (worldsGrid && !worldsGrid.children.length) buildWorldsList();
      syncWorldsSelection();
    }
    if (v === 'title') { syncBest(); syncMute(); }
    paintCursor();
    update();
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
  }
  function back() {
    if (view === 'howto') setView(howtoReturn);
    else if (view === 'about') setView('options');
    else if (view === 'setup') { if (window.lotrisMusic) window.lotrisMusic.endPreview(); setView('title'); }
    else setView('title');
  }
  function act(name) {
    if (name === 'start') { if (window.lotrisOpenSetup) window.lotrisOpenSetup(); else startGame(); }   // v1.8.0: START GAME opens Level + Music Select
    else if (name === 'play') { if (window.lotrisSetupPlay) window.lotrisSetupPlay(); else startGame(); }
    else if (name === 'back') back();
    else setView(name);
  }

  Object.keys(views).forEach(function (name) {
    views[name].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (btn && views[name].contains(btn)) { e.stopPropagation(); act(btn.dataset.act); return; }
      if (name !== 'title') e.stopPropagation();
    });
  });

  if (musicVol) musicVol.addEventListener('input', function () { audio.setMusicVolume(Number(musicVol.value) / 100); musicOut.textContent = musicVol.value; });
  if (sfxVol) sfxVol.addEventListener('input', function () { audio.setSfxVolume(Number(sfxVol.value) / 100); sfxOut.textContent = sfxVol.value; });

  function stepGroup(group, delta) {
    const btns = Array.from(group.querySelectorAll('.opt'));
    if (!btns.length) return;
    let i = btns.findIndex(function (b) { return b.classList.contains('on'); });
    if (i < 0) i = 0;
    const wrap = group.id === 'scoreSelect';
    let n = i + delta;
    n = wrap ? (n + btns.length) % btns.length : Math.max(0, Math.min(btns.length - 1, n));
    if (n !== i) btns[n].click();
  }

  window.lotrisTitleSetView = function (v) { setView(v); };
  window.lotrisTitleView = function () { return view; };
  window.lotrisTitleKey = function (key) {
    const k = key.length === 1 ? key.toLowerCase() : key;
    const list = items();
    switch (k) {
      case 'Escape': case 'Backspace':
        if (view !== 'title') { back(); return true; }
        return false;
      case 'ArrowUp': case 'w':
        kbd = true; cur = (cur - 1 + list.length) % list.length; paintCursor(); return true;
      case 'ArrowDown': case 's':
        kbd = true; cur = (cur + 1) % list.length; paintCursor(); return true;
      case 'ArrowLeft': case 'a': case 'ArrowRight': case 'd': {
        const d = (k === 'ArrowLeft' || k === 'a') ? -1 : 1;
        const it = list[cur];
        if (view === 'options' && it) {
          kbd = true;
          if (it.classList && it.classList.contains('opt-group')) stepGroup(it, d);
          else if (it.type === 'range') {
            const lo = Number(it.min), hi = Number(it.max), st = (it.id === 'tvMusicVol' || it.id === 'tvSfxVol') ? 5 : (Number(it.step) || 1);
            it.value = String(Math.max(lo, Math.min(hi, Number(it.value) + d * st)));
            it.dispatchEvent(new Event('input', { bubbles: true }));
          } else if (it.classList && it.classList.contains('tv-switch')) it.click();
          paintCursor();
        }
        return true;
      }
      case 'Enter': case ' ': {
        const it = list[cur];
        if (it && it.dataset && it.dataset.act) { act(it.dataset.act); return true; }
        if (it && it.tagName === 'BUTTON' && view !== 'title') { it.click(); return true; }
        if (view === 'title') { if (window.lotrisOpenSetup) window.lotrisOpenSetup(); else startGame(); return true; }
        if (view === 'setup' && (!it || it.id === 'suPlay')) { if (window.lotrisSetupPlay) window.lotrisSetupPlay(); return true; }
        return true;
      }
      default:
        return false;
    }
  };

  /* ---------------- St. Petersburg Winter sky: falling snow + frosted-glass tetrominoes ---------------- */
  const ctx = cv.getContext('2d');
  const SHAPES = [
    { name: 'T', cells: [[1, 0], [0, 1], [1, 1], [2, 1]], fill: 'rgba(166, 110, 255, 0.20)', stroke: 'rgba(206, 174, 255, 0.88)', glow: 'rgba(166, 110, 255, 0.65)' },
    { name: 'L', cells: [[0, 0], [0, 1], [0, 2], [1, 2]], fill: 'rgba(84, 240, 200, 0.18)', stroke: 'rgba(155, 255, 232, 0.86)', glow: 'rgba(72, 235, 198, 0.62)' },
    { name: 'J', cells: [[1, 0], [1, 1], [1, 2], [0, 2]], fill: 'rgba(92, 168, 255, 0.20)', stroke: 'rgba(176, 218, 255, 0.88)', glow: 'rgba(92, 168, 255, 0.65)' },
    { name: 'S', cells: [[1, 0], [2, 0], [0, 1], [1, 1]], fill: 'rgba(74, 238, 178, 0.18)', stroke: 'rgba(166, 255, 220, 0.85)', glow: 'rgba(74, 238, 178, 0.58)' },
    { name: 'Z', cells: [[0, 0], [1, 0], [1, 1], [2, 1]], fill: 'rgba(240, 118, 198, 0.18)', stroke: 'rgba(255, 184, 230, 0.85)', glow: 'rgba(240, 118, 198, 0.58)' },
    { name: 'O', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], fill: 'rgba(255, 212, 118, 0.17)', stroke: 'rgba(255, 234, 178, 0.86)', glow: 'rgba(255, 204, 102, 0.56)' },
    { name: 'I', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], fill: 'rgba(66, 232, 255, 0.18)', stroke: 'rgba(168, 246, 255, 0.88)', glow: 'rgba(66, 232, 255, 0.65)' }
  ];

  let W = 0, H = 0, dpr = 1, flakes = [], blocks = [], seed = 17;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

  function spawnFlake(initial) {
    const tier = rnd();
    const far = tier < 0.55;
    const near = tier > 0.90;
    const r = far ? (0.7 + rnd() * 0.9) : near ? (2.2 + rnd() * 1.4) : (1.2 + rnd() * 1.1);
    const vy = far ? (14 + rnd() * 14) : near ? (36 + rnd() * 20) : (22 + rnd() * 16);
    const alpha = far ? (0.22 + rnd() * 0.25) : near ? (0.48 + rnd() * 0.28) : (0.35 + rnd() * 0.32);
    return {
      x: rnd() * W,
      y: initial ? rnd() * H : -8 - rnd() * 30,
      r: r,
      vy: vy,
      vx: -6 + rnd() * 12,
      phase: rnd() * Math.PI * 2,
      sway: 6 + rnd() * 14,
      swayFreq: 0.45 + rnd() * 0.65,
      alpha: alpha,
      warm: near && rnd() < 0.35
    };
  }

  function populate() {
    seed = 17;
    const mobile = W < 760 || H > W * 1.15;
    const flakeCount = mobile ? 62 : 92;
    flakes = [];
    for (let i = 0; i < flakeCount; i++) flakes.push(spawnFlake(true));

    // Curated sky positions matching Concept 05C: floating frosted-glass tetrominoes framing the winter cathedral
    const anchors = mobile
      ? [
          { sh: 0, xr: 0.16, yr: 0.27, sz: 14, rot: -0.18, a: 0.86 },
          { sh: 1, xr: 0.84, yr: 0.27, sz: 16, rot: 0.14, a: 0.90 },
          { sh: 2, xr: 0.12, yr: 0.43, sz: 11, rot: 0.22, a: 0.70 },
          { sh: 4, xr: 0.88, yr: 0.41, sz: 11, rot: -0.15, a: 0.70 }
        ]
      : [
          { sh: 0, xr: 0.35, yr: 0.28, sz: 18, rot: -0.16, a: 0.88 },
          { sh: 1, xr: 0.82, yr: 0.31, sz: 22, rot: 0.10, a: 0.92 },
          { sh: 2, xr: 0.42, yr: 0.45, sz: 13, rot: 0.22, a: 0.74 },
          { sh: 3, xr: 0.49, yr: 0.20, sz: 13, rot: -0.12, a: 0.70 },
          { sh: 4, xr: 0.90, yr: 0.22, sz: 14, rot: 0.18, a: 0.76 },
          { sh: 5, xr: 0.56, yr: 0.15, sz: 11, rot: -0.08, a: 0.60 },
          { sh: 6, xr: 0.74, yr: 0.18, sz: 12, rot: 0.12, a: 0.64 }
        ];

    blocks = anchors.map(function (b, idx) {
      return {
        shape: SHAPES[b.sh],
        baseX: b.xr * W,
        baseY: b.yr * H,
        x: b.xr * W,
        y: b.yr * H,
        size: b.sz,
        rot: b.rot,
        rotAmp: 0.06 + (idx % 3) * 0.025,
        bobAmp: 7 + (idx % 4) * 3.5,
        driftAmp: 9 + (idx % 3) * 4,
        freq: 0.28 + (idx % 5) * 0.07,
        phase: idx * 1.15,
        alpha: b.a
      };
    });
  }

  function resize() {
    W = ov.clientWidth || window.innerWidth;
    H = ov.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(W * dpr));
    cv.height = Math.max(1, Math.round(H * dpr));
    populate();
    if (isStatic() && overlayOpen() && view === 'title') drawStatic();
  }

  function drawGlassCell(size, fill, stroke, glow) {
    const pad = 1.2;
    const w = size - pad * 2;
    const r = Math.max(2, size * 0.18);

    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-w / 2, -w / 2, w, w, r);
    else ctx.rect(-w / 2, -w / 2, w, w);

    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = size * 0.75;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    // Crisp luminous frosted edge
    ctx.lineWidth = Math.max(1.1, size * 0.075);
    ctx.strokeStyle = stroke;
    ctx.stroke();

    // Subtle top-left crystal specular highlight
    ctx.beginPath();
    const inset = w * 0.18;
    ctx.moveTo(-w / 2 + inset, -w / 2 + inset * 0.75);
    ctx.lineTo(w / 2 - inset, -w / 2 + inset * 0.75);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(0.8, size * 0.055);
    ctx.stroke();
  }

  function drawTetromino(b, tSec) {
    const x = b.baseX + Math.sin(tSec * b.freq * 0.8 + b.phase) * b.driftAmp;
    const y = b.baseY + Math.cos(tSec * b.freq + b.phase) * b.bobAmp;
    const rot = b.rot + Math.sin(tSec * b.freq * 0.65 + b.phase) * b.rotAmp;
    const cells = b.shape.cells;

    let minX = 99, maxX = -99, minY = 99, maxY = -99;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i][0] < minX) minX = cells[i][0];
      if (cells[i][0] > maxX) maxX = cells[i][0];
      if (cells[i][1] < minY) minY = cells[i][1];
      if (cells[i][1] > maxY) maxY = cells[i][1];
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = b.alpha;
    for (let i = 0; i < cells.length; i++) {
      ctx.save();
      ctx.translate((cells[i][0] - cx) * b.size, (cells[i][1] - cy) * b.size);
      drawGlassCell(b.size, b.shape.fill, b.shape.stroke, b.shape.glow);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawScene(tSec) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Frosted-glass drifting tetrominoes in the sky
    for (let i = 0; i < blocks.length; i++) {
      drawTetromino(blocks[i], tSec);
    }

    // 2. Gentle falling snow
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = f.warm
        ? 'rgba(255, 236, 198, ' + f.alpha.toFixed(3) + ')'
        : 'rgba(232, 244, 255, ' + f.alpha.toFixed(3) + ')';
      ctx.fill();
    }
  }

  function drawStatic() {
    drawScene(0);
  }

  let raf = 0, last = 0, elapsed = 0, manual = false, forceReduced = null;
  const stat = { frames: 0, sum: 0, max: 0, samples: [] };
  function isStatic() { return forceReduced !== null ? forceReduced : reduceMq.matches; }
  function overlayOpen() { return !ov.classList.contains('hidden'); }

  function frame(ts, dt) {
    const t0 = performance.now();
    elapsed += dt;

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(elapsed * f.swayFreq + f.phase) * f.sway) * dt;
      if (f.y > H + 10) {
        flakes[i] = spawnFlake(false);
      } else if (f.x < -12) {
        f.x = W + 10;
      } else if (f.x > W + 12) {
        f.x = -10;
      }
    }

    drawScene(elapsed);

    const ms = performance.now() - t0;
    stat.frames++; stat.sum += ms; if (ms > stat.max) stat.max = ms;
    if (stat.samples.length < 300) stat.samples.push(ms);
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (ts - last < 30) return;   // ~30 fps gentle winter sky
    const dt = Math.min(ts - last, 100) / 1000;
    last = ts;
    frame(ts, dt);
  }

  function update() {
    const run = !manual && overlayOpen() && view === 'title' && !document.hidden && !isStatic();
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (isStatic() && overlayOpen() && view === 'title') { drawStatic(); }
    else if (!overlayOpen() || view !== 'title') { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); }
  }

  document.addEventListener('visibilitychange', update);
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', update);
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  new MutationObserver(function () {
    if (overlayOpen()) {
      if (view !== 'title') setView('title');
      syncBest();
      syncMute();
      resize();
    }
    update();
  }).observe(ov, { attributes: true, attributeFilter: ['class'] });

  setView('title');
  resize();
  update();

  window.lotrisTitle = {
    get view() { return view; },
    setView: setView,
    isRunning: function () { return raf !== 0; },
    syncBest: syncBest,
    syncMute: syncMute,
    syncWorlds: syncWorldsSelection,
    stats: function () {
      const s = stat.samples.slice().sort(function (a, b) { return a - b; });
      return { frames: stat.frames, avgMs: stat.frames ? stat.sum / stat.frames : 0, maxMs: stat.max, p95Ms: s.length ? s[Math.floor(s.length * 0.95)] : 0, flakes: flakes.length, blocks: blocks.length };
    },
    resetStats: function () { stat.frames = 0; stat.sum = 0; stat.max = 0; stat.samples = []; },
    setReducedMotion: function (v) { forceReduced = v; update(); },
    setManual: function (m) { manual = m; update(); },
    step: function (ms) { frame(0, ms / 1000); }
  };
})();
