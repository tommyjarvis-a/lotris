/* LoTris settings UI (v1.4.1): wires the Performance switches (Options), the About version taps and the hidden developer menu to LotrisSettings.
   Loaded last. The DOM helpers at the top are exported for tests; the controller below only runs in a browser. */
(function () {
  'use strict';
  // Paint an on/off switch button: aria-checked true/false and the text of its .sw-v child ("ON" / "OFF").
  function paintSwitch(btn, on) {
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    const child = btn.querySelector('.sw-v');
    if (child) {
      child.textContent = on ? 'ON' : 'OFF';
    }
  }

  // Fill container (an empty element) with the developer settings rows. onChange(key, value) is called when the player changes a row: for a range input on every 'input' event with Number(input.value); for a choice row on click with the next entry of def.choices (wrapping around).
  // Returns { sync(values) }, where values is an object { key: value }: sync sets every control and its text from the values.
  function buildDevList(container, S, onChange) {
    const refs = {};   // key -> { def, input, out }  (input is the range input or the choice button; out is the value text element)
    container.textContent = '';
    let group = null;
    S.DEV_DEFS.forEach(function (def) {
      if (def.group !== group) {
        group = def.group;
        const groupDiv = document.createElement('div');
        groupDiv.className = 'dev-group';
        groupDiv.textContent = group.toUpperCase();
        container.appendChild(groupDiv);
      }
      const row = document.createElement('div');
      row.className = 'dev-row';
      row.dataset.key = def.key;
      const label = document.createElement('div');
      label.className = 'dev-label';
      label.textContent = def.label;
      const tag = document.createElement('span');
      tag.className = 'dev-tag';
      tag.textContent = def.when === 'live' ? 'LIVE' : 'NEXT GAME';
      label.appendChild(tag);
      row.appendChild(label);
      let control, out;
      if (def.type === 'range') {
        control = document.createElement('input');
        control.type = 'range';
        control.id = 'dev_' + def.key;
        control.min = String(def.min);
        control.max = String(def.max);
        control.step = String(def.step);
        control.setAttribute('aria-label', def.label);
        out = document.createElement('output');
        out.setAttribute('for', 'dev_' + def.key);
        control.addEventListener('input', function () {
          onChange(def.key, Number(control.value));
        });
      } else if (def.type === 'choice') {
        control = document.createElement('button');
        control.type = 'button';
        control.className = 'tv-switch';
        control.id = 'dev_' + def.key;
        control.setAttribute('aria-label', def.label);
        const swL = document.createElement('span');
        swL.className = 'sw-l';
        swL.textContent = def.label;
        control.appendChild(swL);
        out = document.createElement('span');
        out.className = 'sw-v';
        control.appendChild(out);
        control.addEventListener('click', function () {
          const choices = def.choices;
          const currentIndex = choices.indexOf(control.dataset.value);
          const nextIndex = (currentIndex + 1) % choices.length;
          const next = choices[nextIndex];
          control.dataset.value = next;
          onChange(def.key, next);
        });
      }
      row.appendChild(control);
      if (def.type !== 'choice') row.appendChild(out);   // a choice switch keeps its value text inside the button
      refs[def.key] = { def: def, input: control, out: out };
      container.appendChild(row);
    });
    function sync(values) {
      for (const key in refs) {
        const ref = refs[key];
        const v = values[key];
        if (ref.def.type === 'range') {
          ref.input.value = String(v);
          ref.out.textContent = S.formatDevValue(ref.def, v);
        } else if (ref.def.type === 'choice') {
          ref.input.dataset.value = String(v);
          ref.out.textContent = String(v).toUpperCase();
        }
      }
    }
    return { sync: sync, refs: refs };
  }

  // Copy text to the clipboard. Returns a Promise<boolean>. env = { navigator, document }. Use env.navigator.clipboard.writeText when it exists (resolve true, or false if it rejects); otherwise fall back to a hidden textarea: create it with env.document.createElement('textarea'), set value, style.position = 'fixed', style.opacity = '0', append to env.document.body, select(), call env.document.execCommand('copy') inside try/catch, remove the textarea, and resolve with the result (false on any error).
  function copyText(text, env) {
    if (env.navigator.clipboard && env.navigator.clipboard.writeText) {
      return env.navigator.clipboard.writeText(text).then(() => true).catch(() => false);
    } else {
      return new Promise((resolve) => {
        const textarea = env.document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        env.document.body.appendChild(textarea);
        textarea.select();
        let result = false;
        try {
          result = env.document.execCommand('copy');
        } catch (e) {
          result = false;
        }
        env.document.body.removeChild(textarea);
        resolve(result);
      });
    }
  }

  if (typeof module !== 'undefined') module.exports = { paintSwitch: paintSwitch, buildDevList: buildDevList, copyText: copyText };
  if (typeof window === 'undefined') return;
  window.LotrisSettingsUI = { paintSwitch: paintSwitch, buildDevList: buildDevList, copyText: copyText };

  const S = window.LotrisSettings;
  if (!S) return;
  const $ = function (id) { return document.getElementById(id); };
  let store = null;
  try { store = window.localStorage; } catch (e) { store = null; }
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let perf = S.loadPerf(store, mq.matches);
  let dev = S.loadDev(store);
  let unlocked = S.isDevUnlocked(store);
  const defaults = S.devDefaults();
  const perfNote = $('perfNote'), devNote = $('devNote'), aboutHint = $('aboutHint');
  const perfBtns = { bgAnim: $('perfBg'), fx: $('perfFx') };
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
  function applyCore(includeNext) {
    if (typeof setLotrisConfig === 'function') {
      const c = S.coreConfig(dev);
      if (!includeNext) {
        delete c.LEVELS;
      }
      setLotrisConfig(c);
    }
  }
  function applyTempo() {
    if (typeof audio !== 'undefined' && audio.setTempo) {
      const t = S.tempoConfig(dev);
      audio.setTempo(t.step, t.cap);
    }
  }
  function applyLook(force) {
    const l = S.lookConfig(dev);
    if (force || dev.boardOpacity !== defaults.boardOpacity) {
      if (typeof LotrisBG !== 'undefined') {
        LotrisBG.setBoardFill(l.boardFill);
      }
    }
    if (force || dev.bgBrightness !== defaults.bgBrightness) {
      if (typeof LotrisBG !== 'undefined') {
        LotrisBG.setBrightness(l.bgBrightness);
      }
    }
  }
  function applyAll() {
    applyBg();
    applyFx();
    applyCore(true);
    applyTempo();
    applyLook(false);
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
      if (key === 'bgAnim') {
        applyBg();
      } else {
        applyFx();
      }
    });
  });

  // ---- Developer settings ----
  const devList = $('devList');
  let ui = null;
  function onDevChange(key, value) {
    dev[key] = value;
    dev = S.sanitizeDev(dev);
    S.saveDev(store, dev);
    if (ui) {
      ui.sync(dev);
    }
    if (key === 'boardOpacity' || key === 'bgBrightness') {
      applyLook(true);
    } else if (key === 'tempoStep' || key === 'tempoCap') {
      applyTempo();
    } else if (key === 'baseGravity' || key === 'maxSpeedup' || key === 'pointsPerLevel' || key === 'lockDelay' || key === 'spawn') {
      applyCore(false);
    }
    setDevNote('');
  }
  if (devList) { ui = buildDevList(devList, S, onDevChange); ui.sync(dev); }
  function setDevNote(text) { if (devNote) devNote.textContent = text; }
  function setHint(text) { if (aboutHint) aboutHint.textContent = text; }
  function resetDev() {
    dev = S.resetDev(store);
    applyCore(true);
    applyTempo();
    applyLook(true);
    if (ui) {
      ui.sync(dev);
    }
    setDevNote('Defaults restored.');
  }
  function copyDev() {
    const text = S.settingsJson(dev, perf, typeof LOTRIS_VERSION === 'string' ? LOTRIS_VERSION : '');
    return copyText(text, { navigator: window.navigator, document: document }).then(function (ok) {
      setDevNote(ok ? 'Copied to the clipboard.' : 'Could not copy. Select the text and copy it by hand.');
      return ok;
    });
  }
  $('devReset') && $('devReset').addEventListener('click', resetDev);
  $('devCopy') && $('devCopy').addEventListener('click', copyDev);

  // ---- About: tap the version 7 times to unlock the developer menu ----
  const verEl = $('aboutVersion'), devOpen = $('devOpen');
  const tapper = S.createTapCounter(7, 1500);
  function showDevButton() { if (devOpen) devOpen.hidden = !unlocked; }
  if (verEl) {
    verEl.textContent = 'LoTris <3  v' + (typeof LOTRIS_VERSION === 'string' ? LOTRIS_VERSION : '');
    verEl.addEventListener('click', function () {
      if (unlocked) {
        setHint('Developer settings are unlocked.');
        return;
      }
      const done = tapper.tap(Date.now());
      if (done) {
        unlocked = true;
        S.setDevUnlocked(store, true);
        showDevButton();
        setHint('Developer settings unlocked.');
      } else {
        const left = tapper.left();
        setHint(left + (left === 1 ? ' more tap' : ' more taps') + ' to unlock developer settings.');
      }
    });
  }
  showDevButton();

  applyAll();

  // beforeGame() is called by the page just before it creates a game: the settings that apply from the next game (number of levels) take effect here.
  window.lotrisSettings = {
    perf: function () { return { bgAnim: perf.bgAnim, fx: perf.fx }; },
    dev: function () { return Object.assign({}, dev); },
    isUnlocked: function () { return unlocked; },
    setPerf: function (patch) {
      for (const key in patch) {
        if (key === 'bgAnim' || key === 'fx') {
          perf[key] = patch[key];
          if (perfBtns[key]) {
            paintSwitch(perfBtns[key], perf[key]);
          }
          S.savePerf(store, perf);
          if (key === 'bgAnim') {
            applyBg();
          } else {
            applyFx();
          }
        }
      }
      return Object.assign({}, perf);
    },
    setDev: function (patch) {
      dev = S.sanitizeDev(Object.assign({}, dev, patch));
      S.saveDev(store, dev);
      if (ui) {
        ui.sync(dev);
      }
      applyCore(false);
      applyTempo();
      applyLook(true);
      return Object.assign({}, dev);
    },
    resetDev: resetDev,
    copy: copyDev,
    tapVersion: function () { return verEl ? verEl.click() : undefined; },
    touchCfg: function () { return S.touchConfig(dev); },
    beforeGame: function () { applyCore(true); }
  };
})();
