/* LoTris title v2 (mockup): title / options / how-to-play / credits views, plus the light rain + falling blocks canvas.
   Loaded after glue.js. It reuses the existing globals (audio, startGame, LotrisMenu) and the existing option elements, so settings keep their storage. */
(function () {
  'use strict';
  const ov = document.getElementById('startOverlay');
  const cv = document.getElementById('tvFx');
  if (!ov || !cv) return;
  const views = {};
  ov.querySelectorAll('.tv-view').forEach(function (el) { views[el.dataset.v] = el; });
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  /* ---------------- views + keyboard/touch navigation ---------------- */
  let view = 'title', cur = 0, kbd = false;
  const $ = function (id) { return document.getElementById(id); };
  const musicVol = $('tvMusicVol'), sfxVol = $('tvSfxVol'), musicOut = $('tvMusicVolOut'), sfxOut = $('tvSfxVolOut');
  const verEl = $('tvVersion');
  if (verEl && typeof LOTRIS_VERSION !== 'undefined') verEl.textContent = 'LoTris <3  v' + LOTRIS_VERSION;

  function items() {
    switch (view) {
      case 'title': return Array.from(views.title.querySelectorAll('.tv-btn'));
      case 'options': return [$('scoreSelect'), $('levelSelect'), musicVol, sfxVol, $('perfBg'), $('perfFx'), views.options.querySelector('[data-act=howto]'), views.options.querySelector('[data-act=about]'), views.options.querySelector('[data-act=back]')];
      case 'about': return [$('aboutVersion')].concat($('devOpen') && !$('devOpen').hidden ? [$('devOpen')] : [], [views.about.querySelector('[data-act=back]')]);
      case 'dev': return Array.from($('devList').querySelectorAll('input[type=range], button.tv-switch')).concat([$('devReset'), $('devCopy'), views.dev.querySelector('[data-act=back]')]);
      default: return [views[view].querySelector('[data-act=back]')];
    }
  }
  function paintCursor() {
    ov.querySelectorAll('.tv-btn.cur, .cursor-ring').forEach(function (e) { e.classList.remove('cur', 'cursor-ring'); });
    if (!kbd) return;
    const it = items()[cur];
    if (!it) return;
    it.classList.add(it.classList.contains('tv-btn') ? 'cur' : 'cursor-ring');
    if (it.focus && (it.tagName === 'INPUT' || it.tagName === 'BUTTON')) { try { it.focus({ preventScroll: false }); } catch (e) {} }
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
    view = v; cur = 0; kbd = false;
    ov.dataset.view = v;
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== v; });
    if (v === 'options') syncSliders();
    paintCursor();
    update();   // v1.4.1 (L-2): the drifting blocks and rain belong to the title view only: stop them (and clear the canvas) behind the see-through panels
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
  }
  function back() { setView(view === 'howto' || view === 'about' ? 'options' : view === 'dev' ? 'about' : 'title'); }
  function act(name) {
    if (name === 'start') startGame();
    else if (name === 'back') back();
    else setView(name);
  }

  // Buttons with data-act act here. Sub screens swallow every click, so a tap on them never reaches the old
  // "tap anywhere on the overlay to start" listener; on the title view only the menu buttons are swallowed.
  Object.keys(views).forEach(function (name) {
    views[name].addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (btn && views[name].contains(btn)) { e.stopPropagation(); act(btn.dataset.act); return; }
      if (name !== 'title') e.stopPropagation();
    });
  });

  // sliders: same audio calls and storage as the pause menu sliders
  musicVol.addEventListener('input', function () { audio.setMusicVolume(Number(musicVol.value) / 100); musicOut.textContent = musicVol.value; });
  sfxVol.addEventListener('input', function () { audio.setSfxVolume(Number(sfxVol.value) / 100); sfxOut.textContent = sfxVol.value; });

  function stepGroup(group, delta) {
    const btns = Array.from(group.querySelectorAll('.opt'));
    if (!btns.length) return;
    let i = btns.findIndex(function (b) { return b.classList.contains('on'); });
    if (i < 0) i = 0;
    const wrap = group.id === 'scoreSelect';
    let n = i + delta;
    n = wrap ? (n + btns.length) % btns.length : Math.max(0, Math.min(btns.length - 1, n));
    if (n !== i) btns[n].click();   // the existing glue.js click handler saves the option and re-renders
  }

  // glue.js calls this for every key on the title screen; return true to say "handled"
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
        if ((view === 'options' || view === 'dev') && it) {
          kbd = true;
          if (it.classList && it.classList.contains('opt-group')) stepGroup(it, d);
          else if (it.type === 'range') {
            const lo = Number(it.min), hi = Number(it.max), st = (it.id === 'tvMusicVol' || it.id === 'tvSfxVol') ? 5 : (Number(it.step) || 1);   // volume sliders keep their +-5; the developer sliders step by their own step
            it.value = String(Math.max(lo, Math.min(hi, Number(it.value) + d * st)));
            it.dispatchEvent(new Event('input', { bubbles: true }));
          } else if (it.classList && it.classList.contains('tv-switch')) it.click();   // switches toggle (or cycle, like Spawn) on Left / Right
          paintCursor();
        }
        return true;
      }
      case 'Enter': case ' ': {
        const it = list[cur];
        if (it && it.dataset && it.dataset.act) { act(it.dataset.act); return true; }
        if (it && it.tagName === 'BUTTON' && view !== 'title') { it.click(); return true; }   // a switch, the version number, Reset, Copy
        if (view === 'title') { startGame(); return true; }
        return true;
      }
      default:
        return false;
    }
  };

  /* ---------------- rain + falling blocks + puddle ripples ---------------- */
  const ctx = cv.getContext('2d');
  const sheet = new Image();
  let sheetOk = false;
  const SPR = [[0, 0, 94, 72], [94, 0, 103, 80], [197, 0, 100, 100], [297, 0, 71, 74], [368, 0, 102, 74], [470, 0, 103, 77], [573, 0, 97, 103]];   // x, y, w, h of each block in blocks.webp
  sheet.onload = function () { sheetOk = true; if (isStatic()) drawStatic(); };
  sheet.src = 'assets/title/blocks.webp?v=1.6.0';

  let W = 0, H = 0, dpr = 1, drops = [], blocks = [], ripples = [], seed = 7;
  const rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };   // seeded: the clip and the shots are repeatable
  let rippleT = 0, scaleK = 1;

  function resize() {
    W = ov.clientWidth || window.innerWidth; H = ov.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1);   // 1x backing store: rain/blocks are soft light anyway, and it quarters the pixels the GPU uploads each frame
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    scaleK = Math.max(0.7, Math.min(W, 560) / 390);
    const n = Math.round(Math.max(60, Math.min(150, W * H / 3600)));
    drops = [];
    for (let i = 0; i < n; i++) drops.push(newDrop(true));
    if (!blocks.length) for (let i = 0; i < 7; i++) blocks.push(newBlock(true, i));
    if (isStatic()) drawStatic();
  }
  function newDrop(init) {
    const z = rnd();   // depth: far drops are short, slow and faint
    return { x: rnd() * (W + 80), y: init ? rnd() * H : -30, len: 10 + z * 20, v: 520 + z * 620, z: z };
  }
  function newBlock(init, i) {
    const s = (0.5 + rnd() * 0.45) * scaleK;
    return {
      i: (i !== undefined ? i : Math.floor(rnd() * SPR.length)) % SPR.length,
      x: 20 + rnd() * (W - 40), y: init ? rnd() * H * 0.8 : -120 * s,
      v: 16 + rnd() * 20, sway: 8 + rnd() * 16, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.5,
      rot: (rnd() - 0.5) * 0.5, vr: (rnd() - 0.5) * 0.18, s: s, a: 0.5 + rnd() * 0.4, x0: 0
    };
  }

  /* ---------------- keep drifting blocks off the logo, TAP TO START, the menu and the side signs ----------------
     Exclusion rectangles (overlay coordinates, padded). A block fades out as it enters one and is invisible inside it,
     so no block ever crosses the logo or the buttons, at any screen size. */
  const PAD = 14;
  let zones = [], zonesAt = -1e9;
  function refreshZones(now) {
    if (now - zonesAt < 250) return;
    zonesAt = now;
    zones = [];
    if (view !== 'title') return;
    const o = ov.getBoundingClientRect();
    ['.tv-logo img', '.tv-tap', '.tv-menu'].forEach(function (sel) {
      const el = views.title.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) zones.push({ x0: r.left - o.left - PAD, y0: r.top - o.top - PAD, x1: r.right - o.left + PAD, y1: r.bottom - o.top + PAD });
    });
    // side signs: the flickering sign layers are laid out on the plate, so their boxes follow the framing
    Array.prototype.forEach.call(ov.querySelectorAll('.tv-plate .tv-sign'), function (el) {
      if (getComputedStyle(el).display === 'none') return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) zones.push({ x0: r.left - o.left - PAD, y0: r.top - o.top - PAD, x1: r.right - o.left + PAD, y1: r.bottom - o.top + PAD });
    });
    // signs that have no flicker layer (skull banner, lower game-centre sign, 未来 sign), as fractions of the base plate
    const EXTRA = {
      portrait: [[0.040, 0.455, 0.125, 0.665], [0.215, 0.505, 0.325, 0.575], [0.778, 0.198, 0.856, 0.256]],
      wide:     [[0.092, 0.465, 0.150, 0.695], [0.238, 0.550, 0.312, 0.642], [0.705, 0.160, 0.768, 0.248]]
    };
    Array.prototype.forEach.call(ov.querySelectorAll('.tv-plate'), function (pl) {
      if (getComputedStyle(pl).display === 'none') return;
      const pr = pl.getBoundingClientRect();
      if (!pr.width || !pr.height) return;
      const wide = pl.classList.contains('tv-wide');
      const tallEl = pl.querySelector('img.tv-bg-tall');
      const tall = tallEl && getComputedStyle(tallEl).display !== 'none';
      // tall plates: original plate placed below the generated sky (portrait row 423/2766, wide row 389/1857)
      const yOff = tall ? (wide ? 389 / 1857 : 423 / 2766) : 0;
      const yScale = tall ? (wide ? 1080 / 1857 : 1920 / 2766) : 1;
      EXTRA[wide ? 'wide' : 'portrait'].forEach(function (b) {
        const x0 = pr.left + b[0] * pr.width, x1 = pr.left + b[2] * pr.width;
        const y0 = pr.top + (yOff + b[1] * yScale) * pr.height, y1 = pr.top + (yOff + b[3] * yScale) * pr.height;
        zones.push({ x0: x0 - o.left - PAD, y0: y0 - o.top - PAD, x1: x1 - o.left + PAD, y1: y1 - o.top + PAD });
      });
    });
  }
  // 1 = clear of every zone, 0 = inside a zone, smooth ramp over FADE px outside it
  function zoneFactor(x, y, hw, hh) {
    const FADE = 26;
    let f = 1;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const dx = Math.max(z.x0 - (x + hw), (x - hw) - z.x1, 0);
      const dy = Math.max(z.y0 - (y + hh), (y - hh) - z.y1, 0);
      const d = Math.sqrt(dx * dx + dy * dy);
      f = Math.min(f, Math.max(0, Math.min(1, d / FADE)));
    }
    return f;
  }
  function draw(dt, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (view !== 'title') return;   // L-2: nothing drifts behind Options / How to play / Credits / About
    // falling blocks (additive, like the neon in the artwork)
    if (sheetOk) {
      refreshZones(performance.now());
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < blocks.length; k++) {
        const b = blocks[k];
        b.y += b.v * dt * scaleK; b.rot += b.vr * dt;
        if (!b.x0) b.x0 = b.x;
        const x = b.x0 + Math.sin(t * b.sp + b.ph) * b.sway;
        const sp = SPR[b.i], w = sp[2] * b.s, h = sp[3] * b.s;
        const fadeIn = Math.min(1, (b.y + 100) / 140), sink = Math.max(0, Math.min(1, (H * 0.9 - b.y) / (H * 0.12)));
        if (b.y > H * 0.92) { blocks[k] = newBlock(false); continue; }
        const zf = zoneFactor(x, b.y, Math.hypot(w, h) / 2 + 2, Math.hypot(w, h) / 2 + 2);
        ctx.globalAlpha = b.a * fadeIn * sink * zf;
        if (zf <= 0) continue;
        ctx.save(); ctx.translate(x, b.y); ctx.rotate(b.rot);
        ctx.drawImage(sheet, sp[0], sp[1], sp[2], sp[3], -w / 2, -h / 2, w, h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
    // rain: two batched strokes (far + near)
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if ((d.z > 0.55) !== (pass === 1)) continue;
        d.y += d.v * dt; d.x -= d.v * dt * 0.16;
        if (d.y > H + 30 || d.x < -40) { d.y = -30; d.x = rnd() * (W + 80); }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.len * 0.16, d.y - d.len);
      }
      ctx.lineWidth = pass ? 1.4 : 0.9;
      ctx.strokeStyle = pass ? 'rgba(190,215,255,0.30)' : 'rgba(150,180,235,0.15)';
      ctx.stroke();
    }
    // puddle ripples on the pavement
    rippleT -= dt;
    if (rippleT <= 0 && ripples.length < 7) { rippleT = 0.22 + rnd() * 0.25; ripples.push({ x: rnd() * W, y: H * (0.8 + rnd() * 0.16), r: 0, c: rnd() < 0.5 ? '255,79,163' : '46,232,255' }); }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.r += dt * 26 * scaleK;
      const a = 1 - r.r / (30 * scaleK);
      if (a <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(' + r.c + ',' + (a * 0.38).toFixed(3) + ')'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, 6.2832); ctx.stroke();
    }
  }
  // reduced motion: one still frame (a few blocks hanging in the air, no rain)
  function drawStatic() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!sheetOk || view !== 'title') return;
    zonesAt = -1e9; refreshZones(0);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < blocks.length; k++) {
      const b = blocks[k], sp = SPR[b.i], w = sp[2] * b.s, h = sp[3] * b.s;
      const zf = zoneFactor(b.x0 || b.x, b.y, Math.hypot(w, h) / 2 + 2, Math.hypot(w, h) / 2 + 2);
      if (zf <= 0) continue;
      ctx.globalAlpha = b.a * zf; ctx.save(); ctx.translate(b.x0 || b.x, b.y); ctx.rotate(b.rot);
      ctx.drawImage(sheet, sp[0], sp[1], sp[2], sp[3], -w / 2, -h / 2, w, h); ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------------- neon sign flicker + TAP TO START pulse: driven by the same 30 fps clock ---------------- */
  const tapEl = ov.querySelector('.tv-tap');
  const signGroups = [1, 2, 3, 4, 5].map(function (n) { return Array.from(ov.querySelectorAll('.tv-sign.s' + n)); });
  const BURSTS = [
    [[0, 0.9], [0.07, 0], [0.14, 0.95], [0.3, 0.35], [0.37, 0]],
    [[0, 0.8], [0.1, 0], [0.18, 0.8], [0.26, 0], [1.4, 0.6], [1.46, 0]],
    [[0, 0.95], [0.9, 0.95], [0.97, 0.4], [1.03, 0.95], [1.6, 0.95], [1.66, 0]],
    [[0, 0.7], [0.5, 0.7], [0.55, 0]],
    [[0, 0.9], [0.05, 0], [0.1, 0.9], [0.15, 0], [0.2, 0.9], [0.5, 0]]
  ];
  const sgn = signGroups.map(function (g, i) { return { g: g, next: 1.5 + i * 1.3, burst: null, t0: 0, k: 0, v: 0 }; });
  function setSign(s, v) { if (s.v === v) return; s.v = v; for (let i = 0; i < s.g.length; i++) s.g[i].style.opacity = v; }
  function tickSigns(now) {
    for (let i = 0; i < sgn.length; i++) {
      const s = sgn[i];
      if (!s.burst) { if (now >= s.next) { s.burst = BURSTS[(i + Math.floor(rnd() * 3)) % BURSTS.length]; s.t0 = now; s.k = 0; } continue; }
      while (s.k < s.burst.length && now - s.t0 >= s.burst[s.k][0]) { setSign(s, s.burst[s.k][1]); s.k++; }
      if (s.k >= s.burst.length) { s.burst = null; setSign(s, 0); s.next = now + 3 + rnd() * 7; }
    }
  }
  function tickTap(now) { if (tapEl) tapEl.style.opacity = (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 2.6))).toFixed(2); }

  /* ---------------- loop: ~30 fps cap, paused when hidden / overlay closed / reduced motion ---------------- */
  let raf = 0, last = 0, clock = 0, manual = false, forceReduced = null;
  const stat = { frames: 0, sum: 0, max: 0, samples: [] };
  const isStatic = function () { return forceReduced !== null ? forceReduced : reduceMq.matches; };
  const overlayOpen = function () { return !ov.classList.contains('hidden'); };
  function frame(ms, dt) {
    const t0 = performance.now();
    clock += dt; draw(dt, clock); tickSigns(clock); tickTap(clock);
    const c = performance.now() - t0;
    stat.frames++; stat.sum += c; if (c > stat.max) stat.max = c;
    if (stat.samples.length < 2000) stat.samples.push(c);
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (ts - last < 30) return;   // 60 Hz -> every 2nd frame = 30 fps; 120 Hz -> every 4th
    const dt = Math.min(ts - last, 100) / 1000; last = ts;
    frame(ts, dt);
  }
  function update() {
    const run = !manual && overlayOpen() && view === 'title' && !document.hidden && !isStatic();
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (isStatic() && overlayOpen()) { drawStatic(); if (tapEl) tapEl.style.opacity = ''; sgn.forEach(function (s) { setSign(s, 0); }); }
    else if (!overlayOpen() || view !== 'title') ctx.clearRect(0, 0, W, H);
  }
  document.addEventListener('visibilitychange', update);
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', update);
  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('orientationchange', function () { setTimeout(resize, 200); });
  new MutationObserver(function () {
    if (overlayOpen()) { if (view !== 'title') setView('title'); resize(); }
    update();
  }).observe(ov, { attributes: true, attributeFilter: ['class'] });

  setView('title');
  resize();
  update();

  // test / capture hooks (no effect on the game)
  window.lotrisTitle = {
    get view() { return view; }, setView: setView,
    stats: function () {
      const s = stat.samples.slice().sort(function (a, b) { return a - b; });
      return { frames: stat.frames, avgMs: stat.frames ? stat.sum / stat.frames : 0, maxMs: stat.max, p95Ms: s.length ? s[Math.floor(s.length * 0.95)] : 0, drops: drops.length, blocks: blocks.length };
    },
    resetStats: function () { stat.frames = 0; stat.sum = 0; stat.max = 0; stat.samples = []; },
    setReducedMotion: function (v) { forceReduced = v; update(); },
    setManual: function (m) { manual = m; update(); },
    step: function (ms) { frame(0, ms / 1000); }
  };
})();
