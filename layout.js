// v1.7.1 fix (iPhone Air bottom cutoff): phone portrait sizing measures the REAL space for the well instead of
// trusting constants. The well's cyan 9-slice frame is painted border-image-outset px OUTSIDE the .well box, so the
// frame (not just the canvas) must fit between the HUD row and the bottom safe area.
//   top limit    = bottom of the HUD panels (hamburger row + safe-area top are already in body padding) + row gap + frame outset
//   bottom limit = min(container bottom, visible viewport bottom) + body's extra bottom padding (the 6px breather,
//                  i.e. down to the top of env(safe-area-inset-bottom)) - frame outset
// It re-runs whenever the container / HUD size changes (safe-area insets arriving late on iOS, fonts settling,
// Dynamic Island / rotation), on visualViewport resize, pageshow and visibilitychange, so a stale first layout
// can never leave the bottom of the well below the screen.
function lotrisOutsetPx(v) {
    // border-image-outset: "13px" or "13px 13px ..." (numbers are multiples of the border width; phones use px)
    const first = String(v || '').trim().split(/\s+/)[0];
    const n = parseFloat(first);
    return isFinite(n) && /px$/.test(first) ? n : 0;
}
function lotrisMobileCell(container) {
    const left = document.querySelector('.panel.left');
    const right = document.querySelector('.panel.right');
    const well = document.querySelector('.well');
    const cs = getComputedStyle(container);
    const rowGap = parseFloat(cs.rowGap) || 0;
    const outset = lotrisOutsetPx(getComputedStyle(well).borderImageOutset);
    const cRect = container.getBoundingClientRect();
    const hudBottom = Math.max(left.getBoundingClientRect().bottom, right.getBoundingClientRect().bottom);
    const vv = window.visualViewport;
    const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const bodyPadBottom = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    // Probe the real safe-area insets (env() is 0 where unsupported).
    let probe = document.getElementById('lotrisSafeProbe');
    if (!probe) {
        probe = document.createElement('div');
        probe.id = 'lotrisSafeProbe';
        probe.setAttribute('aria-hidden', 'true');
        probe.style.cssText = 'position:fixed;left:0;top:0;width:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px);padding-bottom:env(safe-area-inset-bottom, 0px);';
        document.body.appendChild(probe);
    }
    const ps = getComputedStyle(probe);
    const safeBottom = parseFloat(ps.paddingBottom) || 0;
    // Bottom of the content box = container bottom. Body padding below it = safeBottom + breather.
    const breather = Math.max(0, bodyPadBottom - safeBottom);
    const contentBottom = Math.min(cRect.bottom, viewBottom - bodyPadBottom);
    const frameBottomLimit = Math.min(contentBottom + breather, viewBottom - safeBottom);
    // The well is centred (align-self: center) in the grid row under the HUD, so predict where it lands for a cell size.
    const rowTop = hudBottom + rowGap;
    const rowBottom = cRect.bottom;
    const fits = (cell) => {
        const wellH = cell * 20;
        const wellTop = rowTop + (rowBottom - rowTop - wellH) / 2;
        return wellTop - outset >= hudBottom - 0.01 && wellTop + wellH + outset <= frameBottomLimit + 0.01;
    };
    const availW = container.clientWidth - 2 * Math.max(6, outset);
    let cell = Math.max(10, Math.floor(availW / 10));
    while (cell > 10 && !fits(cell)) cell--;
    return cell;
}

resizeBoard = function () {
    const container = document.querySelector('.container');
    const mobile = window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;

    if (mobile) {
        cellSize = lotrisMobileCell(container);
    } else {
        // Fit the width too (iPad portrait 820x1180): side panels + their margins + frame outsets + safe areas.
        const left = document.querySelector('.panel.left');
        const right = document.querySelector('.panel.right');
        const cs = getComputedStyle(document.body);
        const safe = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        const side = left.offsetWidth + right.offsetWidth + 80 + 2 * 8 * 2 + 2 * 18 + 16 + safe;
        cellSize = Math.max(16, Math.floor(Math.min(window.innerHeight * 0.8 / 20, (window.innerWidth - side) / 10)));
    }

    const dpr = window.devicePixelRatio || 1;
    canvas.width = cellSize * 10 * dpr;
    canvas.height = cellSize * 20 * dpr;
    canvas.style.width = (cellSize * 10) + 'px';
    canvas.style.height = (cellSize * 20) + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
};

drawMiniPiece = function (type, canvas) {
    const cw = canvas.clientWidth || 80;
    const ch = canvas.clientHeight || 64;
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
    }

    const c2 = canvas.getContext('2d');
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2.clearRect(0, 0, cw, ch);

    if (!type) return;

    const cells = g.getCells({ type: type, rot: 0, x: 0, y: 0 });
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (const [x, y] of cells) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    const cs = Math.min(16, cw / 4.5, ch / 2.5);
    const ox = (cw - width * cs) / 2;
    const oy = (ch - height * cs) / 2;

    c2.save();
    c2.translate(ox, oy);

    for (const [x, y] of cells) {
        drawCell(c2, x - minX, y - minY, cs, colors[type]);
    }

    c2.restore();
};


// v1.7.1 fix: keep the phone board fitted when the layout changes without a window resize event.
(function () {
    if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') return;
    let pending = 0;
    const refit = () => {
        if (pending) return;
        pending = requestAnimationFrame(() => {
            pending = 0;
            const before = cellSize;
            const mobile = window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;
            if (!mobile) return;
            const want = lotrisMobileCell(document.querySelector('.container'));
            if (want !== before) resizeBoard();
        });
    };
    const start = () => {
        const ro = new ResizeObserver(refit);
        const container = document.querySelector('.container');
        if (container) ro.observe(container);
        document.querySelectorAll('.panel.left, .panel.right').forEach(p => ro.observe(p));
        ro.observe(document.documentElement);
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', refit);
            window.visualViewport.addEventListener('scroll', refit);
        }
        window.addEventListener('pageshow', refit);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refit(); });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit, () => {});
        // iOS can deliver safe-area insets a few frames after launch without any event: re-check shortly after load.
        [50, 250, 1000].forEach(ms => setTimeout(refit, ms));
        refit();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
