/* LoTris stages: palettes, asset paths and the banner schedule. Pure data and helpers (no DOM), usable in node and the browser. */
// Stage data. Piece colours per stage, piece order I O T S Z J L.
//  1: NEON GLASS  | #00f0ff #ffe600 #c040ff #39ff14 #ff2a6d #2a7bff #ff9a1f | #00f0ff | #ff2a6d
//  2: FROST       | #bcf2fa #f7ee84 #ac99d0 #a3f1b3 #e28096 #49a0fe #e39664 | #bcf2fa | #e28096
//  3: EMBER       | #fff1c9 #fae059 #c71750 #00b3a1 #d52513 #486df1 #fd8200 | #fd8200 | #fae059
//  4: ABYSS       | #4ffcdf #cef663 #7d85ed #176f52 #ff8b94 #2d43de #6cbbe2 | #4ffcdf | #7d85ed
//  5: JEWEL       | #18a3a0 #e9a920 #7f00d7 #40bc67 #b00846 #6660cd #eef3ff | #40bc67 | #e9a920
//  6: BLACKLIGHT  | #fbf8fd #fcf443 #e83bfc #17e089 #dc481e #7500e3 #6cb4e0 | #c060ff | #e83bfc
const STAGE_COUNT = 6;
const STAGE_TABLE = [
  null,
  { n: 1, name: 'NEON GLASS', colors: { I: '#00f0ff', O: '#ffe600', T: '#c040ff', S: '#39ff14', Z: '#ff2a6d', J: '#2a7bff', L: '#ff9a1f' }, accent: '#00f0ff', accent2: '#ff2a6d', grid: 'rgba(0,240,255,0.06)', dot: 'rgba(0,240,255,0.22)' },
  { n: 2, name: 'FROST', colors: { I: '#bcf2fa', O: '#f7ee84', T: '#ac99d0', S: '#a3f1b3', Z: '#e28096', J: '#49a0fe', L: '#e39664' }, accent: '#bcf2fa', accent2: '#e28096', grid: 'rgba(188,242,250,0.06)', dot: 'rgba(188,242,250,0.22)' },
  { n: 3, name: 'EMBER', colors: { I: '#fff1c9', O: '#fae059', T: '#c71750', S: '#00b3a1', Z: '#d52513', J: '#486df1', L: '#fd8200' }, accent: '#fd8200', accent2: '#fae059', grid: 'rgba(253,130,0,0.06)', dot: 'rgba(253,130,0,0.22)' },
  { n: 4, name: 'ABYSS', colors: { I: '#4ffcdf', O: '#cef663', T: '#7d85ed', S: '#176f52', Z: '#ff8b94', J: '#2d43de', L: '#6cbbe2' }, accent: '#4ffcdf', accent2: '#7d85ed', grid: 'rgba(79,252,223,0.06)', dot: 'rgba(79,252,223,0.22)' },
  { n: 5, name: 'JEWEL', colors: { I: '#18a3a0', O: '#e9a920', T: '#7f00d7', S: '#40bc67', Z: '#b00846', J: '#6660cd', L: '#eef3ff' }, accent: '#40bc67', accent2: '#e9a920', grid: 'rgba(64,188,103,0.06)', dot: 'rgba(64,188,103,0.22)' },
  { n: 6, name: 'BLACKLIGHT', colors: { I: '#fbf8fd', O: '#fcf443', T: '#e83bfc', S: '#17e089', Z: '#dc481e', J: '#7500e3', L: '#6cb4e0' }, accent: '#c060ff', accent2: '#e83bfc', grid: 'rgba(192,96,255,0.06)', dot: 'rgba(192,96,255,0.22)' },
];

function stageInfo(n) {
  n = Math.floor(n) || 1;
  return STAGE_TABLE[Math.max(1, Math.min(n, STAGE_COUNT))];
}

function stageAssets(n, ver) {
  n = stageInfo(n).n;
  const base = n === 1 ? 'assets/tiles' : `assets/stages/stage${n}`;
  const tiles = `${base}/tiles128.webp${ver ? `?v=${ver}` : ''}`;
  const halos = `${base}/halos192.webp${ver ? `?v=${ver}` : ''}`;
  const strip = n === 1 ? null : `${base}/stage_up.webp${ver ? `?v=${ver}` : ''}`;
  const bodyClass = n === 1 ? '' : `stage-${n}`;
  return { tiles, halos, strip, bodyClass };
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
// (the strip image is 1200 x 6400, so one frame is 1200 x 400).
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
    return true;
  }

  function onStage(n) { return apply(n, true); }
  function reset() { return apply(1, false); }
  function force(n) { return apply(n, false); }

  return { onStage, reset, force, get current() { return current; } };
}

const LotrisStages = { createStageController, createBanner, STAGE_COUNT, STAGE_TABLE, stageInfo, stageAssets, BANNER_MS, BANNER_TOTAL, bannerFrameAt };
if (typeof window !== 'undefined') window.LotrisStages = LotrisStages;
if (typeof module !== 'undefined') module.exports = LotrisStages;
