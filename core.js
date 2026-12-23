const SHAPES = {
  I: [[[0, 1], [1, 1], [2, 1], [3, 1]], [[2, 0], [2, 1], [2, 2], [2, 3]], [[0, 2], [1, 2], [2, 2], [3, 2]], [[1, 0], [1, 1], [1, 2], [1, 3]]],
  O: [[[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [2, 1]]],
  T: [[[1, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [1, 1], [2, 1], [1, 2]], [[0, 1], [1, 1], [2, 1], [1, 2]], [[1, 0], [0, 1], [1, 1], [1, 2]]],
  S: [[[1, 0], [2, 0], [0, 1], [1, 1]], [[1, 0], [1, 1], [2, 1], [2, 2]], [[1, 1], [2, 1], [0, 2], [1, 2]], [[0, 0], [0, 1], [1, 1], [1, 2]]],
  Z: [[[0, 0], [1, 0], [1, 1], [2, 1]], [[2, 0], [1, 1], [2, 1], [1, 2]], [[0, 1], [1, 1], [1, 2], [2, 2]], [[1, 0], [0, 1], [1, 1], [0, 2]]],
  J: [[[0, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [1, 1], [1, 2]], [[0, 1], [1, 1], [2, 1], [2, 2]], [[1, 0], [1, 1], [0, 2], [1, 2]]],
  L: [[[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [1, 1], [1, 2], [2, 2]], [[0, 1], [1, 1], [2, 1], [0, 2]], [[0, 0], [1, 0], [1, 1], [1, 2]]]
};

const KICKS_JLSTZ = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
};

const KICKS_I = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]], '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]], '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
};

// ---- Classic NES / SNES Tetris 10,000-point stage gravity table (ms per row at 60 Hz NTSC) ----
// Stage 1 (0 pts):    800 ms (48f, NES Lv 0)     Stage 7 (60k pts):  100 ms (6f, NES Lv 9)
// Stage 2 (10k pts):  633 ms (38f, NES Lv 2)     Stage 8 (70k pts):   67 ms (4f, NES Lv 13)
// Stage 3 (20k pts):  467 ms (28f, NES Lv 4)     Stage 9 (80k pts):   50 ms (3f, NES Lv 16)
// Stage 4 (30k pts):  333 ms (20f, NES Lv 5-6)   Stage 10 (90k pts):  33 ms (2f, NES Lv 19)
// Stage 5 (40k pts):  217 ms (13f, NES Lv 7)     Stage 11+ (100k+):   17 ms (1f, NES Lv 29 kill-screen)
// Stage 6 (50k pts):  133 ms (8f, NES Lv 8)
const NES_GRAVITY_MS = [800, 633, 467, 333, 217, 133, 100, 67, 50, 33, 17];

function nesGravityMs(stage) {
  const s = (typeof stage === 'number' && isFinite(stage)) ? Math.max(1, Math.floor(stage)) : 1;
  return NES_GRAVITY_MS[Math.min(s - 1, NES_GRAVITY_MS.length - 1)];
}

// ---- Level config: the ONE place to tune the level curve ----
const LOTRIS_CONFIG = {
  LEVELS: 10, // Number of visual stage frames (10k transitions continue indefinitely past Stage 10)
  MAX_SPEEDUP: 11.0, // Used only when custom cfg overrides BASE_INTERVAL / MAX_SPEEDUP
  BASE_INTERVAL: 800, // Stage 1 base interval in milliseconds (NES Lv 0: 48 frames @ 60 Hz)
  MIN_INTERVAL: 17, // Minimum interval in milliseconds (NES Lv 29: 1 frame @ 60 Hz)
  POINTS_PER_LEVEL: 10000, // Points required to advance to the next 10,000-point stage
  LOCK_DELAY: 500, // Delay in milliseconds before a resting piece locks (crisp & fair at high gravity)
  SPAWN_Y: 0 // Row where new pieces appear (0 = two hidden rows, 2 = first visible rows)
};

// The defaults, kept for resetLotrisConfig(). Never changed.
const LOTRIS_DEFAULTS = Object.assign({}, LOTRIS_CONFIG);

// Developer settings (settings.js) change the config at run time. Unknown keys and non-finite numbers are ignored; LEVELS is rounded and kept >= 1; BASE_INTERVAL and MIN_INTERVAL are kept >= 1; POINTS_PER_LEVEL >= 1; MAX_SPEEDUP >= 0; LOCK_DELAY >= 0; SPAWN_Y is 0 or 2 (any value below 1 becomes 0, anything else becomes 2).
function setLotrisConfig(patch) {
  if (typeof patch !== 'object' || patch === null) return LOTRIS_CONFIG;

  for (let key in LOTRIS_DEFAULTS) {
    if (patch.hasOwnProperty(key)) {
      let value = patch[key];
      if (typeof value === 'number' && isFinite(value)) {
        switch (key) {
          case 'LEVELS':
            LOTRIS_CONFIG[key] = Math.max(1, Math.round(value));
            break;
          case 'BASE_INTERVAL':
          case 'MIN_INTERVAL':
          case 'POINTS_PER_LEVEL':
            LOTRIS_CONFIG[key] = Math.max(1, value);
            break;
          case 'MAX_SPEEDUP':
            LOTRIS_CONFIG[key] = Math.max(0, value);
            break;
          case 'LOCK_DELAY':
            LOTRIS_CONFIG[key] = Math.max(0, value);
            break;
          case 'SPAWN_Y':
            LOTRIS_CONFIG[key] = value < 1 ? 0 : 2;
            break;
        }
      }
    }
  }

  return LOTRIS_CONFIG;
}

function resetLotrisConfig() {
  for (let key in LOTRIS_DEFAULTS) {
    LOTRIS_CONFIG[key] = LOTRIS_DEFAULTS[key];
  }

  return LOTRIS_CONFIG;
}

function cfgOf(cfg) {
  const config = {};
  for (const key of Object.keys(LOTRIS_CONFIG)) {
    config[key] = (cfg && typeof cfg[key] === 'number' && isFinite(cfg[key])) ? cfg[key] : LOTRIS_CONFIG[key];
  }
  return config;
}

function clampLevel(n, cfg) {
  const config = cfgOf(cfg);
  if (typeof n !== 'number' || isNaN(n)) return 1;
  const level = Math.floor(n);
  return Math.max(1, Math.min(level, config.LEVELS));
}

function levelForScore(score, cfg) {
  const config = cfgOf(cfg);
  if (typeof score !== 'number' || isNaN(score) || score < 0) {
    return 1;
  }
  return Math.min(1 + Math.floor(score / config.POINTS_PER_LEVEL), config.LEVELS);
}

function levelInterval(level, cfg) {
  const hasCustomCurve = cfg && (
    (typeof cfg.BASE_INTERVAL === 'number' && isFinite(cfg.BASE_INTERVAL)) ||
    (typeof cfg.MAX_SPEEDUP === 'number' && isFinite(cfg.MAX_SPEEDUP)) ||
    (typeof cfg.LEVELS === 'number' && isFinite(cfg.LEVELS))
  );
  if (!hasCustomCurve && LOTRIS_CONFIG.BASE_INTERVAL === LOTRIS_DEFAULTS.BASE_INTERVAL && LOTRIS_CONFIG.MAX_SPEEDUP === LOTRIS_DEFAULTS.MAX_SPEEDUP) {
    const stage = (typeof level === 'number' && isFinite(level)) ? Math.max(1, Math.floor(level)) : 1;
    return Math.max(LOTRIS_CONFIG.MIN_INTERVAL, nesGravityMs(stage));
  }
  const config = cfgOf(cfg);
  const clampedLevel = clampLevel(level, config);
  const exponent = config.LEVELS === 1 ? 0 : (clampedLevel - 1) / (config.LEVELS - 1);
  const interval = config.BASE_INTERVAL / Math.pow(1 + config.MAX_SPEEDUP, exponent);
  return Math.max(config.MIN_INTERVAL, Math.round(interval));
}

function createGame(rng = Math.random, opts) {
  const BOARD_ROWS = 22;
  const BOARD_COLS = 10;
  const SHAPES_KEYS = Object.keys(SHAPES);
  const SCORE_TABLE = [0, 100, 300, 500, 800];

  let board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(0));
  let queue = [];
  let heldPiece = null;
  let canHold = true;
  let current = { type: null, x: 3, y: 0, rot: 0 };
  let score = 0;
  let lines = 0;
  const startLevel = clampLevel(opts && opts.startLevel);
  let level = startLevel;
  let stageStep = 0; // counts 10,000-point thresholds crossed in this run (uncapped: 1 = 10k, 2 = 20k, ...)
  let prefetchStep = -1; // last stageStep for which 5,000-pt prefetch was emitted
  let gameOver = false;
  let paused = false;
  let lockTimer = 0;
  let lockResets = 0;
  let dropIntervalAccumulator = 0;
  let serial = 0; // increases every time a different piece becomes current

  function shuffle(array, rng) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }

  function fillQueue() {
    if (queue.length < 7) {
      const bag = [...SHAPES_KEYS];
      shuffle(bag, rng);
      queue = [...queue, ...bag];
    }
  }

  function spawnNextPiece() {
    serial++;
    current = { type: queue.shift(), x: 3, y: LOTRIS_CONFIG.SPAWN_Y, rot: 0 };
    fillQueue();
    if (collides(current)) {
      gameOver = true;
      emit('gameover');
    }
    lockTimer = 0;
    lockResets = 0;
    canHold = true;
  }

  function spawn() {
    spawnNextPiece();
  }

  function getCells(piece) {
    return SHAPES[piece.type][piece.rot].map(([dx, dy]) => [piece.x + dx, piece.y + dy]);
  }

  function collides(piece) {
    const cells = getCells(piece);
    return cells.some(([x, y]) => x < 0 || x >= BOARD_COLS || y >= BOARD_ROWS || (y >= 0 && board[y][x] !== 0));
  }

  function ghostY() {
    let piece = { ...current };
    while (!collides({ ...piece, y: piece.y + 1 })) {
      piece.y++;
    }
    return piece.y;
  }

  function hold() {
    if (!canHold || gameOver || paused) return false;
    serial++;
    if (heldPiece === null) {
      heldPiece = current.type;
      spawnNextPiece();
    } else {
      const oldType = current.type;
      current = { type: heldPiece, x: 3, y: LOTRIS_CONFIG.SPAWN_Y, rot: 0 };
      heldPiece = oldType;
      if (collides(current)) {
        gameOver = true;
        emit('gameover');
      }
    }
    canHold = false;
    emit('hold');
    return true;
  }

  function effectiveStage() {
    return Math.max(level, 1 + stageStep);
  }

  function dropInterval(lv) {
    return levelInterval(lv);
  }

  function checkLevel() {
    const step = Math.floor(score / LOTRIS_CONFIG.POINTS_PER_LEVEL);
    const half = Math.floor(LOTRIS_CONFIG.POINTS_PER_LEVEL / 2);
    if (step === stageStep && score >= stageStep * LOTRIS_CONFIG.POINTS_PER_LEVEL + half && prefetchStep < stageStep) {
      prefetchStep = stageStep;
      emit('stage_prefetch', { nextStage: stageStep + 2, score });
    }
    const next = levelForScore(score);
    const crossed10k = step > stageStep;
    if (crossed10k) {
      stageStep = step;
      if (next > level) level = next;
      const stg = effectiveStage();
      emit('stage_transition', { stage: stg, level, score, interval: dropInterval(stg) });
      emit('levelup', level);
      emit('stage', ((stg - 1) % LOTRIS_CONFIG.LEVELS) + 1);
    } else if (next > level) {
      level = next;
      emit('levelup', level);
      emit('stage', level);
    }
  }

  function softDrop() {
    if (gameOver || paused) return false;
    if (!collides({ ...current, y: current.y + 1 })) {
      current.y++;
      score += 1;
      checkLevel();
      lockTimer = 0;
      lockResets = 0;
      return true;
    }
    return false;
  }

  function hardDrop() {
    if (gameOver || paused) return false;
    let cells = 0;
    while (!collides({ ...current, y: current.y + 1 })) {
      current.y++;
      cells++;
    }
    score += 2 * cells;
    lock();
    emit('harddrop', cells);
    return true;
  }

  function lock() {
    if (gameOver || paused) return;
    const cells = getCells(current);
    cells.forEach(([x, y]) => {
      if (y >= 0) board[y][x] = current.type;
    });
    emit('lock');
    clearLines();
    spawn();
  }

  function clearLines() {
    const linesToClear = [];
    for (let y = 0; y < BOARD_ROWS; y++) {
      if (board[y].every(cell => cell !== 0)) {
        linesToClear.push(y);
      }
    }
    if (linesToClear.length > 0) {
      const newBoard = board.filter((_, y) => !linesToClear.includes(y));
      const emptyRows = Array.from({ length: linesToClear.length }, () => Array(BOARD_COLS).fill(0));
      board = [...emptyRows, ...newBoard];
      const n = linesToClear.length;
      score += SCORE_TABLE[n] * level;
      lines += n;
      emit('clear', { count: n, rows: linesToClear });
    }
    checkLevel();
  }

  function togglePause() {
    if (!gameOver) {
      paused = !paused;
    }
  }

  function reset() {
    board = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(0));
    queue = [];
    heldPiece = null;
    canHold = true;
    current = { type: null, x: 3, y: 0, rot: 0 };
    score = 0;
    lines = 0;
    level = startLevel;
    stageStep = 0;
    prefetchStep = -1;
    gameOver = false;
    paused = false;
    lockTimer = 0;
    lockResets = 0;
    fillQueue();
    spawn();
  }

  function emit(name, data) {
    if (api.onEvent) api.onEvent(name, data);
  }

  function isResting() {
    return collides({ ...current, y: current.y + 1 });
  }
  
  function lockReset(wasResting) {
    if ((wasResting || isResting()) && lockResets < 15) { lockTimer = 0; lockResets++; }
  }
  
  function tryMove(dx) {
    if (gameOver || paused) return false;
    if (collides({ ...current, x: current.x + dx })) return false;
    const wasResting = isResting();
    current.x += dx;
    lockReset(wasResting);
    emit('move');
    return true;
  }
  
  function rotate(dir) {
    if (gameOver || paused) return false;
    const from = current.rot;
    const to = (from + dir + 4) % 4;
    const kicks = current.type === 'O' ? [[0, 0]] : current.type === 'I' ? KICKS_I[from + '>' + to] : KICKS_JLSTZ[from + '>' + to];
    for (const [dx, dy] of kicks) {
      const newPiece = { ...current, rot: to, x: current.x + dx, y: current.y + dy };
      if (!collides(newPiece)) {
        const wasResting = isResting();
        current = newPiece;
        lockReset(wasResting);
        emit('rotate');
        return true;
      }
    }
    return false;
  }
  
  function tick(dt) {
    if (gameOver || paused) return;
    if (isResting()) {
      dropIntervalAccumulator = 0;
      lockTimer += dt;
      if (lockTimer >= LOTRIS_CONFIG.LOCK_DELAY) lock();
    } else {
      lockTimer = 0;
      dropIntervalAccumulator += dt;
      const curInt = dropInterval(effectiveStage());
      while (dropIntervalAccumulator >= curInt && !isResting()) {
        current.y++;
        dropIntervalAccumulator -= curInt;
      }
    }
  }
  
  function snapshot() {
    return { serial, current: { ...current }, lockTimer, lockResets };
  }

  function restore(s) {
    if (gameOver || paused || !s || s.serial !== serial || collides(s.current)) {
      return false;
    }
    current = { ...s.current };
    lockTimer = s.lockTimer;
    lockResets = s.lockResets;
    return true;
  }

  const api = {
    onEvent: null,
    state: {
      get board() { return board; },
      get current() { return { ...current }; },
      get next() { return queue.slice(0, 5); },
      get hold() { return heldPiece; },
      get canHold() { return canHold; },
      get score() { return score; },
      get lines() { return lines; },
      get level() { return level; },
      get stage() { return effectiveStage(); },
      get stageStep() { return stageStep; },
      get gameOver() { return gameOver; },
      get paused() { return paused; }
    },
    moveLeft: () => tryMove(-1),
    moveRight: () => tryMove(1),
    rotateCW: () => rotate(1),
    rotateCCW: () => rotate(-1),
    softDrop,
    hardDrop,
    hold,
    tick,
    togglePause,
    reset,
    getCells,
    ghostY,
    snapshot,
    restore,
    debugSetScore(n) {
      if (isFinite(n) && n >= 0) {
        score = n;
        checkLevel();
      }
    },
    debugSetLevel(n) {
      const s = clampLevel(Number(n));
      if (s !== level) {
        level = s;
        emit('levelup', level);
        emit('stage', level);
      }
    }
  };
  api.debugSetStage = api.debugSetLevel;

  fillQueue();
  spawn();

  return api;
}

if (typeof window !== 'undefined') window.LOTRIS_CONFIG = LOTRIS_CONFIG; // the browser test page reads it (a top-level const is not a window property)
if (typeof window !== 'undefined') { window.NES_GRAVITY_MS = NES_GRAVITY_MS; window.nesGravityMs = nesGravityMs; }
if (typeof module !== 'undefined') module.exports = { createGame, LOTRIS_CONFIG, LOTRIS_DEFAULTS, NES_GRAVITY_MS, nesGravityMs, setLotrisConfig, resetLotrisConfig, cfgOf, clampLevel, levelForScore, levelInterval };
