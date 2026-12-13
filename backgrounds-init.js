/* backgrounds-init.js - starts the animated backdrop (backgrounds.js) behind the board and applies the tunables.
   Reads --board-fill-opacity / --board-dim from CSS, lets ?boardfill= / ?boarddim= / ?bg= / ?bgrain=1 override them for testing. */
(function () {
  'use strict';
  if (!window.LotrisBG) return;
  var root = document.documentElement, q = new URLSearchParams(location.search);
  function cssNum(name, dflt) { var v = parseFloat(getComputedStyle(root).getPropertyValue(name)); return isFinite(v) ? v : dflt; }
  function clamp01(v) { v = +v; return isFinite(v) ? Math.max(0, Math.min(1, v)) : null; }
  var cfg = window.LOTRIS_BG_CONFIG || {};
  var fill = cfg.boardFill != null ? cfg.boardFill : cssNum('--board-fill-opacity', 0.55);
  var dim = cfg.boardDim != null ? cfg.boardDim : cssNum('--board-dim', 0);
  var bg = cfg.background || 'koi';
  if (q.has('boardfill') && clamp01(q.get('boardfill')) != null) fill = clamp01(q.get('boardfill'));
  if (q.has('boarddim') && clamp01(q.get('boarddim')) != null) dim = clamp01(q.get('boarddim'));
  if (q.get('bgrain') === '1') window.LOTRIS_BG_RAIN = true;   // optional rain on the city scene
  if (q.has('bg') && LotrisBG.list().some(function (b) { return b.id === q.get('bg'); })) bg = q.get('bg');
  LotrisBG.config = { boardFill: fill, boardDim: dim, background: bg };
  LotrisBG.setBoardFill = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.boardFill = v; root.style.setProperty('--board-fill-opacity', String(v)); };
  LotrisBG.setBoardDim = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.boardDim = v; root.style.setProperty('--board-dim', String(v)); startBg(LotrisBG.current() || bg); };
  // v1.4.1: background brightness (1 = as painted). A black layer over the canvas (CSS var --bg-brightness, see backgrounds.css) dims it: no filter, so it costs nothing per frame.
  LotrisBG.setBrightness = function (v) { v = clamp01(v); if (v == null) return; LotrisBG.config.bgBrightness = v; root.style.setProperty('--bg-brightness', String(v)); };
  LotrisBG.setBoardFill(fill);
  function startBg(id) { LotrisBG.start(id, null, { avoid: '.well', boardDim: LotrisBG.config.boardDim }); LotrisBG.config.background = id; }
  LotrisBG.startBackground = startBg;   // e.g. tie a background to a stage later: LotrisBG.startBackground('fuji')
  function go() { startBg(bg); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
