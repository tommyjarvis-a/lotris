/* LoTris settings (v1.7.0): Performance toggles (background animation, visual effects) and internal gameplay defaults. No DOM here.
   Stored on the device (localStorage): lotris.perf. settings-ui.js wires it to the page. */
(function (root) {
'use strict';

var PERF_KEY = 'lotris.perf'; // localStorage: JSON { bgAnim: true|false, fx: true|false }

// Clean internal gameplay defaults (Concept A touch controls ±40°/±30°/0.6 px/ms, NES/SNES gravity, Sumi-e dust v3)
var TOUCH_DEFAULTS = Object.freeze({
  softDelay: 150,
  softMs: 50,
  dasDelay: 0,
  dasRate: 50,
  downLockAngle: 40,
  flickAng: 30,
  flickV: 0.6
});

var TEMPO_DEFAULTS = Object.freeze({
  step: 0.03,
  cap: 1.25
});

var LOOK_DEFAULTS = Object.freeze({
  boardFill: 0.55,
  bgBrightness: 1.0
});

function readJson(storage, key) {
  try {
    if (!storage) return null;
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function loadPerf(storage, reducedMotion) {
  const perf = { bgAnim: !reducedMotion, fx: true };
  const stored = readJson(storage, PERF_KEY);
  if (stored) {
    if (typeof stored.bgAnim === 'boolean') perf.bgAnim = stored.bgAnim;
    if (typeof stored.fx === 'boolean') perf.fx = stored.fx;
  }
  return perf;
}

function savePerf(storage, perf) {
  try {
    if (!storage) return false;
    storage.setItem(PERF_KEY, JSON.stringify({ bgAnim: perf.bgAnim === true, fx: perf.fx !== false }));
    return true;
  } catch (e) {
    return false;
  }
}

function touchConfig() {
  return Object.assign({}, TOUCH_DEFAULTS);
}

function tempoConfig() {
  return Object.assign({}, TEMPO_DEFAULTS);
}

function lookConfig() {
  return Object.assign({}, LOOK_DEFAULTS);
}

var LotrisSettings = {
  PERF_KEY: PERF_KEY,
  TOUCH_DEFAULTS: TOUCH_DEFAULTS,
  TEMPO_DEFAULTS: TEMPO_DEFAULTS,
  LOOK_DEFAULTS: LOOK_DEFAULTS,
  readJson: readJson,
  loadPerf: loadPerf,
  savePerf: savePerf,
  touchConfig: touchConfig,
  tempoConfig: tempoConfig,
  lookConfig: lookConfig
};

if (typeof window !== 'undefined') window.LotrisSettings = LotrisSettings;
if (typeof module !== 'undefined') module.exports = LotrisSettings;
})(typeof window !== 'undefined' ? window : this);
