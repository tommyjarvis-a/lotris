(function() {
  const enabled = () => phase === 'play' && !g.state.paused;
  // Touch setup
  // v1.4.1: gestures may start anywhere on the game screen (phones and tablets), except on real buttons (h.anywhere + isGestureBlocked in touch.js).
  setupTouch(document.documentElement, { anywhere: true,
    left: () => { if (enabled()) { g.moveLeft(); } },
    right: () => { if (enabled()) { g.moveRight(); } },
    rotate: () => { if (enabled()) { g.rotateCW(); } },
    softDrop: () => { if (enabled() && g.softDrop()) { audio.softDrop(); return true; } return false; },
    hardDrop: () => { if (enabled()) { audio.hardDrop(true); g.hardDrop(); audio.hardDrop(false); } },
    hold: () => { if (enabled() && g.state.canHold) { g.hold(); } },
    cfg: () => (window.lotrisSettings ? window.lotrisSettings.touchCfg() : null),
    enabled: enabled,
    cell: () => cellSize
  });

  document.addEventListener('pointerdown', () => ensureAudio(), { passive: true });

  // Corner buttons
  document.getElementById('pauseBtn').addEventListener('click', () => { if (window.lotrisPauseOpen) window.lotrisPauseOpen(); });

  // Line-clear animation
  const fx = createFx(document.getElementById('fx'), { shakeEl: document.querySelector('.container'), textEl: document.getElementById('tetrisText') });
  window.fx = fx;
  let snapshot = null;
  let dropCells = null;
  let dropColor = '#fff';

  // ---- Stage swaps (stages.js) ----
  let lastStageTransitionMs = -1e9;
  const bannerEl = document.getElementById('stageBanner');
  const banner = LotrisStages.createBanner(bannerEl, { now: () => performance.now(), raf: (f) => requestAnimationFrame(f) });
  const stageCtl = LotrisStages.createStageController({
    setArt: (n, done) => window.lotrisArt.setStage(n, done),
    setBodyClass: (cls) => {
      Array.from(document.body.classList).forEach(c => {
        if (/^stage-\d+$/.test(c)) {
          document.body.classList.remove(c);
        }
      });
      if (cls) document.body.classList.add(cls);
    },
    playBanner: (n) => { if (performance.now() - lastStageTransitionMs < 250) return; window.lotrisArt.preloadStage(n).then(ok => { if (ok && stageCtl.current === n) banner.play(n, cellSize * 10, LOTRIS_VERSION); }); },
    playSfx: () => {}, // the core emits 'levelup', which the audio module already plays
    ver: LOTRIS_VERSION,
    preload: (n) => { window.lotrisArt.preloadStage(n); }
  });
  window.lotrisStageCtl = stageCtl;
  window.lotrisStageStart = function () {
    banner.stop();
    stageCtl.reset();
    if (window.LotrisBG && LotrisBG.shuffleNewGame) LotrisBG.shuffleNewGame();
    const lv = g.state.level;
    if (lv > 1) stageCtl.force(lv);
    stageCtl.warm();
    const m = /[?&]stage=(\d+)\b/.exec(location.search);
    if (m) g.debugSetLevel(Number(m[1]));
  };
  window.lotrisStageTitle = function () { banner.stop(); stageCtl.reset(); };

  // ---- Title options and pause menu (menu.js) ----
  // v1.3.1: scores A, B and C are all selectable. The old URL preview flag for unlocking scores is no longer read (it is simply ignored).
  let options = LotrisMenu.loadOptions(window.localStorage, (id) => LotrisAudio.sanitizeScore(id));
  window.lotrisOptions = () => options;
  const scoreSelect = document.getElementById('scoreSelect');
  const levelSelect = document.getElementById('levelSelect');

  function renderOptions() {
    scoreSelect.textContent = '';
    levelSelect.textContent = '';
    const mkMusicBtn = (id, text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt';
      btn.dataset.score = id;
      btn.dataset.music = id;
      btn.setAttribute('role', 'radio');
      btn.textContent = text;
      btn.setAttribute('aria-label', text);
      btn.setAttribute('aria-checked', String(options.music === id));
      if (options.music === id) btn.classList.add('on');
      scoreSelect.appendChild(btn);
    };
    mkMusicBtn('auto', 'AUTO');
    audio.listScores().forEach(s => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt';
      btn.dataset.score = s.id;
      btn.dataset.music = s.id;
      btn.setAttribute('role', 'radio');
      btn.textContent = s.label || s.id;   // v1.8.0: compact letter tiles (full name in the tooltip / aria-label); was s.display
      btn.setAttribute('aria-label', s.display || s.label);
      btn.setAttribute('aria-checked', String(options.music === s.id));
      if (options.music === s.id) btn.classList.add('on');
      if (s.name) btn.title = s.name;
      scoreSelect.appendChild(btn);
    });
    for (let n = 1; n <= LotrisMenu.MAX_START_LEVEL; n++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt';
      btn.dataset.level = String(n);
      btn.setAttribute('role', 'radio');
      btn.textContent = String(n);
      btn.setAttribute('aria-checked', String(options.startLevel === n));
      if (options.startLevel === n) btn.classList.add('on');
      levelSelect.appendChild(btn);
    }
    mkMusicBtn('off', 'OFF');
  }

  // ---- v1.8.0 music choice: AUTO rotates D, E, F (default); A-F explicit; OFF silences music only ----
  let rotationScore = null;          // the D/E/F score chosen for the current title visit / game
  let previewScore = undefined;      // while the Level + Music screen auditions a choice
  function pickRotation() { rotationScore = LotrisMenu.nextRotationScore(window.localStorage); return rotationScore; }
  function applyMusic(choice, advance) {
    choice = LotrisMenu.sanitizeMusic(choice);
    if (choice === 'auto' && (advance || !rotationScore)) pickRotation();
    const id = LotrisMenu.resolveMusic(choice, rotationScore);
    if (audio.setMusicOff) audio.setMusicOff(id === null);
    if (id) audio.setScore(id);
    return id;
  }
  window.lotrisMusic = {
    choice: () => options.music,
    rotationScore: () => rotationScore,
    apply: (choice, advance) => applyMusic(choice, advance),
    preview: (choice) => { previewScore = choice; return applyMusic(choice, false); },
    endPreview: () => { if (previewScore !== undefined) { previewScore = undefined; applyMusic(options.music, false); } },
    // called by startGame(): AUTO advances to the next D/E/F for this game
    forGame: () => {
      previewScore = undefined;
      if (options.music !== 'auto') return applyMusic(options.music, false);
      if (!rotationScore) pickRotation();
      const id = rotationScore;            // the score the title / select screen was already playing
      if (audio.setMusicOff) audio.setMusicOff(false);
      audio.setScore(id);
      pickRotation();                      // line up the next D/E/F for the following game / title visit
      window.lotrisMusic.playing = id;
      return id;
    },
    backToTitle: () => { previewScore = undefined; return applyMusic(options.music, false); }
  };

  function setOption(patch) {
    options = Object.assign({}, options, patch);
    options.score = LotrisAudio.sanitizeScore(options.score);
    options.startLevel = LotrisMenu.clampStartLevel(options.startLevel);
    if (patch && patch.score && !patch.music) options.music = patch.score;   // legacy score picks count as an explicit music pick
    if (patch && patch.music) { options.music = LotrisMenu.sanitizeMusic(patch.music); if (/^[A-F]$/.test(options.music)) options.score = options.music; }
    options.music = LotrisMenu.sanitizeMusic(options.music);
    LotrisMenu.saveOptions(window.localStorage, options);
    previewScore = undefined;
    applyMusic(options.music, false);
    renderOptions();
    if (window.lotrisSetupSync) window.lotrisSetupSync();
  }
  window.lotrisSetOption = setOption;

  document.getElementById('titleOptions').addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.music) setOption({ music: b.dataset.music });
    else if (b.dataset.level) setOption({ startLevel: Number(b.dataset.level) });
  });

  // Title screen keys: arrows and WASD do the same thing (v1.3.2), see LotrisMenu.titleKeyAction. Everything else (Enter...) is not handled here.
  window.lotrisTitleKey = function (key) {
    const act = LotrisMenu.titleKeyAction(key);
    if (!act) return false;
    if (act.kind === 'level') setOption({ startLevel: LotrisMenu.stepLevel(options.startLevel, act.delta) });
    else setOption({ score: LotrisMenu.stepScore(options.score, act.delta, audio.listScores()) });
    return true;
  };



  applyMusic(options.music, true);   // v1.8.0: title plays the upcoming rotation score when AUTO
  renderOptions();

  const resumeBtn = document.getElementById('resumeBtn');
  const exitBtn = document.getElementById('exitBtn');
  const musicVol = document.getElementById('musicVol');
  const sfxVol = document.getElementById('sfxVol');
  const musicVolOut = document.getElementById('musicVolOut');
  const sfxVolOut = document.getElementById('sfxVolOut');

  function syncSliders() {
    const st = audio.status();
    musicVol.value = String(Math.round(st.music * 100));
    sfxVol.value = String(Math.round(st.sfx * 100));
    musicVolOut.textContent = musicVol.value;
    sfxVolOut.textContent = sfxVol.value;
  }

  const pauseMenu = LotrisMenu.createPauseMenu({
    isPlaying: () => phase === 'play',
    isPaused: () => g.state.paused,
    setPaused: (p) => { if (g.state.paused !== p) g.togglePause(); },
    show: (open) => { showOverlay(open ? 'pause' : null); if (open) { syncSliders(); resumeBtn.focus(); } },
    saveBest: () => saveBest(),
    toTitle: () => exitToTitle()
  });

  resumeBtn.addEventListener('click', () => pauseMenu.close());
  exitBtn.addEventListener('click', () => pauseMenu.exit());
  window.lotrisPauseOpen = () => pauseMenu.open();
  window.lotrisPauseToggle = () => pauseMenu.toggle();
  window.lotrisPauseMenu = pauseMenu;

  musicVol.addEventListener('input', () => {
    audio.setMusicVolume(Number(musicVol.value) / 100);
    musicVolOut.textContent = musicVol.value;
  });

  sfxVol.addEventListener('input', () => {
    audio.setSfxVolume(Number(sfxVol.value) / 100);
    sfxVolOut.textContent = sfxVol.value;
  });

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
    } else if (name === 'stage_prefetch') {
      if (window.LotrisBG && LotrisBG.prefetchNext) LotrisBG.prefetchNext();
    } else if (name === 'stage_transition') {
      lastStageTransitionMs = performance.now();
      const nextBg = (window.LotrisBG && LotrisBG.peekNext) ? LotrisBG.peekNext() : null;
      const pal = (window.LotrisBG && LotrisBG.palette && nextBg) ? LotrisBG.palette(nextBg) : null;
      const swap = () => { if (window.LotrisBG && LotrisBG.advanceStage) LotrisBG.advanceStage(); };
      if (window.LotrisVfxPolish && LotrisVfxPolish.triggerStageTransition) {
        LotrisVfxPolish.triggerStageTransition({ palette: pal, stage: data && data.stage, onPeak: swap });
      } else {
        swap();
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
  const urlNoGL = /[?&]nogl\b/.test(location.search) || localStorage.getItem('lotris.nogl') === '1';   // ?nogl=1 or the old switch: always the 2D path
  let quiet = false;   // true while we switch the shaders off ourselves: that is not a failure, so no fallback reason is recorded
  function shadersWanted() {
    return !urlNoGL && (window.LotrisSettings ? LotrisSettings.loadPerf(window.localStorage, false).fx : true);
  }
  function makePost() {
    return createPost(document.querySelector('.well'), document.getElementById('board'), document.getElementById('fx'), { disabled: false, forceBlank: /[?&]glblank\b/.test(location.search), onLost: function (why) { document.body.classList.remove('gl-on'); if (!quiet) window.postFallbackReason = why || 'lost'; } });
  }
  let post = shadersWanted() ? makePost() : null;
  window.post = post;
  if (post) document.body.classList.add('gl-on');

  // v1.4.1: switch the shaders (the WebGL bloom/vignette pass) on or off while the game runs. Returns true when they are running afterwards.
  window.lotrisSetShaders = function (on) {
    if (!on) {
      if (post && post.active) {
        quiet = true;
        post.destroy();
        quiet = false;
      }
      post = null;
      window.post = null;
      document.body.classList.remove('gl-on');
      return false;
    } else {
      if (urlNoGL) return false;
      if (post && post.active) return true;
      post = makePost();
      window.post = post;
      if (!post) return false;
      document.body.classList.add('gl-on');
      resizeBoard();
      window.lotrisArt && window.lotrisArt.invalidate();
      drawBoard();
      return true;
    }
  };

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
        <p>SWIPE UP: HOLD</p>
        <p>DRAG DOWN: SOFT DROP (SLIDE UP TO CANCEL)</p>
        <p>FLICK DOWN: HARD DROP</p>
      `;
    } else {
      document.getElementById('controlsText').innerHTML = originalControlsText;
    }
  }

  applyControlsText();
  window.matchMedia('(pointer: coarse)').addEventListener('change', applyControlsText);
})();
