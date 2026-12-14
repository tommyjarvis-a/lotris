// touch.js - LoTris <3 touch gestures, the on-screen drop button and the keyboard map.
// createGestures(h) is a pure state machine (no DOM; every call gets an explicit timestamp t in ms) so tests can drive it.
// setupTouch(el, h) wires it to pointer events.
// h: { left(), right(), rotate(), hold(), enabled() -> bool, cell() -> px }
// Gestures on the board: swipe left / right = move, tap = rotate, swipe up = hold. There is no double-tap drop and no tap-and-hold drop any more (v1.3.3):
// fast dropping on a touch screen is the separate drop button (setupDropButton below), which reuses the keyboard soft-drop repeater.
(function (root) {
  'use strict';
  const TAP_MS = 250;      // a press that stays put and is released within this many ms is a tap (rotate); a longer one, without movement, does nothing
  const SOFT_MS = 50;      // ms per row while soft-dropping (20 rows per second)
  const SOFT_KEY_DELAY = 150;   // ms a soft-drop key or the drop button is held before the fast repeat starts

  function createGestures(h) {
    let id = null;          // active pointer id, or null
    let mode = 'idle';      // 'idle' | 'press' (down, undecided) | 'swipe' (finger moved) | 'done' (used up by swipe-up hold)
    let x0 = 0, y0 = 0, t0 = 0, anchorX = 0;
    const slop = () => Math.max(10, h.cell() * 0.45);   // finger drift allowed before a press becomes a swipe

    function down(pid, x, y, t) {
      if (id !== null || !h.enabled()) return false;
      id = pid;
      x0 = x;
      y0 = y;
      t0 = t;
      anchorX = x;
      mode = 'press';
      return true;
    }

    function move(pid, x, y, t) {
      if (pid !== id || mode === 'idle' || mode === 'done') return;
      const c = h.cell();
      let dx = x - anchorX;
      while (Math.abs(dx) >= c) {
        if (dx > 0) h.right();
        else h.left();
        anchorX += (dx > 0 ? c : -c);
        dx = x - anchorX;
        if (mode === 'press') mode = 'swipe';
      }
      if (mode === 'press' && Math.hypot(x - x0, y - y0) > slop()) mode = 'swipe';
      if ((mode === 'press' || mode === 'swipe') && (y0 - y) > c * 2 && (y0 - y) > Math.abs(x - x0) * 1.5) {
        h.hold();
        mode = 'done';
      }
    }

    function up(pid, x, y, t) {
      if (pid !== id) return;
      if (mode === 'press' && t - t0 < TAP_MS) h.rotate();   // two quick taps are simply two rotations
      id = null;
      mode = 'idle';
    }

    function cancel(pid) {
      if (pid === id) {
        id = null;
        mode = 'idle';
      }
    }

    function tick() {}   // kept so older callers still work: nothing is time-driven on the board any more

    return { down, move, up, cancel, tick, get mode() { return mode; }, get active() { return id !== null; } };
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
      if (h.anywhere && isGestureBlocked(e.target, ...touchPoint(e))) return;   // v1.4.1: a touch on a real button (DROP, pause, menu...) stays with that button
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

  // createKeyInput(h): keyboard state for play, with a game-driven soft-drop repeat that does not depend on the OS key repeat. The on-screen drop button
  // (setupDropButton) uses the same repeater through pressSoft('btn') / releaseSoft('btn'), so a held button drops exactly like a held Down / S.
  // h: { enabled() -> bool (a game is running and not paused), left(), right(), soft() (one row down, scores as before), cw(), ccw(), hard(), hold(), pause() }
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
  // setupDropButton(el, keys, opts): the touch screen's "drop faster" button. keys is a createKeyInput() result. Holding the button is a held soft-drop
  // key: one row at once, then after SOFT_KEY_DELAY ms a row every SOFT_MS ms, until the finger lifts, the pointer is cancelled (pointercancel / touchcancel /
  // lost capture), the window loses focus or the page hides, or the game pauses or ends (the game loop releases every soft source then).
  // The button sits outside the board element, so it can never start a swipe or a tap there; the board and the button take separate fingers.
  function setupDropButton(el, keys, opts) {
    opts = opts || {};
    const DOWN = opts.downClass || 'is-down';
    let pid = null;
    let raf = 0;
    function setDown(on) { el.classList.toggle(DOWN, on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    function release() {
      if (pid === null) return;
      const id = pid;
      pid = null;
      keys.releaseSoft('btn');
      setDown(false);
      try { el.releasePointerCapture(id); } catch (err) {}
    }
    // The game can end a hold by itself (pause, game over, blur): follow keys, so the button never looks pressed while nothing drops.
    function watch() {
      raf = 0;
      if (pid === null) return;
      if (!keys.isSoftHeld('btn')) { release(); return; }
      raf = requestAnimationFrame(watch);
    }
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // v1.4.3: Chrome/Android snaps a touch that lands a few px outside the DROP pill onto the pill, so pointerdown
      // targets the button although the finger is outside it. Such a touch is not a DROP press (it stays a page gesture).
      if ((e.pointerType === 'touch' || e.pointerType === 'pen') && typeof e.clientX === 'number' && typeof e.clientY === 'number') {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 &&
            (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) {
          return;
        }
      }
      safePrevent(e);
      if (pid !== null) { if (pid === e.pointerId) return; release(); }   // a stale hold (lost pointerup) never blocks a new press
      if (!keys.pressSoft('btn')) return;
      pid = e.pointerId;
      setDown(true);
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      if (!raf) raf = requestAnimationFrame(watch);
    }, { passive: false });
    const end = function (e) { if (e.pointerId === pid) release(); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    // v1.4.3: never let DROP stick. If another element takes the pointer capture, the button's own pointerup /
    // lostpointercapture never arrive, so also release on the page-level end of this pointer (end checks e.pointerId === pid),
    // and on a touchend / touchcancel that leaves no finger on the screen.
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { document.addEventListener(n, end); });
    ['touchend', 'touchcancel'].forEach(function (n) {
      document.addEventListener(n, function (e) { if (e.touches && e.touches.length === 0) release(); });
    });
    el.addEventListener('touchend', function (e) { safePrevent(e); }, { passive: false });
    el.addEventListener('touchcancel', function () { release(); });
    const stop = function (e) { safePrevent(e); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('contextmenu', stop, { passive: false });
    el.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') safePrevent(e); });   // the button is not a keyboard control (Down / S already is)
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', function () { if (document.hidden) release(); });
    return { release, get held() { return pid !== null; } };
  }

  root.createGestures = createGestures;
  root.setupTouch = setupTouch;
  root.isGestureBlocked = isGestureBlocked;
  root.safePrevent = safePrevent;
  root.touchPoint = touchPoint;
  root.swallowTouch = swallowTouch;
  root.playKeyAction = playKeyAction;
  root.createKeyInput = createKeyInput;
  root.setupDropButton = setupDropButton;
  if (typeof module !== 'undefined') module.exports = { setupDropButton: setupDropButton, createGestures: createGestures, isGestureBlocked: isGestureBlocked, safePrevent: safePrevent, touchPoint: touchPoint, swallowTouch: swallowTouch, playKeyAction: playKeyAction, createKeyInput: createKeyInput, SOFT_MS: SOFT_MS, SOFT_KEY_DELAY: SOFT_KEY_DELAY, TAP_MS: TAP_MS };
})(typeof window !== 'undefined' ? window : globalThis);
