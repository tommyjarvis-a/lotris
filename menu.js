/* LoTris menu logic: saved title-screen options (music score, start level) and the pause-menu state machine. No DOM here. */
const OPTIONS_KEY = 'lotris.options';
const MAX_START_LEVEL = 10;

function clampStartLevel(n) {
  if (typeof n !== 'number' || isNaN(n)) return 1;
  return Math.max(1, Math.min(MAX_START_LEVEL, Math.floor(n)));
}

// v1.8.0 music choice: 'auto' (default: rotate D, E, F from game to game), 'A'..'F' (explicit pick) or 'off'.
const MUSIC_CHOICES = ['auto', 'A', 'B', 'C', 'D', 'E', 'F', 'off'];
const ROTATION = ['D', 'E', 'F'];
const ROTATION_KEY = 'lotris.musicRotation';

function sanitizeMusic(v) {
  return typeof v === 'string' && MUSIC_CHOICES.indexOf(v) >= 0 ? v : 'auto';
}

// Resolve which score plays for a music choice. For 'auto' the caller passes the rotation score for this game.
function resolveMusic(choice, rotationScore) {
  choice = sanitizeMusic(choice);
  if (choice === 'off') return null;
  if (choice === 'auto') return ROTATION.indexOf(rotationScore) >= 0 ? rotationScore : ROTATION[0];
  return choice;
}

// Next score in the D, E, F rotation: advances a saved counter so consecutive games cycle D -> E -> F -> D.
function nextRotationScore(storage) {
  let n = 0;
  try { const v = parseInt(storage && storage.getItem(ROTATION_KEY), 10); if (isFinite(v) && v >= 0) n = v; } catch (e) {}
  const id = ROTATION[n % ROTATION.length];
  try { if (storage) storage.setItem(ROTATION_KEY, String((n + 1) % ROTATION.length)); } catch (e) {}
  return id;
}

function loadOptions(storage, sanitizeScore) {
  if (!storage) return { score: 'A', startLevel: 1, music: 'auto' };
  try {
    const stored = JSON.parse(storage.getItem(OPTIONS_KEY));
    if (typeof stored !== 'object' || stored === null) return { score: 'A', startLevel: 1, music: 'auto' };
    const score = typeof sanitizeScore === 'function' ? sanitizeScore(stored.score) : 'A';
    const startLevel = clampStartLevel(stored.startLevel);
    // v1.8.0: a saved v1.8 choice wins; older saves migrate: an explicit B / C stays, the old default A becomes AUTO (D/E/F).
    let music;
    if (typeof stored.music === 'string') music = sanitizeMusic(stored.music);
    else music = (stored.score === 'B' || stored.score === 'C') ? stored.score : 'auto';
    return { score, startLevel, music };
  } catch (e) {
    return { score: 'A', startLevel: 1, music: 'auto' };
  }
}

function saveOptions(storage, opts) {
  if (!storage) return false;
  try {
    const out = { score: opts.score, startLevel: clampStartLevel(opts.startLevel) };
      if (opts.music !== undefined) out.music = sanitizeMusic(opts.music);   // v1.8.0 choice (AUTO / A-F / OFF)
      storage.setItem(OPTIONS_KEY, JSON.stringify(out));
    return true;
  } catch (e) {
    return false;
  }
}

function stepLevel(level, delta) {
  return clampStartLevel(clampStartLevel(level) + delta);
}

function stepScore(current, delta, scores, unlocked) {
  const selectableScores = unlocked ? scores : scores.filter(score => score.approved);
  if (selectableScores.length === 0) return 'A';
  const currentIndex = selectableScores.findIndex(score => score.id === current);
  if (currentIndex < 0) return selectableScores[0].id;
  const newIndex = (currentIndex + delta + selectableScores.length) % selectableScores.length;
  return selectableScores[newIndex].id;
}

// deps = { isPlaying(): true while a game is in progress, isPaused(): whether the game is paused,
//          setPaused(p): pauses (true) or resumes (false) the game, show(open): shows or hides the menu panel,
//          saveBest(): saves the best score, toTitle(): leaves the game and shows the title screen }
function createPauseMenu(deps) {
  let isOpen = false;

  function open() {
    if (isOpen || !deps.isPlaying()) return false;
    if (!deps.isPaused()) deps.setPaused(true);
    isOpen = true;
    deps.show(true);
    return true;
  }

  function close() {
    if (!isOpen) return false;
    isOpen = false;
    if (deps.isPaused()) deps.setPaused(false);
    deps.show(false);
    return true;
  }

  function toggle() {
    return isOpen ? close() : open();
  }

  function exit() {
    if (!isOpen) return false;
    deps.saveBest();
    isOpen = false;
    deps.show(false);
    deps.toTitle();
    return true;
  }

  return { open, close, toggle, exit, get isOpen() { return isOpen; } };
}

// Title-screen keys (v1.3.2): arrows and WASD are the same. A / D (or Left / Right) = start level -1 / +1, W / S (or Up / Down) = music score up / down.
// Returns { kind: 'level' | 'score', delta: -1 | 1 } or null (the key is not a title option key: Enter etc.).
function titleKeyAction(key) {
  switch (String(key).toLowerCase()) {
    case 'arrowleft': case 'a': return { kind: 'level', delta: -1 };
    case 'arrowright': case 'd': return { kind: 'level', delta: 1 };
    case 'arrowup': case 'w': return { kind: 'score', delta: -1 };
    case 'arrowdown': case 's': return { kind: 'score', delta: 1 };
    default: return null;
  }
}

const LotrisMenu = { MUSIC_CHOICES, ROTATION, sanitizeMusic, resolveMusic, nextRotationScore, titleKeyAction, OPTIONS_KEY, MAX_START_LEVEL, clampStartLevel, loadOptions, saveOptions, stepLevel, stepScore, createPauseMenu };
if (typeof window !== 'undefined') window.LotrisMenu = LotrisMenu;
if (typeof module !== 'undefined') module.exports = LotrisMenu;
