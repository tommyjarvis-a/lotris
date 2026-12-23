/* backgrounds-init.js - starts the animated backdrop (backgrounds.js) behind the board, wires the 30-world
   Fisher-Yates shuffle bag + lazy prefetch ahead of each 10,000-point transition, and applies tunables. */
(function () {
  'use strict';
  if (!window.LotrisBG) return;
  var root = document.documentElement, q = new URLSearchParams(location.search);
  var BG_KEY = 'lotris.bg';
  function cssNum(name, dflt) { var v = parseFloat(getComputedStyle(root).getPropertyValue(name)); return isFinite(v) ? v : dflt; }
  function clamp01(v) { v = +v; return isFinite(v) ? Math.max(0, Math.min(1, v)) : null; }
  function validId(id) { return id && LotrisBG.list().some(function (b) { return b.id === id; }); }
  function loadSaved() {
    try {
      var v = localStorage.getItem(BG_KEY);
      if (v === 'auto' || validId(v)) return v;
    } catch (e) {}
    return 'auto';
  }
  function saveChoice(v) {
    try { localStorage.setItem(BG_KEY, v); } catch (e) {}
  }

  var cfg = window.LOTRIS_BG_CONFIG || {};
  var fill = cfg.boardFill != null ? cfg.boardFill : cssNum('--board-fill-opacity', 0.55);
  var dim = cfg.boardDim != null ? cfg.boardDim : cssNum('--board-dim', 0);
  if (q.has('boardfill') && clamp01(q.get('boardfill')) != null) fill = clamp01(q.get('boardfill'));
  if (q.has('boarddim') && clamp01(q.get('boarddim')) != null) dim = clamp01(q.get('boarddim'));
  if (q.get('bgrain') === '1') window.LOTRIS_BG_RAIN = true;

  var bag = LotrisBG.createShuffleBag();
  var mode = loadSaved();
  var urlBg = q.has('bg') ? q.get('bg') : null;
  if (urlBg === 'auto') mode = 'auto';
  else if (validId(urlBg)) mode = urlBg;

  var initialBg = mode === 'auto' ? bag.next() : mode;
  LotrisBG.config = { boardFill: fill, boardDim: dim, background: initialBg, mode: mode };
  LotrisBG.setBoardFill = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.boardFill = v; root.style.setProperty('--board-fill-opacity', String(v)); };
  LotrisBG.setBoardDim = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.boardDim = v; root.style.setProperty('--board-dim', String(v)); startBg(LotrisBG.current() || initialBg); };
  LotrisBG.setBrightness = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.bgBrightness = v; root.style.setProperty('--bg-brightness', String(v)); };
  LotrisBG.setBoardFill(fill);

  function startBg(id) {
    if (!validId(id)) return;
    LotrisBG.start(id, null, { avoid: '.well', boardDim: LotrisBG.config.boardDim });
    LotrisBG.config.background = id;
  }
  LotrisBG.startBackground = startBg;
  LotrisBG.getMode = function () { return mode; };
  LotrisBG.setMode = function (nextMode) {
    if (nextMode !== 'auto' && !validId(nextMode)) return mode;
    mode = nextMode;
    LotrisBG.config.mode = mode;
    saveChoice(mode);
    if (mode === 'auto') {
      bag.reset(LotrisBG.current());
    } else {
      startBg(mode);
    }
    return mode;
  };
  LotrisBG.peekNext = function () {
    return mode === 'auto' ? bag.peek() : mode;
  };
  LotrisBG.prefetchNext = function () {
    var nextId = LotrisBG.peekNext();
    return LotrisBG.prefetch(nextId);
  };
  LotrisBG.advanceStage = function () {
    if (mode !== 'auto') return LotrisBG.current() || mode;
    var nextId = bag.next();
    startBg(nextId);
    return nextId;
  };
  LotrisBG.shuffleNewGame = function () {
    if (mode !== 'auto') return LotrisBG.current() || mode;
    var nextId = bag.next();
    startBg(nextId);
    return nextId;
  };

  function go() { startBg(initialBg); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
