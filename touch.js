// touch.js - LoTris <3 Concept A (Down-swipe drop) touch gestures and the keyboard map.
// createGestures(h) is a pure state machine (no DOM; every call gets an explicit timestamp t in ms) so tests can drive it.
// setupTouch(el, h) wires it to pointer events.
// h: { left(), right(), rotate(), softDrop(), hardDrop(), hold(), enabled() -> bool, cell() -> px, cfg?() -> { downLockAngle?, downLockRatio?, flickAng?, flickV?, ... } }
// Gestures on the screen: swipe left / right = move, tap = rotate, swipe up = hold,
// drag down slowly = 1:1 soft drop (slide back up cancels), quick flick straight down = hard drop on lift.
(function (root) {
  'use strict';
  const TAP_MS = 250;           // a press that stays put and is released within this many ms is a tap (rotate); a longer one, without movement, does nothing
  const SOFT_MS = 50;           // ms per row while soft-dropping on keyboard (20 rows per second)
  const SOFT_KEY_DELAY = 150;   // ms a soft-drop key is held before the fast repeat starts

  // Concept A touch defaults (CSS px / ms, tuned for 36 px cells; downLockAngle ±40° ≈ downLockRatio 1.2)
  const TOUCH_DEFAULTS = {
    lockPx: 12,          // px of movement before axis lock commits
    downLockRatio: 1.2,  // dy > 1.2 * |dx| (~±40°) to lock down
    downLockAngle: 40,   // ±40° cone from straight down (tunable in Dev menu)
    hyst: 1.15,          // sideways bias: down lock switches to horizontal if |dx| > 1.15 * dy and |dx| > 0.8 cell before soft drop starts
    softStart: 0.5,      // cells of downward travel before soft drop starts
    softGain: 1.0,       // rows dropped per cell of pull (1:1)
    upCancel: 0.6,       // cells of sliding back up from deepest pull to cancel soft drop
    flickV: 0.6,         // px/ms peak downward speed for hard-drop flick (tunable in Dev menu)
    flickAng: 30,        // ±30° allowed angle from straight down for flick (tunable in Dev menu)
    flickMin: 1.0,       // cells minimum downward travel for a flick
    flickWin: 90,        // ms window for peak downward speed
    flickPause: 70       // ms stillness before lift that suppresses flick
  };

  function angleFromDown(dx, dy) {
    if (dy <= 0) return 180;
    return Math.atan2(Math.abs(dx), dy) * 180 / Math.PI;
  }

  function resolveTune(cfg) {
    const t = Object.assign({}, TOUCH_DEFAULTS, cfg || {});
    if (cfg && typeof cfg.downLockRatio === 'number' && isFinite(cfg.downLockRatio) && cfg.downLockRatio > 0) {
      t.downLockRatio = cfg.downLockRatio;
    } else if (cfg && typeof cfg.downLockAngle === 'number' && isFinite(cfg.downLockAngle) && cfg.downLockAngle > 0 && cfg.downLockAngle < 89) {
      t.downLockRatio = cfg.downLockAngle === 40 ? TOUCH_DEFAULTS.downLockRatio : (1 / Math.tan(cfg.downLockAngle * Math.PI / 180));
    }
    return t;
  }

  function createGestures(h) {
    let id = null;          // active pointer id, or null
    let mode = 'idle';      // 'idle' | 'press' (down, undecided) | 'swipe' (finger moved) | 'done' (used up by swipe-up hold)
    let lock = null;        // null | 'h' | 'up' | 'down' | 'down-cancelled'
    let x0 = 0, y0 = 0, t0 = 0, anchorX = 0;
    let softOn = false, deepest = 0, rowsDone = 0;
    let samples = [];
    const slop = () => Math.max(10, h.cell() * 0.45);   // finger drift allowed before a press becomes a swipe
    const getTune = () => resolveTune(typeof h.cfg === 'function' ? h.cfg() : null);

    function reset() {
      id = null;
      mode = 'idle';
      lock = null;
      softOn = false;
      deepest = 0;
      rowsDone = 0;
      samples = [];
    }

    function pushSample(x, y, t) {
      samples.push({ x, y, t });
      while (samples.length > 2 && t - samples[0].t > 250) samples.shift();
    }

    function releaseVelocity(win) {
      const n = samples.length;
      if (n < 2) return { vx: 0, vy: 0, dt: 1 };
      const b = samples[n - 1], tEnd = b.t;
      let a = samples[0];
      for (let i = n - 1; i >= 0; i--) {
        a = samples[i];
        if (tEnd - samples[i].t >= win) break;
      }
      const dt = Math.max(1, b.t - a.t);
      return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt, dt };
    }

    // Peak downward speed over any ~flickWin ms span ending within the last 2 windows before lift,
    // plus stillness time since the finger last moved more than 3 px.
    function flickVelocity(win) {
      const n = samples.length;
      if (n < 2) return { vy: 0, still: 0, vx: 0 };
      const tEnd = samples[n - 1].t;
      let best = -Infinity;
      for (let j = n - 1; j >= 1; j--) {
        if (tEnd - samples[j].t > 2 * win) break;
        for (let i = j - 1; i >= 0; i--) {
          const dt = samples[j].t - samples[i].t;
          if (dt >= win * 0.5) {
            best = Math.max(best, (samples[j].y - samples[i].y) / dt);
          }
          if (dt >= win) break;
        }
      }
      const rv = releaseVelocity(win);
      if (best === -Infinity) best = rv.vy;
      let k = n - 1;
      while (k > 0 && Math.hypot(samples[n - 1].x - samples[k - 1].x, samples[n - 1].y - samples[k - 1].y) <= 3) k--;
      const still = tEnd - samples[k].t;
      return { vy: best, still, vx: rv.vx };
    }

    function pullSoft(pull, c, tune) {
      const target = Math.floor(Math.max(0, pull) * tune.softGain / c);
      if (target > rowsDone) {
        const doSoft = h.softDrop || h.soft;
        let n = target - rowsDone;
        while (n-- > 0) {
          if (doSoft && doSoft() === false) break;
        }
        rowsDone = target;
      }
    }

    function down(pid, x, y, t) {
      if (id !== null || !h.enabled()) return false;
      id = pid;
      x0 = x;
      y0 = y;
      t0 = t;
      anchorX = x;
      mode = 'press';
      lock = null;
      softOn = false;
      deepest = 0;
      rowsDone = 0;
      samples = [{ x, y, t }];
      return true;
    }

    function move(pid, x, y, t) {
      if (pid !== id || mode === 'idle' || mode === 'done') return;
      pushSample(x, y, t);
      const c = h.cell();
      const tune = getTune();
      const dx = x - x0;
      const dy = y - y0;

      // Shared 12 px axis lock
      if (!lock && Math.hypot(dx, dy) >= tune.lockPx) {
        if (dy < 0 && -dy > Math.abs(dx) * 1.5) lock = 'up';
        else if (dy > 0 && dy > Math.abs(dx) * tune.downLockRatio) lock = 'down';
        else lock = 'h';
        if (lock !== 'up') mode = 'swipe';
      }

      // Horizontal movement: allowed when unlocked or locked horizontally (never during down-lock)
      if (lock === null || lock === 'h') {
        let d = x - anchorX;
        while (Math.abs(d) >= c) {
          if (d > 0) h.right();
          else h.left();
          anchorX += (d > 0 ? c : -c);
          d = x - anchorX;
          if (!lock) { lock = 'h'; mode = 'swipe'; }
        }
      }

      if (!lock && Math.hypot(dx, dy) > slop()) mode = 'swipe';

      // Swipe up = hold (unchanged)
      if ((lock === null || lock === 'up' || lock === 'h') && (mode === 'press' || mode === 'swipe') && (y0 - y) > c * 2 && (y0 - y) > Math.abs(dx) * 1.5) {
        h.hold();
        mode = 'done';
        return;
      }

      // Concept A: 1:1 soft drop while locked down, cancel on slide back up
      if (lock === 'down') {
        // Reclassify to horizontal if finger turns sideways before soft drop starts
        if (!softOn && Math.abs(dx) > tune.hyst * Math.max(dy, 1) && Math.abs(dx) > c * 0.8) {
          lock = 'h';
          anchorX = x;
          return;
        }
        const pull = dy - tune.softStart * c;
        if (!softOn && pull > 0) {
          softOn = true;
          deepest = 0;
          rowsDone = 0;
        }
        if (softOn) {
          if (pull > deepest) deepest = pull;
          if (deepest - pull > tune.upCancel * c) {
            softOn = false;
            lock = 'down-cancelled';
            return;
          }
          pullSoft(pull, c, tune);
        }
      } else if (lock === 'down-cancelled' && (dy - tune.softStart * c) > deepest) {
        lock = 'down';
        softOn = true;
      }
    }

    function up(pid, x, y, t) {
      if (pid !== id) return;
      pushSample(x, y, t);
      const c = h.cell();
      const tune = getTune();
      const dx = x - x0;
      const dy = y - y0;
      const dt = t - t0;

      if (mode === 'press' && dt < TAP_MS) {
        h.rotate();   // two quick taps are simply two rotations
      } else if (mode !== 'done') {
        // Concept A hard-drop flick decided strictly on lift
        const v = flickVelocity(tune.flickWin);
        const ang = angleFromDown(dx, dy);
        const moving = v.still <= tune.flickPause;
        const downish = dy > 0 && (lock === 'down' || lock === null);
        const flick = moving && downish && dy >= tune.flickMin * c && v.vy >= tune.flickV && ang <= tune.flickAng;
        if (flick) {
          const doHard = h.hardDrop || h.hard;
          if (doHard) doHard();
        }
      }
      reset();
    }

    function cancel(pid) {
      if (pid === id) reset();
    }

    function tick() {}   // kept so older callers still work: nothing is time-driven on the board

    return {
      down, move, up, cancel, tick,
      get mode() { return mode; },
      get lock() { return lock; },
      get active() { return id !== null; }
    };
  }

  // isGestureBlocked(target): true when a touch that starts on target must not start a board gesture (it belongs to a real control).
  // v1.4.2: plain <label> text (the HUD captions HOLD, SCORE, ...) is not a control, so it is not listed: swipes may start there.
  // v1.4.2: x, y (optional) are where the finger landed. Chromium on touch screens snaps a touch that lands a few px
  // outside a small button (e.g. the 44 px pause button) to that button, so e.target is the button although the finger is
  // not on it. Such a touch is not on a control: if x, y lie outside the control's box, the gesture is not blocked.
  function isGestureBlocked(target, x, y) {
    if (target == null || typeof target.closest !== 'function') {
      return false;
    }
    const ctl = target.closest('button, a, input, select, textarea, [role="button"], [role="switch"]');
    if (ctl === null) {
      return false;
    }
    if (typeof x === 'number' && typeof y === 'number' && typeof ctl.getBoundingClientRect === 'function') {
      const r = ctl.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0 && (x < r.left || x > r.right || y < r.top || y > r.bottom)) {
        return false;
      }
    }
    return true;
  }

  // touchPoint(e): [x, y] of a pointer event or of the first touch of a touch event, or [] when unknown.
  function touchPoint(e) {
    if (typeof e.clientX === 'number') return [e.clientX, e.clientY];
    const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    return t ? [t.clientX, t.clientY] : [];
  }

  // safePrevent(e): call e.preventDefault() only when the event can be cancelled.
  function safePrevent(e) {
    if (e.cancelable !== false) {
      e.preventDefault();
    }
  }

  // swallowTouch(e, h): the touchstart / touchmove handler. Outside page-wide mode it always swallows (the old board-only behaviour).
  // In page-wide mode it swallows only during active play and only when the touch did not start on a real control.
  function swallowTouch(e, h) {
    if (h.anywhere) {
      if (!h.enabled() || isGestureBlocked(e.target, ...touchPoint(e))) {
        return;
      }
    }
    safePrevent(e);
  }

  function setupTouch(el, h) {
    const gs = createGestures(h);
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (h.anywhere && isGestureBlocked(e.target, ...touchPoint(e))) return;   // v1.4.1: a touch on a real button (pause, menu...) stays with that button
      if (gs.down(e.pointerId, e.clientX, e.clientY, performance.now())) {
        safePrevent(e);
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      }
    }, { passive: false });
    el.addEventListener('pointermove', function (e) {
      gs.move(e.pointerId, e.clientX, e.clientY, performance.now());
    }, { passive: false });
    el.addEventListener('pointerup', function (e) {
      gs.up(e.pointerId, e.clientX, e.clientY, performance.now());
    });
    el.addEventListener('pointercancel', function (e) { gs.cancel(e.pointerId); });
    el.addEventListener('lostpointercapture', function (e) { gs.cancel(e.pointerId); });
    const stop = function (e) { safePrevent(e); };
    // v1.4.2: with h.anywhere the listeners sit on the whole page, so touches are swallowed only during active play (and never on a real control).
    // On the title, the menus, the panels, pause and game over the touch is left alone: taps become clicks and panels scroll.
    const stopFree = function (e) { swallowTouch(e, h); };
    el.addEventListener('touchstart', stopFree, { passive: false });
    el.addEventListener('touchmove', stopFree, { passive: false });
    el.addEventListener('contextmenu', stop, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function (n) { document.addEventListener(n, stop, { passive: false }); });
    return {
      gestures: gs,
      destroy() { el.removeEventListener('touchstart', stopFree); el.removeEventListener('touchmove', stopFree); }
    };
  }

  // ---- Keyboard (v1.3.2) ----
  // playKeyAction(key): what a KeyboardEvent.key does during play, or null. Arrows and WASD are equivalent; X / Z / Control rotate, C / Shift hold,
  // Space hard-drops, P / Escape open the pause menu.
  function playKeyAction(key) {
    switch (String(key).toLowerCase()) {
      case 'arrowleft': case 'a': return 'left';
      case 'arrowright': case 'd': return 'right';
      case 'arrowdown': case 's': return 'soft';
      case 'arrowup': case 'w': case 'x': return 'cw';
      case 'z': case 'control': return 'ccw';
      case ' ': return 'hard';
      case 'c': case 'shift': return 'hold';
      case 'p': case 'escape': return 'pause';
      default: return null;
    }
  }

  // createKeyInput(h): keyboard state for play, with a game-driven soft-drop repeat that does not depend on the OS key repeat.     // h: { enabled() -> bool (a game is running and not paused), left(), right(), soft() (one row down, scores as before), cw(), ccw(), hard(), hold(), pause() }
  // keydown(key, repeat) / keyup(key) / update(dtMs) / releaseAll(). Holding Down or S (or both) drops one row at once, then after SOFT_KEY_DELAY ms
  // one row every SOFT_MS ms (20 rows/s) until every soft-drop key is released, the game is paused, or the window loses focus. Both keys together are one repeater.
  // v1.4.1: an optional h.cfg() -> { softDelay, softMs, dasDelay, dasRate } changes these timings at run time (developer settings). dasDelay 0 (the default) keeps the
  // system key repeat for Left / Right; above 0 the game drives the Left / Right repeat itself (first move at once, then every dasRate ms after dasDelay ms).
  function createKeyInput(h) {
    const held = new Set();   // soft-drop keys currently down (normalised)
    const dirs = [];          // left/right keys currently down, oldest first: { key, action }
    let elapsed = 0, nextAt = SOFT_KEY_DELAY;
    let dasElapsed = 0, dasNext = 0;
    function cfg() {
      const defaultCfg = { softDelay: SOFT_KEY_DELAY, softMs: SOFT_MS, dasDelay: 0, dasRate: 50 };
      if (typeof h.cfg === 'function') {
        const userCfg = h.cfg() || {};
        return {
          softDelay: Number.isFinite(userCfg.softDelay) ? userCfg.softDelay : defaultCfg.softDelay,
          softMs: Number.isFinite(userCfg.softMs) ? userCfg.softMs : defaultCfg.softMs,
          dasDelay: Number.isFinite(userCfg.dasDelay) ? userCfg.dasDelay : defaultCfg.dasDelay,
          dasRate: Number.isFinite(userCfg.dasRate) ? userCfg.dasRate : defaultCfg.dasRate
        };
      }
      return defaultCfg;
    }
    function releaseAll() {
      held.clear(); dirs.length = 0; elapsed = 0; nextAt = cfg().softDelay; dasElapsed = 0; dasNext = 0;
    }
    function pressSoft(src) {
      if (!h.enabled()) return false;
      if (held.has(src)) return true;   // a second press of the same source is ignored
      const first = held.size === 0;
      held.add(src);
      if (first) { elapsed = 0; nextAt = cfg().softDelay; h.soft(); }   // a 2nd source held at the same time joins the running repeater: no extra step
      return true;
    }
    function releaseSoft(src) { held.delete(src); if (held.size === 0) { elapsed = 0; nextAt = cfg().softDelay; } }
    function keydown(key, repeat) {
      const action = playKeyAction(key);
      if (!action) return null;
      if (action === 'pause') { h.pause(); return action; }
      if (!h.enabled()) return action;
      if (action === 'soft') {
        if (!repeat) pressSoft(String(key).toLowerCase());   // OS key repeat is ignored: the game drives the repeat
        return action;
      }
      if (action === 'left' || action === 'right') {
        const c = cfg();
        if (c.dasDelay > 0) {
          if (repeat) return action;
          const k = String(key).toLowerCase();
          const index = dirs.findIndex(d => d.key === k);
          if (index !== -1) dirs.splice(index, 1);
          dirs.push({ key: k, action: action });
          h[action]();
          dasElapsed = 0;
          dasNext = c.dasDelay;
          return action;
        }
      }
      h[action]();
      return action;
    }
    function keyup(key) {
      const action = playKeyAction(key);
      if (action === 'soft') releaseSoft(String(key).toLowerCase());
      else if (action === 'left' || action === 'right') {
        const k = String(key).toLowerCase();
        const index = dirs.findIndex(d => d.key === k);
        if (index !== -1) dirs.splice(index, 1);
        if (dirs.length > 0) {
          dasElapsed = 0;
          dasNext = cfg().dasDelay;
        }
      }
    }
    function update(dt) {
      if (held.size === 0 && dirs.length === 0) return;
      if (!h.enabled()) { releaseAll(); return; }
      const c = cfg();
      if (held.size > 0) {
        elapsed += dt;
        let guard = 0;
        while (elapsed >= nextAt && guard++ < 20) { h.soft(); nextAt += c.softMs; }
      }
      if (c.dasDelay <= 0) {
        dirs.length = 0;
        return;
      }
      if (dirs.length === 0) return;
      dasElapsed += dt;
      let guard = 0;
      while (dasElapsed >= dasNext && guard++ < 20) {
        h[dirs[dirs.length - 1].action]();
        dasNext += Math.max(1, c.dasRate);
      }
    }
    return { keydown, keyup, update, releaseAll, pressSoft, releaseSoft, isSoftHeld: (src) => (src === undefined ? held.size > 0 : held.has(src)) };
  }

  // ---- Drop button (v1.3.3) ----
  root.createGestures = createGestures;
  root.setupTouch = setupTouch;
  root.isGestureBlocked = isGestureBlocked;
  root.safePrevent = safePrevent;
  root.touchPoint = touchPoint;
  root.swallowTouch = swallowTouch;
  root.playKeyAction = playKeyAction;
  root.createKeyInput = createKeyInput;
  root.TOUCH_DEFAULTS = TOUCH_DEFAULTS;
  if (typeof module !== 'undefined') module.exports = { createGestures: createGestures, isGestureBlocked: isGestureBlocked, safePrevent: safePrevent, touchPoint: touchPoint, swallowTouch: swallowTouch, playKeyAction: playKeyAction, createKeyInput: createKeyInput, TOUCH_DEFAULTS: TOUCH_DEFAULTS, SOFT_MS: SOFT_MS, SOFT_KEY_DELAY: SOFT_KEY_DELAY, TAP_MS: TAP_MS };
})(typeof window !== 'undefined' ? window : globalThis);
