// touch.js - LoTris <3 touch gestures.
// createGestures(h) is a pure state machine (no DOM; every call gets an explicit timestamp t in ms) so tests can drive it.
// setupTouch(el, h) wires it to pointer events.
// h: { left(), right(), rotate(), hardDrop(), softDrop(), hold(), snapshot() -> any, restore(snap) -> bool, enabled() -> bool, cell() -> px }
(function (root) {
  'use strict';
  const HOLD_DELAY = 150;  // ms of finger down (without becoming a swipe) before fast soft drop starts
  const SOFT_MS = 50;      // ms per row while soft-dropping (20 rows per second)
  const DOUBLE_MS = 250;   // max ms from the first tap's release to the second tap's press

  function createGestures(h) {
    let id = null;          // active pointer id, or null
    let mode = 'idle';      // 'idle' | 'press' (down, undecided) | 'drop' (soft-dropping) | 'swipe' (finger moved) | 'done' (used up by swipe-up hold)
    let x0 = 0, y0 = 0, t0 = 0, anchorX = 0, nextDrop = 0;
    let lastTap = null;     // { t, x, y, snap }: release time, position and h.snapshot() taken just before the last tap's rotation
    let second = false;     // this press started within DOUBLE_MS of lastTap.t and within tapDist() of lastTap's position
    const slop = () => Math.max(10, h.cell() * 0.45);   // finger drift allowed before a press becomes a swipe
    const tapDist = () => Math.max(28, h.cell() * 1.5); // "same spot" radius for a double tap

    function down(pid, x, y, t) {
      if (id !== null || !h.enabled()) return false;
      id = pid;
      x0 = x;
      y0 = y;
      t0 = t;
      anchorX = x;
      mode = 'press';
      second = lastTap !== null && t - lastTap.t <= DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) <= tapDist();
      if (!second) lastTap = null;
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
      if (mode === 'press' && t - t0 < HOLD_DELAY) {
        if (second && lastTap) {
          h.restore(lastTap.snap);
          h.hardDrop();
          lastTap = null;
        } else {
          const snap = h.snapshot();
          h.rotate();
          lastTap = { t: t, x: x, y: y, snap: snap };
        }
      } else {
        lastTap = null;
      }
      id = null;
      mode = 'idle';
      second = false;
    }

    function cancel(pid) {
      if (pid === id) {
        id = null;
        mode = 'idle';
        second = false;
      }
    }

    function tick(t) {
      if (id === null) return;
      if (mode === 'press' && t - t0 >= HOLD_DELAY) {
        mode = 'drop';
        nextDrop = t0 + HOLD_DELAY;
        lastTap = null;
      }
      if (mode === 'drop') {
        let n = 0;
        while (t >= nextDrop && n < 4) {
          h.softDrop();
          nextDrop += SOFT_MS;
          n++;
        }
        if (t >= nextDrop) nextDrop = t + SOFT_MS;   // drop any backlog after a long frame
      }
    }

    return { down, move, up, cancel, tick, get mode() { return mode; }, get active() { return id !== null; } };
  }

  function setupTouch(el, h) {
    const gs = createGestures(h);
    let raf = 0;
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';
    function loop() {
      raf = 0;
      gs.tick(performance.now());
      if (gs.active) raf = requestAnimationFrame(loop);
    }
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (gs.down(e.pointerId, e.clientX, e.clientY, performance.now())) {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        if (!raf) raf = requestAnimationFrame(loop);
      }
    }, { passive: false });
    el.addEventListener('pointermove', function (e) {
      gs.move(e.pointerId, e.clientX, e.clientY, performance.now());
    }, { passive: false });
    el.addEventListener('pointerup', function (e) {
      const t = performance.now();
      gs.tick(t);
      gs.up(e.pointerId, e.clientX, e.clientY, t);
    });
    el.addEventListener('pointercancel', function (e) { gs.cancel(e.pointerId); });
    el.addEventListener('lostpointercapture', function (e) { gs.cancel(e.pointerId); });
    const stop = function (e) { e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('contextmenu', stop, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function (n) { document.addEventListener(n, stop, { passive: false }); });
    return {
      gestures: gs,
      destroy() { el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop); }
    };
  }

  root.createGestures = createGestures;
  root.setupTouch = setupTouch;
  if (typeof module !== 'undefined') module.exports = { createGestures: createGestures };
})(typeof window !== 'undefined' ? window : globalThis);
