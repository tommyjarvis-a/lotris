/* LoTris settings UI (v1.7.0): wires the Performance switches (Options), 30-world Background selector, and About version display.
   Loaded after title.js and backgrounds-init.js. */
(function () {
  'use strict';

  function paintSwitch(btn, on) {
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    const child = btn.querySelector('.sw-v');
    if (child) {
      child.textContent = on ? 'ON' : 'OFF';
    }
  }

  const exports = { paintSwitch: paintSwitch };
  if (typeof window !== 'undefined') window.LotrisSettingsUI = exports;
  if (typeof module !== 'undefined') { module.exports = exports; return; }

  const S = window.LotrisSettings;
  if (!S) return;
  const $ = function (id) { return document.getElementById(id); };
  const store = (function () { try { return window.localStorage; } catch (e) { return null; } })();
  const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let perf = S.loadPerf(store, reduced);

  const perfBtns = { bgAnim: $('perfBg'), fx: $('perfFx') };
  const perfNote = $('perfNote');
  const PERF_NOTE_DEFAULT = perfNote ? perfNote.textContent : '';

  function applyBg() {
    if (typeof LotrisBG !== 'undefined') {
      LotrisBG.setReducedMotion(!perf.bgAnim);
    }
    if (typeof lotrisTitle !== 'undefined') {
      lotrisTitle.setReducedMotion(!perf.bgAnim);
    }
    document.body.classList.toggle('bg-still', !perf.bgAnim);
  }

  function applyFx() {
    if (typeof window.lotrisSetShaders !== 'function') {
      if (perfNote) perfNote.textContent = 'Visual effects will switch on the next time the game loads.';
      return;
    }
    const running = window.lotrisSetShaders(perf.fx);
    if (perfNote) perfNote.textContent = perf.fx && !running ? 'Visual effects could not start on this device (no WebGL), so the simple graphics stay on.' : perf.fx && running ? PERF_NOTE_DEFAULT : 'Visual effects are off (simple graphics). Saved on this device.';
  }

  function applyAll() {
    applyBg();
    applyFx();
  }

  // ---- Performance switches ----
  Object.keys(perfBtns).forEach(function (key) {
    const btn = perfBtns[key];
    if (!btn) return;
    paintSwitch(btn, perf[key]);
    btn.addEventListener('click', function () {
      perf[key] = !perf[key];
      S.savePerf(store, perf);
      paintSwitch(btn, perf[key]);
      if (key === 'bgAnim') applyBg();
      else applyFx();
    });
  });

  // ---- 30-world Background picker (Options) ----
  const bgSelect = $('bgSelect');
  if (bgSelect && typeof LotrisBG !== 'undefined' && LotrisBG.list) {
    bgSelect.textContent = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Random / Auto (30)';
    bgSelect.appendChild(autoOpt);
    LotrisBG.list().forEach(function (scene) {
      const opt = document.createElement('option');
      opt.value = scene.id;
      opt.textContent = scene.name;
      bgSelect.appendChild(opt);
    });
    if (LotrisBG.getMode) bgSelect.value = LotrisBG.getMode();
    bgSelect.addEventListener('change', function () {
      if (LotrisBG.setMode) LotrisBG.setMode(bgSelect.value);
    });
    bgSelect.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  // ---- About version label (read-only) ----
  const verEl = $('aboutVersion');
  if (verEl) {
    verEl.textContent = 'LoTris <3  v' + (typeof LOTRIS_VERSION === 'string' ? LOTRIS_VERSION : '');
  }

  // ---- Public hook read by index.html and glue.js ----
  window.lotrisSettings = {
    touchCfg: function () { return S.touchConfig(); },
    perf: function () { return Object.assign({}, perf); },
    beforeGame: function () {},
    applyAll: applyAll
  };

  applyAll();
})();
