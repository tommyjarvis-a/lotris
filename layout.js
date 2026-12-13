resizeBoard = function () {
    const container = document.querySelector('.container');
    const mobile = window.matchMedia('(max-width: 700px) and (orientation: portrait)').matches;

    if (mobile) {
        const left = document.querySelector('.panel.left');
        const right = document.querySelector('.panel.right');
        const topH = Math.max(left.offsetHeight, right.offsetHeight);
        const availW = container.clientWidth - 12;
        const availH = container.clientHeight - topH - 18;
        cellSize = Math.max(10, Math.floor(Math.min(availW / 10, availH / 20)));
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
