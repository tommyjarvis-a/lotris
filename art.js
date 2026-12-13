// art.js - LoTris <3 glass tile renderer (art from Game Designer's approved art pass).
(function () {
  'use strict';
  const PIECES = 'IOTSZJL';                               // atlas column order
  const VARIANTS = ['active', 'locked', 'ghost', 'dim'];  // atlas row order
  const SLOT = 136, PAD = 4, TILE = 128;                  // tile for column c, row r is the TILE x TILE square at (c*SLOT+PAD, r*SLOT+PAD)
  const HALO = 192;                                       // halos image: one row, halo for PIECES[i] is the HALO x HALO square at (i*HALO, 0)
  const HALO_PAD = 0.25;                                  // halo extends 0.25 cell beyond each side of the cell
  const TYPE_OF = {};
  for (const t in colors) TYPE_OF[colors[t]] = t;

  const atlas = new Image();
  const halos = new Image();
  const cache = new Map();   // key type+variant+px -> canvas
  const gridCache = { key: '', canvas: null };
  let ready = false;
  let miniVariant = 'active';
  let pending = 2;
  function loaded() {
    if (--pending === 0) { ready = true; cache.clear(); drawBoard(); updateUI(); }
  }
  atlas.onload = loaded; halos.onload = loaded;
  atlas.src = 'assets/tiles/tiles128.webp';
  halos.src = 'assets/tiles/halos192.webp';

  function tileCanvas(type, variant, px) {
    const key = type + variant + px;
    if (cache.has(key)) return cache.get(key);
    if (cache.size > 400) cache.clear();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = px;
    const c2 = canvas.getContext('2d');
    c2.imageSmoothingEnabled = true;
    c2.imageSmoothingQuality = 'high';
    const cx = PIECES.indexOf(type) * SLOT + PAD;
    const cy = VARIANTS.indexOf(variant) * SLOT + PAD;
    c2.drawImage(atlas, cx, cy, TILE, TILE, 0, 0, px, px);
    cache.set(key, canvas);
    return canvas;
  }

  function tile(c, x, y, s, type, variant) {
    if (!ready) {
      if (variant !== 'ghost') {
        c.fillStyle = colors[type];
        c.fillRect(x * s, y * s, s, s);
      }
      return;
    }
    const px = Math.max(1, Math.round(s * c.getTransform().a));
    c.drawImage(tileCanvas(type, variant, px), x * s, y * s, s, s);
  }

  function gridCanvas(s, dpr) {
    const key = s + 'x' + dpr;
    if (gridCache.key === key) return gridCache.canvas;
    const canvas = document.createElement('canvas');
    canvas.width = s * 10 * dpr;
    canvas.height = s * 20 * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.strokeStyle = 'rgba(0,240,255,0.06)';
    c.lineWidth = 1 / dpr;
    for (let x = 1; x < 10; x++) {
      c.beginPath();
      c.moveTo(x * s, 0);
      c.lineTo(x * s, s * 20);
      c.stroke();
    }
    for (let y = 1; y < 20; y++) {
      c.beginPath();
      c.moveTo(0, y * s);
      c.lineTo(s * 10, y * s);
      c.stroke();
    }
    c.fillStyle = 'rgba(0,240,255,0.22)';
    for (let x = 1; x < 10; x++) {
      for (let y = 1; y < 20; y++) {
        c.fillRect(x * s - 1, y * s - 1, 2, 2);
      }
    }
    gridCache.key = key;
    gridCache.canvas = canvas;
    return canvas;
  }

  drawCell = function (c, x, y, size, color) {
    tile(c, x, y, size, TYPE_OF[color] || 'I', miniVariant);
  };

  drawBoard = function () {
    const dpr = window.devicePixelRatio || 1, s = cellSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s * 10, s * 20);
    ctx.drawImage(gridCanvas(s, dpr), 0, 0, s * 10, s * 20);
    for (let y = 2; y <= 21; y++) {
      for (let x = 0; x < 10; x++) {
        const letter = g.state.board[y][x];
        if (letter) tile(ctx, x, y - 2, s, letter, 'locked');
      }
    }
    const cur = g.state.current;
    const gy = g.ghostY();
    if (gy !== null) {
      for (const [x, y] of g.getCells({ ...cur, y: gy })) {
        tile(ctx, x, y - 2, s, cur.type, 'ghost');
      }
    }
    if (ready) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45;
      const p = s * HALO_PAD;
      for (const [x, y] of g.getCells(cur)) {
        ctx.drawImage(halos, PIECES.indexOf(cur.type) * HALO, 0, HALO, HALO, x * s - p, (y - 2) * s - p, s + 2 * p, s + 2 * p);
      }
      ctx.restore();
    }
    for (const [x, y] of g.getCells(cur)) {
      tile(ctx, x, y - 2, s, cur.type, 'active');
    }
  };

  const baseUpdateUI = updateUI;
  updateUI = function () {
    baseUpdateUI();
    miniVariant = g.state.canHold ? 'active' : 'dim';
    drawMiniPiece(g.state.hold, holdPieceCanvas);
    miniVariant = 'active';
    holdPieceCanvas.style.opacity = '1';
  };

  window.lotrisArt = { tileCanvas: tileCanvas, get ready() { return ready; } };
})();
