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

// ---- Level config: the ONE place to tune the level curve ----
const LOTRIS_CONFIG = {
  LEVELS: 10, // Number of levels in the game
  MAX_SPEEDUP: 11.0, // Maximum speedup factor for the game (v1.4.4: was 0.70; level 10 is 1000/12 = 83 ms per row)
  BASE_INTERVAL: 1000, // Base interval for the game in milliseconds
  MIN_INTERVAL: 50, // Minimum interval for the game in milliseconds
  POINTS_PER_LEVEL: 10000, // Points required to advance to the next level
  LOCK_DELAY: 500, // Delay in milliseconds before a resting piece locks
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

  function dropInterval(lv) {
    return levelInterval(lv);
  }

  function checkLevel() {
    const next = levelForScore(score);
    if (next > level) {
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
      while (dropIntervalAccumulator >= dropInterval(level) && !isResting()) {
        current.y++;
        dropIntervalAccumulator -= dropInterval(level);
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
      get stage() { return level; },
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
if (typeof module !== 'undefined') module.exports = { createGame, LOTRIS_CONFIG, LOTRIS_DEFAULTS, setLotrisConfig, resetLotrisConfig, cfgOf, clampLevel, levelForScore, levelInterval };
