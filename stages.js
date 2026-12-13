/* LoTris stages: palettes, asset paths and the banner schedule. Pure data and helpers (no DOM), usable in node and the browser. */
// Stage data. Piece colours per stage, piece order I O T S Z J L.
//  1: NEON GLASS  | #00f0ff #ffe600 #c040ff #39ff14 #ff2a6d #2a7bff #ff9a1f | #00f0ff | #ff2a6d
//  2: FROST       | #bcf2fa #f7ee84 #ac99d0 #a3f1b3 #e28096 #49a0fe #e39664 | #bcf2fa | #e28096
//  3: EMBER       | #fff1c9 #fae059 #c71750 #00b3a1 #d52513 #486df1 #fd8200 | #fd8200 | #fae059
//  4: ABYSS       | #4ffcdf #cef663 #7d85ed #176f52 #ff8b94 #2d43de #6cbbe2 | #4ffcdf | #7d85ed
//  5: JEWEL       | #18a3a0 #e9a920 #7f00d7 #40bc67 #b00846 #6660cd #eef3ff | #40bc67 | #e9a920
//  6: BLACKLIGHT  | #fbf8fd #fcf443 #e83bfc #17e089 #dc481e #7500e3 #6cb4e0 | #c060ff | #e83bfc
const STAGE_TABLE = [
  null,
  { n: 1, name: 'NEON GLASS', colors: { I: '#00f0ff', O: '#ffe600', T: '#c040ff', S: '#39ff14', Z: '#ff2a6d', J: '#2a7bff', L: '#ff9a1f' }, accent: '#00f0ff', accent2: '#ff2a6d', grid: 'rgba(0,240,255,0.06)', dot: 'rgba(0,240,255,0.22)' },
  { n: 2, name: 'FROST', colors: { I: '#bcf2fa', O: '#f7ee84', T: '#ac99d0', S: '#a3f1b3', Z: '#e28096', J: '#49a0fe', L: '#e39664' }, accent: '#bcf2fa', accent2: '#e28096', grid: 'rgba(188,242,250,0.06)', dot: 'rgba(188,242,250,0.22)' },
  { n: 3, name: 'EMBER', colors: { I: '#fff1c9', O: '#fae059', T: '#c71750', S: '#00b3a1', Z: '#d52513', J: '#486df1', L: '#fd8200' }, accent: '#fd8200', accent2: '#fae059', grid: 'rgba(253,130,0,0.06)', dot: 'rgba(253,130,0,0.22)' },
  { n: 4, name: 'ABYSS', colors: { I: '#4ffcdf', O: '#cef663', T: '#7d85ed', S: '#176f52', Z: '#ff8b94', J: '#2d43de', L: '#6cbbe2' }, accent: '#4ffcdf', accent2: '#7d85ed', grid: 'rgba(79,252,223,0.06)', dot: 'rgba(79,252,223,0.22)' },
  { n: 5, name: 'JEWEL', colors: { I: '#18a3a0', O: '#e9a920', T: '#7f00d7', S: '#40bc67', Z: '#b00846', J: '#6660cd', L: '#eef3ff' }, accent: '#40bc67', accent2: '#e9a920', grid: 'rgba(64,188,103,0.06)', dot: 'rgba(64,188,103,0.22)' },
  { n: 6, name: 'BLACKLIGHT', colors: { I: '#fbf8fd', O: '#fcf443', T: '#e83bfc', S: '#17e089', Z: '#dc481e', J: '#7500e3', L: '#6cb4e0' }, accent: '#c060ff', accent2: '#e83bfc', grid: 'rgba(192,96,255,0.06)', dot: 'rgba(192,96,255,0.22)' },
  { n: 7, name: 'AURORA', colors: { I: '#60cbb8', O: '#f2ffe0', T: '#7244f0', S: '#05c265', Z: '#dd47a9', J: '#7d69e9', L: '#d9f049' }, accent: '#60cbb8', accent2: '#a070ff', grid: 'rgba(96,203,184,0.06)', dot: 'rgba(96,203,184,0.22)' },
  { n: 8, name: 'SYNTHWAVE SUNSET', colors: { I: '#e8d8ff', O: '#fbbd2f', T: '#d2037c', S: '#029ccb', Z: '#b75b1c', J: '#655cff', L: '#da7382' }, accent: '#f441af', accent2: '#09bee5', grid: 'rgba(244,65,175,0.06)', dot: 'rgba(244,65,175,0.22)' },
  { n: 9, name: 'TOXIC', colors: { I: '#e5de86', O: '#e28704', T: '#a04899', S: '#349c49', Z: '#ebfe54', J: '#c2fe00', L: '#425400' }, accent: '#c2fe00', accent2: '#a04899', grid: 'rgba(194,254,0,0.06)', dot: 'rgba(194,254,0,0.22)' },
  { n: 10, name: 'REDLINE', colors: { I: '#fffaf0', O: '#f9a993', T: '#fb3a43', S: '#901f00', Z: '#ed10ef', J: '#bd1e4d', L: '#f6570e' }, accent: '#ff2a1a', accent2: '#ffa000', grid: 'rgba(255,42,26,0.06)', dot: 'rgba(255,42,26,0.22)' },
];

// Hook for levels without art of their own yet: level -> the existing level whose palette and art it borrows
// (e.g. { 11: 2 }). Delete the line and add a full entry to STAGE_TABLE once the art exists (assets/stages/stageN/).
const PLACEHOLDER_LEVELS = {};   // empty since v5: levels 7-10 have their own approved art (Aurora, Synthwave Sunset, Toxic, Redline)

function placeholderOf(n, from) {
  const original = STAGE_TABLE[from];
  return {
    n: n,
    name: original.name + ' (placeholder)',
    colors: Object.assign({}, original.colors),
    accent: original.accent,
    accent2: original.accent2,
    grid: original.grid,
    dot: original.dot,
    assetsFrom: from,
    banner: false,
    placeholder: true
  };
}

for (const key of Object.keys(PLACEHOLDER_LEVELS).sort((a, b) => Number(a) - Number(b))) {
  STAGE_TABLE[Number(key)] = placeholderOf(Number(key), PLACEHOLDER_LEVELS[key]);
}

const STAGE_COUNT = STAGE_TABLE.length - 1;

function stageInfo(n) {
  n = Math.floor(n) || 1;
  return STAGE_TABLE[Math.max(1, Math.min(n, STAGE_COUNT))];
}

function stageAssets(n, ver) {
  const info = stageInfo(n);
  const src = info.assetsFrom || info.n;
  const q = ver ? '?v=' + ver : '';
  const base = src === 1 ? 'assets/tiles/' : 'assets/stages/stage' + src + '/';
  return {
    tiles: base + 'tiles128.webp' + q,
    halos: base + 'halos192.webp' + q,
    frame: (src === 1 ? 'assets/frame/' : base) + 'well_frame_9slice@3x.png' + q,
    panel: (src === 1 ? 'assets/frame/' : base) + 'panel_9slice@3x.png' + q,
    strip: src >= 2 && info.banner !== false ? 'assets/stages/stage' + src + '/stage_up.webp' + q : null,
    bodyClass: src === 1 ? '' : 'stage-' + src
  };
}

function stageImageUrls(n, ver) {
  const assets = stageAssets(n, ver);
  return [assets.tiles, assets.halos, assets.frame, assets.panel];
}

const BANNER_MS = [40, 40, 40, 40, 50, 40, 40, 40, 100, 100, 100, 100, 40, 40, 40, 40];
const BANNER_TOTAL = BANNER_MS.reduce((a, b) => a + b, 0);   // 890

function bannerFrameAt(elapsed) {
  if (elapsed < 0 || !isFinite(elapsed) || elapsed >= BANNER_TOTAL) {
    return -1;
  }
  let time = 0;
  for (let i = 0; i < BANNER_MS.length; i++) {
    time += BANNER_MS[i];
    if (elapsed < time) {
      return i;
    }
  }
  return -1;
}

// Plays the stage-up banner: a vertical sprite strip of 16 frames, each frame 3 times as wide as it is tall
// (the strip image keeps that 3:1 ratio at any size: the frame height is always the width / 3; the shipped strips are 900 x 4800).
// el: the banner DOM element (absolutely positioned overlay; hidden with display none when idle).
// env: { now(): milliseconds clock, raf(fn): schedules fn for the next animation frame }.
// Uses stageAssets(stage, ver) and bannerFrameAt(elapsed) and BANNER_TOTAL, which exist already.
function createBanner(el, env) {
  let token = 0;       // incremented by every play() and stop(), so an old animation loop notices it was replaced
  let active = false;
  let startTime = 0;

  function stop() {
    token += 1;
    active = false;
    el.style.display = 'none';
  }

  function play(stage, widthPx, ver) {
    const assets = stageAssets(stage, ver);
    if (assets.strip === null || !Number.isFinite(widthPx) || widthPx <= 0) {
      stop();
      return false;
    }

    const frameH = widthPx / 3;
    el.style.width = widthPx + 'px';
    el.style.height = frameH + 'px';
    el.style.backgroundImage = 'url(' + assets.strip + ')';
    el.style.backgroundSize = widthPx + 'px ' + (frameH * 16) + 'px';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.backgroundPosition = '0px 0px';
    el.style.display = 'block';

    token += 1;
    const mine = token;
    active = true;
    startTime = env.now();

    function tick() {
      if (mine !== token) return;
      const idx = bannerFrameAt(env.now() - startTime);
      if (idx < 0) {
        stop();
        return;
      }
      el.style.backgroundPosition = '0px ' + (-idx * frameH) + 'px';
      env.raf(tick);
    }

    tick();
    return true;
  }

  return { play, stop, get active() { return active; } };
}

function createStageController(deps) {
  let current = 1;

  function preloadNext() {
    if (typeof deps.preload === 'function' && current < STAGE_COUNT) {
      deps.preload(current + 1);
    }
  }

  function apply(n, announce) {
    n = stageInfo(n).n;
    if (n === current) return false;
    current = n;
    const cls = stageAssets(n, deps.ver).bodyClass;
    deps.setArt(n, function () { deps.setBodyClass(cls); });
    if (announce && n > 1) {
      deps.playBanner(n);
      deps.playSfx();
    }
    preloadNext();
    return true;
  }

  function onStage(n) { return apply(n, true); }
  function reset() { return apply(1, false); }
  function force(n) { return apply(n, false); }

  function warm() {
    preloadNext();
    return current + 1 <= STAGE_COUNT;
  }

  return { onStage, reset, force, warm, get current() { return current; } };
}

const LotrisStages = { createStageController, createBanner, STAGE_COUNT, STAGE_TABLE, PLACEHOLDER_LEVELS, placeholderOf, stageInfo, stageAssets, stageImageUrls, BANNER_MS, BANNER_TOTAL, bannerFrameAt };
if (typeof window !== 'undefined') window.LotrisStages = LotrisStages;
if (typeof module !== 'undefined') module.exports = LotrisStages;
