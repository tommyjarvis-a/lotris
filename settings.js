/* LoTris settings (v1.4.1): the Performance toggles (background animation, visual effects) and the hidden developer settings. No DOM here.
   Everything is stored on the device (localStorage): lotris.perf, lotris.dev, lotris.dev.unlocked. settings-ui.js wires it to the page. */
(function (root) {
'use strict';
// ---- Developer settings table ----
// One entry per setting: key, label, group, min, max, step, def (default), when ('live' = applies at once, 'next' = from the next game), unit (text shown after the value), type ('range' or 'choice').
// A 'choice' entry has choices: an array of strings and def is one of them.
var DEV_KEY = 'lotris.dev';            // localStorage: JSON object { key: value } of the developer settings (only the keys that differ from the default are not required)
var DEV_UNLOCK_KEY = 'lotris.dev.unlocked';
var PERF_KEY = 'lotris.perf';          // localStorage: JSON { bgAnim: true|false, fx: true|false }, only keys the player has set

var DEV_DEFS = [
  { key: 'baseGravity', label: 'Base gravity: ms per row at level 1', group: 'Levels', min: 200, max: 3000, step: 50, def: 1000, when: 'live', unit: 'ms', type: 'range' },
  { key: 'maxSpeedup', label: 'MAX_SPEEDUP (last level is this much faster; 11 = level 10 at 83 ms)', group: 'Levels', min: 0, max: 20, step: 0.05, def: 11, when: 'live', unit: 'x', type: 'range' },
  { key: 'levels', label: 'Number of levels', group: 'Levels', min: 2, max: 30, step: 1, def: 10, when: 'next', unit: '', type: 'range' },
  { key: 'pointsPerLevel', label: 'Points per level', group: 'Levels', min: 1000, max: 50000, step: 500, def: 10000, when: 'live', unit: 'pts', type: 'range' },
  { key: 'softDelay', label: 'Soft drop: delay before fast repeat', group: 'Controls', min: 0, max: 500, step: 10, def: 150, when: 'live', unit: 'ms', type: 'range' },
  { key: 'softRate', label: 'Soft drop: fast repeat rate', group: 'Controls', min: 5, max: 60, step: 1, def: 20, when: 'live', unit: 'rows/s', type: 'range' },
  { key: 'dasDelay', label: 'Left/right repeat delay (0 = system repeat)', group: 'Controls', min: 0, max: 500, step: 10, def: 0, when: 'live', unit: 'ms', type: 'range' },
  { key: 'dasRate', label: 'Left/right repeat rate', group: 'Controls', min: 15, max: 200, step: 5, def: 50, when: 'live', unit: 'ms', type: 'range' },
  { key: 'lockDelay', label: 'Lock delay', group: 'Controls', min: 100, max: 2000, step: 50, def: 500, when: 'live', unit: 'ms', type: 'range' },
  { key: 'spawn', label: 'Pieces spawn in', group: 'Controls', min: null, max: null, step: null, def: 'hidden', when: 'live', unit: '', type: 'choice', choices: ['hidden', 'visible'] },
  { key: 'touchDownLock', label: 'Touch down-swipe lock cone (±°)', group: 'Controls', min: 15, max: 65, step: 1, def: 40, when: 'live', unit: '°', type: 'range' },
  { key: 'touchFlickAngle', label: 'Touch hard-drop flick cone (±°)', group: 'Controls', min: 10, max: 60, step: 1, def: 30, when: 'live', unit: '°', type: 'range' },
  { key: 'touchFlickSpeed', label: 'Touch hard-drop flick speed', group: 'Controls', min: 0.2, max: 1.5, step: 0.05, def: 0.6, when: 'live', unit: 'px/ms', type: 'range' },
  { key: 'boardOpacity', label: 'Board opacity', group: 'Look', min: 0, max: 100, step: 1, def: 55, when: 'live', unit: '%', type: 'range' },
  { key: 'bgBrightness', label: 'Background brightness', group: 'Look', min: 20, max: 100, step: 1, def: 100, when: 'live', unit: '%', type: 'range' },
  { key: 'tempoStep', label: 'Music tempo step per level', group: 'Music', min: 0, max: 0.1, step: 0.005, def: 0.03, when: 'live', unit: '', type: 'range' },
  { key: 'tempoCap', label: 'Music tempo cap', group: 'Music', min: 1, max: 2, step: 0.05, def: 1.25, when: 'live', unit: 'x', type: 'range' }
];

function devDef(key) {
  for (var i = 0; i < DEV_DEFS.length; i++) {
    if (DEV_DEFS[i].key === key) {
      return DEV_DEFS[i];
    }
  }
  return null;
}

function devDefaults() {
  var defaults = {};
  for (var i = 0; i < DEV_DEFS.length; i++) {
    defaults[DEV_DEFS[i].key] = DEV_DEFS[i].def;
  }
  return defaults;
}

function clampDevValue(def, v) {
  if (def.type === 'range') {
    if (typeof v !== 'number' || !isFinite(v)) return def.def;
    v = Math.round(v / def.step) * def.step;
    v = Number(v.toFixed(4));
    return Math.max(def.min, Math.min(def.max, v));
  } else if (def.type === 'choice') {
    return def.choices.indexOf(v) !== -1 ? v : def.def;
  }
}

function sanitizeDev(obj) {
  var sanitized = {};
  for (var i = 0; i < DEV_DEFS.length; i++) {
    var def = DEV_DEFS[i];
    sanitized[def.key] = clampDevValue(def, obj && obj[def.key]);
  }
  return sanitized;
}

function formatDevValue(def, v) {
  if (def.type === 'range') {
    if (def.unit === '%') return v + '%';
    if (def.unit === 'x') return v + 'x';
    if (def.unit === '°') return '±' + v + '°';
    if (def.key === 'tempoStep') return '+' + Math.round(v * 100) + '%';
    return def.unit ? v + ' ' + def.unit : String(v);
  } else if (def.type === 'choice') {
    return String(v);
  }
}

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

// v1.4.4: MAX_SPEEDUP default 0.7 -> 11, slider max 3 -> 20. Settings saved by older versions hold maxSpeedup values from the old range (at most 3,
// e.g. 0.7 or a maxed 3). Those are migrated once to the new default 11. The stored object gets v: DEV_SCHEMA so later choices in the new range,
// including values up to 3, are never overwritten again. Legacy data is stored without v.
var DEV_SCHEMA = 2;
var DEV_SCHEMA_KEY = 'v';
var OLD_SPEEDUP_MAX = 3;
function migrateDev(storage, raw) {
  if (!raw || raw[DEV_SCHEMA_KEY] === DEV_SCHEMA) return raw;
  var out = {};
  for (var k in raw) { if (Object.prototype.hasOwnProperty.call(raw, k)) out[k] = raw[k]; }
  var m = out.maxSpeedup;
  if (typeof m === 'number' && isFinite(m) && m <= OLD_SPEEDUP_MAX) out.maxSpeedup = 11;
  out[DEV_SCHEMA_KEY] = DEV_SCHEMA;
  try { if (storage) storage.setItem(DEV_KEY, JSON.stringify(out)); } catch (e) { /* ignore */ }
  return out;
}
function loadDev(storage) {
  return sanitizeDev(migrateDev(storage, readJson(storage, DEV_KEY)));
}

function saveDev(storage, dev) {
  try {
    if (!storage) return false;
    var saved = sanitizeDev(dev);
    saved[DEV_SCHEMA_KEY] = DEV_SCHEMA;   // saved by this version: never migrated again
    storage.setItem(DEV_KEY, JSON.stringify(saved));
    return true;
  } catch (e) {
    return false;
  }
}

function resetDev(storage) {
  try {
    if (storage) storage.removeItem(DEV_KEY);
  } catch (e) {}
  return devDefaults();
}

function isDevUnlocked(storage) {
  try {
    if (!storage) return false;
    return storage.getItem(DEV_UNLOCK_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function setDevUnlocked(storage, on) {
  try {
    if (!storage) return false;
    if (on) {
      storage.setItem(DEV_UNLOCK_KEY, '1');
    } else {
      storage.removeItem(DEV_UNLOCK_KEY);
    }
    return true;
  } catch (e) {
    return false;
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

function coreConfig(dev) {
  const d = sanitizeDev(dev);
  return {
    BASE_INTERVAL: d.baseGravity,
    MAX_SPEEDUP: d.maxSpeedup,
    LEVELS: d.levels,
    POINTS_PER_LEVEL: d.pointsPerLevel,
    LOCK_DELAY: d.lockDelay,
    SPAWN_Y: d.spawn === 'visible' ? 2 : 0
  };
}

function touchConfig(dev) {
  const d = sanitizeDev(dev);
  return {
    softDelay: d.softDelay,
    softMs: Math.round(1000 / d.softRate),
    dasDelay: d.dasDelay,
    dasRate: d.dasRate,
    downLockAngle: d.touchDownLock,
    flickAng: d.touchFlickAngle,
    flickV: d.touchFlickSpeed
  };
}

function tempoConfig(dev) {
  const d = sanitizeDev(dev);
  return {
    step: d.tempoStep,
    cap: d.tempoCap
  };
}

function lookConfig(dev) {
  const d = sanitizeDev(dev);
  return {
    boardFill: d.boardOpacity / 100,
    bgBrightness: d.bgBrightness / 100
  };
}

function settingsJson(dev, perf, version) {
  return JSON.stringify({
    version: version,
    perf: { bgAnim: perf.bgAnim === true, fx: perf.fx !== false },
    dev: sanitizeDev(dev)
  }, null, 2);
}

function createTapCounter(n, windowMs) {
  let count = 0;
  let last = -Infinity;
  return {
    tap: function (now) {
      if (now - last > windowMs) count = 0;
      last = now;
      count++;
      if (count >= n) { count = 0; return true; }
      return false;
    },
    left: function () {
      return n - count;
    }
  };
}

var LotrisSettings = { DEV_KEY: DEV_KEY, DEV_UNLOCK_KEY: DEV_UNLOCK_KEY, PERF_KEY: PERF_KEY, DEV_DEFS: DEV_DEFS, DEV_SCHEMA: DEV_SCHEMA, migrateDev: migrateDev, devDef: devDef, devDefaults: devDefaults, clampDevValue: clampDevValue, sanitizeDev: sanitizeDev, formatDevValue: formatDevValue, readJson: readJson, loadDev: loadDev, saveDev: saveDev, resetDev: resetDev, isDevUnlocked: isDevUnlocked, setDevUnlocked: setDevUnlocked, loadPerf: loadPerf, savePerf: savePerf, coreConfig: coreConfig, touchConfig: touchConfig, tempoConfig: tempoConfig, lookConfig: lookConfig, settingsJson: settingsJson, createTapCounter: createTapCounter };

if (typeof window !== 'undefined') window.LotrisSettings = LotrisSettings;
if (typeof module !== 'undefined') module.exports = LotrisSettings;
})(typeof window !== 'undefined' ? window : this);
