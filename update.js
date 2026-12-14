// update.js - LoTris <3 auto-update check. The page checks version.json (never cached) on load, when the app becomes visible again and
// on pageshow; if the deployed version differs from the one baked into this build it reloads once. No service worker.
// A loop guard (sessionStorage, with localStorage as a fallback) allows at most one reload per target version per session and none
// within 60 s of the last one for the same target. Network failures are ignored silently: offline keeps working.
// v1.2.1: the reload is only allowed when no game is in progress (title or game-over screen; see isIdlePhase). A playing OR paused game
// defers the update (a paused game is the normal state after an iPhone app switch, and a reload would throw it away); the deferred
// update is re-checked when the game ends (notifyIdle). A 404 for version.json is remembered for the session, so it logs at most once.
const LOTRIS_VERSION = '1.4.3';

// Normalise a version string: '1.3.0' -> '1.3.0'. Anything malformed or missing -> null.
function parseVersion(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return /^\d+(\.\d+){0,3}$/.test(s) ? s : null;
}
// true only when the remote version is well formed and differs from the local one.
function versionDiffers(local, remote) {
  const r = parseVersion(remote);
  if (r === null) return false;
  return r !== parseVersion(local);
}

// true only on the title ('start') and game-over ('over') screens. 'play' (running or paused) and anything unknown count as in progress.
function isIdlePhase(phase) { return phase === 'start' || phase === 'over'; }

var LOTRIS_UPDATE_KEY = 'lotris.update';
var LOTRIS_UPDATE_MISSING_KEY = 'lotris.update.missing';
var LOTRIS_IDLE_DELAY_MS = 4000;   // after game over, give the player time to read the score before an update reload
var LOTRIS_UPDATE_WINDOW_MS = 60000;
// env: { version, fetch(url, opts) -> Promise<Response>, sessionStorage, localStorage, now() -> ms, reload(), canReload() -> bool (optional),
//        disabled (optional, e.g. file://), setTimeout(fn, ms) (optional) }
function createUpdater(env) {
  const local = env.version;
  let inFlight = false;
  function read(store) {
    try { const raw = store && store.getItem(LOTRIS_UPDATE_KEY); const o = raw ? JSON.parse(raw) : null; return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  function write(store, rec) { try { if (store) store.setItem(LOTRIS_UPDATE_KEY, JSON.stringify(rec)); } catch (e) { /* storage unavailable or full: ignore */ } }
  // May we reload for this target? Not if this session already did (cap: one reload per target), nor if any storage says we did within 60 s.
  function allowed(target) {
    const now = env.now();
    const s = read(env.sessionStorage);
    if (s && s.target === target) return false;
    const l = read(env.localStorage);
    if (l && l.target === target && typeof l.ts === 'number' && Math.abs(now - l.ts) < LOTRIS_UPDATE_WINDOW_MS) return false;
    return true;
  }
  function record(target) {
    const rec = { target: target, ts: env.now() };
    write(env.sessionStorage, rec);
    write(env.localStorage, rec);
  }
  // Returns a promise of 'reloaded' | 'same' | 'blocked' | 'deferred' | 'busy' | 'error' | 'disabled' | 'missing'.
  async function check() {
    if (env.disabled) return 'disabled';
    if (inFlight) return 'busy';
    // A game is in progress (playing or paused): do not even fetch; notifyIdle() looks again when it ends.
    if (env.canReload && !env.canReload()) return 'deferred';
    try { if (env.sessionStorage && env.sessionStorage.getItem(LOTRIS_UPDATE_MISSING_KEY) === '1') return 'missing'; } catch (e) { /* ignore */ }
    inFlight = true;
    try {
      let remote;
      try {
        const res = await env.fetch('version.json?t=' + env.now(), { cache: 'no-store' });
        if (res && res.status === 404) { try { if (env.sessionStorage) env.sessionStorage.setItem(LOTRIS_UPDATE_MISSING_KEY, '1'); } catch (e) { /* ignore */ } return 'error'; }
        if (!res || !res.ok) return 'error';
        const j = await res.json();
        remote = j && j.version;
      } catch (e) { return 'error'; }   // offline, bad JSON, ...: ignore silently
      if (!versionDiffers(local, remote)) return 'same';
      const target = parseVersion(remote);
      if (!allowed(target)) return 'blocked';
      if (env.canReload && !env.canReload()) return 'deferred';   // never reload while a game is running or paused (it may have started during the fetch)
      record(target);
      env.reload();
      return 'reloaded';
    } finally { inFlight = false; }
  }
  // Hook the page events: load (now), visibilitychange to visible, pageshow (including the bfcache case e.persisted).
  function start(win, doc) {
    check();
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') check(); });
    if (win && win.addEventListener) win.addEventListener('pageshow', function (e) { check(); });
  }
  // Called when a game ends (and whenever the title is shown again): look for a deferred update after delayMs (default 4 s), unless a new game has started by then.
  function notifyIdle(delayMs) {
    const d = typeof delayMs === 'number' ? delayMs : LOTRIS_IDLE_DELAY_MS;
    const st = env.setTimeout || (typeof setTimeout === 'function' ? setTimeout : null);
    if (!st) return check();
    return new Promise(function (resolve) { st(function () { resolve(check()); }, d); });
  }
  return { check: check, start: start, notifyIdle: notifyIdle };
}
if (typeof module !== 'undefined') module.exports = { LOTRIS_VERSION: LOTRIS_VERSION, isIdlePhase: isIdlePhase, LOTRIS_IDLE_DELAY_MS: LOTRIS_IDLE_DELAY_MS, parseVersion: parseVersion, versionDiffers: versionDiffers, createUpdater: createUpdater };
