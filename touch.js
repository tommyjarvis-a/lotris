(function() {
  let ring = document.createElement('div');
  ring.className = 'hold-ring';
  ring.style.position = 'fixed';
  ring.style.pointerEvents = 'none';
  ring.style.width = '72px';
  ring.style.height = '72px';
  ring.style.borderRadius = '50%';
  ring.style.transform = 'translate(-50%,-50%)';
  ring.style.background = 'conic-gradient(rgba(0,240,255,0.95) 0deg, rgba(0,240,255,0.12) 0)';
  ring.style.webkitMask = 'radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))';
  ring.style.mask = 'radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px))';
  ring.style.boxShadow = '0 0 18px rgba(0,240,255,0.6)';
  ring.style.display = 'none';
  document.body.appendChild(ring);

  let h;
  let activePointerId = null;
  let startX, startY, startTime, anchorX, moved, done, holdLoopId, holdMs = 1000;

  function updateRing(x, y, progress) {
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    ring.style.background = `conic-gradient(rgba(0,240,255,0.95) ${progress * 360}deg, rgba(0,240,255,0.12) 0)`;
    ring.style.display = progress > 0.12 ? 'block' : 'none';
  }

  function holdLoop() {
    if (activePointerId === null) return;
    if (moved || done) { updateRing(startX, startY, 0); return; }
    let progress = (performance.now() - startTime) / holdMs;
    updateRing(startX, startY, progress);
    if (progress >= 1) {
      h.hardDrop();
      done = true;
      updateRing(startX, startY, 0);
    } else {
      holdLoopId = requestAnimationFrame(holdLoop);
    }
  }

  function resetState() {
    activePointerId = null;
    moved = false;
    done = false;
    updateRing(startX, startY, 0);
    if (holdLoopId) {
      cancelAnimationFrame(holdLoopId);
      holdLoopId = null;
    }
  }

  function setupTouch(el, hh) {
    h = hh; holdMs = h.holdMs || 1000;
    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';

    el.addEventListener('pointerdown', function(e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (activePointerId !== null) return;
      if (!h.enabled()) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startTime = performance.now();
      anchorX = startX;
      moved = false;
      done = false;
      holdLoopId = requestAnimationFrame(holdLoop);
    }, { passive: false });

    el.addEventListener('pointermove', function(e) {
      if (e.pointerId !== activePointerId) return;
      let dx = e.clientX - anchorX;
      while (Math.abs(dx) >= h.cell()) {
        if (dx > 0) h.right();
        else h.left();
        anchorX += (dx > 0 ? 1 : -1) * h.cell();
        dx = e.clientX - anchorX;
        moved = true;
      }
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) > 12) {
        moved = true;
      }
      if (!done && (startY - e.clientY) > h.cell() * 2 && (startY - e.clientY) > Math.abs(e.clientX - startX) * 1.5) {
        h.hold();
        done = true;
        moved = true;
        updateRing(startX, startY, 0);
      }
    }, { passive: false });

    const stop = function(e) { e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
    el.addEventListener('contextmenu', function(e) {
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('gesturestart', function(e) {
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('gesturechange', function(e) {
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('gestureend', function(e) {
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('dblclick', function(e) {
      e.preventDefault();
    }, { passive: false });

    el.addEventListener('pointerup', function(e) {
      if (e.pointerId !== activePointerId) return;
      updateRing(startX, startY, 0);
      if (!moved && !done && (performance.now() - startTime) < 300) {
        h.rotate();
      }
      resetState();
    });

    el.addEventListener('pointercancel', resetState);
    el.addEventListener('lostpointercapture', resetState);

    return {
      destroy() {
        el.removeEventListener('touchstart', stop);
        el.removeEventListener('touchmove', stop);
        if (ring.parentNode) document.body.removeChild(ring);
      }
    };
  }

  window.setupTouch = setupTouch;
})();
