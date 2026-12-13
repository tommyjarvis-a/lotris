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

  let atlas = new Image();
  let halos = new Image();
  const cache = new Map();   // key type+variant+px -> canvas
  const gridCache = { key: '', canvas: null };
  let ready = false;
  let miniVariant = 'active';
  let pending = 2;
  function loaded() {
    if (--pending === 0) { ready = true; cache.clear(); drawBoard(); updateUI(); }
  }
  atlas.onload = loaded; halos.onload = loaded;
  atlas.src = 'assets/tiles/tiles128.webp' + (typeof LOTRIS_VERSION === 'string' ? '?v=' + LOTRIS_VERSION : '');
  halos.src = 'assets/tiles/halos192.webp' + (typeof LOTRIS_VERSION === 'string' ? '?v=' + LOTRIS_VERSION : '');

  let stageNo = 1;                        // stage whose art is currently shown
  let gridLine = 'rgba(0,240,255,0.06)';  // grid hairline colour of the current stage
  let gridDot = 'rgba(0,240,255,0.22)';   // grid dot colour of the current stage
  let swapToken = 0;                      // newest swap wins; an older swap that finishes later is ignored

  // Switch all tile art to stage n. Loads the new atlas and halo images first and only swaps once BOTH loaded, so the board never shows a half-switched look. done(ok) is optional and is called with true when the swap happened and false when an image failed to load; it is not called at all if a newer setStage call replaced this one.
  function setStage(n, done) {
    const info = LotrisStages.stageInfo(n);
    const assets = LotrisStages.stageAssets(info.n, typeof LOTRIS_VERSION === 'string' ? LOTRIS_VERSION : '');
   
    if (info.n === stageNo) {
      swapToken++;
      if (done) done(true);
      return;
    }

    const mine = ++swapToken;
    const nextAtlas = new Image();
    const nextHalos = new Image();
    let left = 2;
    let failed = false;

    function finish() {
      left -= 1;
      if (left > 0) return;
      if (mine !== swapToken) return;
      if (failed) {
        if (done) done(false);
        return;
      }
      atlas = nextAtlas;
      halos = nextHalos;
      stageNo = info.n;
      gridLine = info.grid;
      gridDot = info.dot;
      ready = true;
      Object.assign(colors, info.colors);
      for (let t in TYPE_OF) delete TYPE_OF[t];
      for (let t in colors) TYPE_OF[colors[t]] = t;
      cache.clear();
      gridCache.key = '';
      gridCache.canvas = null;
      staticLayer.key = '';
      staticLayer.canvas = null;
      lastFrameKey = '';
      drawBoard();
      updateUI();
      if (done) done(true);
    }

    nextAtlas.onload = nextHalos.onload = finish;
    nextAtlas.onerror = nextHalos.onerror = function () { failed = true; finish(); };
    nextAtlas.src = assets.tiles;
    nextHalos.src = assets.halos;
  }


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
    c.strokeStyle = gridLine;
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
    c.fillStyle = gridDot;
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

  // ---- Lighting and shadows ----
  const staticLayer = { key: '', canvas: null };   // grid + soft shadows + locked tiles; rebuilt only when the board or size changes
  const shadowCache = { key: '', canvas: null, pad: 0 };
  let lastFrameKey = '';                           // drawBoard skips work when nothing visible changed

  function rgba(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  function shadowSprite(s, dpr) {
    const key = s + 'x' + dpr;
    if (shadowCache.key === key) return shadowCache;
    const P = s * dpr;
    const W = Math.ceil(P * 1.8);
    const pad = (W - P) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = W;
    const c = canvas.getContext('2d');
    c.shadowColor = 'rgba(0,0,0,0.8)';
    c.shadowBlur = P * 0.28;
    c.shadowOffsetX = W * 4;
    c.fillStyle = '#000';
    c.fillRect(pad - W * 4, pad, P, P);
    shadowCache.key = key;
    shadowCache.canvas = canvas;
    shadowCache.pad = pad / dpr;
    return shadowCache;
  }

  function drawShadow(c, x, y, s, dpr, alpha) {
    const sh = shadowSprite(s, dpr);
    c.globalAlpha = alpha;
    c.drawImage(sh.canvas, x * s - sh.pad + s * 0.08, y * s - sh.pad + s * 0.14, s + 2 * sh.pad, s + 2 * sh.pad);
    c.globalAlpha = 1;
  }

  function staticCanvas(s, dpr) {
    const board = g.state.board;
    const key = s + 'x' + dpr + (ready ? 'r' : 'n') + board.map(r => r.join('')).join('');
    if (staticLayer.key === key) return staticLayer.canvas;
    const canvas = document.createElement('canvas');
    canvas.width = s * 10 * dpr;
    canvas.height = s * 20 * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(gridCanvas(s, dpr), 0, 0, s * 10, s * 20);
    for (let y = 2; y < 22; y++) {
      for (let x = 0; x < 10; x++) {
        if (board[y][x]) drawShadow(c, x, y - 2, s, dpr, 0.55);
      }
    }
    for (let y = 2; y < 22; y++) {
      for (let x = 0; x < 10; x++) {
        if (board[y][x]) tile(c, x, y - 2, s, board[y][x], 'locked');
      }
    }
    staticLayer.key = key;
    staticLayer.canvas = canvas;
    return canvas;
  }

  function pieceLight(cur, s) {
    const cells = g.getCells(cur);
    const board = g.state.board;
    const cx = cells.reduce((sum, [x, y]) => sum + (x + 0.5) * s, 0) / cells.length;
    const cy = cells.reduce((sum, [x, y]) => sum + (y - 2 + 0.5) * s, 0) / cells.length;
    const R = s * 3.4;
    const col = colors[cur.type];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    gradient.addColorStop(0, rgba(col, 0.13));
    gradient.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    const gradient2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    gradient2.addColorStop(0, rgba(col, 0.38));
    gradient2.addColorStop(0.55, rgba(col, 0.14));
    gradient2.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = gradient2;
    for (let y = 2; y < 22; y++) {
      for (let x = 0; x < 10; x++) {
        if (board[y][x]) {
          const px = (x + 0.5) * s;
          const py = (y - 2 + 0.5) * s;
          if (Math.hypot(px - cx, py - cy) <= R) {
            ctx.fillRect(x * s + s * 0.06, (y - 2) * s + s * 0.06, s * 0.88, s * 0.88);
          }
        }
      }
    }
    ctx.restore();
  }

  drawBoard = function () {
    const dpr = window.devicePixelRatio || 1, s = cellSize;
    const cur = g.state.current;
    const gy = g.ghostY();
    const frameKey = s + 'x' + dpr + ready + JSON.stringify(cur) + gy + g.state.board.map(r => r.join('')).join('');
    if (frameKey === lastFrameKey) return false;
    lastFrameKey = frameKey;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s * 10, s * 20);
    ctx.drawImage(staticCanvas(s, dpr), 0, 0, s * 10, s * 20);
    pieceLight(cur, s);
    if (gy !== null) {
      for (const [x, y] of g.getCells({ ...cur, y: gy })) {
        tile(ctx, x, y - 2, s, cur.type, 'ghost');
      }
    }
    for (const [x, y] of g.getCells(cur)) {
      drawShadow(ctx, x, y - 2, s, dpr, 0.6);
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
    return true;
  };

  const baseUpdateUI = updateUI;
  updateUI = function () {
    baseUpdateUI();
    miniVariant = g.state.canHold ? 'active' : 'dim';
    drawMiniPiece(g.state.hold, holdPieceCanvas);
    miniVariant = 'active';
    holdPieceCanvas.style.opacity = '1';
  };

  window.lotrisArt = { setStage: setStage, get stage() { return stageNo; }, tileCanvas: tileCanvas, invalidate: function () { lastFrameKey = ''; }, get ready() { return ready; } };
})();
