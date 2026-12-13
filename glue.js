(function() {
  const enabled = () => phase === 'play' && !g.state.paused;
  // Touch setup
  setupTouch(document.querySelector('.well'), {
    left: () => { if (enabled()) { g.moveLeft(); } },
    right: () => { if (enabled()) { g.moveRight(); } },
    rotate: () => { if (enabled()) { g.rotateCW(); } },
    hardDrop: () => { if (enabled()) { audio.hardDrop(true); g.hardDrop(); audio.hardDrop(false); } },
    hold: () => { if (enabled() && g.state.canHold) { g.hold(); } },
    softDrop: () => { if (enabled() && g.softDrop()) audio.softDrop(); },
    snapshot: () => g.snapshot(),
    restore: (s) => g.restore(s),
    enabled: enabled,
    cell: () => cellSize
  });

  document.addEventListener('pointerdown', () => ensureAudio(), { passive: true });

  // Corner buttons
  document.getElementById('pauseBtn').addEventListener('click', () => {
    if (phase === 'play') {
      g.togglePause();
      showOverlay(g.state.paused ? 'pause' : null);
    }
  });

  document.getElementById('soundLabel').addEventListener('click', toggleMute);

  // Line-clear animation
  const fx = createFx(document.getElementById('fx'), { shakeEl: document.querySelector('.container'), textEl: document.getElementById('tetrisText') });
  window.fx = fx;
  let snapshot = null;
  let dropCells = null;
  let dropColor = '#fff';

  // ---- Stage swaps (stages.js) ----
  const bannerEl = document.getElementById('stageBanner');
  const banner = LotrisStages.createBanner(bannerEl, { now: () => performance.now(), raf: (f) => requestAnimationFrame(f) });
  const stageCtl = LotrisStages.createStageController({
    setArt: (n, done) => window.lotrisArt.setStage(n, done),
    setBodyClass: (cls) => {
      document.body.classList.remove('stage-2', 'stage-3', 'stage-4', 'stage-5', 'stage-6');
      if (cls) document.body.classList.add(cls);
    },
    playBanner: (n) => banner.play(n, cellSize * 10, LOTRIS_VERSION),
    playSfx: () => audio.event('levelup', g.state.level),
    ver: LOTRIS_VERSION
  });
  window.lotrisStageCtl = stageCtl;
  window.lotrisStageStart = function () {
    banner.stop();
    stageCtl.reset();
    const m = /[?&]stage=([1-6])\b/.exec(location.search);
    if (m) g.debugSetStage(Number(m[1]));
  };

  window.onNeonEvent = function(name, data) {
    if (name === 'lock') {
      snapshot = g.state.board.map(row => row.slice());
      const cur = g.state.current;
      dropCells = g.getCells(cur);
      dropColor = colors[cur.type];
    } else if (name === 'harddrop' && dropCells) {
      const xs = dropCells.map(c => c[0]);
      fx.flash({ x0: Math.min(...xs), x1: Math.max(...xs), row: Math.max(...dropCells.map(c => c[1])) - 2, color: dropColor, strength: 0.35, dur: 200 });
    } else if (name === 'clear' && snapshot) {
      const visRows = data.rows.filter(r => r >= 2).map(r => r - 2);
      const rowColors = visRows.map(r => snapshot[r + 2].map(cell => cell ? colors[cell] : ''));
      if (visRows.length > 0) {
        fx.start(visRows, rowColors);
        fx.flash({ color: '#9ff6ff', strength: 0.06 + 0.035 * visRows.length, dur: 260 });
        if (visRows.length === 4 && post && post.active) post.ripple((visRows.reduce((a, b) => a + b, 0) / 4 + 0.5) / 20);
      }
    } else if (name === 'stage') {
      stageCtl.onStage(data);
    }
  };

  // Wrap resizeBoard
  const baseResize = resizeBoard;
  resizeBoard = function() {
    baseResize();
    fx.setSize(cellSize, window.devicePixelRatio || 1);
    if (post && post.active) post.setSize(cellSize, window.devicePixelRatio || 1);
    if (window.lotrisArt) window.lotrisArt.invalidate();
  };

  // Post-process setup
  const noGL = /[?&]nogl\b/.test(location.search) || localStorage.getItem('lotris.nogl') === '1';
  const post = createPost(document.querySelector('.well'), document.getElementById('board'), document.getElementById('fx'), { disabled: noGL, forceBlank: /[?&]glblank\b/.test(location.search), onLost: (why) => { document.body.classList.remove('gl-on'); window.postFallbackReason = why || 'lost'; } });
  window.post = post;
  if (post) document.body.classList.add('gl-on');

  // Wrap drawBoard
  const baseDraw = drawBoard;
  drawBoard = function () { const changed = baseDraw(); if (post && post.active && changed !== false) post.markBoard(); return changed; };

  document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') toggleMute(); });
  window.addEventListener('orientationchange', () => setTimeout(() => resizeBoard(), 200));
  resizeBoard();

  // Auto-update: compare the deployed version.json with the baked-in version and reload once if it differs (see update.js)
  const updater = createUpdater({
    version: LOTRIS_VERSION,
    fetch: (u, o) => fetch(u, o),
    sessionStorage: (() => { try { return window.sessionStorage; } catch (e) { return null; } })(),
    localStorage: (() => { try { return window.localStorage; } catch (e) { return null; } })(),
    now: () => Date.now(),
    reload: () => location.reload(),
    canReload: () => isIdlePhase(phase),   // v1.2.1: only on the title / game-over screens; a paused game is still a game in progress
    disabled: location.protocol === 'file:'   // no version.json to fetch when opened from disk
  });
  window.lotrisUpdater = updater;
  updater.start(window, document);

  // Controls text
  const originalControlsText = document.getElementById('controlsText').innerHTML;

  function applyControlsText() {
    if (window.matchMedia('(pointer: coarse)').matches) {
      document.getElementById('controlsText').innerHTML = `
        <p>Controls:</p>
        <p>SWIPE LEFT / RIGHT: MOVE</p>
        <p>TAP: ROTATE</p>
        <p>DOUBLE TAP: DROP</p>
        <p>TAP AND HOLD: FAST DROP</p>
        <p>SWIPE UP: HOLD</p>
      `;
    } else {
      document.getElementById('controlsText').innerHTML = originalControlsText;
    }
  }

  applyControlsText();
  window.matchMedia('(pointer: coarse)').addEventListener('change', applyControlsText);
})();
