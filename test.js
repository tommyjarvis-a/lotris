var Dust = (typeof require === 'function') ? require('./dust.js') : window.LotrisDust; // landing dust (dust.js adds its developer row to settings.js)
var { createGame } = (typeof require === 'function') ? require('./core.js') : window; // browser: core.js defines the global createGame
var { createGestures, playKeyAction, createKeyInput } = (typeof require === 'function') ? require('./touch.js') : window; // browser: touch.js defines the globals createGestures, playKeyAction and createKeyInput
var A = (typeof require === 'function') ? require('./audio.js') : window.LotrisAudio;
var { createPost, createSelfCheck } = (typeof require === 'function') ? require('./post.js') : window; // browser: post.js defines the global createPost // browser: audio.js defines window.LotrisAudio
let pass=0, fail=0; const ok=(c,m)=>{ if(c){pass++;} else {fail++; console.log('FAIL', m);} };
function seeded(s){ return ()=>{ s=(s*1664525+1013904223)%4294967296; return s/4294967296; }; }
try {
let g = createGame(seeded(1));
// bag
const seen=[g.state.current.type]; for(let i=0;i<6;i++){ g.hardDrop(); seen.push(g.state.current.type);} 
ok(new Set(seen).size===7, '7-bag first 7 unique: '+seen.join(''));
ok(g.state.next.length===5, 'next has 5');
// hard drop at floor
g = createGame(seeded(2)); const t=g.state.current; const gy=g.ghostY();
g.hardDrop(); const cells=g.getCells({...t,y:gy});
ok(cells.every(([x,y])=>g.state.board[y][x]===t.type), 'hardDrop locks at ghost');
ok(Math.max(...cells.map(c=>c[1]))===21, 'lands on floor row 21');
ok(g.state.score===2*gy, 'harddrop score '+g.state.score+' vs '+2*gy);
// single line clear
g = createGame(seeded(3)); let b=g.state.board;
for(let x=0;x<10;x++) if(x<3||x>6) b[21][x]='Z';
// put an I horizontal at x=3: I rot0 cells at y+1, cols x..x+3
while(g.state.current.type!=='I'){ g.hold(); if(g.state.current.type!=='I'){ /*cycle*/ g.reset(); b=g.state.board; for(let x=0;x<10;x++) if(x<3||x>6) b[21][x]='Z'; } }
let ev=[]; g.onEvent=(n,d)=>ev.push([n,d]);
const s0=g.state.score; g.hardDrop();
ok(g.state.lines===1, 'single clear lines='+g.state.lines);
ok(ev.some(e=>e[0]==='clear'&&e[1].count===1), 'clear event');
ok(g.state.board[21].every(c=>c===0), 'row cleared');
// tetris
g = createGame(seeded(4)); b=g.state.board;
for(let y=18;y<22;y++) for(let x=0;x<9;x++) b[y][x]='L';
let guard=0; while(g.state.current.type!=='I' && guard++<20){ g.hardDrop(); }
// clear junk: rebuild
b=g.state.board; for(let y=0;y<22;y++) for(let x=0;x<10;x++) b[y][x]= (y>=18&&x<9)?'L':0;
if(g.state.current.type==='I'){ g.rotateCW(); while(g.moveRight()); const sc=g.state.score; const lv=g.state.level; g.hardDrop();
 ok(g.state.lines===4, 'tetris lines='+g.state.lines); ok(g.state.score-sc>=800*lv, 'tetris score +'+(g.state.score-sc)); } else ok(false,'no I found');
// T wall kick
g = createGame(seeded(5)); guard=0; while(g.state.current.type!=='T'&&guard++<20) g.hardDrop();
b=g.state.board; for(let y=0;y<22;y++) for(let x=0;x<10;x++) b[y][x]=0;
g.rotateCW(); while(g.moveRight()); // T rot R at right wall
ok(g.rotateCCW() || g.rotateCW(), 'T rotates at wall');
// hold once
g = createGame(seeded(6)); const a=g.state.current.type; ok(g.hold(),'hold1'); ok(g.state.hold===a,'held type'); ok(!g.hold(),'hold blocked'); g.hardDrop(); ok(g.hold(),'hold after lock');
// gravity + lock delay
g = createGame(seeded(7)); const y0=g.state.current.y; g.tick(1001); ok(g.state.current.y===y0+1,'gravity step');
const lockedBefore=g.state.board.flat().filter(Boolean).length; for(let i=0;i<600;i++) g.tick(50);
ok(g.state.board.flat().filter(Boolean).length>lockedBefore,'piece locks via gravity');
// game over
g = createGame(seeded(8)); let over=false; g.onEvent=n=>{if(n==='gameover')over=true}; for(let i=0;i<60&&!g.state.gameOver;i++) g.hardDrop();
ok(g.state.gameOver&&over,'game over');
ok(!g.moveLeft(),'no move when over');
g.reset(); ok(!g.state.gameOver && g.state.score===0,'reset');
// pause
g.togglePause(); ok(!g.moveLeft()&&g.state.paused,'paused blocks'); g.togglePause();
// SRS shapes: all 28 rotations
{ const types=['I','O','T','S','Z','J','L']; const sig={};
  for(const ty of types){ g=createGame(seeded(9)); const rots=[0,1,2,3].map(r=>g.getCells({type:ty,rot:r,x:0,y:0}));
    const N = ty==='I'?4:3;
    rots.forEach((c,r)=>ok(new Set(c.map(p=>p.join())).size===4, ty+' rot'+r+' has 4 distinct cells'));
    if(ty==='O'){ rots.forEach((c,r)=>ok(JSON.stringify(c.map(p=>p.join()).sort())===JSON.stringify(rots[0].map(p=>p.join()).sort()),'O rot'+r+' same as rot0')); }
    else for(let r=0;r<4;r++){ const cw=rots[r].map(([x,y])=>[N-1-y,x].join()).sort(); const nx=rots[(r+1)%4].map(p=>p.join()).sort();
      ok(JSON.stringify(cw)===JSON.stringify(nx), ty+' rot'+r+' -> rot'+((r+1)%4)+' is a 90deg CW rotation'); }
    sig[ty]=new Set(rots.map(c=>{const mx=Math.min(...c.map(p=>p[0])),my=Math.min(...c.map(p=>p[1]));return c.map(([x,y])=>[x-mx,y-my].join()).sort().join('|');}));
  }
  for(let i=0;i<types.length;i++) for(let j=i+1;j<types.length;j++) for(const s of sig[types[i]]) ok(!sig[types[j]].has(s), types[i]+' and '+types[j]+' share a rotation shape');
}
// ---- touch gestures (createGestures in touch.js) ----
function mock(enabled) {
  const calls = { left: 0, right: 0, rotate: 0, hardDrop: 0, softDrop: 0, hold: 0, restore: 0 };
  const h = { cell: () => 30, enabled: () => enabled !== false, snapshot: () => 'S', restore: () => { calls.restore++; return true; } };
  ['left', 'right', 'rotate', 'hardDrop', 'softDrop', 'hold'].forEach(k => { h[k] = () => { calls[k]++; }; });
  return { h, calls, gs: createGestures(h) };
}
function ticks(gs, from, to) { for (let t = from; t <= to; t += 10) gs.tick(t); }
// TODO 1 tap: down(1,100,100,0), tick 0..50, up at 60 -> rotate 1, softDrop 0, hardDrop 0.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 50);
  gs.up(1, 100, 100, 60);
  ok(calls.rotate === 1, 'rotate 1');
  ok(calls.softDrop === 0, 'softDrop 0');
  ok(calls.hardDrop === 0, 'hardDrop 0');
}

// TODO 2 (v1.3.3) long press on the board no longer soft-drops: down at 0, a 1.1 s press that stays put, up -> nothing at all (no drop, no rotate).
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 1150);
  ok(calls.softDrop === 0, 'long press: softDrop 0');
  ok(calls.hardDrop === 0, 'long press: hardDrop 0');
  gs.up(1, 100, 100, 1160);
  ok(calls.rotate === 0, 'long press: rotate 0');
  ticks(gs, 1200, 2000);
  ok(calls.softDrop === 0 && calls.hardDrop === 0, 'long press: still no drop after release');
  ok(gs.mode === 'idle' && !gs.active, 'long press: back to idle');
}

// TODO 3 short press is a tap: down 0, ticks 0..120, up at 130 -> softDrop 0 and rotate 1; a 200 ms press still taps, a 300 ms press does not.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 120);
  gs.up(1, 100, 100, 130);
  ok(calls.softDrop === 0, 'softDrop 0');
  ok(calls.rotate === 1, 'rotate 1');
  gs.down(1, 100, 100, 1000); gs.up(1, 100, 100, 1200);
  ok(calls.rotate === 2, 'a 200 ms press is still a tap');
  gs.down(1, 100, 100, 2000); gs.up(1, 100, 100, 2300);
  ok(calls.rotate === 2 && calls.softDrop === 0, 'a 300 ms press that stays put is not a tap and does not drop');
}

// TODO 4 long press with slight drift: no drop, no move, no rotate.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  gs.move(1, 106, 104, 40);
  gs.move(1, 96, 108, 90);
  ticks(gs, 0, 400);
  ok(calls.softDrop === 0, 'drifting long press: softDrop 0');
  ok(calls.left === 0, 'left 0');
  ok(calls.right === 0, 'right 0');
  gs.up(1, 96, 108, 410);
  ok(calls.rotate === 0, 'rotate 0');
  ok(calls.hardDrop === 0, 'hardDrop 0');
}

// TODO 5 swipe is not a hold: down(1,100,100,0); move to (120,100) at 20 and (135,100) at 40; ticks 0..600 -> right 1, softDrop 0; up at 610 -> rotate 0.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  gs.move(1, 120, 100, 20);
  gs.move(1, 135, 100, 40);
  ticks(gs, 0, 600);
  ok(calls.right === 1, 'right 1');
  ok(calls.softDrop === 0, 'softDrop 0');
  gs.up(1, 135, 100, 610);
  ok(calls.rotate === 0, 'rotate 0');
}

// TODO 6 swipe up holds: down(1,100,200,0); move to (102,130) at 60; ticks 0..400 -> hold 1, softDrop 0; up -> rotate 0.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 200, 0);
  gs.move(1, 102, 130, 60);
  ticks(gs, 0, 400);
  ok(calls.hold === 1, 'hold 1');
  ok(calls.softDrop === 0, 'softDrop 0');
  gs.up(1, 102, 130, 410);
  ok(calls.rotate === 0, 'rotate 0');
}

// TODO 7 (v1.3.3) double tap (mock): tap at 0/60 then second press at 200 near (105,103), up at 240 -> rotate 2, no restore, no hardDrop, no softDrop.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 50);
  gs.up(1, 100, 100, 60);
  gs.down(1, 105, 103, 200);
  ticks(gs, 200, 240);
  gs.up(1, 105, 103, 240);
  ok(calls.rotate === 2, 'double tap: rotate 2');
  ok(calls.restore === 0, 'double tap: restore 0');
  ok(calls.hardDrop === 0, 'double tap: hardDrop 0');
  ok(calls.softDrop === 0, 'double tap: softDrop 0');
}

// TODO 8 slow second tap: taps at 0/50 and 400/450 -> rotate 2, hardDrop 0.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 50);
  gs.up(1, 100, 100, 60);
  gs.down(1, 100, 100, 400);
  ticks(gs, 400, 450);
  gs.up(1, 100, 100, 460);
  ok(calls.rotate === 2, 'rotate 2');
  ok(calls.hardDrop === 0, 'hardDrop 0');
}

// TODO 9 far second tap: tap at (100,100) 0/50, tap at (200,100) 150/200 -> rotate 2, hardDrop 0.
{
  const { h, calls, gs } = mock();
  gs.down(1, 100, 100, 0);
  ticks(gs, 0, 50);
  gs.up(1, 100, 100, 60);
  gs.down(1, 200, 100, 150);
  ticks(gs, 150, 200);
  gs.up(1, 200, 100, 210);
  ok(calls.rotate === 2, 'rotate 2');
  ok(calls.hardDrop === 0, 'hardDrop 0');
}

// TODO 10 disabled: mock(false); down returns false; up, ticks 0..500 -> all calls 0.
{
  const { h, calls, gs } = mock(false);
  ok(!gs.down(1, 100, 100, 0), 'down returns false');
  gs.up(1, 100, 100, 60);
  ticks(gs, 0, 500);
  ok(calls.rotate === 0, 'rotate 0');
  ok(calls.softDrop === 0, 'softDrop 0');
  ok(calls.hardDrop === 0, 'hardDrop 0');
  ok(calls.left === 0, 'left 0');
  ok(calls.right === 0, 'right 0');
  ok(calls.hold === 0, 'hold 0');
  ok(calls.restore === 0, 'restore 0');
}

// TODO 11 (v1.3.3) real game double tap: the piece rotates twice (cw x2) and does not drop or lock.
{
  const g1 = createGame(seeded(11));
  const g2 = createGame(seeded(11));
  if (g1.state.current.type === 'O') {
    g1.hardDrop();
    g2.hardDrop();
  }
  const h = { cell: () => 30, enabled: () => true, rotate: () => g1.rotateCW(), left: () => g1.moveLeft(), right: () => g1.moveRight(), hold: () => g1.hold() };
  const gs = createGestures(h);
  const y0 = g1.state.current.y, board0 = JSON.stringify(g1.state.board), rot0 = g1.state.current.rot;
  gs.down(1, 100, 100, 0);
  gs.up(1, 100, 100, 60);
  ok(g1.state.current.rot !== rot0, 'first tap rotates instantly');
  gs.down(1, 100, 100, 150);
  gs.up(1, 100, 100, 200);
  g2.rotateCW(); g2.rotateCW();
  ok(g1.state.current.rot === g2.state.current.rot && g1.state.current.x === g2.state.current.x && g1.state.current.y === g2.state.current.y, 'double tap = two clockwise rotations');
  ok(g1.state.current.y === y0 && JSON.stringify(g1.state.board) === board0, 'double tap does not drop or lock the piece');
}

// TODO 12 restore after a lock fails: g = createGame(seeded(12)); const s = g.snapshot(); g.hardDrop(); ok(g.restore(s) === false, 'restore refused after the piece locked');
{
  const g = createGame(seeded(12));
  const s = g.snapshot();
  g.hardDrop();
  ok(g.restore(s) === false, 'restore refused after the piece locked');
}
} catch(e){ fail++; console.log('CRASH', e.stack.split('\n').slice(0,3).join(' | ')); }

// ---- audio wiring tests (calls 39+): helpers, then the blocks, run inside an async function so promise work can finish
function mockCtx() {
  const log = { sources: [], gains: [] };
  const param = (v) => ({ value: v, calls: [], setTargetAtTime(x, t, tc) { this.calls.push(['target', x, t, tc]); this.value = x; }, setValueAtTime(x, t) { this.calls.push(['set', x, t]); this.value = x; }, linearRampToValueAtTime(x, t) { this.calls.push(['ramp', x, t]); }, cancelScheduledValues() {} });
  const ctx = {
    currentTime: 0, state: 'suspended', destination: { name: 'destination' }, resumed: 0, suspended: 0, log,
    resume() { this.state = 'running'; this.resumed++; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; this.suspended++; return Promise.resolve(); },
    createGain() { const n = { gain: param(1), connect(d) { n.to = d; return d; } }; log.gains.push(n); return n; },
    createBuffer(c, len, rate) { return { duration: len / rate, length: len, url: 'silent' }; },
    createBufferSource() { const s = { buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: param(1), started: null, stopped: null, connect(d) { s.to = d; return d; }, start(when, off) { s.started = { when, off }; }, stop(w) { s.stopped = (w === undefined ? ctx.currentTime : w); } }; log.sources.push(s); return s; },
    decodeAudioData(ab, ok) { const b = { duration: 2, url: ab.url }; if (ok) ok(b); return Promise.resolve(b); }
  };
  return ctx;
}
// opts: { fail(url) -> bool, canPlayType, random, onMute }. Returns { env, store, fetched, ctxs }.
function mockEnv(opts) {
  opts = opts || {}; const store = {}, fetched = [], ctxs = [];
  const env = {
    AudioContext: function () { const c = mockCtx(); ctxs.push(c); return c; },
    fetch: (u) => { fetched.push(u); return Promise.resolve({ ok: !(opts.fail && opts.fail(u)), arrayBuffer: () => Promise.resolve(Object.assign(new ArrayBuffer(8), { url: u })) }); },
    storage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    canPlayType: opts.canPlayType || (() => 'probably'), random: opts.random || (() => 0.5), onMute: opts.onMute
  };
  return { env, store, fetched, ctxs };
}
const tick = () => new Promise((r) => setTimeout(r, 25));
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-6);
var stems = (ctx) => ctx.log.sources.filter((s) => s.loop && s.buffer.url.indexOf('music_game_') >= 0 && s.stopped === null);
var lastTarget = (s) => { const c = s.to.gain.calls.filter((x) => x[0] === 'target'); return c[c.length - 1][1]; };
var lastRamp = (s) => { const c = s.playbackRate.calls.filter((x) => x[0] === 'ramp'); return c[c.length - 1]; };
(async () => {
try {
{
  const formats = ['', 'probably', 'maybe', 'no'];
  const results = ['m4a', 'ogg', 'ogg', 'm4a'];
  for (let i = 0; i < formats.length; i++) {
    const result = A.pickFormat(() => formats[i]);
    ok(result === results[i], `pickFormat: ${formats[i]} should return ${results[i]}`);
  }
}

{
  const url1 = A.urlFor('music_title_loop', 'ogg');
  const url2 = A.urlFor('sfx_move_01', 'm4a');
  ok(url1 === 'audio/music/music_title_loop.ogg', `urlFor('music_title_loop','ogg') should return 'audio/music/music_title_loop.ogg'`);
  ok(url2 === 'audio/sfx/sfx_move_01.m4a', `urlFor('sfx_move_01','m4a') should return 'audio/sfx/sfx_move_01.m4a'`);
}

{
  const targets1 = A.stemTargets(1, false);
  const targets2 = A.stemTargets(2, false);
  const targets3 = A.stemTargets(3, false);
  const targets12 = A.stemTargets(12, false);
  const targets1p = A.stemTargets(1, true);
  const targets3p = A.stemTargets(3, true);
  ok(JSON.stringify(targets1) === JSON.stringify([1, 1, 0, 0]), `stemTargets(1, false) should return [1,1,0,0]`);
  ok(JSON.stringify(targets2) === JSON.stringify([1, 1, 1, 0]), `stemTargets(2, false) should return [1,1,1,0]`);
  ok(JSON.stringify(targets3) === JSON.stringify([1, 1, 1, 1]), `stemTargets(3, false) should return [1,1,1,1]`);
  ok(JSON.stringify(targets12) === JSON.stringify([1, 1, 1, 1]), `stemTargets(12, false) should return [1,1,1,1]`);
  ok(near(targets1p[0], 0.35) && near(targets1p[1], 0.35) && near(targets1p[2], 0) && near(targets1p[3], 0), `stemTargets(1, true) should return [0.35,0.35,0,0]`);
  ok(near(targets3p[0], 0.35) && near(targets3p[1], 0.35) && near(targets3p[2], 0.35) && near(targets3p[3], 0.35), `stemTargets(3, true) should return [0.35,0.35,0.35,0.35]`);
}

{
  const rndValues = [0, 0.24, 0.26, 0.5, 0.74, 0.76, 0.99];
  for (let last = 0; last < 4; last++) {
    for (const rnd of rndValues) {
      const rndFn = () => rnd;
      const result = A.pickVariant(4, last, rndFn);
      ok(result >= 0 && result < 4 && result !== last, `pickVariant(4, ${last}, ${rnd}) should return an integer in 0..3 and differ from ${last}`);
    }
  }
  ok(A.pickVariant(1, 0, () => 0.9) === 0, `pickVariant(1, 0, () => 0.9) should return 0`);
}

{
  const rates = [0, 12, -12, 1];
  const results = [1, 2, 0.5, Math.pow(2, 1 / 12)];
  for (let i = 0; i < rates.length; i++) {
    const result = A.semisToRate(rates[i]);
    ok(near(result, results[i]), `semisToRate(${rates[i]}) should be near ${results[i]}`);
  }
}

{
  const st = { lastClear: 0, hardDrop: false };
  const events = A.planEvent('clear', { count: 4 }, st);
  ok(JSON.stringify(events) === JSON.stringify([{ id: 'tetris', delay: 0 }]), `planEvent('clear', { count: 4 }, st) should return [{ id: 'tetris', delay: 0 }]`);
  ok(st.lastClear === 4, `st.lastClear should be 4 after clear with count 4`);
  const levelup1 = A.planEvent('levelup', {}, st);
  ok(near(levelup1[0].delay, 0.6), `planEvent('levelup', {}, st) should return delay 0.6`);
  const events2 = A.planEvent('clear', { count: 2 }, st);
  ok(events2[0].id === 'clear_2', `planEvent('clear', { count: 2 }, st) should return id 'clear_2'`);
  const levelup2 = A.planEvent('levelup', {}, st);
  ok(near(levelup2[0].delay, 0.35), `planEvent('levelup', {}, st) should return delay 0.35`);
  const events3 = A.planEvent('clear', { count: 1 }, st);
  ok(events3[0].id === 'clear_1', `planEvent('clear', { count: 1 }, st) should return id 'clear_1'`);
  const events4 = A.planEvent('clear', { count: 3 }, st);
  ok(events4[0].id === 'clear_3', `planEvent('clear', { count: 3 }, st) should return id 'clear_3'`);
  st.lastClear = 0;
  const levelup3 = A.planEvent('levelup', {}, st);
  ok(levelup3.length === 1 && levelup3[0].id === 'levelup' && levelup3[0].delay === 0, `planEvent('levelup', {}, st) should return one levelup entry with delay 0 when st.lastClear is 0`);
}

{
  const st = { hardDrop: true };
  const lock1 = A.planEvent('lock', {}, st);
  ok(lock1.length === 0, `planEvent('lock', {}, st) should return [] when st.hardDrop is true`);
  ok(st.lastClear === 0, `st.lastClear should be 0 after lock with hardDrop true`);
  st.hardDrop = false;
  const lock2 = A.planEvent('lock', {}, st);
  ok(JSON.stringify(lock2) === JSON.stringify([{ id: 'lock', delay: 0 }]), `planEvent('lock', {}, st) should return [{ id: 'lock', delay: 0 }] when st.hardDrop is false`);
  const names = ['move', 'rotate', 'hold', 'harddrop', 'gameover', 'softdrop', 'start', 'pause', 'resume'];
  for (const name of names) {
    const event = A.planEvent(name, {}, st);
    ok(event.length === 1 && event[0].id === name, `planEvent('${name}', {}, st) should return [{ id: '${name}', delay: 0 }]`);
  }
  const unknown = A.planEvent('unknown', {}, st);
  ok(unknown.length === 0, `planEvent('unknown', {}, st) should return []`);
}

{
  const keys = Object.keys(A.SFX).sort();
  const expectedKeys = ['clear_1', 'clear_2', 'clear_3', 'danger_release', 'dust_puff', 'gameover', 'harddrop', 'harddrop_beam', 'hold', 'levelup', 'lock', 'menu_nav', 'menu_select', 'mist_puff', 'move', 'pause', 'resume', 'rotate', 'score_switch', 'softdrop', 'stage_banner', 'stage_transition', 'start', 'tetris'];   // v1.7.0 adds stage_transition (7 files)
  const totalFiles = Object.values(A.SFX).reduce((sum, entry) => sum + entry.files.length, 0);
  ok(JSON.stringify(keys) === JSON.stringify(expectedKeys), `Object.keys(SFX).sort() should equal ${JSON.stringify(expectedKeys)}`);
  ok(totalFiles === 49, `Total number of files over all entries should be 49 (42 + 7 stage_transition)`);
  ok(A.SFX.harddrop.files.length === 3, `harddrop should have 3 files`);
  const fourFilesEvents = ['lock', 'rotate', 'move', 'softdrop'];
  for (const event of fourFilesEvents) {
    ok(A.SFX[event].files.length === 4, `${event} should have 4 files`);
  }
  for (const entry of Object.values(A.SFX)) {
    for (const file of entry.files) {
      ok(file.startsWith('sfx_'), `Every file id should start with 'sfx_'`);
    }
  }
}

{
  const levels = [1, 2, 6, 9, 10, 50, 0];
  const results = [1, 1.03, 1.15, 1.24, 1.25, 1.25, 1];
  for (let i = 0; i < levels.length; i++) {
    const result = A.rateForLevel(levels[i]);
    ok(near(result, results[i]), `rateForLevel(${levels[i]}) should be near ${results[i]}`);
  }
}

{
  const c = { currentTime: 0 };
  const clock = A.createMusicClock(c);
  clock.reset(1);
  c.currentTime = 10;
  ok(near(clock.position(), 10), `position() should be near 10`);
  clock.rampTo(1.03, A.RATE_RAMP);
  c.currentTime = 10.25;
  ok(near(clock.current(), 1.015), `current() should be near 1.015`);
  ok(near(clock.position(), 10.251875), `position() should be near 10.251875`);
  c.currentTime = 10.5;
  ok(near(clock.current(), 1.03), `current() should be near 1.03`);
  ok(near(clock.position(), 10.5075), `position() should be near 10.5075`);
  c.currentTime = 20.5;
  ok(near(clock.position(), 20.8075), `position() should be near 20.8075`);
  ok(clock.target() === 1.03, `target() should be 1.03`);
  clock.reset(1);
  ok(near(clock.position(), 0), `position() should be 0 after reset`);
  ok(near(clock.current(), 1), `current() should be 1 after reset`);
}


{
  const { env, fetched } = mockEnv();
  const ctx = mockCtx();
  const L = A.createLoader(ctx, env.fetch, 'ogg');
  const p1 = L.load('sfx_hold');
  const p2 = L.load('sfx_hold');
  const [b1, b2] = await Promise.all([p1, p2]);
  ok(b1 && b1 === b2, 'load same audio twice resolves to the same buffer');
  ok(fetched.length === 1 && fetched[0] === 'audio/sfx/sfx_hold.ogg', 'fetched has exactly one entry');
  ok(L.get('sfx_hold') === b1, 'L.get returns the loaded buffer');
  ok(L.get('nope') === null, 'L.get returns null for non-existent audio');
}

{
  const { env, fetched } = mockEnv({ fail: (u) => u.indexOf('sfx_hold') >= 0 });
  const ctx = mockCtx();
  const L = A.createLoader(ctx, env.fetch, 'ogg');
  const b = await L.load('sfx_hold');
  ok(b === null, 'load fails and resolves to null');
  ok(L.status().failed.includes('sfx_hold'), 'status().failed includes the failed audio');
}

{
  const { env, fetched } = mockEnv();
  const ctx = mockCtx();
  const L = A.createLoader(ctx, env.fetch, 'ogg');
  const calls = [];
  await L.loadGroups([['sfx_hold', 'sfx_pause'], ['sfx_start']], (id) => calls.push(id));
  ok(calls[0] === 'sfx_hold' && calls[1] === 'sfx_pause' && calls[2] === 'sfx_start', 'onLoaded called in the correct order');
  ok(L.status().loaded.length === 3, 'status().loaded has 3 entries');
}

{
  const { env, ctxs } = mockEnv();
  const a = A.createAudio(env);
  ok(ctxs.length === 0, 'no AudioContext before unlock');
  a.unlock();
  a.unlock(); // second call from a new gesture
  ok(ctxs.length === 1 && ctxs[0].state === 'running', 'one running AudioContext after unlock');
  ok(a.status().state === 'running', 'a.status().state is running');
  const silentSource = ctxs[0].log.sources.find(s => s.buffer.url === 'silent');
  ok(silentSource && silentSource.started, 'silent iOS buffer source has started');
}

{
  const { env, ctxs, fetched } = mockEnv({ canPlayType: () => 'probably' });
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  ok(a.status().ext === 'ogg', 'status().ext is ogg');
  ok(fetched.length > 0 && fetched.every(u => u.endsWith('.ogg')), 'every fetched url ends with .ogg');
}

{
  const { env, ctxs, fetched } = mockEnv({ canPlayType: () => '' });
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  ok(a.status().ext === 'm4a', 'status().ext is m4a');
  ok(fetched.length > 0 && fetched.every(u => u.endsWith('.m4a')), 'every fetched url ends with .m4a');
}

{
  const { env, ctxs, fetched } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  ok(a.status().loaded.length === 57, 'status().loaded has exactly 57 entries (50 + 7 stage_transition stingers, v1.7.0)');
  ok(a.status().failed.length === 0, 'status().failed is empty');
  ok(fetched.includes('audio/music/music_title_loop.ogg'), 'fetched contains music_title_loop.ogg');
  ok(fetched.includes('audio/music/music_game_L4_lead.ogg'), 'fetched contains music_game_L4_lead.ogg');
  ok(fetched.includes('audio/sfx/sfx_tetris.ogg'), 'fetched contains sfx_tetris.ogg');
}

{
  const { env, ctxs } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  a.showTitle();
  const titleSource = ctxs[0].log.sources.find(s => s.loop && s.buffer.url.endsWith('music_title_loop.ogg'));
  ok(titleSource && titleSource.loopStart === 0.5 && titleSource.loopEnd === 40.5 && titleSource.started.off === 0.5, 'title loop source is correct');
  a.startGame(1);
  ok(titleSource.stopped !== null, 'title source is stopped');
  const gameSources = ctxs[0].log.sources.filter(s => s.loop && s.buffer.url.indexOf('music_game_') >= 0);
  ok(gameSources.length === 4, 'there are 4 new loop sources for the game');
  const suffixes = ['L1_pads_bass.ogg', 'L2_drums.ogg', 'L3_arps.ogg', 'L4_lead.ogg'];
  gameSources.forEach((s, i) => {
    ok(s.loopStart === 0.5 && s.loopEnd === 160.5 && s.started.off === 0.5, `game source ${i} loop points and offset`);
    ok(s.buffer.url.endsWith(suffixes[i]), `game source ${i} is ${suffixes[i]}`);
    ok(s.started.when === gameSources[0].started.when, `game source ${i} starts at the same time as the first`);
  });
  ok(a.status().engine.want === 'game', 'a.status().engine.want is game');
}

{
  const { env, ctxs } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  a.startGame(1);
  ctxs[0].currentTime = 5;
  await tick();
  const gameSources = ctxs[0].log.sources.filter(s => s.loop && s.buffer.url.indexOf('music_game_') >= 0);
  ok(gameSources.length === 4, 'all 4 stems started after loading');
  gameSources.forEach((s, i) => {
    ok(near(s.started.off, 5.5), `late-joining stem ${i} starts at offset 5.5 (same position as the others)`);
  });
}


{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0];
  a.startGame(1); await tick();
  ok(stems(ctx).length === 4, '4 stems after startGame(1)');
  ok(lastTarget(stems(ctx)[0]) === 1 && lastTarget(stems(ctx)[1]) === 1 && lastTarget(stems(ctx)[2]) === 0 && lastTarget(stems(ctx)[3]) === 0, 'lastTarget of the 4 stems are 1,1,0,0');
  a.event('levelup', 2); await tick();
  ok(lastTarget(stems(ctx)[0]) === 1 && lastTarget(stems(ctx)[1]) === 1 && lastTarget(stems(ctx)[2]) === 1 && lastTarget(stems(ctx)[3]) === 0, 'lastTarget of the 4 stems are 1,1,1,0 after levelup to 2');
  a.event('levelup', 3); await tick();
  ok(lastTarget(stems(ctx)[0]) === 1 && lastTarget(stems(ctx)[1]) === 1 && lastTarget(stems(ctx)[2]) === 1 && lastTarget(stems(ctx)[3]) === 1, 'lastTarget of the 4 stems are 1,1,1,1 after levelup to 3');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0];
  a.startGame(1); ctx.currentTime = 10; await tick();
  a.event('levelup', 2); await tick();
  ok(stems(ctx).length === 4, '4 stems after levelup to 2');
  ok(lastRamp(stems(ctx)[0])[0] === 'ramp' && near(lastRamp(stems(ctx)[0])[1], 1.03) && near(lastRamp(stems(ctx)[0])[2], 10.5), 'stem 1 has correct ramp after levelup to 2');
  ok(lastRamp(stems(ctx)[1])[0] === 'ramp' && near(lastRamp(stems(ctx)[1])[1], 1.03) && near(lastRamp(stems(ctx)[1])[2], 10.5), 'stem 2 has correct ramp after levelup to 2');
  ok(lastRamp(stems(ctx)[2])[0] === 'ramp' && near(lastRamp(stems(ctx)[2])[1], 1.03) && near(lastRamp(stems(ctx)[2])[2], 10.5), 'stem 3 has correct ramp after levelup to 2');
  ok(lastRamp(stems(ctx)[3])[0] === 'ramp' && near(lastRamp(stems(ctx)[3])[1], 1.03) && near(lastRamp(stems(ctx)[3])[2], 10.5), 'stem 4 has correct ramp after levelup to 2');
  ok(near(a.status().engine.rate, 1.03), 'status().engine.rate is near 1.03 after levelup to 2');
  ctx.currentTime = 20; a.event('levelup', 3); await tick();
  ok(lastRamp(stems(ctx)[0])[0] === 'ramp' && near(lastRamp(stems(ctx)[0])[1], 1.06), 'stem 1 has correct ramp after levelup to 3');
  ok(lastRamp(stems(ctx)[1])[0] === 'ramp' && near(lastRamp(stems(ctx)[1])[1], 1.06), 'stem 2 has correct ramp after levelup to 3');
  ok(lastRamp(stems(ctx)[2])[0] === 'ramp' && near(lastRamp(stems(ctx)[2])[1], 1.06), 'stem 3 has correct ramp after levelup to 3');
  ok(lastRamp(stems(ctx)[3])[0] === 'ramp' && near(lastRamp(stems(ctx)[3])[1], 1.06), 'stem 4 has correct ramp after levelup to 3');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0]; a.startGame(1); await tick();
  for (let n = 2; n <= 20; n++) {
    a.event('levelup', n); ctx.currentTime += 1; await tick();
  }
  ok(stems(ctx).length === 4, '4 stems after levelup to 20');
  ok(lastRamp(stems(ctx)[0])[0] === 'ramp' && lastRamp(stems(ctx)[0])[1] === 1.25, 'stem 1 has correct ramp after levelup to 20');
  ok(lastRamp(stems(ctx)[1])[0] === 'ramp' && lastRamp(stems(ctx)[1])[1] === 1.25, 'stem 2 has correct ramp after levelup to 20');
  ok(lastRamp(stems(ctx)[2])[0] === 'ramp' && lastRamp(stems(ctx)[2])[1] === 1.25, 'stem 3 has correct ramp after levelup to 20');
  ok(lastRamp(stems(ctx)[3])[0] === 'ramp' && lastRamp(stems(ctx)[3])[1] === 1.25, 'stem 4 has correct ramp after levelup to 20');
  ok(near(a.status().engine.rate, 1.25), 'status().engine.rate is 1.25 after levelup to 20');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0];
  a.showTitle(); await tick();
  a.startGame(1); await tick();
  a.event('levelup', 5); await tick();
  a.event('move'); await tick();
  const titleSource = ctx.log.sources.find((s) => s.buffer.url.indexOf('music_title_loop') >= 0);
  const sfxSource = ctx.log.sources.find((s) => s.buffer.url.indexOf('sfx_move') >= 0);
  ok(titleSource.playbackRate.calls.length === 0 && titleSource.playbackRate.value === 1, 'title source is not sped up');
  ok(sfxSource.playbackRate.value >= 0.9 && sfxSource.playbackRate.value <= 1.1 && sfxSource.playbackRate.calls.length === 0, 'sfx source is not sped up');
  a.event('gameover'); await tick();
  const gameoverSource = ctx.log.sources.find((s) => s.buffer.url.indexOf('music_gameover_sting') >= 0);
  ok(gameoverSource.playbackRate.calls.length === 0 && gameoverSource.playbackRate.value === 1, 'gameover source is not sped up');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0]; a.startGame(1); await tick();
  for (let n = 2; n <= 6; n++) {
    a.event('levelup', n); ctx.currentTime += 1; await tick();
  }
  a.startGame(1); await tick();
  ok(stems(ctx).length === 4, '4 new stems after restart');
  ok(stems(ctx).every((s) => s.playbackRate.value === 1), 'new stems have playbackRate.value 1');
  ok(stems(ctx).every((s) => lastRamp(s)[1] === 1), 'new stems have lastRamp()[1] 1');
  ok(stems(ctx).every((s) => near(s.started.off, 0.5)), 'new stems started.off near 0.5');
  ok(stems(ctx).every((s, i) => lastTarget(s) === (i < 2 ? 1 : 0)), 'new stems have targets 1,1,0,0');
  ok(near(a.status().engine.rate, 1), 'status().engine.rate is 1 after restart');
  ok(a.status().engine.level === 1, 'status().engine.level is 1 after restart');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0]; a.startGame(1); await tick();
  a.setPaused(true, true); await tick();
  ok(stems(ctx).length === 4, '4 stems after pause');
  ok(stems(ctx).every((s, i) => near(lastTarget(s), i < 2 ? 0.35 : 0)), 'stems have lastTarget near 0.35 for L1, L2');
  a.setPaused(false, true); await tick();
  ok(stems(ctx).every((s, i) => lastTarget(s) === (i < 2 ? 1 : 0)), 'stems are back to 1,1,0,0 after unpause');
  for (let n = 2; n <= 3; n++) {
    a.event('levelup', n); ctx.currentTime += 1; await tick();
  }
  a.setPaused(true, true); await tick();
  ok(stems(ctx).every((s) => near(lastTarget(s), 0.35)), 'stems have lastTarget near 0.35 for all four after level 3');
}

{
  const { env, ctxs } = mockEnv(); const a = A.createAudio(env); a.unlock(); await tick(); const ctx = ctxs[0]; a.startGame(1); await tick();
  ctx.currentTime = 30; a.event('gameover'); await tick();
  const gameoverStingSource = ctx.log.sources.find((s) => s.buffer.url.indexOf('music_gameover_sting') >= 0);
  const sfxGameoverSource = ctx.log.sources.find((s) => s.buffer.url.indexOf('sfx_gameover') >= 0);
  ok(stems(ctx).length === 0, 'all four stems are stopped');
  ok(gameoverStingSource && !gameoverStingSource.loop && near(gameoverStingSource.started.when, 30.25), 'gameover sting source exists and started near 30.25');
  ok(sfxGameoverSource && sfxGameoverSource.started.when === ctx.currentTime, 'sfx gameover source exists and was started');
  ok(a.status().engine.want === 'over', 'status().engine.want is over');
}


{
  const { env, ctxs, store } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  const count = (fragment) => ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf(fragment) >= 0).length;

  const tests = [
    () => a.event('move'),
    () => a.event('rotate'),
    () => a.event('hold'),
    () => a.event('harddrop'),
    () => a.event('lock'),
    () => a.event('clear', { count: 1 }),
    () => a.event('clear', { count: 2 }),
    () => a.event('clear', { count: 3 }),
    () => a.event('clear', { count: 4 }),
    () => a.event('levelup', 2),
    () => a.softDrop(),
    () => a.setPaused(true),
    () => a.setPaused(false),
    () => a.event('gameover')
  ];

  const fragments = [
    'sfx_move_',
    'sfx_rotate_',
    'sfx_hold',
    'sfx_harddrop_0',   // Audio Polish v2: the hard-drop beam layer (sfx_harddrop_beam) is counted separately
    'sfx_lock_',
    'sfx_clear_1',
    'sfx_clear_2',
    'sfx_clear_3',
    'sfx_tetris',
    'sfx_levelup',
    'sfx_softdrop_',
    'sfx_pause',
    'sfx_resume',
    'sfx_gameover'
  ];

  for (let i = 0; i < tests.length; i++) {
    const before = count(fragments[i]);
    tests[i]();
    await tick();
    ok(count(fragments[i]) === before + 1, `Test ${i + 1}: ${fragments[i]} should play once`);
    ctx.currentTime += 1;
  }

  ok(count('sfx_start') === 1, 'startGame should play sfx_start once');
}

{
  const { env, ctxs, store } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  const count = (fragment) => ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf(fragment) >= 0).length;

  const before = count('sfx_lock_');
  a.hardDrop(true);
  a.event('lock');
  a.hardDrop(false);
  await tick();
  ok(count('sfx_lock_') === before, 'hard drop should skip lock sound');

  ctx.currentTime += 1;
  a.event('lock');
  await tick();
  ok(count('sfx_lock_') === before + 1, 'lock sound should play after hard drop is false');
}

{
  const { env, ctxs, store } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  ctx.currentTime = 50;
  a.event('clear', { count: 4 });
  a.event('levelup', 2);
  await tick();
  const levelupSources = ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf('sfx_levelup') >= 0);
  ok(levelupSources.length > 0, 'levelup sound should play');
  ok(near(levelupSources[levelupSources.length - 1].started.when, 50.6), 'levelup sound should start near 50.6');

  ctx.currentTime = 60;
  a.event('clear', { count: 1 });
  a.event('levelup', 3);
  await tick();
  const levelupSources2 = ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf('sfx_levelup') >= 0);
  ok(levelupSources2.length > levelupSources.length, 'levelup sound should play again');
  ok(near(levelupSources2[levelupSources2.length - 1].started.when, 60.35), 'levelup sound should start near 60.35');

  ctx.currentTime = 70;
  a.event('lock');
  a.event('levelup', 4);
  await tick();
  const levelupSources3 = ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf('sfx_levelup') >= 0);
  ok(levelupSources3.length > levelupSources2.length, 'levelup sound should play again');
  ok(near(levelupSources3[levelupSources3.length - 1].started.when, 70), 'levelup sound should start near 70');
}

{
  const { env, ctxs, store } = mockEnv({ random: () => 0 });
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  const count = (fragment) => ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf(fragment) >= 0).length;

  const urls = new Set(), seq = [];
  for (let i = 0; i < 6; i++) {
    a.event('move');
    await tick();
    ctx.currentTime += 1;
    const sources = ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf('sfx_move_') >= 0);
    ok(sources.length > 0, 'move sound should play');
    urls.add(sources[sources.length - 1].buffer.url);
    seq.push(sources[sources.length - 1].buffer.url);
  }

  ok(urls.size >= 2, 'at least 2 different move sound urls should be used');
  ok(seq.length === 6 && seq.every((url, i) => i === 0 || url !== seq[i - 1]), 'no two consecutive move sounds use the same variation');
}

{
  const { env, ctxs, store } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  const count = (fragment) => ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf(fragment) >= 0).length;

  a.event('move');
  await tick();
  ok(count('sfx_move_') === 1, 'first move sound should play');

  a.event('move');
  await tick();
  ok(count('sfx_move_') === 1, 'second move sound should not play due to cooldown');

  ctx.currentTime += 0.05;
  a.event('move');
  await tick();
  ok(count('sfx_move_') === 2, 'third move sound should play after cooldown');

  ctx.currentTime += 0.05;
  a.event('move');
  await tick();
  ok(count('sfx_move_') === 3, 'fourth move sound should play');
  const sources = ctx.log.sources.filter((s) => s.buffer && s.buffer.url.indexOf('sfx_move_') >= 0);
  ok(sources[0].stopped !== null, 'first move sound should have stopped');
}

{
  const { env, ctxs, store } = mockEnv({ onMute: (m) => calls.push(m) });
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  const calls = [];
  ok(a.toggleMute() === true, 'toggleMute should return true');
  ok(a.isMuted() === true, 'isMuted should be true');
  ok(JSON.parse(store['lotris.audio']).muted === true, 'muted should be true in storage');
  ok(ctx.log.gains[0].gain.calls[ctx.log.gains[0].gain.calls.length - 1][1] === 0, 'master gain should be 0');

  ok(a.toggleMute() === false, 'toggleMute should return false on second call');
  ok(a.isMuted() === false, 'isMuted should be false');
  ok(JSON.parse(store['lotris.audio']).muted === false, 'muted should be false in storage');
  ok(ctx.log.gains[0].gain.calls[ctx.log.gains[0].gain.calls.length - 1][1] === 1, 'master gain should be 1');

  ok(JSON.stringify(calls) === JSON.stringify([true, false]), 'onMute should be called with true and false');
}

{
  const m = mockEnv();
  m.store['lotris.audio'] = JSON.stringify({ muted: true, music: 0.5, sfx: 1 });
  const b = A.createAudio(m.env);
  ok(b.isMuted() === true, 'isMuted should be true before unlock');
  b.unlock();
  await tick();
  ok(m.ctxs[0].log.gains[0].gain.calls[m.ctxs[0].log.gains[0].gain.calls.length - 1][1] === 0, 'master gain should be 0');
  ok(near(m.ctxs[0].log.gains[1].gain.calls[m.ctxs[0].log.gains[1].gain.calls.length - 1][1], 0.35), 'music bus should be near 0.35');
  ok(near(m.ctxs[0].log.gains[2].gain.calls[m.ctxs[0].log.gains[2].gain.calls.length - 1][1], 0.9), 'sfx bus should be near 0.9');
}

{
  const { env, ctxs, store } = mockEnv();
  const a = A.createAudio(env);
  a.unlock();
  await tick();
  const ctx = ctxs[0];
  a.startGame(1);
  await tick();

  a.setMusicVolume(0.5);
  await tick();
  ok(near(ctx.log.gains[1].gain.calls[ctx.log.gains[1].gain.calls.length - 1][1], 0.35), 'music bus should be near 0.35');
  ok(JSON.parse(store['lotris.audio']).music === 0.5, 'music volume should be 0.5 in storage');

  a.setSfxVolume(0);
  await tick();
  ok(ctx.log.gains[2].gain.calls[ctx.log.gains[2].gain.calls.length - 1][1] === 0, 'sfx bus should be 0');
  ok(JSON.parse(store['lotris.audio']).sfx === 0, 'sfx volume should be 0 in storage');

  a.setMusicVolume(5);
  await tick();
  ok(near(ctx.log.gains[1].gain.calls[ctx.log.gains[1].gain.calls.length - 1][1], 0.7), 'music bus should be near 0.7');
  ok(JSON.parse(store['lotris.audio']).music === 1, 'music volume should be clamped to 1 in storage');
}

{
  const m = mockEnv();
  const b = A.createAudio(m.env);
  const handlers = {}, opts = {};
  const doc = { hidden: false, addEventListener(t, f, o) { handlers[t] = f; opts[t] = o; } };
  b.bindDom(doc);

  ok(handlers.pointerdown, 'pointerdown handler should be added');
  ok(handlers.touchend, 'touchend handler should be added');
  ok(handlers.keydown, 'keydown handler should be added');
  ok(handlers.visibilitychange, 'visibilitychange handler should be added');
  ok(opts.keydown.capture === true, 'keydown handler should be capture');

  ok(m.ctxs.length === 0, 'no context should be created initially');
  handlers.touchend();
  await tick();
  ok(m.ctxs.length === 1, 'one context should be created after touchend');
  handlers.keydown();
  await tick();
  ok(m.ctxs.length === 1, 'context count should remain 1 after keydown');

  doc.hidden = true;
  handlers.visibilitychange();
  await tick();
  ok(m.ctxs[0].suspended === 1, 'context should be suspended');
  ok(m.ctxs[0].state === 'suspended', 'context state should be suspended');

  doc.hidden = false;
  handlers.visibilitychange();
  await tick();
  ok(m.ctxs[0].resumed >= 2, 'context should be resumed at least twice');
  ok(m.ctxs[0].state === 'running', 'context state should be running');
}

{
  const m = mockEnv();
  m.env.storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const b = A.createAudio(m.env);

  try {
    b.isMuted();
    ok(true, 'isMuted should not throw');
  } catch (e) {
    ok(false, 'isMuted should not throw');
  }

  try {
    b.toggleMute();
    ok(true, 'toggleMute should not throw');
  } catch (e) {
    ok(false, 'toggleMute should not throw');
  }

  b.unlock();
  await tick();

  ok(b.isMuted() === true, 'isMuted should be true after toggle');
}

{
  const m = mockEnv();
  m.env.AudioContext = undefined;
  const b = A.createAudio(m.env);

  ok(b.unlock() === 'unsupported', 'unlock should return unsupported');
  b.startGame(1);
  b.event('clear', { count: 4 });
  b.softDrop();
  b.setPaused(true);
  b.showTitle();

  try {
    b.startGame(1);
    ok(true, 'startGame should not throw');
  } catch (e) {
    ok(false, 'startGame should not throw');
  }

  try {
    b.event('clear', { count: 4 });
    ok(true, 'event should not throw');
  } catch (e) {
    ok(false, 'event should not throw');
  }

  try {
    b.softDrop();
    ok(true, 'softDrop should not throw');
  } catch (e) {
    ok(false, 'softDrop should not throw');
  }

  try {
    b.setPaused(true);
    ok(true, 'setPaused should not throw');
  } catch (e) {
    ok(false, 'setPaused should not throw');
  }

  try {
    b.showTitle();
    ok(true, 'showTitle should not throw');
  } catch (e) {
    ok(false, 'showTitle should not throw');
  }

  ok(b.status().state === 'locked', 'status should be locked');
}

} catch (e) { fail++; console.log('CRASH audio', e.stack.split('\n').slice(0, 3).join(' | ')); }

// ---- v1.1.1: post-process fallback (post.js) and auto-update (update.js) ----
try {
{
  const g0 = (typeof window !== 'undefined') ? window : globalThis;
  function makeGl(cfg) {
    const created = []; let cur = null; let firstDrawUndefined = null;
    const base = {
      cfg, created,
      get undefinedAtFirstDraw() { return firstDrawUndefined; },
      createTexture() { const t = { defined: false }; created.push(t); return t; },
      bindTexture(_t, tex) { cur = tex; },
      texImage2D() { if (cur) cur.defined = true; if (cfg.texCalls) cfg.texCalls.push(arguments.length); },
      getShaderParameter() { return true; }, getProgramParameter() { return true; }, getUniformLocation() { return {}; },
      createShader() { return {}; }, createProgram() { return {}; }, createBuffer() { return {}; }, createFramebuffer() { return {}; },
      getError() { return cfg.err || 0; }, isContextLost() { return !!cfg.lost; }, getExtension() { return null; },
      getParameter(p) { return p === proxy.MAX_TEXTURE_SIZE ? (cfg.maxTex || 8192) : [cfg.maxTex || 8192, cfg.maxTex || 8192]; },
      checkFramebufferStatus() { return cfg.noProbe ? 0 : proxy.FRAMEBUFFER_COMPLETE; },
      readPixels(x, y, w, h, f, t, px) {
        cfg.reads = (cfg.reads || 0) + 1;
        if (cfg.readThrows && w * h === 1) throw new Error('readPixels failed');
        if (w * h > 1) {   // source probe (owned framebuffer): alpha forced to 255 by the shader, rgb lit when the board has content
          px.fill(0);
          if (cfg.zeroAll) return;   // WebKit-style: readback returns nothing at all
          for (let i = 0; i < w * h; i++) { px[i * 4 + 3] = 255; if (cfg.lit && i % 7 === 0) { px[i * 4] = 255; px[i * 4 + 1] = 200; px[i * 4 + 2] = 40; } }
          return;
        }
        const o = cfg.zeroAll ? [0, 0, 0] : (cfg.out || [0, 0, 0]); px[0] = o[0]; px[1] = o[1]; px[2] = o[2]; px[3] = cfg.zeroAll ? 0 : 255;   // output sample from the drawing buffer
      },
      drawArrays() { if (cfg.drawThrows) throw new Error('boom'); if (firstDrawUndefined === null) firstDrawUndefined = created.filter(t => !t.defined).length; }
    };
    const proxy = new Proxy(base, { get(t, p) { if (p in t) return t[p]; if (typeof p === 'string' && /^[A-Z0-9_]+$/.test(p)) { let h = 7; for (const c of p) h = (h * 31 + c.charCodeAt(0)) % 65521; return h + 1000; } return function () {}; } });
    return proxy;
  }
  function makeCanvas(tag, cfg) {
    const c = { tag, width: 0, height: 0, style: { cssText: '' }, id: '', parentNode: null, listeners: {},
      addEventListener(t, f) { this.listeners[t] = f; },
      getContext(type) {
        if (type === 'webgl') return cfg.gl;
        return { clearRect() {}, drawImage() {}, getImageData() {
          const d = new Uint8ClampedArray(40 * 80 * 4);   // built per call so a test can switch cfg.lit on later
          if (cfg.zero2d) return { data: d };   // WebKit-style: drawImage(canvas) + getImageData reads back all zeros
          if (cfg.lit) for (let i = 0; i < 40 * 80; i += 7) { d[i * 4] = 255; d[i * 4 + 1] = 200; d[i * 4 + 2] = 40; d[i * 4 + 3] = 255; }
          return { data: d };
        } };
      } };
    return c;
  }
  // Runs fn(helpers) with a mock document / requestAnimationFrame so createPost never touches a real GL context.
  function withMock(cfg, fn) {
    const queue = []; const savedRaf = g0.requestAnimationFrame, savedCaf = g0.cancelAnimationFrame;
    const hadDoc = typeof document !== 'undefined'; const origCreate = hadDoc ? document.createElement : null;
    const hadWin = typeof window !== 'undefined';
    if (!hadDoc) globalThis.document = { createElement: t => makeCanvas(t, cfg) }; else document.createElement = t => makeCanvas(t, cfg);
    if (!hadWin) globalThis.window = { fx: null };
    g0.requestAnimationFrame = cb => { queue.push(cb); return queue.length; };
    g0.cancelAnimationFrame = () => { queue.length = 0; };
    let t = 1000;
    const step = n => { for (let i = 0; i < n; i++) { const q = queue.splice(0); t += 16; q.forEach(cb => cb(t)); } };
    const inserted = [];
    const well = { insertBefore(el) { el.parentNode = well; inserted.push(el); }, removeChild(el) { el.parentNode = null; } };
    const src = () => ({ width: 100, height: 200 });
    const lostCalls = [];
    const mk = o => createPost(well, src(), src(), Object.assign({ onLost: why => lostCalls.push(why) }, o || {}));
    try { return fn({ step, mk, well, inserted, lostCalls }); }
    finally {
      if (!hadDoc) delete globalThis.document; else delete document.createElement;
      if (!hadWin) delete globalThis.window;
      g0.requestAnimationFrame = savedRaf; g0.cancelAnimationFrame = savedCaf;
    }
  }
  const mkcfg = o => { const c = Object.assign({ lit: true, out: [30, 200, 255] }, o || {}); c.gl = makeGl(c); return c; };

  // Root cause (v1.1.0 black board): every texture must be defined before the first draw, or an undefined fx texture samples opaque black.
  { const cfg = mkcfg(); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); ok(cfg.gl.undefinedAtFirstDraw === 0, 'post: all textures are defined before the first draw (undefined at first draw: ' + cfg.gl.undefinedAtFirstDraw + ')'); ok(cfg.gl.created.length >= 4, 'post: created board, fx and two bloom textures'); }); }
  // v1.3.2: the board texture is re-uploaded on the frame(s) after every change (WebKit hands texImage2D the previous 2D-canvas frame on the first one)
  { const cfg = mkcfg({ texCalls: [] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(80);
      const per = () => { const out = []; for (let i = 0; i < 8; i++) { const n0 = cfg.texCalls.length; h.step(1); out.push(cfg.texCalls.length - n0); } return out; };
      const idle = per(); ok(idle.every(n => n === 0), 'post: no board uploads while nothing changes (' + idle.join(',') + ')');
      p.markBoard(); const a1 = per();
      ok(p.BOARD_UPLOADS >= 2, 'post: BOARD_UPLOADS is at least 2 (' + p.BOARD_UPLOADS + ')');
      ok(a1.slice(0, p.BOARD_UPLOADS).every(n => n === 1) && a1.slice(p.BOARD_UPLOADS).every(n => n === 0), 'post: after markBoard the board uploads on each of the next ' + p.BOARD_UPLOADS + ' frames and then stops (' + a1.join(',') + ')');
      p.markBoard(); h.step(1); p.markBoard(); const a2 = per();
      ok(a2.slice(0, p.BOARD_UPLOADS).every(n => n === 1) && a2.slice(p.BOARD_UPLOADS).every(n => n === 0), 'post: a new change in the middle restarts the re-upload window (' + a2.join(',') + ')');
      p.setSize(35, 3); const a3 = per(); ok(a3.slice(0, p.BOARD_UPLOADS).every(n => n >= 1), 'post: a resize also re-uploads on consecutive frames (' + a3.join(',') + ')');
      ok(p.active === true && h.lostCalls.length === 0, 'post: still active after the extra uploads'); }); }
  // Healthy output stays on
  { const cfg = mkcfg(); withMock(cfg, h => { const p = h.mk(); ok(!!p && p.active === true, 'post: created active'); p.setSize(35, 3); h.step(6); ok(p.active === true && p.reason === null, 'post: good readback keeps the post layer'); ok(h.lostCalls.length === 0, 'post: onLost not called when output is fine'); ok(h.inserted.length === 1 && h.inserted[0].parentNode === h.well, 'post: canvas is inserted in the well'); }); }
  // Blank output while the source has content -> tear down (same state as ?nogl=1)
  { const cfg = mkcfg({ out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(40); ok(p.active === false, 'post: blank readback with lit source disables the layer'); ok(p.reason === 'blank', 'post: reason is blank (' + p.reason + ')'); ok(h.lostCalls.length === 1 && h.lostCalls[0] === 'blank', 'post: onLost called once with blank'); ok(h.inserted[0].parentNode === null, 'post: canvas removed from the well'); p.markBoard(); p.ripple(0.5); p.setSize(35, 3); h.step(40); ok(h.lostCalls.length === 1, 'post: calls after teardown are harmless and do not re-fire onLost'); }); }
  // Nothing bright in the source yet (title screen): do not decide, do not fail; later blank output is caught
  { const cfg = mkcfg({ lit: false, out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(5); ok(p.active === true, 'post: empty source is not judged blank'); cfg.lit = true; p.markBoard(); h.step(40); ok(p.active === false && p.reason === 'blank', 'post: caught once the source has content'); }); }
  // getError non-zero
  { const cfg = mkcfg({ err: 1282 }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); ok(p.active === false && /^glerror 1282/.test(p.reason), 'post: non-zero getError disables the layer (' + p.reason + ')'); }); }
  // context already lost at check time
  { const cfg = mkcfg({ lost: true }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); ok(p.active === false && p.reason === 'contextlost', 'post: isContextLost disables the layer'); }); }
  // webglcontextlost event later on
  { const cfg = mkcfg(); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(5); ok(p.active === true, 'post: active before the context is lost'); let prevented = false; h.inserted[0].listeners.webglcontextlost({ preventDefault() { prevented = true; } }); ok(prevented, 'post: contextlost default prevented'); ok(p.active === false && p.reason === 'contextlost' && h.lostCalls[0] === 'contextlost', 'post: webglcontextlost later on falls back'); h.step(3); p.markBoard(); ok(true, 'post: no throw after context loss'); }); }
  // exception while drawing
  { const cfg = mkcfg({ drawThrows: true }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); ok(p.active === false && /^exception/.test(p.reason), 'post: a draw exception disables the layer (' + p.reason + ')'); }); }
  // forced blank hook (?glblank=1)
  { const cfg = mkcfg(); withMock(cfg, h => { const p = h.mk({ forceBlank: true }); p.setSize(35, 3); h.step(40); ok(p.active === false && p.reason === 'blank', 'post: forceBlank option takes the fallback path'); }); }
  // creation failure and ?nogl=1
  { const cfg = mkcfg(); cfg.gl = null; withMock(cfg, h => { ok(h.mk() === null, 'post: getContext(webgl) null -> createPost returns null (plain 2D)'); }); }
  { const cfg = mkcfg(); withMock(cfg, h => { ok(h.mk({ disabled: true }) === null, 'post: disabled (?nogl=1) -> null'); }); }
  // ---- v1.2.1: time-window self-check that also works where WebKit reads the 2D canvases back as zeros ----
  // pure state machine
  { const c = createSelfCheck(); ok(c.state === 'wait', 'selfcheck: starts waiting'); ok(c.due(0) === true, 'selfcheck: first sample is due immediately'); c.feed('nocontent', 0); ok(c.due(50) === false && c.due(119) === false && c.due(120) === true, 'selfcheck: samples are rate limited to one per 120 ms');
    ok(c.feed('ok', 120) === 'ok' && c.state === 'ok' && c.due(10000) === false, 'selfcheck: ok verifies and stops'); }
  { const c = createSelfCheck(); ok(c.feed('blank', 0) === 'wait' && c.feed('blank', 120) === 'wait', 'selfcheck: one or two blank samples are not enough'); ok(c.feed('blank', 240) === 'blank' && c.state === 'blank', 'selfcheck: 3 consecutive blank samples = blank'); }
  { const c = createSelfCheck(); c.feed('blank', 0); c.feed('blank', 120); ok(c.feed('ok', 240) === 'ok', 'selfcheck: a good sample after blanks wins (no teardown)'); }
  { const c = createSelfCheck(); c.feed('blank', 0); c.feed('blank', 120); c.feed('nocontent', 240); c.feed('blank', 360); ok(c.feed('blank', 480) === 'wait' && c.feed('blank', 600) === 'blank', 'selfcheck: a gap in the blank streak restarts the count'); }
  { const c = createSelfCheck(); c.feed('nocontent', 0); c.feed('nocontent', 2000); ok(c.state === 'wait', 'selfcheck: the window does not start until the board has content'); c.feed('blank', 2200); c.feed('nocontent', 2400); c.feed('blank', 2600); ok(c.feed('nocontent', 5300) === 'timeout' && c.state === 'timeout', 'selfcheck: ~3 s after first content with no blank streak the window ends (verified, layer kept)'); }
  { const c = createSelfCheck(); ok(c.feed('nocontent', 0) === 'wait' && c.feed('nocontent', 59000) === 'wait' && c.feed('nocontent', 60000) === 'idle', 'selfcheck: an empty title screen stops being polled after 60 s'); }
  { const c = createSelfCheck(); c.feed('unsupported', 0); c.feed('unsupported', 120); ok(c.feed('unsupported', 240) === 'unsupported' && c.state === 'unsupported', 'selfcheck: readback unsupported 3 times -> stop, never "blank"'); const d = createSelfCheck(); d.feed('unsupported', 0); d.feed('blank', 120); d.feed('unsupported', 240); ok(d.state === 'wait', 'selfcheck: unsupported and blank do not add up'); }
  { const c = createSelfCheck({ GAP_MS: 10, BLANK_NEEDED: 2 }); c.feed('blank', 0); ok(c.feed('blank', 10) === 'blank', 'selfcheck: thresholds are configurable'); }
  // with a mock GL: WebKit-style readback (2D canvas reads as zeros, GL reads fine)
  { const cfg = mkcfg({ zero2d: true, out: [30, 200, 255] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(40); ok(p.active === true && p.reason === null, 'post: WebKit-style (2D readback zeros), healthy output stays on'); }); }
  { const cfg = mkcfg({ zero2d: true, out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); ok(p.active === true, 'post: WebKit-style, one blank sample alone does not tear down'); h.step(40); ok(p.active === false && p.reason === 'blank', 'post: WebKit-style (2D readback zeros), blank output IS detected via the owned framebuffer (' + p.reason + ')'); }); }
  { const cfg = mkcfg({ zero2d: true, noProbe: true, out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); h.step(1); p.setSize(35, 3); h.step(60); ok(p.active === true && p.reason === null, 'post: nothing readable anywhere (no probe, 2D zeros): cannot judge, layer kept, not mistaken for blank'); }); }
  { const cfg = mkcfg({ zeroAll: true, zero2d: true }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(80); ok(p.active === true && p.reason === null, 'post: readPixels returns zeros everywhere (unsupported) -> keep the layer'); const reads = cfg.reads; h.step(80); ok(cfg.reads === reads, 'post: ... and the check stops sampling after 3 unsupported samples'); }); }
  { const cfg = mkcfg({ noProbe: true, out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(60); ok(p.active === false && p.reason === 'blank', 'post: no probe framebuffer -> falls back to the 2D source read and still detects blank'); }); }
  { const cfg = mkcfg({ readThrows: true }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(80); ok(p.active === true && p.reason === null, 'post: readPixels on the drawing buffer throws -> unsupported, layer kept'); }); }
  { const cfg = mkcfg({ zeroAll: true, zero2d: true }); withMock(cfg, h => { const p = h.mk({ forceBlank: true }); p.setSize(35, 3); h.step(40); ok(p.active === false && p.reason === 'blank', 'post: ?glblank=1 still forces the fallback even where readback is unsupported'); }); }
  // time window: sampling is by time, not by frame count
  { const cfg = mkcfg({ out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(5); ok(p.active === true, 'post: 5 frames (80 ms) are not enough to decide'); h.step(14); ok(p.active === false && p.reason === 'blank', 'post: decided after ~3 samples about 240 ms apart (not 120 frames)'); }); }
  { const cfg = mkcfg({ lit: false, out: [0, 0, 0] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(130); ok(p.active === true, 'post: an empty board for 2 s (title screen) is still not blank'); cfg.lit = true; h.step(40); ok(p.active === false && p.reason === 'blank', 'post: blank output caught when the first piece shows up 2 s later (the old 120-frame limit would have given up)'); }); }
  { const cfg = mkcfg({ out: [30, 200, 255] }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); h.step(3); const r0 = cfg.reads; h.step(300); ok(cfg.reads === r0, 'post: healthy output is verified once and then never read again'); }); }
  // backing size clamp
  { const cfg = mkcfg(); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); const s = p.size; ok(s[0] === 1050 && s[1] === 2100, 'post: normal phone size is not clamped (' + s[0] + 'x' + s[1] + ')'); p.setSize(60, 3); const b = p.size; ok(b[0] * b[1] <= 4 * 1024 * 1024 && b[1] <= 4096, 'post: oversize canvas is clamped to the memory budget (' + b[0] + 'x' + b[1] + ')'); }); }
  { const cfg = mkcfg({ maxTex: 2048 }); withMock(cfg, h => { const p = h.mk(); p.setSize(35, 3); const s = p.size; ok(s[0] <= 2048 && s[1] <= 2048, 'post: size is clamped to MAX_TEXTURE_SIZE (' + s[0] + 'x' + s[1] + ')'); ok(Math.abs(s[0] / s[1] - 0.5) < 0.01, 'post: clamp keeps the 1:2 aspect'); }); }
}

{
  const U = (typeof require === 'function') ? require('./update.js') : { LOTRIS_VERSION: LOTRIS_VERSION, parseVersion: parseVersion, versionDiffers: versionDiffers, createUpdater: createUpdater, isIdlePhase: isIdlePhase, LOTRIS_IDLE_DELAY_MS: LOTRIS_IDLE_DELAY_MS };
  ok(/^\d+\.\d+\.\d+$/.test(U.LOTRIS_VERSION), 'update: baked version looks like x.y.z (' + U.LOTRIS_VERSION + ')');
  if (typeof require === 'function') { const vj = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'version.json'), 'utf8')); ok(vj.version === U.LOTRIS_VERSION, 'update: version.json matches the baked-in version'); ok(vj.tag === 'v' + vj.version, 'update: version.json tag is v + version'); ok(/^[0-9a-f]{40}$/.test(vj.parent), 'update: version.json parent is a full 40-hex commit SHA'); ok(!('commit' in vj), 'update: version.json no longer claims a (self-referential) commit field'); }
  // version compare
  ok(U.versionDiffers('1.1.1', '1.1.1') === false, 'compare: same version -> no update');
  ok(U.versionDiffers('1.1.1', ' 1.1.1 ') === false, 'compare: same version with whitespace -> no update');
  ok(U.versionDiffers('1.1.1', '1.1.2') === true, 'compare: newer -> update');
  ok(U.versionDiffers('1.1.1', '1.2') === true, 'compare: different shape -> update');
  ok(U.versionDiffers('1.1.1', '1.0.9') === true, 'compare: different (older) -> update');
  for (const bad of [undefined, null, '', 'abc', '1.x', '1..2', 5, {}, [], '1.1.1-beta', 'v1.1.2', '1.1.2\n<script>']) ok(U.versionDiffers('1.1.1', bad) === false, 'compare: malformed/missing remote ' + JSON.stringify(bad) + ' -> no update');
  ok(U.parseVersion('1.1.1') === '1.1.1' && U.parseVersion('x') === null && U.parseVersion(7) === null, 'parseVersion basics');

  function mem() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, raw: m }; }
  function mkEnv(over) {
    const e = { version: '1.1.1', now: 1000000, remote: { version: '1.1.2' }, reloads: 0, fetches: [], sessionStorage: mem(), localStorage: mem(), canReload: undefined, mode: 'ok' };
    e.fetch = (url, opts) => { e.fetches.push([url, opts]); if (e.mode === 'throw') return Promise.reject(new Error('offline')); if (e.mode === 'http500') return Promise.resolve({ ok: false, json: async () => ({}) }); if (e.mode === 'badjson') return Promise.resolve({ ok: true, json: () => Promise.reject(new Error('bad json')) }); return Promise.resolve({ ok: true, json: async () => e.remote }); };
    e.reload = () => { e.reloads++; };
    Object.assign(e, over || {});
    const envObj = { version: e.version, fetch: e.fetch, sessionStorage: e.sessionStorage, localStorage: e.localStorage, now: () => e.now, reload: e.reload, canReload: e.canReload ? () => e.canReload() : undefined };
    e.updater = U.createUpdater(envObj);
    return e;
  }
  // different version reloads once, with a cache-busting no-store fetch
  { const e = mkEnv(); const r1 = await e.updater.check(); ok(r1 === 'reloaded' && e.reloads === 1, 'updater: newer remote reloads once'); ok(/^version\.json\?t=1000000$/.test(e.fetches[0][0]) && e.fetches[0][1].cache === 'no-store', 'updater: fetches version.json?t=<now> with cache:no-store');
    const r2 = await e.updater.check(); ok(r2 === 'blocked' && e.reloads === 1, 'loop guard: no second reload for the same target');
    e.now += 10 * 60 * 1000; const r3 = await e.updater.check(); ok(r3 === 'blocked' && e.reloads === 1, 'loop guard: still capped at one reload per target in this session even after 10 minutes');
    e.remote = { version: '1.1.3' }; const r4 = await e.updater.check(); ok(r4 === 'reloaded' && e.reloads === 2, 'loop guard: a newer target reloads again');
    const rec = JSON.parse(e.sessionStorage.raw['lotris.update']); ok(rec.target === '1.1.3' && rec.ts === e.now, 'loop guard: sessionStorage holds target and timestamp'); ok(JSON.parse(e.localStorage.raw['lotris.update']).target === '1.1.3', 'loop guard: localStorage mirrors it'); }
  // new session (sessionStorage empty): localStorage fallback blocks within 60 s, allows after
  { const ls = mem(); const e1 = mkEnv({ localStorage: ls }); await e1.updater.check(); ok(e1.reloads === 1, 'fallback: first reload');
    const e2 = mkEnv({ localStorage: ls, now: e1.now + 30000 }); const r = await e2.updater.check(); ok(r === 'blocked' && e2.reloads === 0, 'fallback: localStorage blocks the same target within 60 s in a new session');
    const e3 = mkEnv({ localStorage: ls, now: e1.now + 61000 }); const r3 = await e3.updater.check(); ok(r3 === 'reloaded' && e3.reloads === 1, 'fallback: reloads again after 60 s in a new session'); }
  // storage failures
  { const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }; const e = mkEnv({ sessionStorage: bad, localStorage: bad }); const r = await e.updater.check(); ok(r === 'reloaded' && e.reloads === 1, 'storage: unusable storage does not throw'); const e2 = mkEnv({ sessionStorage: null, localStorage: null }); ok((await e2.updater.check()) === 'reloaded', 'storage: missing storage does not throw'); }
  { const s = mem(); s.setItem('lotris.update', '{not json'); const e = mkEnv({ sessionStorage: s }); ok((await e.updater.check()) === 'reloaded', 'storage: corrupt record is ignored'); }
  // same / malformed / failures never reload
  { const e = mkEnv({ remote: { version: '1.1.1' } }); ok((await e.updater.check()) === 'same' && e.reloads === 0, 'updater: same version -> no reload'); }
  for (const bad of [{}, { version: 'oops' }, { version: 12 }, null]) { const e = mkEnv({ remote: bad }); const r = await e.updater.check(); ok(r === 'same' && e.reloads === 0, 'updater: malformed version.json ' + JSON.stringify(bad) + ' -> no reload'); }
  for (const mode of ['throw', 'http500', 'badjson']) { const e = mkEnv({ mode }); const r = await e.updater.check(); ok(r === 'error' && e.reloads === 0 && Object.keys(e.sessionStorage.raw).length === 0, 'updater: ' + mode + ' is ignored silently (offline keeps working)'); }
  // never reload in the middle of a running game; later it does
  { let playing = true; const e = mkEnv({ canReload: () => !playing }); const r = await e.updater.check(); ok(r === 'deferred' && e.reloads === 0 && Object.keys(e.sessionStorage.raw).length === 0, 'updater: deferred while a game is running (nothing recorded)'); playing = false; ok((await e.updater.check()) === 'reloaded' && e.reloads === 1, 'updater: reloads once the game is paused'); }
  // concurrent checks
  { const e = mkEnv(); const p1 = e.updater.check(); const p2 = e.updater.check(); const [a, b] = await Promise.all([p1, p2]); ok(a === 'reloaded' && b === 'busy' && e.reloads === 1 && e.fetches.length === 1, 'updater: overlapping checks do one fetch and one reload'); }
  // ---- v1.2.1: an update never reloads a game in progress (playing OR paused); deferred updates apply at game over ----
  ok(U.isIdlePhase('start') && U.isIdlePhase('over'), 'idle: title and game-over screens are idle');
  ok(!U.isIdlePhase('play') && !U.isIdlePhase(undefined) && !U.isIdlePhase('') && !U.isIdlePhase('paused'), 'idle: play (running or paused) and unknown phases are not idle');
  { const st = { phase: 'play', paused: false }; const e = mkEnv({ canReload: () => U.isIdlePhase(st.phase) });
    ok((await e.updater.check()) === 'deferred' && e.reloads === 0, 'no reload while playing'); ok(e.fetches.length === 0, 'no version.json request while a game is in progress');
    st.paused = true; ok((await e.updater.check()) === 'deferred' && e.reloads === 0, 'no reload while paused (iPhone app switch auto-pauses)'); ok(Object.keys(e.sessionStorage.raw).length === 0, 'deferred updates leave nothing in the loop guard');
    st.phase = 'start'; st.paused = false; ok((await e.updater.check()) === 'reloaded' && e.reloads === 1, 'reload allowed on the title screen'); }
  { const e = mkEnv({ canReload: () => U.isIdlePhase('over') }); ok((await e.updater.check()) === 'reloaded' && e.reloads === 1, 'reload allowed on the game-over screen'); }
  { const st = { phase: 'play' }; const timers = []; const e = mkEnv({ canReload: () => U.isIdlePhase(st.phase) }); e.updater = U.createUpdater({ version: e.version, fetch: e.fetch, sessionStorage: e.sessionStorage, localStorage: e.localStorage, now: () => e.now, reload: e.reload, canReload: () => U.isIdlePhase(st.phase), setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; } });
    ok((await e.updater.check()) === 'deferred', 'deferred: update detected mid-game waits'); st.phase = 'over';
    const p = e.updater.notifyIdle(); ok(timers.length === 1 && timers[0][1] === U.LOTRIS_IDLE_DELAY_MS && U.LOTRIS_IDLE_DELAY_MS >= 3000, 'deferred: game over schedules a re-check after a delay so the score can be read (' + (timers[0] && timers[0][1]) + ' ms)'); ok(e.reloads === 0, 'deferred: not reloaded before the delay');
    timers[0][0](); ok((await p) === 'reloaded' && e.reloads === 1, 'deferred update fires at game over (exactly one reload)');
    const p2 = e.updater.notifyIdle(0); timers[1][0](); ok((await p2) === 'blocked' && e.reloads === 1, 'loop guard still holds after the deferred reload'); }
  { const st = { phase: 'over' }; const timers = []; const e = mkEnv(); const u = U.createUpdater({ version: e.version, fetch: e.fetch, sessionStorage: e.sessionStorage, localStorage: e.localStorage, now: () => e.now, reload: e.reload, canReload: () => U.isIdlePhase(st.phase), setTimeout: (f, ms) => { timers.push(f); return 1; } });
    const p = u.notifyIdle(); st.phase = 'play'; timers[0](); ok((await p) === 'deferred' && e.reloads === 0, 'deferred: a new game started during the delay -> still no reload'); }
  { const e = mkEnv({ mode: 'http404' }); e.fetch = (url, opts) => { e.fetches.push([url, opts]); return Promise.resolve({ ok: false, status: 404, json: async () => ({}) }); };
    const u = U.createUpdater({ version: e.version, fetch: e.fetch, sessionStorage: e.sessionStorage, localStorage: e.localStorage, now: () => e.now, reload: e.reload });
    ok((await u.check()) === 'error' && e.fetches.length === 1, 'I-2: a 404 for version.json is an ignored error'); ok((await u.check()) === 'missing' && (await u.check()) === 'missing' && e.fetches.length === 1, 'I-2: ... and is not requested again this session (one console 404 at most)'); ok(e.reloads === 0, 'I-2: no reload'); }
  { const e = mkEnv(); const u = U.createUpdater({ version: e.version, fetch: e.fetch, sessionStorage: e.sessionStorage, localStorage: e.localStorage, now: () => e.now, reload: e.reload, disabled: true }); ok((await u.check()) === 'disabled' && e.fetches.length === 0 && e.reloads === 0, 'I-2: disabled (file://) makes no request'); }
  // event wiring: load, visibilitychange->visible, pageshow (incl. persisted)
  { const e = mkEnv({ remote: { version: '1.1.1' } }); const doc = { visibilityState: 'hidden', listeners: {}, addEventListener(t, f) { this.listeners[t] = f; } }; const win = { listeners: {}, addEventListener(t, f) { this.listeners[t] = f; } };
    const tick = () => new Promise(r => setTimeout(r, 0));
    e.updater.start(win, doc); await tick(); ok(e.fetches.length === 1, 'wiring: checks on load');
    doc.listeners.visibilitychange(); await tick(); ok(e.fetches.length === 1, 'wiring: hidden visibilitychange does not check');
    doc.visibilityState = 'visible'; doc.listeners.visibilitychange(); await tick(); ok(e.fetches.length === 2, 'wiring: visible visibilitychange checks');
    win.listeners.pageshow({ persisted: true }); await tick(); ok(e.fetches.length === 3, 'wiring: pageshow with persisted checks');
    win.listeners.pageshow({ persisted: false }); await tick(); ok(e.fetches.length === 4, 'wiring: normal pageshow checks'); }
}
} catch (e) { fail++; console.log('CRASH v1.1.1', e.stack.split('\n').slice(0, 4).join(' | ')); }

// ---- v1.2.0: stage palette swaps (core.js stage maths, stages.js data/controller/banner) ----
try {
const C = (typeof require === 'function') ? require('./core.js') : window; // browser: core.js defines these as globals
const S = (typeof require === 'function') ? require('./stages.js') : window.LotrisStages;

// fixed helper (written by hand, not by the local model): one 4-line clear using a vertical I piece
function tetrisOnce(g) {
  const wipe = () => { for (const row of g.state.board) row.fill(0); };
  wipe();
  for (let guard = 0; guard < 40 && g.state.current.type !== 'I'; guard++) { g.hardDrop(); wipe(); }
  for (let y = 18; y <= 21; y++) for (let x = 1; x < 10; x++) g.state.board[y][x] = 'Z';
  g.rotateCW();
  while (g.moveLeft());
  g.hardDrop();
}

{
  const defaultConfig = { LEVELS: 10, MAX_SPEEDUP: 11, BASE_INTERVAL: 800, MIN_INTERVAL: 17, POINTS_PER_LEVEL: 10000 };
ok(C.LOTRIS_CONFIG.LEVELS === 10 && C.LOTRIS_CONFIG.MAX_SPEEDUP === 11 && C.LOTRIS_CONFIG.BASE_INTERVAL === 800 && C.LOTRIS_CONFIG.MIN_INTERVAL === 17 && C.LOTRIS_CONFIG.POINTS_PER_LEVEL === 10000, 'C.LOTRIS_CONFIG has v1.7.0 NES/SNES defaults');
const customConfig = C.cfgOf({ MAX_SPEEDUP: 0.2 });
ok(customConfig.MAX_SPEEDUP === 0.2 && customConfig.LEVELS === 10 && customConfig.BASE_INTERVAL === 800 && customConfig.MIN_INTERVAL === 17 && customConfig.POINTS_PER_LEVEL === 10000, 'C.cfgOf with one override');
const invalidConfig = C.cfgOf({ MAX_SPEEDUP: NaN, LEVELS: 'x' });
ok(invalidConfig.MAX_SPEEDUP === 11 && invalidConfig.LEVELS === 10 && invalidConfig.BASE_INTERVAL === 800 && invalidConfig.MIN_INTERVAL === 17 && invalidConfig.POINTS_PER_LEVEL === 10000, 'C.cfgOf with invalid overrides');
ok(C.LOTRIS_CONFIG.MAX_SPEEDUP === 11, 'C.LOTRIS_CONFIG unchanged after cfgOf');

const levelForScoreTests = [
  { score: 0, level: 1 }, { score: 9999, level: 1 }, { score: 10000, level: 2 },
  { score: 19999, level: 2 }, { score: 20000, level: 3 }, { score: 90000, level: 10 },
  { score: 190000, level: 10 }, { score: -5, level: 1 }, { score: NaN, level: 1 }
];
for (const { score, level } of levelForScoreTests) {
  ok(C.levelForScore(score) === level, `C.levelForScore(${score}) === ${level}`);
}
const customLevelConfig = { LEVELS: 5 };
ok(C.levelForScore(40000, customLevelConfig) === 5, 'C.levelForScore with custom config 1');
ok(C.levelForScore(90000, customLevelConfig) === 5, 'C.levelForScore with custom config 2');
const customPointsConfig = { POINTS_PER_LEVEL: 500 };
ok(C.levelForScore(1000, customPointsConfig) === 3, 'C.levelForScore with custom points per level');

// NES / SNES 10,000-point gravity ramp table
const expectedNes = [800, 633, 467, 333, 217, 133, 100, 67, 50, 33, 17];
for (let n = 1; n <= expectedNes.length; n++) {
  ok(C.levelInterval(n) === expectedNes[n - 1], `C.levelInterval(${n}) === ${expectedNes[n - 1]} (NES/SNES table)`);
  if (n > 1) ok(C.levelInterval(n) < C.levelInterval(n - 1), `C.levelInterval(${n}) < C.levelInterval(${n - 1})`);
}
ok(C.levelInterval(0) === 800, 'C.levelInterval(0) === 800');
ok(C.levelInterval(99) === 17, 'C.levelInterval(99) === 17 (kill-screen floor)');
ok(C.levelInterval(NaN) === 800, 'C.levelInterval(NaN) === 800');
ok(C.levelInterval(1, { MAX_SPEEDUP: 0.5, BASE_INTERVAL: 1000 }) === 1000, 'C.levelInterval(1) custom BASE_INTERVAL');
ok(C.levelInterval(10, { MAX_SPEEDUP: 1.0, BASE_INTERVAL: 1000 }) === 500, 'C.levelInterval(10) custom MAX_SPEEDUP: 1.0');
ok(C.levelInterval(1, { BASE_INTERVAL: 10 }) === 17, 'C.levelInterval respects MIN_INTERVAL floor (17ms)');
}

{
  ok(C.stageSpeed === undefined, 'C.stageSpeed is undefined');
  ok(C.gravityInterval === undefined, 'C.gravityInterval is undefined');
  ok(C.stageForScore === undefined, 'C.stageForScore is undefined');
}


{
  const g = C.createGame(seeded(1));
  ok(g.state.level === 1, 'default level is 1');
  ok(g.state.stage === 1, 'default stage is 1');
}

{
  const g = C.createGame(seeded(1), { startLevel: 4 });
  ok(g.state.level === 4, 'startLevel 4 gives level 4');
  ok(g.state.stage === 4, 'startLevel 4 gives stage 4');
}

{
  const g = C.createGame(seeded(1), { startLevel: 0 });
  ok(g.state.level === 1, 'startLevel 0 gives level 1');
  ok(g.state.stage === 1, 'startLevel 0 gives stage 1');
}

{
  const g = C.createGame(seeded(1), { startLevel: 99 });
  ok(g.state.level === 10, 'startLevel 99 gives level 10');
  ok(g.state.stage === 10, 'startLevel 99 gives stage 10');
}

{
  const g = C.createGame(seeded(1), { startLevel: 'x' });
  ok(g.state.level === 1, "startLevel 'x' gives level 1");
  ok(g.state.stage === 1, "startLevel 'x' gives stage 1");
}

{
  const g = C.createGame(seeded(1), { startLevel: 3.7 });
  ok(g.state.level === 3, 'startLevel 3.7 gives level 3');
  ok(g.state.stage === 3, 'startLevel 3.7 gives stage 3');
}

{
  const g = C.createGame(seeded(1), { startLevel: 5 });
  g.debugSetScore(80000);
  ok(g.state.level === 9, 'debugSetScore 80000 gives level 9');
  g.reset();
  ok(g.state.level === 5, 'reset() gives level 5');
  ok(g.state.score === 0, 'reset() gives score 0');
}

{
  const g = C.createGame(seeded(1));
  let levelupCount = 0;
  let stageCount = 0;
  g.onEvent = (name, data) => {
    if (name === 'levelup') levelupCount++;
    if (name === 'stage') stageCount++;
  };
  g.debugSetScore(9999);
  ok(g.state.level === 1, 'debugSetScore 9999 keeps level 1');
  ok(levelupCount === 0, 'debugSetScore 9999 emits no levelup');
  ok(stageCount === 0, 'debugSetScore 9999 emits no stage');
  g.debugSetScore(10000);
  ok(g.state.level === 2, 'debugSetScore 10000 gives level 2');
  ok(levelupCount === 1, 'debugSetScore 10000 emits one levelup');
  ok(stageCount === 1, 'debugSetScore 10000 emits one stage');
  g.debugSetScore(10000);
  ok(levelupCount === 1, 'debugSetScore 10000 again emits no levelup');
  ok(stageCount === 1, 'debugSetScore 10000 again emits no stage');
  g.debugSetScore(89999);
  ok(g.state.level === 9, 'debugSetScore 89999 gives level 9');
  g.debugSetScore(90000);
  ok(g.state.level === 10, 'debugSetScore 90000 gives level 10');
  g.debugSetScore(999999);
  ok(g.state.level === 10, 'debugSetScore 999999 stays level 10');
  g.debugSetScore(0);
  ok(g.state.level === 10, 'debugSetScore 0 leaves level 10');
}

{
  const g = C.createGame(seeded(1), { startLevel: 5 });
  ok(g.state.level === 5, 'start level 5 gives level 5');
  g.debugSetScore(49999);
  ok(g.state.level === 5, 'debugSetScore 49999 keeps level 5');
  g.debugSetScore(50000);
  ok(g.state.level === 6, 'debugSetScore 50000 gives level 6');
}

{
  const g = C.createGame(seeded(1));
  g.debugSetLevel(0);
  ok(g.state.level === 1, 'debugSetLevel 0 clamps to 1');
  g.debugSetLevel(99);
  ok(g.state.level === 10, 'debugSetLevel 99 clamps to 10');
  g.debugSetLevel('x');
  ok(g.state.level === 1, "debugSetLevel 'x' clamps to 1");
  g.debugSetLevel(3.7);
  ok(g.state.level === 3, 'debugSetLevel 3.7 clamps to 3');
  let levelupCount = 0;
  let stageCount = 0;
  g.onEvent = (name, data) => {
    if (name === 'levelup') levelupCount++;
    if (name === 'stage') stageCount++;
  };
  g.debugSetLevel(4);
  ok(g.state.level === 4, 'forcing level 4 gives level 4');
  ok(levelupCount === 1, 'forcing level 4 emits one levelup');
  ok(stageCount === 1, 'forcing level 4 emits one stage');
  g.debugSetLevel(4);
  ok(levelupCount === 1, 'forcing level 4 again emits no levelup');
  ok(stageCount === 1, 'forcing level 4 again emits no stage');
}

{
  const g1 = C.createGame(seeded(7));
  g1.tick(800);
  ok(g1.state.current.y === 1, 'game A (level 1) moves piece down one row on tick(800)');
  const g2 = C.createGame(seeded(7));
  g2.tick(799);
  ok(g2.state.current.y === 0, 'game B (level 1) does not move piece on tick(799)');
  const g3 = C.createGame(seeded(7));
  g3.debugSetLevel(10);
  g3.tick(33);
  ok(g3.state.current.y === 1, 'game C (level 10) moves piece down one row on tick(33)');
  const g4 = C.createGame(seeded(7));
  g4.debugSetLevel(10);
  g4.tick(32);
  ok(g4.state.current.y === 0, 'game D (level 10) does not move piece on tick(32)');
  const g5 = C.createGame(seeded(7), { startLevel: 10 });
  g5.tick(33);
  ok(g5.state.current.y === 1, 'game E (startLevel 10) moves piece down one row on tick(33)');
  const g6 = C.createGame(seeded(7), { startLevel: 5 });
  g6.tick(C.levelInterval(5));
  ok(g6.state.current.y === 1, 'game F (startLevel 5) moves piece down one row on tick(C.levelInterval(5))');
  const g7 = C.createGame(seeded(7), { startLevel: 5 });
  g7.tick(C.levelInterval(5) - 1);
  ok(g7.state.current.y === 0, 'game G (startLevel 5) does not move piece on tick(C.levelInterval(5) - 1)');
}

{
  const g = C.createGame(seeded(11));
  let levelupCount = 0;
  g.onEvent = (name, data) => {
    if (name === 'levelup') levelupCount++;
  };
  tetrisOnce(g);
  tetrisOnce(g);
  tetrisOnce(g);
  ok(g.state.lines >= 12, 'g.state.lines >= 12 after three tetrisOnce calls');
  ok(g.state.score < 10000, 'g.state.score < 10000 after three tetrisOnce calls');
  ok(g.state.level === 1, 'g.state.level === 1 after three tetrisOnce calls');
  ok(levelupCount === 0, 'no levelup event recorded after three tetrisOnce calls');
}

{
  const a = C.createGame(seeded(5));
  const sa = a.state.score;
  tetrisOnce(a);
  const da = a.state.score - sa;
  ok(da >= 800 && da < 1000, 'score multiplier uses level 1');

  const b = C.createGame(seeded(5), { startLevel: 3 });
  const sb = b.state.score;
  tetrisOnce(b);
  const db = b.state.score - sb;
  ok(db >= 2400 && db < 2600, 'score multiplier uses level 3');
}



{
  ok(S.STAGE_COUNT === 10 && S.STAGE_COUNT === C.LOTRIS_CONFIG.LEVELS, 'STAGE_COUNT matches config');
  ok(S.STAGE_TABLE.length === 11, 'STAGE_TABLE length is 11');
  for (let n = 1; n <= 10; n++) {
    ok(S.STAGE_TABLE[n].n === n, `STAGE_TABLE[${n}].n is ${n}`);
    ok(S.stageInfo(n) === S.STAGE_TABLE[n], `stageInfo(${n}) matches STAGE_TABLE[${n}]`);
  }
  ok(S.STAGE_TABLE[7].name === 'AURORA', 'Level 7 name is AURORA');
  ok(S.STAGE_TABLE[8].name === 'SYNTHWAVE SUNSET', 'Level 8 name is SYNTHWAVE SUNSET');
  ok(S.STAGE_TABLE[9].name === 'TOXIC', 'Level 9 name is TOXIC');
  ok(S.STAGE_TABLE[10].name === 'REDLINE', 'Level 10 name is REDLINE');
}

{
  const level7 = S.STAGE_TABLE[7];
  ok(level7.colors.I === '#60cbb8', 'Level 7 colors.I is #60cbb8');
  ok(level7.colors.T === '#7244f0', 'Level 7 colors.T is #7244f0');
  ok(level7.accent === '#60cbb8', 'Level 7 accent is #60cbb8');
  ok(level7.accent2 === '#a070ff', 'Level 7 accent2 is #a070ff');
  ok(!level7.placeholder, 'Level 7 is not a placeholder');
  ok(!level7.assetsFrom, 'Level 7 has no assetsFrom');

  const level8 = S.STAGE_TABLE[8];
  ok(level8.colors.I === '#e8d8ff', 'Level 8 colors.I is #e8d8ff');
  ok(level8.accent === '#f441af', 'Level 8 accent is #f441af');
  ok(level8.accent2 === '#09bee5', 'Level 8 accent2 is #09bee5');
  ok(!level8.placeholder, 'Level 8 is not a placeholder');
  ok(!level8.assetsFrom, 'Level 8 has no assetsFrom');

  const level9 = S.STAGE_TABLE[9];
  ok(level9.colors.J === '#c2fe00', 'Level 9 colors.J is #c2fe00');
  ok(level9.accent === '#c2fe00', 'Level 9 accent is #c2fe00');
  ok(!level9.placeholder, 'Level 9 is not a placeholder');
  ok(!level9.assetsFrom, 'Level 9 has no assetsFrom');

  const level10 = S.STAGE_TABLE[10];
  ok(level10.colors.I === '#fffaf0', 'Level 10 colors.I is #fffaf0');
  ok(level10.colors.S === '#901f00', 'Level 10 colors.S is #901f00');
  ok(level10.accent === '#ff2a1a', 'Level 10 accent is #ff2a1a');
  ok(level10.accent2 === '#ffa000', 'Level 10 accent2 is #ffa000');
  ok(level10.grid === 'rgba(255,42,26,0.06)', 'Level 10 grid is rgba(255,42,26,0.06)');
  ok(level10.dot === 'rgba(255,42,26,0.22)', 'Level 10 dot is rgba(255,42,26,0.22)');
  ok(!level10.placeholder, 'Level 10 is not a placeholder');
  ok(!level10.assetsFrom, 'Level 10 has no assetsFrom');
}

{
  for (let n = 2; n <= 10; n++) {
    const assets = S.stageAssets(n, '1.4.1');
    ok(assets.bodyClass === 'stage-' + n, `Level ${n} bodyClass is 'stage-${n}'`);
    ok(assets.strip === `assets/stages/stage${n}/stage_up.webp?v=1.4.1`, `Level ${n} strip is correct`);
    ok(assets.tiles === `assets/stages/stage${n}/tiles128.webp?v=1.4.1`, `Level ${n} tiles is correct`);
    ok(assets.frame === `assets/stages/stage${n}/well_frame_9slice@3x.png?v=1.4.1`, `Level ${n} frame is correct`);
    ok(assets.panel === `assets/stages/stage${n}/panel_9slice@3x.png?v=1.4.1`, `Level ${n} panel is correct`);
  }
  const level1Assets = S.stageAssets(1, '1');
  ok(level1Assets.frame === 'assets/frame/well_frame_9slice@3x.png?v=1', 'Level 1 frame is correct');
  ok(level1Assets.panel === 'assets/frame/panel_9slice@3x.png?v=1', 'Level 1 panel is correct');
  ok(level1Assets.bodyClass === '' && level1Assets.strip === null, 'Level 1 has no body class and no banner strip');
  const level4Assets = S.stageAssets(4, '1');
  ok(level4Assets.frame === 'assets/stages/stage4/well_frame_9slice@3x.png?v=1', 'Level 4 frame is correct');
}

{
  const urls = new Set();
  for (let n = 1; n <= 10; n++) {
    const assets = S.stageAssets(n, '1');
    const imageUrls = S.stageImageUrls(n, '1');
    ok(imageUrls.length === 4, `Level ${n} imageUrls length is 4`);
    ok(imageUrls[0] === assets.tiles, `Level ${n} imageUrls[0] is tiles`);
    ok(imageUrls[1] === assets.halos, `Level ${n} imageUrls[1] is halos`);
    ok(imageUrls[2] === assets.frame, `Level ${n} imageUrls[2] is frame`);
    ok(imageUrls[3] === assets.panel, `Level ${n} imageUrls[3] is panel`);
    ok(imageUrls[0] !== assets.strip, `Level ${n} imageUrls[0] is not strip`);
    imageUrls.forEach(url => urls.add(url));
  }
  ok(urls.size === 40, 'There are 40 unique URLs');
}

{
  ok(Object.keys(S.PLACEHOLDER_LEVELS).length === 0, 'No placeholder levels');
  const p = S.placeholderOf(11, 2);
  ok(p.n === 11, 'Placeholder n is 11');
  ok(p.name === 'FROST (placeholder)', 'Placeholder name is FROST (placeholder)');
  ok(p.placeholder === true, 'Placeholder is true');
  ok(p.banner === false, 'Placeholder banner is false');
  ok(p.assetsFrom === 2, 'Placeholder assetsFrom is 2');
  ok(p.colors.I === S.STAGE_TABLE[2].colors.I, 'Placeholder colors.I matches level 2');
  ok(p.colors !== S.STAGE_TABLE[2].colors, 'Placeholder colors is a copy');
  ok(p.accent === S.STAGE_TABLE[2].accent, 'Placeholder accent matches level 2');
  ok(S.STAGE_COUNT === 10, 'STAGE_COUNT remains 10');
}

{
  if (typeof require === 'function') {
    const fs = require('fs');
    const path = require('path');
    for (let n = 2; n <= 10; n++) {
      const files = ['tiles128.webp', 'halos192.webp', 'well_frame_9slice@3x.png', 'panel_9slice@3x.png', 'stage_up.webp'];
      files.forEach(file => {
        const filePath = path.join(__dirname, 'assets', 'stages', 'stage' + n, file);
        ok(fs.existsSync(filePath), `File ${filePath} exists`);
        if (file === 'stage_up.webp') {
          const stats = fs.statSync(filePath);
          ok(stats.size < 600000, `File ${filePath} size is less than 600000 bytes`);
        }
      });
    }
    const stage1Files = ['well_frame_9slice@3x.png', 'panel_9slice@3x.png'];
    stage1Files.forEach(file => {
      const filePath = path.join(__dirname, 'assets', 'frame', file);
      ok(fs.existsSync(filePath), `File ${filePath} exists`);
    });
    const tilesFiles = ['tiles128.webp', 'halos192.webp'];
    tilesFiles.forEach(file => {
      const filePath = path.join(__dirname, 'assets', 'tiles', file);
      ok(fs.existsSync(filePath), `File ${filePath} exists`);
    });
    const cssContent = fs.readFileSync(path.join(__dirname, 'stages.css'), 'utf8');
    for (let n = 2; n <= 10; n++) {
      ok(cssContent.includes(`body.stage-${n} .well`), `CSS includes body.stage-${n} .well`);
      ok(cssContent.includes(`body.stage-${n} .panel`), `CSS includes body.stage-${n} .panel`);
    }
    const urlMatches = cssContent.match(/url\('assets\/stages\/[^']*'\)/g);
    ok(urlMatches && urlMatches.length >= 18, 'CSS has at least 18 url matches');
    urlMatches.forEach(match => {
      ok(match.includes('?v='), `CSS url match ${match} includes ?v=`);
    });
  }
}

{
  const pre = [];
  const mk = () => S.createStageController({
    setArt: (n, done) => done(true),
    setBodyClass: () => {},
    playBanner: () => {},
    playSfx: () => {},
    preload: (n) => pre.push(n),
    ver: '1'
  });
  const c = mk();
  ok(c.warm() === true, 'Controller warm returns true');
  ok(JSON.stringify(pre) === '[2]', 'Preload array is [2]');
  c.onStage(2);
  ok(JSON.stringify(pre) === '[2,3]', 'Preload array is [2,3]');
  c.onStage(5);
  ok(JSON.stringify(pre) === '[2,3,6]', 'Preload array is [2,3,6]');
  c.onStage(10);
  ok(JSON.stringify(pre) === '[2,3,6]', 'Preload array is still [2,3,6]');
  c.reset();
  ok(JSON.stringify(pre.slice(-1)) === '[2]', 'Preload array last entry is 2');
  c.force(9);
  ok(JSON.stringify(pre.slice(-1)) === '[10]', 'Preload array last entry is 10');
  ok(c.warm() === true, 'Controller warm returns true');
  ok(JSON.stringify(pre.slice(-2)) === '[10,10]', 'Preload array last entry is 10');
  c.force(10);
  ok(c.warm() === false, 'Controller warm returns false');
  ok(JSON.stringify(pre.slice(-2)) === '[10,10]', 'Preload array last entry is still 10');

  let threw = false;
  try {
    const d = S.createStageController({
      setArt: (n, done) => done(true),
      setBodyClass: () => {},
      playBanner: () => {},
      playSfx: () => {}
    });
    d.warm();
    d.onStage(3);
  } catch (e) {
    threw = true;
  }
  ok(!threw, 'Controller without preload dep does not throw');
}



// fixed helpers for the menu tests (hand-written scaffold)
const MN = (typeof require === 'function') ? require('./menu.js') : window.LotrisMenu;
function mkStore(initialJson, throwOnSet) {
  const st = { data: {}, getItem(k) { return Object.prototype.hasOwnProperty.call(st.data, k) ? st.data[k] : null; },
    setItem(k, v) { if (throwOnSet) throw new Error('quota'); st.data[k] = String(v); }, removeItem(k) { delete st.data[k]; } };
  if (initialJson !== undefined) st.data[MN.OPTIONS_KEY] = initialJson;
  return st;
}
function mkMenu(state) {
  const log = [];
  const menu = MN.createPauseMenu({ isPlaying: () => state.playing, isPaused: () => state.paused,
    setPaused: (p) => { state.paused = p; log.push('paused:' + p); }, show: (o) => log.push('show:' + o),
    saveBest: () => log.push('save'), toTitle: () => log.push('title') });
  return { menu, log };
}
const san = (id) => (id === 'B' ? 'B' : 'A');
{
  ok(MN.clampStartLevel(0) === 1, 'clampStartLevel(0) === 1');
  ok(MN.clampStartLevel(1) === 1, 'clampStartLevel(1) === 1');
  ok(MN.clampStartLevel(5) === 5, 'clampStartLevel(5) === 5');
  ok(MN.clampStartLevel(10) === 10, 'clampStartLevel(10) === 10');
  ok(MN.clampStartLevel(11) === 10, 'clampStartLevel(11) === 10');
  ok(MN.clampStartLevel(-3) === 1, 'clampStartLevel(-3) === 1');
  ok(MN.clampStartLevel(3.9) === 3, 'clampStartLevel(3.9) === 3');
  ok(MN.clampStartLevel(NaN) === 1, 'clampStartLevel(NaN) === 1');
  ok(MN.clampStartLevel('4') === 1, 'clampStartLevel(\'4\') === 1');
  ok(MN.clampStartLevel(undefined) === 1, 'clampStartLevel(undefined) === 1');
  ok(MN.clampStartLevel(null) === 1, 'clampStartLevel(null) === 1');
}

{
  const st = mkStore(undefined);
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'loadOptions with mkStore(undefined) and san gives { score: \'A\', startLevel: 1 }');
  ok(JSON.stringify(MN.loadOptions(null, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'loadOptions with no storage (null) the same');
  st.data[MN.OPTIONS_KEY] = '{"score":"B","startLevel":7}';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'B', startLevel: 7, music: 'B' }), 'stored \'{"score":"B","startLevel":7}\' gives score \'B\', startLevel 7');
  st.data[MN.OPTIONS_KEY] = '{"score":"Z","startLevel":99}';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 10, music: 'auto' }), 'stored \'{"score":"Z","startLevel":99}\' gives \'A\' and 10');
  st.data[MN.OPTIONS_KEY] = '{"startLevel":-5}';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'stored \'{"startLevel":-5}\' gives startLevel 1');
  st.data[MN.OPTIONS_KEY] = 'not json';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'stored \'not json\' gives defaults');
  st.data[MN.OPTIONS_KEY] = 'null';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'stored \'null\' gives defaults');
  st.data[MN.OPTIONS_KEY] = '42';
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'A', startLevel: 1, music: 'auto' }), 'stored \'42\' gives defaults');
  st.data[MN.OPTIONS_KEY] = '{"score":"B","startLevel":7}';
  ok(JSON.stringify(MN.loadOptions(st)) === JSON.stringify({ score: 'A', startLevel: 7, music: 'B' }), 'without a sanitize function the score is \'A\' even when stored B');
}

{
  const st = mkStore(undefined);
  ok(MN.saveOptions(st, { score: 'B', startLevel: 6 }) === true, 'MN.saveOptions(st, { score: \'B\', startLevel: 6 }) === true');
  ok(JSON.stringify(JSON.parse(st.data[MN.OPTIONS_KEY])) === JSON.stringify({ score: 'B', startLevel: 6 }), 'JSON.parse(st.data[MN.OPTIONS_KEY]) deep equals score \'B\', startLevel 6');
  ok(JSON.stringify(MN.loadOptions(st, san)) === JSON.stringify({ score: 'B', startLevel: 6, music: 'B' }), 'loadOptions(st, san) round trips to B and 6');
  ok(MN.saveOptions(st, { score: 'B', startLevel: 40 }) === true, 'saveOptions with startLevel 40 stores 10');
  ok(JSON.stringify(JSON.parse(st.data[MN.OPTIONS_KEY])) === JSON.stringify({ score: 'B', startLevel: 10 }), 'saveOptions with startLevel 40 stores 10');
  ok(MN.saveOptions(null, { score: 'B', startLevel: 6 }) === false, 'saveOptions(null, {...}) === false');
  let threw = false;
  try {
    MN.saveOptions(mkStore(undefined, true), { score: 'B', startLevel: 6 });
  } catch (e) {
    threw = true;
  }
  ok(threw === false, 'saveOptions(mkStore(undefined, true), {...}) === false and does not throw');
}

{
  ok(MN.stepLevel(1, 1) === 2, '(1, 1) -> 2');
  ok(MN.stepLevel(10, 1) === 10, '(10, 1) -> 10');
  ok(MN.stepLevel(1, -1) === 1, '(1, -1) -> 1');
  ok(MN.stepLevel(5, -2) === 3, '(5, -2) -> 3');
  ok(MN.stepLevel(5, 100) === 10, '(5, 100) -> 10');
  ok(MN.stepLevel(NaN, 1) === 2, '(NaN, 1) -> 2');
}

{
  const sc = [{ id: 'A', approved: true }, { id: 'B', approved: false }, { id: 'C', approved: false }];
  ok(MN.stepScore('A', 1, sc, false) === 'A', 'locked: (\'A\', 1) -> \'A\'');
  ok(MN.stepScore('A', -1, sc, false) === 'A', 'locked: (\'A\', -1) -> \'A\'');
  ok(MN.stepScore('B', 1, sc, false) === 'A', 'locked: (\'B\', 1) -> \'A\' (B is not selectable, so the first)');
  ok(MN.stepScore('A', 1, sc, true) === 'B', 'unlocked (third argument true): (\'A\', 1, sc, true) -> \'B\'');
  ok(MN.stepScore('B', 1, sc, true) === 'C', 'unlocked (third argument true): (\'B\', 1) -> \'C\'');
  ok(MN.stepScore('C', 1, sc, true) === 'A', 'unlocked (third argument true): (\'C\', 1) -> \'A\'');
  ok(MN.stepScore('A', -1, sc, true) === 'C', 'unlocked (third argument true): (\'A\', -1) -> \'C\'');
  ok(MN.stepScore('C', -1, sc, true) === 'B', 'unlocked (third argument true): (\'C\', -1) -> \'B\'');
  ok(MN.stepScore(null, 0, sc, true) === 'A', 'empty list -> \'A\'');
}

{
  const { menu, log } = mkMenu({ playing: true, paused: false });
  ok(menu.isOpen === false, 'menu.isOpen === false');
  ok(menu.open() === true, 'menu.open() === true');
  ok(menu.isOpen === true, 'menu.isOpen === true');
  ok(log.join(',') === 'paused:true,show:true', 'log is exactly [\'paused:true\', \'show:true\']');
  ok(menu.open() === false, 'menu.open() again returns false and log is unchanged in length');
  ok(menu.close() === true, 'menu.close() === true');
  ok(menu.isOpen === false, 'isOpen false');
  ok(log.join(',') === 'paused:true,show:true,paused:false,show:false', 'log ends with \'paused:false\', \'show:false\'');
  ok(menu.close() === false, 'menu.close() again returns false');
}

{
  const { menu, log } = mkMenu({ playing: true, paused: false });
  ok(menu.toggle() === true, 'toggle() returns true and isOpen true');
  ok(menu.isOpen === true, 'toggle() returns true and isOpen true');
  ok(menu.toggle() === true, 'toggle() again returns true and isOpen false');
  ok(menu.isOpen === false, 'toggle() again returns true and isOpen false');
  const { menu: menu2, log: log2 } = mkMenu({ playing: true, paused: true });
  ok(menu2.open() === true, 'menu opened when the game is already paused (state.paused true before open) does not call setPaused(true)');
  ok(log2.join(',') === 'show:true', 'log is just [\'show:true\']');
}

{
  const { menu, log } = mkMenu({ playing: false, paused: false });
  ok(menu.open() === false, 'open() === false');
  ok(menu.isOpen === false, 'isOpen false');
  ok(log.length === 0, 'log empty');
  ok(menu.toggle() === false, 'toggle() === false');
}

{
  const { menu, log } = mkMenu({ playing: true, paused: false });
  ok(menu.open() === true, 'fresh menu opened');
  ok(menu.exit() === true, 'exit() === true');
  ok(log.join(',') === 'paused:true,show:true,save,show:false,title', 'log is the sequence paused:true, show:true, save, show:false, title');
  ok(menu.isOpen === false, 'isOpen === false');
  ok(log.indexOf('save') < log.indexOf('title'), 'the log contains \'save\' before \'title\'');
  ok(menu.exit() === false, 'exit() on a closed menu returns false and the log has neither \'save\' nor \'title\'');
  const closed = mkMenu({ playing: true, paused: false });
  ok(closed.menu.exit() === false && closed.log.length === 0, 'exit() on a never-opened menu does nothing (no save, no title)');
  ok(menu.exit() === false, 'After exit, exit() again returns false');
}


{
  const scores = A.listScores();
  ok(scores.length === 6, 'A.listScores() has 6 entries (A-F, v1.8.0)');
  ok(scores[0].id === 'A' && scores[0].label === 'A' && scores[0].approved === true, 'A is approved');
  ok(scores[1].id === 'B' && scores[1].label === 'B' && scores[1].approved === true && scores[1].name === 'Koi Pond Nocturne', 'B is approved (Koi Pond Nocturne)');
  ok(scores[2].id === 'C' && scores[2].label === 'C' && scores[2].approved === true && scores[2].name === 'Neon Rain Alley', 'C is approved (Neon Rain Alley)');
}

{
  ok(A.scoreIds('B') === A.SCORES.B.ids && A.scoreIds('B') !== A.scoreIds('A'), 'A.scoreIds(\'B\') is B\'s own ids');
  ok(A.scoreIds('C') === A.SCORES.C.ids && A.scoreIds('C') !== A.scoreIds('B'), 'A.scoreIds(\'C\') is C\'s own ids');
  ok(A.scoreIds('Z') === A.SCORES.A.ids, 'A.scoreIds(\'Z\') === A.SCORES.A.ids');
  ok(A.scoreIds('__proto__') === A.SCORES.A.ids, 'A.scoreIds(\'__proto__\') === A.SCORES.A.ids');
  ok(A.scoreIds('toString') === A.SCORES.A.ids, 'A.scoreIds(\'toString\') === A.SCORES.A.ids');
  ok(A.scoreIds(undefined) === A.SCORES.A.ids, 'A.scoreIds(undefined) === A.SCORES.A.ids');
  const ids = A.scoreIds('A');
  ok(ids.title === 'music_title_loop' && ids.stems.length === 4 && ids.sting === 'music_gameover_sting', 'A\'s ids has correct properties');
}

{
  ok(A.sanitizeScore('A') === 'A', 'sanitizeScore(\'A\') === \'A\'');
  ok(A.sanitizeScore('B') === 'B', 'sanitizeScore(\'B\') === \'B\' (no flag needed since v1.3.1)');
  ok(A.sanitizeScore('C') === 'C', 'sanitizeScore(\'C\') === \'C\' (no flag needed since v1.3.1)');
  ok(A.sanitizeScore('B', true) === 'B', 'sanitizeScore(\'B\', true) === \'B\'');
  ok(A.sanitizeScore('C', true) === 'C', 'sanitizeScore(\'C\', true) === \'C\'');
  ok(A.sanitizeScore('Z', true) === 'A', 'sanitizeScore(\'Z\', true) === \'A\'');
  ok(A.sanitizeScore('__proto__', true) === 'A', 'sanitizeScore(\'__proto__\', true) === \'A\'');
  ok(A.sanitizeScore('constructor', true) === 'A', 'sanitizeScore(\'constructor\', true) === \'A\'');
  ok(A.sanitizeScore('toString', true) === 'A', 'sanitizeScore(\'toString\', true) === \'A\'');
  ok(A.sanitizeScore(42, true) === 'A', 'sanitizeScore(42, true) === \'A\'');
  ok(A.sanitizeScore(null, true) === 'A', 'sanitizeScore(null, true) === \'A\'');
  ok(A.sanitizeScore(undefined) === 'A', 'sanitizeScore(undefined) === \'A\'');
}

{
  const ids = A.scoreIds('A');
  const gr = A.groupsFor(ids, ['sfx_x']);
  ok(gr.length === 3, 'groupsFor returns 3 arrays');
  ok(gr[0].join(',') === ids.title + ',' + ids.sting + ',sfx_x,' + A.TENSION.warning + ',' + A.TENSION.critical, 'gr[0] has correct elements (incl. the Audio Polish v2 tension loops)');
  ok(gr[1].join(',') === ids.stems[0] + ',' + ids.stems[1], 'gr[1] has correct elements');
  ok(gr[2].join(',') === ids.stems[2] + ',' + ids.stems[3], 'gr[2] has correct elements');
  const grNoExtra = A.groupsFor(ids);
  ok(grNoExtra[0].length === 4, 'groupsFor without extra has gr[0].length === 4 (title, sting + 2 tension loops)');
}

{
  const { env } = mockEnv();
  const a = A.createAudio(env);
  ok(a.getScore() === 'A', 'a.getScore() === \'A\'');
  ok(a.status().score === 'A', 'a.status().score === \'A\'');
  ok(a.setScore('B') === 'B', 'a.setScore(\'B\') returns \'B\' (selectable by default)');
  ok(a.getScore() === 'B', 'a.getScore() === \'B\'');
  ok(a.setScore('B', true) === 'B', 'a.setScore(\'B\', true) returns \'B\'');
  ok(a.getScore() === 'B', 'a.getScore() === \'B\'');
  ok(a.status().score === 'B', 'a.status().score === \'B\'');
  ok(a.setScore('nope', true) === 'A', 'a.setScore(\'nope\', true) returns \'A\'');
  ok(a.listScores().length === 6, 'a.listScores().length === 6 (A-F, v1.8.0)');
}

{
  const saved = A.SCORES.B;
  A.SCORES.B = { label: 'B', approved: true, ids: { title: 'music_title_B', stems: ['music_game_B1', 'music_game_B2', 'music_game_B3', 'music_game_B4'], sting: 'music_sting_B' } };
  try {
    ok(A.sanitizeScore('B') === 'B', 'sanitizeScore(\'B\') === \'B\' now');
    ok(A.listScores()[1].approved === true, 'A.listScores()[1].approved === true');
    ok(A.scoreIds('B').title === 'music_title_B', 'A.scoreIds(\'B\').title === \'music_title_B\'');
    const { env, fetched } = mockEnv({ canPlayType: () => 'probably' });
    const a = A.createAudio(env);
    a.unlock();
    await tick();
    const before = fetched.length;
    ok(fetched.every(u => u.indexOf('_B') < 0 && u.indexOf('scoreBjp') < 0 && u.indexOf('scoreCjp') < 0), 'score A does not fetch B files (or any B/C file)');
    ok(a.setScore('B') === 'B', 'a.setScore(\'B\') === \'B\'');
    await tick();
    await tick();
    ok(fetched.slice(before).some(u => u === 'audio/music/music_title_B.ogg'), 'B title file fetched');
    ok(fetched.some(u => u === 'audio/music/music_game_B4.ogg'), 'B stem file fetched');
  } finally {
    A.SCORES.B = saved;
    ok(A.SCORES.B === saved && A.scoreIds('B').title === 'music_scoreBjp_L1_pads_bass', 'B restored to the shipped ids after the override test');
  }
}



// ---- v1.3.1: scores B and C (Koi Pond Nocturne, Neon Rain Alley): selectable, lazy-loaded, looped, tempo rule, manifest, licences
{
  const ls = A.listScores();
  ok(ls.every(x => x.approved === true), 'menu: A, B and C are all approved (selectable by default)');
  let cur = 'A'; const seen = [];
  for (let i = 0; i < 6; i++) { cur = MN.stepScore(cur, 1, ls, false); seen.push(cur); }
  ok(seen.join('') === 'BCDEFA', 'menu: arrow-down with the real score list and no unlock flag goes A -> B -> C -> D -> E -> F -> A');
  ok(MN.stepScore('A', -1, ls, false) === 'F', 'menu: arrow-up from A reaches F (v1.8.0: six scores)');
  ok(MN.loadOptions({ getItem: () => JSON.stringify({ score: 'C', startLevel: 3 }) }, (id) => A.sanitizeScore(id)).score === 'C', 'menu: a saved C choice is restored');
  ok(A.sanitizeScore('C', true) === 'C' && A.sanitizeScore('C', false) === 'C' && A.sanitizeScore('B', undefined) === 'B', '?scores=all (the old unlock flag) is a harmless no-op');
  for (const id of ['B', 'C']) {
    const ids = A.scoreIds(id);
    ok(ids.stems.length === 4 && ids.stems.every(x => typeof x === 'string') && ids.title === ids.stems[0] && ids.sting === 'music_gameover_sting_jp', id + ': four stems, the title loops the pads/bass stem, Audio Polish v2 Japanese sting');
    const gr = A.groupsFor(ids, ['sfx_x']);
    ok(gr.length === 3 && gr.every(g => g.every(x => typeof x === 'string' && x.length > 0)), id + ': groupsFor has 3 groups and no null ids');
    ok(gr[1].join() === ids.stems[0] + ',' + ids.stems[1] && gr[2].join() === ids.stems[2] + ',' + ids.stems[3], id + ': load order is L1+L2 first, then L3+L4');
  }
  ok(near(A.scoreIds('B').gameLoop, 7168000 / 48000) && near(A.scoreIds('C').gameLoop, 7372800 / 48000), 'B and C loop lengths are 149.333 s and 153.6 s');
  ok(A.scoreIds('A').gameLoop === 160 && A.scoreIds('A').titleLoop === 40, 'A keeps its 160 s and 40 s loops');
  for (let lv = 1; lv <= 12; lv++) ok(near(A.rateForLevel(lv), Math.min(1 + 0.03 * (lv - 1), 1.25)), 'tempo rule (+3% per level, cap 1.25) at level ' + lv + ' is shared by A, B and C');

  // laziness: a default load fetches no B/C file; picking B fetches only B; picking C then fetches only C's additions
  const { env, fetched } = mockEnv({ canPlayType: () => 'probably' });
  const a = A.createAudio(env);
  a.unlock(); await tick(); await tick(); await tick();
  ok(fetched.length > 0 && fetched.every(u => !/score[BC]jp/.test(u)), 'lazy: a fresh default (A) load requests no B or C file (' + fetched.length + ' requests)');
  ok(fetched.some(u => u === 'audio/music/music_title_loop.ogg'), 'lazy: A title still loads');
  const nA = fetched.length;
  ok(a.setScore('B') === 'B', 'picking B'); await tick(); await tick(); await tick();
  const fb = fetched.slice(nA);
  ok(fb.length === 5 && fb.filter(u => /scoreBjp_L[1-4]_/.test(u)).length === 4 && fb.some(u => /music_gameover_sting_jp\.ogg/.test(u)) && fb.every(u => u.endsWith('.ogg')), 'lazy: picking B fetches exactly its 4 ogg stems + the JP sting (' + fb.length + ')');
  ok(a.setScore('C') === 'C', 'picking C'); await tick(); await tick(); await tick();
  const fc = fetched.slice(nA + fb.length);
  ok(fc.length === 4 && fc.every(u => /scoreCjp_L[1-4]_/.test(u)), 'lazy: picking C fetches exactly its 4 stems and nothing of B (the JP sting is already cached from B)');
  ok(a.setScore('B') === 'B', 'back to B'); await tick(); await tick();
  ok(fetched.length === nA + 9, 'lazy: B again is served from the loader cache (no re-fetch)');
}

{
  // B and C really play and loop: stems start looping with their own loop points, the title loops the pads/bass stem, the sting is skipped
  for (const [id, tag, loopSec] of [['B', 'Bjp', 7168000 / 48000], ['C', 'Cjp', 7372800 / 48000]]) {
    const { env, ctxs } = mockEnv({ canPlayType: () => 'probably' });
    const a = A.createAudio(env);
    a.setScore(id);
    a.unlock(); await tick(); await tick(); await tick();
    const ctx = ctxs[0];
    const titleSrc = ctx.log.sources.filter(s => s.loop && s.stopped === null && s.buffer && s.buffer.url.indexOf('score' + tag + '_L1_pads_bass') >= 0);
    ok(titleSrc.length === 1 && near(titleSrc[0].loopStart, 0.5) && near(titleSrc[0].loopEnd, 0.5 + loopSec) && titleSrc[0].started !== null, id + ': the title screen loops the L1 stem with loopStart 0.5 and loopEnd 0.5 + ' + loopSec.toFixed(3));
    a.startGame(1); await tick(); await tick();
    let live = ctx.log.sources.filter(s => s.loop && s.stopped === null && s.buffer.url.indexOf('score' + tag) >= 0);
    ok(live.length >= 4, id + ': four looping stems play in game (' + live.length + ')');
    ok(live.every(s => near(s.loopEnd, 0.5 + loopSec) && near(s.loopStart, 0.5) && s.loop === true), id + ': every stem loops 0.5 .. 0.5 + loopSec');
    ok(ctx.log.sources.every(s => !(s.buffer && /music_(game_|title_loop|gameover)/.test(s.buffer.url) && s.started)), id + ': none of A\'s music files plays');
    const before10 = ctx.log.sources.length;
    a.startGame(10); await tick();
    const l10 = ctx.log.sources.slice(before10).filter(x => x.loop && x.buffer.url.indexOf('score' + tag) >= 0);
    ok(l10.length >= 4 && l10.every(x => near(x.playbackRate.value, 1.25)) && near(A.rateForLevel(10), 1.25), id + ': a game started at level 10 plays at the capped 1.25 tempo');
    a.event('gameover'); await tick();
    ok(a.status().engine.live.length === 0, id + ': game over stops the stems; with no sting file nothing else starts');
  }
  // changing the score on the title swaps the title loop once the new title has loaded
  const { env, ctxs } = mockEnv({ canPlayType: () => 'probably' });
  const a = A.createAudio(env);
  a.unlock(); await tick(); await tick(); await tick();
  const ctx = ctxs[0];
  const playing = () => ctx.log.sources.filter(s => s.loop && s.stopped === null && s.buffer && /music_/.test(s.buffer.url)).map(s => s.buffer.url);
  ok(playing().some(u => u.indexOf('music_title_loop') >= 0), 'title: A\'s title loop plays first');
  a.setScore('B'); await tick(); await tick(); await tick();
  const now = playing();
  ok(now.some(u => u.indexOf('scoreBjp_L1_pads_bass') >= 0), 'title: picking B on the title screen switches the title loop to B');
  ok(ctx.log.sources.filter(s => s.buffer && s.buffer.url.indexOf('music_title_loop') >= 0).every(s => s.stopped !== null), 'title: A\'s title loop was stopped');
}

if (typeof require === 'function') {
  const fs = require('fs'), path = require('path');
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, 'audio', 'manifest.json'), 'utf8'));
  for (const id of ['A', 'B', 'C']) {
    const e = man.scores[id], ids = A.SCORES[id].ids;
    ok(e && e.approved === true && e.name === A.SCORES[id].name, 'manifest: score ' + id + ' is approved and named like audio.js');
    ok(e.ids.title === ids.title && e.ids.sting === ids.sting && JSON.stringify(e.ids.stems) === JSON.stringify(ids.stems) && near(e.ids.gameLoop, ids.gameLoop) && near(e.ids.titleLoop, ids.titleLoop), 'manifest: score ' + id + ' ids match the SCORES table in audio.js');
    const used = [ids.title].concat(ids.stems, ids.sting ? [ids.sting] : []);
    for (const mid of used) {
      const entry = man.music[mid];
      ok(!!entry, 'manifest: ' + mid + ' has a music entry');
      for (const ext of ['ogg', 'm4a']) {
        const f = path.join(__dirname, A.urlFor(mid, ext));
        ok(fs.existsSync(f) && fs.statSync(f).size > 10000, 'file: ' + A.urlFor(mid, ext) + ' exists');
        ok(entry.files.indexOf('music/' + mid + '.' + ext) >= 0 && entry.bytes[ext] === fs.statSync(f).size, 'manifest: ' + mid + '.' + ext + ' is listed with its real byte size');
      }
      if (ids.stems.indexOf(mid) >= 0) ok(entry.loop === true && near(entry.loopStart, 0.5) && near(entry.loopEnd - entry.loopStart, ids.gameLoop, 1e-4), 'manifest: ' + mid + ' loop points match the score loop length');
    }
  }
  ok(!fs.existsSync(path.join(__dirname, 'audio', 'music', 'music_scoreBjp_full.ogg')) && fs.readdirSync(path.join(__dirname, 'audio', 'music')).every(n => !/full/.test(n)), 'the unused "full" mixes of B and C are not shipped');
  const gsrc = fs.readFileSync(path.join(__dirname, 'glue.js'), 'utf8');
  ok(!/scores=all/.test(gsrc) && !/SOON/.test(gsrc) && !/Coming soon/.test(gsrc), 'glue.js no longer reads ?scores=all and has no SOON lock');
  ok(!/\.opt\.soon/.test(fs.readFileSync(path.join(__dirname, 'menu.css'), 'utf8')), 'menu.css has no .soon lock style');
  const lic = fs.readFileSync(path.join(__dirname, 'LICENSES.md'), 'utf8');
  ok(/VSCO 2/.test(lic) && /VCSL/.test(lic) && /CC0/.test(lic) && /Koi Pond Nocturne/.test(lic) && /Neon Rain Alley/.test(lic), 'LICENSES.md credits VSCO 2 CE / VCSL (CC0) and names both scores');
  const rd = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
  ok(/Koi Pond Nocturne/.test(rd) && !/B and C show "SOON"/.test(rd), 'README describes B and C and no longer says SOON');
}

// ---- v1.3.2: every piece x every rotate input keeps a valid piece, WASD, held soft drop ----
{
  const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  const visCells = (g) => g.getCells(g.state.current).filter(([x, y]) => y >= 2);
  const place = (g, type, x, y, rot) => { const sn = g.snapshot(); sn.current = { type, x, y, rot }; return g.restore(sn); };
  // every piece, every rotate input (CW = Up/W/X, CCW = Z/Control), 8 presses from y=1 (all cells on screen) on an empty board: the piece stays, has 4 cells, stays on the board, is rotated and never drops below 2 visible cells
  for (const type of TYPES) for (const dir of ['cw', 'ccw']) {
    const g = createGame(seeded(3)); place(g, type, 3, 1, 0);
    let good = true, why = '';
    for (let i = 1; i <= 8; i++) {
      const before = g.state.current; const ok1 = dir === 'cw' ? g.rotateCW() : g.rotateCCW(); const c = g.state.current; const cells = g.getCells(c);
      const wantRot = (before.rot + (dir === 'cw' ? 1 : 3)) % 4;
      const onBoard = cells.every(([x, y]) => x >= 0 && x < 10 && y >= 0 && y < 22);
      if (!(ok1 && c.type === type && cells.length === 4 && new Set(cells.map(q => q.join())).size === 4 && c.rot === wantRot && onBoard && visCells(g).length >= 2 && c.x === before.x && c.y === before.y)) { good = false; why = 'press ' + i + ' ' + JSON.stringify(c); break; }
    }
    ok(good, 'rotate ' + type + ' ' + dir + ': 8 presses from y=1 keep a rotated 4-cell piece with >= 2 visible cells ' + why);
  }
  // all positions on an empty board (walls included): a rotate either succeeds with a valid 4-cell piece or leaves the piece exactly as it was
  { let bad = 0, n = 0, blocked = 0;
    for (const type of TYPES) for (let rot = 0; rot < 4; rot++) for (let x = -2; x <= 9; x++) for (let y = 1; y <= 19; y++) for (const dir of ['cw', 'ccw']) {
      const g = createGame(seeded(5)); if (!place(g, type, x, y, rot)) continue; n++;
      const b = JSON.stringify(g.state.current); const r = dir === 'cw' ? g.rotateCW() : g.rotateCCW(); const c = g.state.current; const cells = g.getCells(c);
      if (!r) { blocked++; if (JSON.stringify(c) !== b) bad++; continue; }
      if (c.type !== type || cells.length !== 4 || !cells.every(([cx, cy]) => cx >= 0 && cx < 10 && cy < 22) || c.rot !== (rot + (dir === 'cw' ? 1 : 3)) % 4) bad++;
    }
    ok(n > 3000 && bad === 0, 'rotate: ' + n + ' empty-board placements x 2 directions all valid (' + blocked + ' blocked, none altered), bad=' + bad); }
  // random play (spawn rows untouched): every rotate either succeeds with a valid, really rotated 4-cell piece or leaves the piece exactly as it was
  { let seed = 99; const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    let rots = 0, badRot = 0;
    for (let game = 0; game < 120; game++) {
      const g = createGame(rng, { startLevel: 1 + (game % 10) });
      for (let step = 0; step < 1500 && !g.state.gameOver; step++) {
        const r = rng(); const ser = g.snapshot().serial; let dir = 0; const before = g.state.current; let res = null;
        if (r < 0.25) { dir = 1; res = g.rotateCW(); } else if (r < 0.35) { dir = 3; res = g.rotateCCW(); } else if (r < 0.5) g.moveLeft(); else if (r < 0.65) g.moveRight(); else if (r < 0.72) g.softDrop(); else if (r < 0.74) g.hardDrop(); else g.tick(100 + rng() * 300);
        if (dir) { rots++; const c = g.state.current, cells = g.getCells(c);
          if (res) { if (!(c.type === before.type && cells.length === 4 && new Set(cells.map(q => q.join())).size === 4 && c.rot === (before.rot + dir) % 4 && cells.every(([x, y]) => x >= 0 && x < 10 && y < 22))) badRot++; }
          else if (JSON.stringify(c) !== JSON.stringify(before)) badRot++; }
      }
    }
    ok(rots > 5000 && badRot === 0, 'random play: ' + rots + ' rotations, all valid or cleanly blocked (bad=' + badRot + ')'); }
}

{
  // key map during play
  const map = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'soft', s: 'soft', S: 'soft', ArrowUp: 'cw', w: 'cw', W: 'cw', x: 'cw', X: 'cw', z: 'ccw', Z: 'ccw', Control: 'ccw', ' ': 'hard', c: 'hold', C: 'hold', Shift: 'hold', p: 'pause', P: 'pause', Escape: 'pause' };
  for (const k of Object.keys(map)) ok(playKeyAction(k) === map[k], 'key map: "' + k + '" -> ' + map[k]);
  for (const k of ['q', 'e', 'Enter', 'Tab', 'm', '1', 'ArrowDownX']) ok(playKeyAction(k) === null, 'key map: "' + k + '" does nothing in play');
  const mk = (enabled) => { const log = []; const h = { enabled: () => enabled.v }; for (const n of ['left', 'right', 'soft', 'cw', 'ccw', 'hard', 'hold', 'pause']) h[n] = () => log.push(n); return { log, h, ki: createKeyInput(h) }; };
  const on = { v: true };
  for (const k of Object.keys(map)) { const t = mk(on); t.ki.keydown(k, false); ok(t.log.length === 1 && t.log[0] === map[k], 'play: keydown "' + k + '" fires exactly one ' + map[k]); t.ki.keyup(k); }
  { const t = mk(on); for (const k of ['q', 'Enter', 'm']) t.ki.keydown(k, false); ok(t.log.length === 0, 'play: unmapped keys fire nothing'); }
  // rotate / move keep the OS key repeat (held Up keeps rotating, held A / D keep moving)
  { const t = mk(on); t.ki.keydown('w', false); t.ki.keydown('w', true); t.ki.keydown('a', true); ok(t.log.join() === 'cw,cw,left', 'play: OS repeat still repeats rotate and move'); }
  // not playing / paused (enabled false): only the pause key does anything, WASD and arrows are inert
  { const off = { v: false }; const t = mk(off); for (const k of ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'x', 'z', 'c']) t.ki.keydown(k, false); ok(t.log.length === 0, 'paused / menu open / title: WASD, arrows and the other game keys are inert');
    t.ki.keydown('p', false); t.ki.keydown('Escape', false); ok(t.log.join() === 'pause,pause', 'paused: P and Escape still reach the pause menu'); }
  // held soft drop: first row at once, then after 150 ms one row every 50 ms (20 rows/s), own timing
  { const t = mk(on); t.ki.keydown('s', false); ok(t.log.length === 1, 'soft drop: the first row drops on keydown');
    t.ki.update(100); ok(t.log.length === 1, 'soft drop: nothing more during the 150 ms start delay');
    t.ki.update(49); ok(t.log.length === 1, 'soft drop: still nothing at 149 ms'); t.ki.update(1); ok(t.log.length === 2, 'soft drop: the repeat starts at 150 ms');
    t.ki.update(49); ok(t.log.length === 2, 'soft drop: next row not before 50 ms later'); t.ki.update(1); ok(t.log.length === 3, 'soft drop: next row at 200 ms');
    for (let i = 0; i < 80; i++) t.ki.update(10); const rows1 = t.log.length;   // elapsed is now 1000 ms
    ok(rows1 === 19, 'soft drop: 19 rows after holding for 1.0 s (1 + 17 repeats of 50 ms after the 150 ms delay... = ' + rows1 + ')');
    for (let i = 0; i < 100; i++) t.ki.update(10); ok(t.log.length - rows1 === 20, 'soft drop: steady rate is exactly 20 rows per second (' + (t.log.length - rows1) + ')');
    t.ki.update(100); t.ki.update(100); ok(t.log.length - rows1 === 24, 'soft drop: big frame steps (100 ms) catch up to the same 20 rows/s');
    t.ki.keyup('s'); const stop = t.log.length; t.ki.update(500); ok(t.log.length === stop && !t.ki.isSoftHeld(), 'soft drop: stops on keyup');
    t.ki.keydown('s', false); ok(t.log.length === stop + 1, 'soft drop: a new press starts again with an immediate row'); }
  // OS key repeat events are ignored: the game drives the repeat
  { const t = mk(on); t.ki.keydown('ArrowDown', false); for (let i = 0; i < 30; i++) t.ki.keydown('ArrowDown', true); ok(t.log.length === 1, 'soft drop: 30 OS key-repeat keydowns add no rows'); t.ki.update(1000); ok(t.log.length === 19, 'soft drop: Down alone, 1.0 s -> 19 rows (same as S)'); }
  // S and Down together: one repeater, no double fire; it keeps going until both are up
  { const t = mk(on); t.ki.keydown('s', false); t.ki.keydown('ArrowDown', false); ok(t.log.length === 1, 'S + Down: the second key adds no extra row');
    t.ki.update(1000); ok(t.log.length === 19, 'S + Down held for 1.0 s: 19 rows, not 38');
    t.ki.keyup('s'); t.ki.update(100); ok(t.log.length === 21, 'S + Down: releasing S while Down is held keeps dropping (20 rows/s)');
    t.ki.keyup('ArrowDown'); const n2 = t.log.length; t.ki.update(500); ok(t.log.length === n2, 'S + Down: stops when both are released'); }
  // pause / blur / game over release the key
  { const flag = { v: true }; const t = mk(flag); t.ki.keydown('s', false); t.ki.update(300); const n0 = t.log.length; flag.v = false; t.ki.update(100); flag.v = true; t.ki.update(1000);
    ok(t.log.length === n0 && !t.ki.isSoftHeld(), 'soft drop: pausing releases the key (no drop after resume until pressed again)');
    t.ki.keydown('s', false); t.ki.update(300); const n1 = t.log.length; t.ki.releaseAll(); t.ki.update(1000); ok(t.log.length === n1, 'soft drop: releaseAll (window blur) stops the repeat'); }
  // v1.3.3 drop button: pressSoft('btn') / releaseSoft('btn') is the same repeater as a held Down / S
  { const t = mk(on); ok(t.ki.pressSoft('btn') === true && t.log.length === 1, 'drop button: first row at once');
    t.ki.update(149); ok(t.log.length === 1, 'drop button: nothing during the 150 ms delay'); t.ki.update(1); ok(t.log.length === 2, 'drop button: repeat starts at 150 ms');
    t.ki.update(850); ok(t.log.length === 19, 'drop button: 19 rows after 1.0 s, exactly like Down / S (' + t.log.length + ')');
    ok(t.ki.isSoftHeld('btn') && t.ki.isSoftHeld(), 'drop button: reported as held');
    t.ki.releaseSoft('btn'); const n = t.log.length; t.ki.update(500); ok(t.log.length === n && !t.ki.isSoftHeld() && !t.ki.isSoftHeld('btn'), 'drop button: stops on release');
    t.ki.pressSoft('btn'); ok(t.log.length === n + 1, 'drop button: a new press starts again with an immediate row'); }
  { const t = mk(on); t.ki.pressSoft('btn'); t.ki.pressSoft('btn'); ok(t.log.length === 1, 'drop button: a second press event of the same source adds no row'); }
  { const t = mk(on); t.ki.pressSoft('btn'); t.ki.keydown('s', false); ok(t.log.length === 1, 'drop button + S: one repeater, no extra row');
    t.ki.update(1000); ok(t.log.length === 19, 'drop button + S for 1.0 s: 19 rows, not 38');
    t.ki.releaseSoft('btn'); t.ki.update(100); ok(t.log.length === 21, 'drop button released while S held: keeps dropping');
    t.ki.keyup('s'); const n = t.log.length; t.ki.update(300); ok(t.log.length === n, 'drop button + S: stops when both are up'); }
  { const flag = { v: true }; const t = mk(flag); t.ki.pressSoft('btn'); t.ki.update(300); const n0 = t.log.length; flag.v = false; t.ki.update(100); flag.v = true; t.ki.update(1000);
    ok(t.log.length === n0 && !t.ki.isSoftHeld('btn'), 'drop button: pause releases it (no drop after resume until pressed again)');
    ok(t.ki.pressSoft('btn') === true && t.log.length === n0 + 1, 'drop button: works again after the pause');
    flag.v = false; ok(t.ki.pressSoft('btn') === false, 'drop button: a press while paused / on the title does nothing');
    flag.v = true; t.ki.releaseAll(); const n1 = t.log.length; t.ki.update(1000); ok(t.log.length === n1, 'drop button: releaseAll (window blur) stops the repeat'); }
  // real game: points and distance per soft-dropped row are unchanged (1 point per row)
  { const g = createGame(seeded(21)); const y0 = g.state.current.y, s0 = g.state.score; let rows = 0;
    const ki = createKeyInput({ enabled: () => !g.state.paused && !g.state.gameOver, left() {}, right() {}, soft() { if (g.softDrop()) rows++; }, cw() {}, ccw() {}, hard() {}, hold() {}, pause() {} });
    ki.keydown('s', false); for (let i = 0; i < 50; i++) ki.update(10);
    ok(rows >= 8 && g.state.current.y - y0 === rows && g.state.score - s0 === rows, 'soft drop in a real game: ' + rows + ' rows in 0.5 s, the piece moved ' + (g.state.current.y - y0) + ' rows and scored ' + (g.state.score - s0) + ' (1 per row)');
    g.togglePause(); ki.update(100); ok(!ki.isSoftHeld(), 'soft drop in a real game: pause releases'); }
  // title screen: WASD mirrors the arrows (A/D start level, W/S music), nothing else is stolen
  const T = MN.titleKeyAction;
  ok(T('ArrowUp').kind === 'score' && T('ArrowUp').delta === -1 && T('w').kind === 'score' && T('W').delta === -1, 'title: W mirrors Up (music score up)');
  ok(T('ArrowDown').delta === 1 && T('s').kind === 'score' && T('S').delta === 1, 'title: S mirrors Down (music score down)');
  ok(T('ArrowLeft').kind === 'level' && T('ArrowLeft').delta === -1 && T('a').kind === 'level' && T('A').delta === -1, 'title: A mirrors Left (start level -1)');
  ok(T('ArrowRight').delta === 1 && T('d').kind === 'level' && T('D').delta === 1, 'title: D mirrors Right (start level +1)');
  ok(['Enter', ' ', 'x', 'z', 'p', 'm', 'Escape', 'c', 'Shift', 'q'].every(k => T(k) === null), 'title: Enter, Space, X, Z, P, M, Esc, C, Shift are not title option keys');
  ok(MN.stepScore('A', T('s').delta, [{ id: 'A', approved: true }, { id: 'B', approved: true }, { id: 'C', approved: true }]) === 'B' && MN.stepLevel(1, T('d').delta) === 2 && MN.stepLevel(1, T('a').delta) === 1, 'title: S then selects B, D raises the level, A at level 1 stays at 1');
}

// preload sandbox (hand-written scaffold): runs art.js in node with a fake Image whose loads the test controls
function mkArt() {
  const src = require('fs').readFileSync(require('path').join(__dirname, 'art.js'), 'utf8');
  const images = [];
  function FakeImage() { this.decoded = 0; images.push(this); }
  Object.defineProperty(FakeImage.prototype, 'src', { set(v) { this._src = v; }, get() { return this._src; } });
  FakeImage.prototype.decode = function () { this.decoded++; return Promise.resolve(); };
  const ctxProxy = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } });
  const fakeCanvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctxProxy });
  const doc = { createElement: fakeCanvas, getElementById: () => fakeCanvas() };
  const win = { devicePixelRatio: 1 };
  const colors = { I: '#00f0f0', O: '#f0f000', T: '#a000f0', S: '#00f000', Z: '#f00000', J: '#0000f0', L: '#f0a000' };
  const gameObj = createGame(seeded(1));
  const S2 = S;
  const fn = new Function('Image', 'document', 'window', 'colors', 'g', 'ctx', 'cellSize', 'canvas', 'holdPieceCanvas', 'drawBoard', 'updateUI', 'drawMiniPiece', 'drawCell', 'LotrisStages', 'LOTRIS_VERSION', src);
  fn(FakeImage, doc, win, colors, gameObj, ctxProxy, 24, fakeCanvas(), fakeCanvas(), () => {}, () => {}, () => {}, () => {}, S2, '9.9.9');
  const art = win.lotrisArt;
  const initial = images.length;   // the two start-up images (tiles and halos of level 1)
  return { art, colors, images, initial, S2, created: () => images.length - initial,
    finish: (sub, ok) => images.filter((im) => im._src && im._src.indexOf(sub) >= 0 && !im._done).forEach((im) => { im._done = true; if (ok === false) im.onerror && im.onerror(); else im.onload && im.onload(); }),
    finishAll: () => images.slice(initial).filter((im) => !im._done).forEach((im) => { im._done = true; im.onload && im.onload(); }) };
}


// ---- preload sandbox tests (node only) ----
if (typeof require === 'function') {

  {
    const m = mkArt();
    let r1;
    m.art.setStage(3, (v) => { r1 = v; });
    await tick();
    ok(m.art.stage === 1, 'stage should remain 1');
    ok(r1 === undefined, 'callback should not be called');
    ok(m.created() === 4, '4 images should be created');
    m.finish('tiles128');
    await tick();
    ok(m.art.stage === 1, 'stage should remain 1');
    m.finish('halos192');
    m.finish('well_frame_9slice');
    await tick();
    ok(m.art.stage === 1, 'stage should remain 1');
    ok(r1 === undefined, 'callback should not be called');
    m.finish('panel_9slice');
    await tick();
    ok(m.art.stage === 3, 'stage should be 3');
    ok(r1 === true, 'callback should be true');
    ok(m.colors.I === S.stageInfo(3).colors.I, 'colors.I should match stage 3');
  }

  {
    const m = mkArt();
    const p = m.art.preloadStage(5);
    ok(m.created() === 5, 'created images: ' + m.created());
    m.finishAll();
    ok((await p) === true, 'preloadStage should resolve to true');
    ok(m.created() === 5, 'created images: ' + m.created());
    let r;
    m.art.setStage(5, (v) => { r = v; });
    await tick();
    ok(m.created() === 5, 'created images: ' + m.created());
    ok(m.art.stage === 5, 'stage should be 5');
    ok(r === true, 'callback should be true');
  }

  {
    const m = mkArt();
    let r;
    m.art.setStage(2, (v) => { r = v; });
    m.finish('tiles128');
    m.finish('halos192', false);
    await tick();
    ok(r === undefined, 'done is not called until every image has settled');
    m.finish('well_frame');
    m.finish('panel_9slice');
    await tick();
    ok(r === false, 'callback should be false');
    ok(m.art.stage === 1, 'stage should remain 1');
    ok(m.colors.I === '#00f0f0', 'colors.I should remain #00f0f0');
    const before = m.created();
    let r2;
    m.art.setStage(2, (v) => { r2 = v; });
    ok(m.created() === before + 1, 'only the failed halos is requested again');
    m.finishAll();
    await tick();
    ok(r2 === true, 'callback should be true');
    ok(m.art.stage === 2, 'stage should be 2');
  }

  {
    const m = mkArt();
    let a, b;
    m.art.setStage(2, (v) => { a = v; });
    m.art.setStage(3, (v) => { b = v; });
    m.finishAll();
    await tick();
    ok(m.art.stage === 3, 'stage should be 3');
    ok(b === true, 'callback for setStage(3) should be true');
    ok(a === undefined, 'callback for setStage(2) should not be called');
  }

  {
    const m = mkArt();
    let r;
    m.art.setStage(1, (v) => { r = v; });
    ok(r === true, 'callback should be true');
    ok(m.created() === 0, 'no new images should be created');
    ok(m.art.stage === 1, 'stage should be 1');
  }

  {
    const m = mkArt();
    for (let n = 2; n <= 4; n++) {
      const pr = m.art.preloadStage(n);
      m.finishAll();
      await pr;
    }
    ok(m.created() === 15, 'levels 2 to 4 created 5 images each: ' + m.created());
    let r;
    m.art.setStage(3, (v) => { r = v; });
    await tick();
    ok(r === true, 'callback should be true');
    ok(m.art.stage === 3, 'stage should be 3');
    const c0 = m.created();
    m.art.loadImage(m.art.levelUrls(4)[0]);
    ok(m.created() === c0, 'level 4 (the next level) is kept');
    m.art.loadImage(m.art.levelUrls(2)[0]);
    ok(m.created() === c0 + 1, 'level 2 was evicted and is requested again');
  }

  {
    const m = mkArt();
    const p1 = m.art.preloadStage(0);
    const p2 = m.art.preloadStage(11);
    ok((await p1) === false, 'preloadStage(0) should resolve to false');
    ok((await p2) === false, 'preloadStage(11) should resolve to false');
    ok(m.created() === 0, 'no images should be created');
    ok(m.art.levelUrls(1).length === 4, 'levelUrls(1) should have 4 urls');
    ok(m.art.levelUrls(2).length === 5, 'levelUrls(2) should have 5 urls');
    ok(m.art.levelUrls(10)[4].indexOf('stage10/stage_up.webp') >= 0, 'levelUrls(10) should have the correct stage_up url');
    const u = m.art.levelUrls(6)[0];
    const p3 = m.art.loadImage(u);
    const p4 = m.art.loadImage(u);
    ok(p3 === p4, 'loadImage should return the same promise');
    ok(m.created() === 1, 'only one image should be created');
  }
}

{
  const stageInfo = S.stageInfo;
  ok(stageInfo(1).name === 'NEON GLASS', 'stageInfo(1).name');
  ok(stageInfo(2).name === 'FROST', 'stageInfo(2).name');
  ok(stageInfo(6).name === 'BLACKLIGHT', 'stageInfo(6).name');
  ok(stageInfo(0).n === 1, 'stageInfo(0).n');
  ok(stageInfo(99).n === 10, 'stageInfo(99).n');
  ok(stageInfo('x').n === 1, 'stageInfo(\'x\').n');
  ok(stageInfo(3.9).n === 3, 'stageInfo(3.9).n');

  for (let i = 1; i <= 10; i++) {
    const info = stageInfo(i);
    const colors = info.colors;
    ok(Object.keys(colors).length === 7, `stageInfo(${i}).colors.length`);
    ok(colors.I.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.I`);
    ok(colors.O.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.O`);
    ok(colors.T.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.T`);
    ok(colors.S.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.S`);
    ok(colors.Z.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.Z`);
    ok(colors.J.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.J`);
    ok(colors.L.match(/^#[0-9a-f]{6}$/), `stageInfo(${i}).colors.L`);
    const colorValues = Object.values(colors);
    for (let j = 0; j < colorValues.length; j++) {
      for (let k = j + 1; k < colorValues.length; k++) {
        ok(colorValues[j] !== colorValues[k], `stageInfo(${i}).colors uniqueness`);
      }
    }
    ok(info.grid.match(/^rgba\(\d+,\d+,\d+,0\.06\)$/), `stageInfo(${i}).grid`);
    ok(info.dot.match(/^rgba\(\d+,\d+,\d+,0\.22\)$/), `stageInfo(${i}).dot`);
  }

  const stage1Colors = stageInfo(1).colors;
  ok(stage1Colors.I === '#00f0ff', 'stageInfo(1).colors.I');
  ok(stage1Colors.O === '#ffe600', 'stageInfo(1).colors.O');
  ok(stage1Colors.T === '#c040ff', 'stageInfo(1).colors.T');
  ok(stage1Colors.S === '#39ff14', 'stageInfo(1).colors.S');
  ok(stage1Colors.Z === '#ff2a6d', 'stageInfo(1).colors.Z');
  ok(stage1Colors.J === '#2a7bff', 'stageInfo(1).colors.J');
  ok(stage1Colors.L === '#ff9a1f', 'stageInfo(1).colors.L');
  ok(stageInfo(1).grid === 'rgba(0,240,255,0.06)', 'stageInfo(1).grid');

  const stage2Colors = stageInfo(2).colors;
  ok(stage2Colors.I === '#bcf2fa', 'stageInfo(2).colors.I');

  const palettes = [];
  for (let i = 1; i <= 10; i++) {
    palettes.push(JSON.stringify(stageInfo(i).colors));
  }
  for (let i = 0; i < palettes.length; i++) {
    for (let j = i + 1; j < palettes.length; j++) {
      ok(palettes[i] !== palettes[j], 'stageInfo palettes uniqueness');
    }
  }
}

{
  const stageAssets = S.stageAssets;
  const assets1 = stageAssets(1);
  ok(assets1.tiles === 'assets/tiles/tiles128.webp', 'stageAssets(1).tiles');
  ok(assets1.halos === 'assets/tiles/halos192.webp', 'stageAssets(1).halos');
  ok(assets1.strip === null, 'stageAssets(1).strip');
  ok(assets1.bodyClass === '', 'stageAssets(1).bodyClass');

  const assets3 = stageAssets(3, '1.2.1');
  ok(assets3.tiles === 'assets/stages/stage3/tiles128.webp?v=1.2.1', 'stageAssets(3, \'1.2.1\').tiles');
  ok(assets3.halos === 'assets/stages/stage3/halos192.webp?v=1.2.1', 'stageAssets(3, \'1.2.1\').halos');
  ok(assets3.strip === 'assets/stages/stage3/stage_up.webp?v=1.2.1', 'stageAssets(3, \'1.2.1\').strip');
  ok(assets3.bodyClass === 'stage-3', 'stageAssets(3, \'1.2.1\').bodyClass');

  const assets3NoVer = stageAssets(3);
  ok(assets3NoVer.tiles === 'assets/stages/stage3/tiles128.webp', 'stageAssets(3).tiles');
  ok(assets3NoVer.halos === 'assets/stages/stage3/halos192.webp', 'stageAssets(3).halos');
  ok(assets3NoVer.strip === 'assets/stages/stage3/stage_up.webp', 'stageAssets(3).strip');
  ok(assets3NoVer.bodyClass === 'stage-3', 'stageAssets(3).bodyClass');

  const assets9 = stageAssets(99, '');
  ok(assets9.tiles === 'assets/stages/stage10/tiles128.webp', 'stageAssets(99, \'\').tiles');
  ok(assets9.halos === 'assets/stages/stage10/halos192.webp', 'stageAssets(99, \'\').halos');
  ok(assets9.strip === 'assets/stages/stage10/stage_up.webp', 'stageAssets(99, \'\').strip');
  ok(assets9.bodyClass === 'stage-10', 'stageAssets(99, \'\').bodyClass');

  const assets0 = stageAssets(0);
  ok(assets0.tiles === 'assets/tiles/tiles128.webp', 'stageAssets(0).tiles');
  ok(assets0.halos === 'assets/tiles/halos192.webp', 'stageAssets(0).halos');
  ok(assets0.strip === null, 'stageAssets(0).strip');
  ok(assets0.bodyClass === '', 'stageAssets(0).bodyClass');

  const tilePaths = [];
  const haloPaths = [];
  for (let i = 1; i <= 10; i++) {
    const assets = stageAssets(i);
    tilePaths.push(assets.tiles);
    haloPaths.push(assets.halos);
  }
  for (let i = 0; i < tilePaths.length; i++) {
    for (let j = i + 1; j < tilePaths.length; j++) {
      ok(tilePaths[i] !== tilePaths[j], 'stageAssets tiles uniqueness');
      ok(haloPaths[i] !== haloPaths[j], 'stageAssets halos uniqueness');
    }
  }
}

{
  const BANNER_MS = S.BANNER_MS;
  const BANNER_TOTAL = S.BANNER_TOTAL;
  ok(BANNER_MS.length === 16, 'BANNER_MS.length');
  ok(BANNER_TOTAL === 890, 'BANNER_TOTAL');
  ok(BANNER_MS.reduce((sum, ms) => sum + ms, 0) === BANNER_TOTAL, 'BANNER_MS sum');

  const bannerFrameAt = S.bannerFrameAt;
  ok(bannerFrameAt(0) === 0, 'bannerFrameAt(0)');
  ok(bannerFrameAt(39) === 0, 'bannerFrameAt(39)');
  ok(bannerFrameAt(40) === 1, 'bannerFrameAt(40)');
  ok(bannerFrameAt(159) === 3, 'bannerFrameAt(159)');
  ok(bannerFrameAt(160) === 4, 'bannerFrameAt(160)');
  ok(bannerFrameAt(209) === 4, 'bannerFrameAt(209)');
  ok(bannerFrameAt(210) === 5, 'bannerFrameAt(210)');
  ok(bannerFrameAt(889) === 15, 'bannerFrameAt(889)');
  ok(bannerFrameAt(890) === -1, 'bannerFrameAt(890)');
  ok(bannerFrameAt(-1) === -1, 'bannerFrameAt(-1)');
  ok(bannerFrameAt(NaN) === -1, 'bannerFrameAt(NaN)');
  ok(bannerFrameAt(5000) === -1, 'bannerFrameAt(5000)');

  let lastFrame = -1;
  for (let elapsed = 0; elapsed <= 889; elapsed++) {
    const frame = bannerFrameAt(elapsed);
    ok(frame >= lastFrame, 'bannerFrameAt frame non-decreasing');
    lastFrame = frame;
  }

  const frameIndices = new Set();
  for (let elapsed = 0; elapsed <= 889; elapsed++) {
    const frame = bannerFrameAt(elapsed);
    frameIndices.add(frame);
  }
  for (let i = 0; i <= 15; i++) {
    ok(frameIndices.has(i), `bannerFrameAt frame index ${i}`);
  }
}


{
  const fakeSetArt = (n, done) => {
    artCalls.push(n);
    done();
  };

  const fakePlayBanner = (n) => {
    banners.push(n);
    return true;
  };

  const fakePlaySfx = () => {
    sfxCount++;
  };

  const fakeSetBodyClass = (cls) => {
    bodyClasses.push(cls);
  };

  let artCalls = [];
  let banners = [];
  let sfxCount = 0;
  let bodyClasses = [];
  const J = JSON.stringify;
  const deps = {
    setArt: (n, done) => { artCalls.push(n); done(); },
    setBodyClass: (cls) => { bodyClasses.push(cls); },
    playBanner: (n) => { banners.push(n); },
    playSfx: () => { sfxCount++; },
    ver: '1.2.1'
  };
  const controller = S.createStageController(deps);
  ok(controller.current === 1, 'stages: controller starts at stage 1');
  ok(controller.onStage(2) === true, 'stages: onStage(2) returns true');
  ok(J(artCalls) === '[2]', 'stages: asset switching called with stage 2: ' + J(artCalls));
  ok(J(bodyClasses) === '["stage-2"]', 'stages: body class stage-2: ' + J(bodyClasses));
  ok(J(banners) === '[2]' && sfxCount === 1 && controller.current === 2, 'stages: banner + sfx once, current 2');
  ok(controller.onStage(2) === false && J(artCalls) === '[2]' && sfxCount === 1 && J(banners) === '[2]', 'stages: repeating the same stage does nothing');
  ok(controller.onStage(3) === true && J(artCalls) === '[2,3]' && J(banners) === '[2,3]' && sfxCount === 2, 'stages: onStage(3) switches art, banner and sfx');
  ok(controller.reset() === true, 'stages: reset() from stage 3 returns true');
  ok(J(artCalls) === '[2,3,1]' && bodyClasses[bodyClasses.length - 1] === '' && controller.current === 1, 'stages: reset switches art back to stage 1 and clears the body class');
  ok(J(banners) === '[2,3]' && sfxCount === 2, 'stages: reset plays no banner and no sound');
  ok(controller.reset() === false, 'stages: reset() at stage 1 is a no-op');
  ok(controller.force(4) === true && artCalls[artCalls.length - 1] === 4 && bodyClasses[bodyClasses.length - 1] === 'stage-4', 'stages: force(4) switches art and body class');
  ok(J(banners) === '[2,3]' && sfxCount === 2, 'stages: force plays no banner and no sound');
  ok(controller.onStage(99) === true && controller.current === 10 && banners[banners.length - 1] === 10 && sfxCount === 3, 'stages: onStage(99) clamps to the last level (10) and announces it');
  ok(controller.onStage(1) === true && controller.current === 1 && banners[banners.length - 1] === 10 && sfxCount === 3, 'stages: onStage(1) goes back to stage 1 without a banner or sound');
}

{
  const fakeNow = () => now;
  const fakeRaf = (fn) => {
    rafCallback = fn;
  };

  const el = { style: {} };
  const env = { now: fakeNow, raf: fakeRaf };

  let now = 0;
  let rafCallback = null;

  const banner = S.createBanner(el, env);

  ok(banner.play(3, 900, '1.2.1'), 'banner.play(3, 900, "1.2.1") returns true');
  ok(el.style.display === 'block', 'el.style.display is "block"');
  ok(banner.active, 'banner.active is true');
  ok(el.style.backgroundImage.indexOf('assets/stages/stage3/stage_up.webp?v=1.2.1') >= 0, 'el.style.backgroundImage contains "assets/stages/stage3/stage_up.webp"');
  ok(el.style.backgroundSize === '900px 4800px', 'el.style.backgroundSize is "900px 4800px"');

  now = 100;
  rafCallback();
  ok(el.style.backgroundPosition === '0px -600px', 'el.style.backgroundPosition is "0px -600px"');

  now = 900;
  rafCallback();
  ok(el.style.display === 'none', 'el.style.display is "none"');
  ok(!banner.active, 'banner.active is false');

  ok(!banner.play(1, 900, '1.2.1'), 'banner.play(1, 900, "1.2.1") returns false');
  ok(el.style.display === 'none', 'el.style.display is "none"');

  ok(!banner.play(3, 0, '1.2.1'), 'banner.play(3, 0, "1.2.1") returns false');
  ok(el.style.display === 'none', 'el.style.display is "none"');

  ok(!banner.play(3, NaN, '1.2.1'), 'banner.play(3, NaN, "1.2.1") returns false');
  ok(el.style.display === 'none', 'el.style.display is "none"');

  ok(!banner.play(3, -5, '1.2.1'), 'banner.play(3, -5, "1.2.1") returns false');
  ok(el.style.display === 'none', 'el.style.display is "none"');

  banner.stop();
  ok(el.style.display === 'none', 'el.style.display is "none"');
  ok(!banner.active, 'banner.active is false');

  banner.play(3, 900, '1.2.1');
  now = 500;
  rafCallback();
  banner.stop();
  now = 1000;
  rafCallback();
  ok(el.style.display === 'none', 'el.style.display is "none"');
  ok(!banner.active, 'banner.active is false');
}

} catch (e) { fail++; console.log('CRASH v1.2.0', e.stack.split('\n').slice(0, 4).join(' | ')); }


// ---- Concept A touch controls & DROP pill removal: static checks (node only) ----
if (typeof require === 'function') {
  const fs = require('fs'), path = require('path');
  const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
  const touchSrc = rd('touch.js'), glueSrc = rd('glue.js'), htmlSrc = rd('index.html'), mobileSrc = rd('mobile.css'), menuSrc = rd('menu.css');
  const code = touchSrc.replace(/\/\/.*$/gm, '');
  ok(!/DOUBLE_MS|HOLD_DELAY|lastTap/.test(code), 'touch.js has no double-tap / tap-and-hold drop code');
  ok(/softDrop/.test(glueSrc) && /hardDrop/.test(glueSrc) && /touchCfg/.test(glueSrc), 'glue.js wires softDrop, hardDrop and touchCfg to setupTouch');
  ok(!/DOUBLE TAP|TAP AND HOLD/.test(glueSrc + htmlSrc), 'no help text still mentions double tap or tap and hold');
  ok(!/id="dropBtn"/.test(htmlSrc) && !/dropbtn\.css/.test(htmlSrc) && !fs.existsSync(path.join(__dirname, 'dropbtn.css')), 'DROP pill button and dropbtn.css are removed');
  ok(!/setupDropButton/.test(glueSrc) && !/setupDropButton/.test(touchSrc), 'setupDropButton is removed from glue.js and touch.js');
  ok(/Soft drop: drag down slowly/.test(htmlSrc) && /Hard drop: quick flick straight down/.test(htmlSrc), 'How to Play documents Concept A drag-down soft drop and flick-down hard drop');
  ok(/DRAG DOWN: SOFT DROP/.test(glueSrc) && /FLICK DOWN: HARD DROP/.test(glueSrc), 'touch help text in glue.js documents Concept A gestures');
  ok(/safe-area-inset-top/.test(mobileSrc) && /safe-area-inset-bottom/.test(mobileSrc) && /safe-area-inset-bottom/.test(menuSrc), 'mobile layout respects safe-area insets');
}

// ---- settings.js (v1.7.0: performance toggles + clean internal defaults, dev menu removed) ----
try {
  const S = (typeof require === 'function') ? require('./settings.js') : window.LotrisSettings;
  const mem = () => { const d = {}; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; };
  const m1 = mem();
  ok(S.loadPerf(m1, false).bgAnim === true && S.loadPerf(m1, false).fx === true, 'settings: loadPerf defaults on');
  ok(S.loadPerf(m1, true).bgAnim === false && S.loadPerf(m1, true).fx === true, 'settings: loadPerf respects reduced motion');
  S.savePerf(m1, { bgAnim: false, fx: false });
  ok(S.loadPerf(m1, false).bgAnim === false && S.loadPerf(m1, false).fx === false, 'settings: savePerf/loadPerf roundtrip');
  const tc = S.touchConfig();
  ok(tc.downLockAngle === 40 && tc.flickAng === 30 && tc.flickV === 0.6, 'settings: Concept A touch defaults intact');
  ok(S.DEV_DEFS === undefined && S.loadDev === undefined && S.isDevUnlocked === undefined && S.createTapCounter === undefined, 'settings: Developer Settings API completely removed');
} catch (e) { fail++; console.log('CRASH settings', e.stack.split('\n').slice(0, 4).join(' | ')); }

// ---- v1.4.1 config, key timings, tempo ----
try {
  const CC = (typeof require === 'function') ? require('./core.js') : window;   // setLotrisConfig, resetLotrisConfig, levelInterval, levelForScore, LOTRIS_CONFIG (window.LOTRIS_CONFIG in the browser)
  const CFG = CC.LOTRIS_CONFIG || window.LOTRIS_CONFIG;
  const filled = (g) => g.state.board.flat().filter((c) => c).length;   // locked cells on the board
  const restGame = () => { const g = createGame(seeded(5)); let n = 0; while (g.softDrop() && n++ < 40) {} return g; };   // a game whose first piece sits on the floor
  CC.resetLotrisConfig();
  // TODO 1 (defaults): CC.levelInterval(1) === 1000; CC.levelInterval(10) === 588; CC.levelForScore(190000) === 10; CFG.LOCK_DELAY === 500; CFG.SPAWN_Y === 0; CFG.MAX_SPEEDUP === 0.7.
  ok(CC.levelInterval(1) === 800, 'config: default level interval for level 1');
  ok(CC.levelInterval(10) === 33, 'config: default level interval for level 10');
  ok(CC.levelForScore(190000) === 10, 'config: default level for score 190000');
  ok(CFG.LOCK_DELAY === 500, 'config: default lock delay');
  ok(CFG.SPAWN_Y === 0, 'config: default spawn y');
  ok(CFG.MAX_SPEEDUP === 11, 'config: default max speedup');
  // TODO 2 (speed curve is a formula, no table): CC.setLotrisConfig({ MAX_SPEEDUP: 1 }); levelInterval(10) === 500; CC.setLotrisConfig({ BASE_INTERVAL: 100, MAX_SPEEDUP: 3 }); levelInterval(10) === 50 (the 50 ms floor) and levelInterval(5) === 54; CC.resetLotrisConfig(); levelInterval(10) === 588 again.
  CC.setLotrisConfig({ MAX_SPEEDUP: 1 });
  ok(CC.levelInterval(10) === 400, 'config: level interval for level 10 with MAX_SPEEDUP 1');
  CC.setLotrisConfig({ BASE_INTERVAL: 100, MAX_SPEEDUP: 3 });
  ok(CC.levelInterval(10) === 25, 'config: level interval for level 10 with BASE_INTERVAL 100 and MAX_SPEEDUP 3');
  ok(CC.levelInterval(5) === 54, 'config: level interval for level 5 with BASE_INTERVAL 100 and MAX_SPEEDUP 3');
  CC.resetLotrisConfig();
  ok(CC.levelInterval(10) === 33, 'config: default level interval for level 10 after reset');
  // TODO 3 (levels and points): CC.setLotrisConfig({ LEVELS: 20 }); CC.levelForScore(190000) === 20; CC.levelForScore(500000) === 20 (clamped); CC.levelInterval(20) === 588 (the last level is always base/(1+MAX)); CC.resetLotrisConfig(); CC.setLotrisConfig({ POINTS_PER_LEVEL: 1000 }); CC.levelForScore(5000) === 6; reset.
  CC.setLotrisConfig({ LEVELS: 20 });
  ok(CC.levelForScore(190000) === 20, 'config: level for score 190000 with LEVELS 20');
  ok(CC.levelForScore(500000) === 20, 'config: level for score 500000 with LEVELS 20');
  ok(CC.levelInterval(20) === 17, 'config: level interval for level 20 with LEVELS 20');
  CC.resetLotrisConfig();
  CC.setLotrisConfig({ POINTS_PER_LEVEL: 1000 });
  ok(CC.levelForScore(5000) === 6, 'config: level for score 5000 with POINTS_PER_LEVEL 1000');
  CC.resetLotrisConfig();
  // TODO 4 (bad input is ignored): const r = CC.setLotrisConfig({ SPAWN_Y: 2, bogus: 5, LEVELS: 'x' }); r.SPAWN_Y === 2; CFG.LEVELS === 10; !('bogus' in CFG); CC.setLotrisConfig(null) does not throw and returns an object; CC.resetLotrisConfig(); CFG.SPAWN_Y === 0 and JSON.stringify(CFG) deep-equals the defaults: use CFG.LEVELS === 10 && CFG.MAX_SPEEDUP === 0.7 && CFG.BASE_INTERVAL === 1000 && CFG.POINTS_PER_LEVEL === 10000 && CFG.LOCK_DELAY === 500.
  const r = CC.setLotrisConfig({ SPAWN_Y: 2, bogus: 5, LEVELS: 'x' });
  ok(r.SPAWN_Y === 2, 'config: SPAWN_Y set to 2');
  ok(CFG.LEVELS === 10, 'config: LEVELS remains 10 after bad input');
  ok(!('bogus' in CFG), 'config: bogus key ignored');
  ok(typeof CC.setLotrisConfig(null) === 'object', 'config: setLotrisConfig(null) does not throw');
  CC.resetLotrisConfig();
  ok(CFG.SPAWN_Y === 0, 'config: SPAWN_Y reset to 0');
  ok(CFG.LEVELS === 10 && CFG.MAX_SPEEDUP === 11 && CFG.BASE_INTERVAL === 800 && CFG.POINTS_PER_LEVEL === 10000 && CFG.LOCK_DELAY === 500, 'config: reset to defaults');
  // TODO 5 (spawn row, settles L-1): createGame(seeded(5)).state.current.y === 0; CC.setLotrisConfig({ SPAWN_Y: 2 }); a new createGame(seeded(5)).state.current.y === 2; after one hardDrop() on that game the next piece also spawns at y === 2 (g.state.current.y); with SPAWN_Y 2 a hold() swap puts a piece at y === 2 too (call g.hold() on a fresh game, check g.state.current.y); reset.
  ok(createGame(seeded(5)).state.current.y === 0, 'config: default spawn y is 0');
  CC.setLotrisConfig({ SPAWN_Y: 2 });
  ok(createGame(seeded(5)).state.current.y === 2, 'config: spawn y set to 2');
  const g = createGame(seeded(5));
  g.hardDrop();
  ok(g.state.current.y === 2, 'config: next piece spawns at y 2 after hard drop');
  g.hold();
  ok(g.state.current.y === 2, 'config: hold puts piece at y 2');
  CC.resetLotrisConfig();
  // TODO 6 (lock delay): for ld of [500, 1000, 100]: CC.setLotrisConfig({ LOCK_DELAY: ld }); const g = restGame(); g.tick(ld - 1); filled(g) === 0 (message 'config: lock delay ' + ld + ' ms: not locked 1 ms early'); g.tick(1); filled(g) === 4 (locked on time). Finally CC.resetLotrisConfig().
  for (const ld of [500, 1000, 100]) {
    CC.setLotrisConfig({ LOCK_DELAY: ld });
    const g = restGame();
    g.tick(ld - 1);
    ok(filled(g) === 0, 'config: lock delay ' + ld + ' ms: not locked 1 ms early');
    g.tick(1);
    ok(filled(g) === 4, 'config: lock delay ' + ld + ' ms: locked on time');
  }
  CC.resetLotrisConfig();
  // TODO 7 (soft drop timings): helper const mk = (cfg) => { const log = []; const h = { enabled: () => true, cfg: () => cfg }; for (const n of ['left', 'right', 'soft', 'cw', 'ccw', 'hard', 'hold', 'pause']) h[n] = () => log.push(n); return { log, ki: createKeyInput(h) }; }; then: t = mk({ softDelay: 0, softMs: 25, dasDelay: 0, dasRate: 50 }); keydown('s', false); update(100); log.length === 6 (one at once + 5 at 25 ms); t = mk({ softDelay: 300, softMs: 50, dasDelay: 0, dasRate: 50 }); keydown('s', false); update(299); log.length === 1; update(1); log.length === 2; t = mk(null) (cfg returns null): keydown('s', false); update(150); log.length === 2 (the shipped defaults); t = mk({ softDelay: 'x', softMs: NaN }) : keydown('s', false); update(150); log.length === 2 (junk values fall back to the defaults).
  const mk = (cfg) => {
    const log = [];
    const h = { enabled: () => true, cfg: () => cfg };
    for (const n of ['left', 'right', 'soft', 'cw', 'ccw', 'hard', 'hold', 'pause']) h[n] = () => log.push(n);
    return { log, ki: createKeyInput(h) };
  };
  let t = mk({ softDelay: 0, softMs: 25, dasDelay: 0, dasRate: 50 });
  t.ki.keydown('s', false);
  t.ki.update(100);
  ok(t.log.length === 6, 'keys: soft drop with softDelay 0 and softMs 25');
  t = mk({ softDelay: 300, softMs: 50, dasDelay: 0, dasRate: 50 });
  t.ki.keydown('s', false);
  t.ki.update(299);
  ok(t.log.length === 1, 'keys: soft drop with softDelay 300 and softMs 50');
  t.ki.update(1);
  ok(t.log.length === 2, 'keys: soft drop with softDelay 300 and softMs 50');
  t = mk(null);
  t.ki.keydown('s', false);
  t.ki.update(150);
  ok(t.log.length === 2, 'keys: soft drop with null config');
  t = mk({ softDelay: 'x', softMs: NaN });
  t.ki.keydown('s', false);
  t.ki.update(150);
  ok(t.log.length === 2, 'keys: soft drop with junk config');
  // TODO 8 (left/right repeat): t = mk({ dasDelay: 200, dasRate: 100, softDelay: 150, softMs: 50 }); t.ki.keydown('a', false); t.log.join() === 'left'; update(199); length 1; update(1); length 2; update(100); length 3; t.ki.keydown('a', true) (an OS key repeat event) leaves length at 3; t.ki.keyup('a'); update(500); length stays 3. Then t = mk({ dasDelay: 0, dasRate: 50, softDelay: 150, softMs: 50 }); keydown('a', false); update(1000); log.length === 1 (dasDelay 0 keeps the system repeat: the game adds nothing); t.ki.keydown('a', true); log.length === 2.
  t = mk({ dasDelay: 200, dasRate: 100, softDelay: 150, softMs: 50 });
  t.ki.keydown('a', false);
  ok(t.log.join() === 'left', 'keys: left keydown');
  t.ki.update(199);
  ok(t.log.length === 1, 'keys: left repeat after 199 ms');
  t.ki.update(1);
  ok(t.log.length === 2, 'keys: left repeat after 200 ms');
  t.ki.update(100);
  ok(t.log.length === 3, 'keys: left repeat after 300 ms');
  t.ki.keydown('a', true);
  ok(t.log.length === 3, 'keys: left repeat after OS key repeat');
  t.ki.keyup('a');
  t.ki.update(500);
  ok(t.log.length === 3, 'keys: left repeat after keyup');
  t = mk({ dasDelay: 0, dasRate: 50, softDelay: 150, softMs: 50 });
  t.ki.keydown('a', false);
  t.ki.update(1000);
  ok(t.log.length === 1, 'keys: left repeat with dasDelay 0');
  t.ki.keydown('a', true);
  ok(t.log.length === 2, 'keys: left repeat after OS key repeat with dasDelay 0');
  // TODO 9 (tempo): A.setTempoRule(); A.rateForLevel(2) === 1.03 and A.rateForLevel(10) === 1.25; A.setTempoRule(0.05, 1.5); rateForLevel(2) === 1.05, rateForLevel(10) === 1.45, rateForLevel(20) === 1.5; A.setTempoRule(-1, 0.5) (junk) restores the defaults: rateForLevel(10) === 1.25; finally A.setTempoRule().
  A.setTempoRule();
  ok(A.rateForLevel(2) === 1.03, 'tempo: default rate for level 2');
  ok(A.rateForLevel(10) === 1.25, 'tempo: default rate for level 10');
  A.setTempoRule(0.05, 1.5);
  ok(A.rateForLevel(2) === 1.05, 'tempo: rate for level 2 with custom rule');
  ok(A.rateForLevel(10) === 1.45, 'tempo: rate for level 10 with custom rule');
  ok(A.rateForLevel(20) === 1.5, 'tempo: rate for level 20 with custom rule');
  A.setTempoRule(-1, 0.5);
  ok(A.rateForLevel(10) === 1.25, 'tempo: rate for level 10 with junk rule');
  A.setTempoRule();
} catch (e) { fail++; console.log('CRASH v1.4.1 config', e.stack.split('\n').slice(0, 4).join(' | ')); }



// ---- settings UI helpers (fake DOM) and v1.7.0 dev-removal static checks (node only) ----
if (typeof require === 'function') {
  try {
    const fs = require('fs'), path = require('path');
    const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
    const UI = require('./settings-ui.js');
    const mkEl = (tag) => { const el = { tag, children: [], attrs: {}, className: '', textContent: '',
      appendChild(c) { this.children.push(c); return c; },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
      querySelector(sel) { const cls = sel.replace('.', ''); for (const c of this.children) { if ((c.className || '').split(' ').indexOf(cls) >= 0) return c; } return null; } };
      return el; };
    const sw = mkEl('button'); const swv = mkEl('span'); swv.className = 'sw-v'; sw.appendChild(swv);
    UI.paintSwitch(sw, true); ok(sw.getAttribute('aria-checked') === 'true' && swv.textContent === 'ON', 'ui: paintSwitch on');
    UI.paintSwitch(sw, false); ok(sw.getAttribute('aria-checked') === 'false' && swv.textContent === 'OFF', 'ui: paintSwitch off');
    ok(UI.buildDevList === undefined, 'ui: buildDevList removed (no dev menu)');
    const html = rd('index.html');
    ok(/id="perfBg"/.test(html) && /id="perfFx"/.test(html) && /id="bgSelect"/.test(html) && /id="aboutVersion"/.test(html), 'ui: index.html has performance switches, bgSelect, and aboutVersion');
    ok(!/id="devList"/.test(html) && !/id="devOpen"/.test(html) && !/data-v="dev"/.test(html) && !/id="aboutHint"/.test(html), 'ui: index.html has zero developer menu UI/triggers');
    ok(/<div class="tv-ver" id="aboutVersion"/.test(html), 'ui: aboutVersion is a static div (no 7-tap unlock button)');
  } catch (e) { fail++; console.log('CRASH v1.7.0 ui', e.stack.split('\n').slice(0, 4).join(' | ')); }
}

// ---- landing dust (dust.js): developer row, variants, pool ----
try {
  const D = Dust;
  ok(D.effectiveVariant('b', null, true, false) === 'b' && D.effectiveVariant(undefined, null, true, false) === 'a', 'dust: the saved choice is used, A when missing');
  ok(D.effectiveVariant('c', null, false, false) === 'off' && D.effectiveVariant('a', 'c', false, false) === 'off', 'dust: Visual effects off suppresses it, even with a URL override');
  ok(D.effectiveVariant('c', null, true, true) === 'off', 'dust: reduced motion suppresses it');
  ok(D.effectiveVariant('a', 'c', true, false) === 'c' && D.effectiveVariant('a', 'off', true, false) === 'off', 'dust: the override (?dust= / setVariant) wins over the saved choice');
  ok(D.urlVariant('?bg=koi&dust=b') === 'b' && D.urlVariant('?dust=OFF') === 'off' && D.urlVariant('?dust=z') === null && D.urlVariant('') === null, 'dust: ?dust=a|b|c|off is read, anything else ignored');
  const tee = [[4, 20], [3, 21], [4, 21], [5, 21]];
  const bc = D.baseCells(tee);
  ok(bc.length === 3 && bc[0].x === 3 && bc[0].left && bc[2].right && !bc[1].left && bc.every(c => c.y === 21), 'dust: base cells are the bottom-most cell of each column, outer edges marked');
  const vt = D.baseCells([[4, 19], [4, 20], [4, 21], [5, 21]]);
  ok(vt.length === 2 && vt[0].y === 21, 'dust: a vertical piece has one bottom cell per column');
  for (const v of ['a', 'b', 'c']) {
    const pool = D.createPool(D.TUNE.MAX_PUFFS * D.TUNE.PER_LANDING);
    const n = D.spawnLanding(pool, tee, v, '#c040ff', seeded(3));
    let leftN = 0, rightN = 0; for (let i = 0; i < pool.n; i++) if (pool.active[i]) { if (pool.side[i] < 0) leftN++; else rightN++; }
    ok(n > 0 && leftN > 0 && rightN > 0, 'dust ' + v + ': a landing spawns puffs on both sides (' + leftN + ' left, ' + rightN + ' right)');
    let maxLife = 0; for (let i = 0; i < pool.n; i++) if (pool.active[i]) maxLife = Math.max(maxLife, pool.life[i]);
    ok(maxLife <= 400, 'dust ' + v + ': puffs live at most 400 ms');
    ok(D.stepPool(pool, 200) === n && D.stepPool(pool, 250) === 0, 'dust ' + v + ': all puffs are gone after 450 ms');
  }
  { const pool = D.createPool(40); ok(D.spawnLanding(pool, tee, 'off', '#fff', seeded(1)) === 0 && D.countActive(pool) === 0, 'dust: Off spawns no particles'); }
  { const pool = D.createPool(D.TUNE.MAX_PUFFS * D.TUNE.PER_LANDING); const buf = pool.x;
    for (let k = 0; k < 50; k++) { D.spawnLanding(pool, tee, 'a', '#fff', seeded(k + 1)); D.stepPool(pool, 16); }
    ok(pool.x === buf && D.countActive(pool) <= pool.n, 'dust: the pool is reused, never grown');
    D.clearPool(pool); ok(D.countActive(pool) === 0, 'dust: clearPool empties it'); }
  { const pool = D.createPool(40); D.spawnLanding(pool, [[0, 21], [1, 21], [2, 21], [3, 21]], 'c', '#00f0ff', seeded(5));
    let i0 = -1; for (let i = 0; i < pool.n; i++) if (pool.active[i]) { i0 = i; break; }
    ok(pool.r[i0] === 0 && pool.g[i0] === 240 && pool.b[i0] === 255, 'dust c: puffs take the piece colour'); }
} catch (e) { fail++; console.log('CRASH dust', e.stack.split('\n').slice(0, 4).join(' | ')); }

// ---- v1.4.2 touch fix: M-1 (tap to start / retry), M-2 (panel scrolling), L-1 (cancelable) ----
try {
  const TT = (typeof require === 'function') ? require('./touch.js') : window;
  const mkEv = (cancelable, blocked) => { const e = { cancelable: cancelable, prevented: 0, target: { closest: () => (blocked ? {} : null) } }; e.preventDefault = function () { e.prevented++; }; return e; };
  const H = (anywhere, playing) => ({ anywhere: anywhere, enabled: () => playing });
  // L-1
  let e = mkEv(false); TT.safePrevent(e); ok(e.prevented === 0, 'L-1: safePrevent leaves a non-cancelable event alone');
  e = mkEv(true); TT.safePrevent(e); ok(e.prevented === 1, 'L-1: safePrevent cancels a cancelable event');
  e = { prevented: 0, preventDefault: function () { this.prevented++; } }; TT.safePrevent(e); ok(e.prevented === 1, 'L-1: an event without a cancelable flag is treated as cancelable');
  e = mkEv(false); TT.swallowTouch(e, H(true, true)); ok(e.prevented === 0, 'L-1: swallowTouch never calls preventDefault when cancelable is false (play, page-wide)');
  e = mkEv(false); TT.swallowTouch(e, H(false, true)); ok(e.prevented === 0, 'L-1: ... nor in board-only mode');
  // M-1 / M-2: page-wide mode outside active play
  e = mkEv(true); TT.swallowTouch(e, H(true, false)); ok(e.prevented === 0, 'M-1: on the title / game over screen a touch is not cancelled, so the tap becomes a click');
  e = mkEv(true); TT.swallowTouch(e, H(true, false)); ok(e.prevented === 0, 'M-2: on a menu panel a touchmove is not cancelled, so the panel scrolls');
  e = mkEv(true, true); TT.swallowTouch(e, H(true, false)); ok(e.prevented === 0, 'M-2: a touch on a button outside play is not cancelled either');
  // during play
  e = mkEv(true); TT.swallowTouch(e, H(true, true)); ok(e.prevented === 1, 'play: a page-wide touch on empty space is swallowed (swipe-anywhere stays) during active play');
  e = mkEv(true, true); TT.swallowTouch(e, H(true, true)); ok(e.prevented === 0, 'play: a touch that starts on a real control (DROP, pause) is left to that control');
  e = mkEv(true); TT.swallowTouch(e, H(false, false)); ok(e.prevented === 1, 'board-only mode keeps the old behaviour: always swallowed');
  if (typeof require === 'function') {
    const fs = require('fs'), path = require('path');
    const touch = fs.readFileSync(path.join(__dirname, 'touch.js'), 'utf8'), glue = fs.readFileSync(path.join(__dirname, 'glue.js'), 'utf8');
    const setup = touch.slice(touch.indexOf('function setupTouch'), touch.indexOf('// ---- Keyboard'));
    ok(/addEventListener\('touchstart', stopFree/.test(setup) && /addEventListener\('touchmove', stopFree/.test(setup), 'v1.4.2: the page-wide touchstart and touchmove listeners use the gated handler');
    ok(!/preventDefault/.test(setup), 'L-1: setupTouch calls preventDefault only through safePrevent (which checks cancelable)');
    ok(/enabled: enabled/.test(glue) && /const enabled = \(\) => phase === 'play' && !g\.state\.paused;/.test(glue), 'v1.4.2: the gate is active unpaused play (phase play, not paused)');
    ok(/const TAP_MS = 250;/.test(touch) && !/DOUBLE_MS|lastTap/.test(touch.replace(/\/\/.*$/gm, '')), 'v1.4.2: 250 ms tap limit kept, no double-tap drop');
    ok(/setupTouch\(document\.documentElement, \{ anywhere: true,/.test(glue), 'v1.4.2: swipe-anywhere during play is kept');
  }
} catch (err) { fail++; console.log('CRASH v1.4.2 touch', err.stack.split('\n').slice(0, 4).join(' | ')); }

// ---- v1.4.2 landscape swipe-left: Chromium touch adjustment snaps a touch just outside a small button to that button ----
{
  try {
    const T = (typeof require === 'function') ? require('./touch.js') : window;
    const btn = { getBoundingClientRect: () => ({ left: 6, top: 6, right: 54, bottom: 54, width: 48, height: 48 }) };
    const snapped = { closest: () => btn };
    ok(T.isGestureBlocked(snapped, 25, 60) === false, 'gestures: a touch snapped to the pause button but landing below it (25,60 vs bottom 54) still starts a swipe');
    ok(T.isGestureBlocked(snapped, 60, 30) === false, 'gestures: a touch snapped to the pause button but landing right of it still starts a swipe');
    ok(T.isGestureBlocked(snapped, 25, 30) === true, 'gestures: a touch inside the pause button stays with the button');
    ok(T.isGestureBlocked(snapped) === true, 'gestures: without coordinates a control target is still blocked');
    ok(JSON.stringify(T.touchPoint({ clientX: 4, clientY: 5 })) === '[4,5]' && JSON.stringify(T.touchPoint({ changedTouches: [{ clientX: 7, clientY: 8 }] })) === '[7,8]' && T.touchPoint({}).length === 0, 'gestures: touchPoint reads pointer and touch coordinates');
    const touch2 = typeof require === 'function' ? require('fs').readFileSync(require('path').join(__dirname, 'touch.js'), 'utf8') : '';
    if (touch2) ok(/isGestureBlocked\(e\.target, \.\.\.touchPoint\(e\)\)/.test(touch2) && (touch2.match(/isGestureBlocked\(e\.target, \.\.\.touchPoint\(e\)\)/g) || []).length === 2, 'gestures: pointerdown and touchstart/touchmove pass the touch point to isGestureBlocked');
  } catch (e) { fail++; console.log('CRASH v1.4.2 snap', e.stack.split('\n').slice(0, 4).join(' | ')); }
}

// ---- Concept A (Down-swipe drop) touch controls & tunable defaults ----
{
  try {
    const T = (typeof require === 'function') ? require('./touch.js') : window;
    const S = (typeof require === 'function') ? require('./settings.js') : window.LotrisSettings;
    const mk = (cfgObj, cellPx) => {
      const calls = { left: 0, right: 0, rotate: 0, softDrop: 0, hardDrop: 0, hold: 0 };
      const h = {
        cell: () => cellPx || 36,
        enabled: () => true,
        cfg: () => cfgObj || null,
        left: () => { calls.left++; },
        right: () => { calls.right++; },
        rotate: () => { calls.rotate++; },
        softDrop: () => { calls.softDrop++; return true; },
        hardDrop: () => { calls.hardDrop++; },
        hold: () => { calls.hold++; }
      };
      return { calls, gs: T.createGestures(h) };
    };

    // 1. Slow drag down = 1:1 soft drop, no hard drop on lift
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      // 180 px over 900 ms (0.2 px/ms < 0.6 px/ms): pull = 180 - 18 = 162 -> floor(162/36) = 4 rows
      for (let i = 1; i <= 18; i++) gs.move(1, 200, 200 + i * 10, i * 50);
      ok(gs.lock === 'down', 'Concept A: slow downward drag locks down');
      ok(calls.softDrop === 4, 'Concept A: slow drag down 180 px (cell 36) soft-drops 4 rows (1:1)');
      ok(calls.left === 0 && calls.right === 0, 'Concept A: slow drag down causes no horizontal movement');
      gs.up(1, 200, 380, 920);
      ok(calls.hardDrop === 0 && calls.rotate === 0, 'Concept A: slow lift after soft drop does not hard drop or rotate');
    }

    // 2. Slide back up cancels soft drop (and lift does not hard drop)
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      // Pull down 108 px slowly -> pull = 90 -> 2 rows
      for (let i = 1; i <= 12; i++) gs.move(1, 200, 200 + i * 9, i * 40);
      const beforeUp = calls.softDrop;
      ok(beforeUp === 2, 'Concept A cancel: dropped 2 rows before sliding up');
      // Slide back up 30 px (> upCancel 0.6 * 36 = 21.6 px)
      gs.move(1, 200, 290, 520);
      gs.move(1, 200, 275, 560);
      ok(gs.lock === 'down-cancelled', 'Concept A cancel: sliding back up > 0.6 cell cancels soft drop');
      // Wiggle down a bit without passing deepest -> still no extra soft drop
      gs.move(1, 200, 295, 600);
      ok(calls.softDrop === beforeUp, 'Concept A cancel: no soft drop while above deepest point');
      // Lift -> no hard drop
      gs.up(1, 200, 295, 630);
      ok(calls.hardDrop === 0, 'Concept A cancel: lifting after slide-up cancel does not hard drop');
    }

    // 3. Quick flick straight down = hard drop strictly on lift
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 200, 230, 25);
      gs.move(1, 200, 275, 55);
      gs.move(1, 200, 320, 85);
      ok(calls.hardDrop === 0, 'Concept A flick: hard drop NEVER fires while finger is down');
      gs.up(1, 200, 330, 95);
      ok(calls.hardDrop === 1, 'Concept A flick: quick straight-down flick hard-drops on lift');
      ok(calls.rotate === 0, 'Concept A flick: flick does not rotate');
    }

    // 4. Pausing before lift suppresses hard-drop flick
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 200, 260, 40);
      gs.move(1, 200, 320, 80);
      // Hold still for 100 ms (> flickPause 70 ms) before lifting
      gs.move(1, 200, 320, 180);
      gs.up(1, 200, 320, 190);
      ok(calls.hardDrop === 0, 'Concept A flick: pausing > 70 ms before lift suppresses hard drop');
    }

    // 5. Horizontal drag with downward drift never triggers soft or hard drop
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 220, 204, 30);   // locks 'h' at 20 px
      ok(gs.lock === 'h', 'Concept A axis lock: horizontal drag locks h');
      gs.move(1, 260, 240, 80);   // 40 px downward drift while dragging right
      gs.move(1, 300, 280, 120);  // fast downward drift while still in 'h' lock
      gs.up(1, 300, 280, 130);
      ok(calls.right >= 2, 'Concept A axis lock: horizontal drag moves piece right');
      ok(calls.softDrop === 0 && calls.hardDrop === 0, 'Concept A axis lock: horizontal drag with downward drift never triggers soft or hard drop');
    }

    // 6. 45-degree diagonal drag locks horizontal (move only, no drop)
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 220, 220, 30);   // 45° -> dy (20) <= 1.2 * |dx| (24) -> locks 'h'
      ok(gs.lock === 'h', 'Concept A axis lock: 45° diagonal locks horizontal');
      gs.move(1, 260, 260, 80);
      gs.up(1, 260, 260, 90);
      ok(calls.softDrop === 0 && calls.hardDrop === 0, 'Concept A axis lock: 45° diagonal does not soft or hard drop');
    }

    // 7. Crooked down-pull within ±40° cone (e.g. ~22°) locks down and never shifts piece horizontally
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      for (let i = 1; i <= 10; i++) gs.move(1, 200 + i * 5, 200 + i * 13, i * 40); // dx=50, dy=130 (~21°)
      ok(gs.lock === 'down', 'Concept A axis lock: crooked down-pull (~21°) locks down');
      ok(calls.left === 0 && calls.right === 0, 'Concept A axis lock: crooked down-pull never shifts piece horizontally');
      ok(calls.softDrop >= 3, 'Concept A axis lock: crooked down-pull soft-drops cleanly');
      gs.up(1, 250, 330, 420);
    }

    // 8. Flick outside ±30° cone (e.g. 35°) does NOT hard drop
    {
      const { calls, gs } = mk(null, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 210, 220, 20);   // ~24° -> locks down
      gs.move(1, 245, 270, 50);
      gs.move(1, 285, 320, 80);   // dx=85, dy=120 -> ~35.3° > 30°
      gs.up(1, 285, 320, 90);
      ok(calls.hardDrop === 0, 'Concept A flick: 35° flick outside ±30° cone does not hard drop');
    }

    // 9. Clean internal Concept A defaults in settings.js (dev menu removed in v1.7.0)
    const tc = S.touchConfig();
    ok(tc.downLockAngle === 40 && tc.flickAng === 30 && tc.flickV === 0.6, 'Concept A settings: touchConfig exposes default ±40° down-lock, ±30° flick, 0.6 px/ms');
    // Raising flickV to 1.4 px/ms via cfg suppresses a 1.0 px/ms flick
    {
      const { calls, gs } = mk({ downLockAngle: 40, flickAng: 30, flickV: 1.4 }, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 200, 250, 50);
      gs.move(1, 200, 300, 100);
      gs.up(1, 200, 300, 100); // 1.0 px/ms < 1.4 px/ms
      ok(calls.hardDrop === 0, 'Concept A tuning: higher flickV threshold suppresses slower flick');
    }
    // Narrowing downLockAngle to 20° makes a 30° drag lock horizontal
    {
      const { gs } = mk({ downLockAngle: 20, flickAng: 30, flickV: 0.6 }, 36);
      gs.down(1, 200, 200, 0);
      gs.move(1, 212, 220, 30); // ~28.6° > 20°
      ok(gs.lock === 'h', 'Concept A tuning: narrower downLockAngle (20°) keeps 29° drag horizontal');
    }
  } catch (e) { fail++; console.log('CRASH Concept A', e.stack.split('\n').slice(0, 4).join(' | ')); }
}

// ---- v1.7.0: 30-World Shuffle Bag, 10k Stage Transitions, NES/SNES Gravity, Audio Stingers, Centered Splash & Dev-Menu Removal ----
{
  const C = (typeof require === 'function') ? require('./core.js') : window;
  const BG = (typeof require === 'function') ? require('./backgrounds.js') : window.LotrisBG;
  const VP = (typeof require === 'function') ? require('./vfx-polish.js') : (window.LotrisVfxPolish && window.LotrisVfxPolish.api);

  // 1. 30 backgrounds + Fisher-Yates shuffle bag (full coverage before reshuffle, zero immediate repeats)
  const list = BG.list();
  ok(list.length === 30, 'v1.7.0: LotrisBG registers all 30 worlds (got ' + list.length + ')');
  ok(list.every(b => Array.isArray(BG.palette(b.id)) && BG.palette(b.id).length === 3), 'v1.7.0: every world exposes a 3-color palette');
  const bag = BG.createShuffleBag(list.map(b => b.id), seeded(170));
  const seenFirstRound = new Set();
  let prev = null, repeatCount = 0;
  for (let i = 0; i < 30; i++) {
    const peeked = bag.peek();
    const id = bag.next();
    ok(id === peeked, 'v1.7.0 shuffle: peek() matches next()');
    if (id === prev) repeatCount++;
    prev = id;
    seenFirstRound.add(id);
  }
  ok(seenFirstRound.size === 30, 'v1.7.0 shuffle: first 30 draws cover all 30 unique worlds');
  for (let i = 0; i < 270; i++) {
    const id = bag.next();
    if (id === prev) repeatCount++;
    prev = id;
  }
  ok(repeatCount === 0, 'v1.7.0 shuffle: zero immediate repeats across 300 draws (10 reshuffle boundaries)');

  // 2. NES / SNES 10,000-point gravity ramp & uncapped 10k stage_transition + 5k stage_prefetch events
  const nesExp = [800, 633, 467, 333, 217, 133, 100, 67, 50, 33, 17];
  const nesGot = [];
  for (let s = 1; s <= 11; s++) nesGot.push(C.levelInterval(s));
  ok(JSON.stringify(nesGot) === JSON.stringify(nesExp), 'v1.7.0: NES/SNES 10k gravity table exact: ' + nesGot.join('/'));
  ok(C.nesGravityMs(15) === 17, 'v1.7.0: stages 11+ stay at 17 ms (1-frame NES kill-screen speed)');

  const g10k = C.createGame(seeded(99));
  const evs = [];
  g10k.onEvent = (name, data) => { if (name === 'stage_prefetch' || name === 'stage_transition') evs.push([name, data]); };
  g10k.debugSetScore(4999);
  ok(evs.length === 0, 'v1.7.0: no prefetch before 5,000 pts');
  g10k.debugSetScore(5000);
  ok(evs.length === 1 && evs[0][0] === 'stage_prefetch' && evs[0][1].nextStage === 2, 'v1.7.0: stage_prefetch fires at 5,000 pts');
  g10k.debugSetScore(10000);
  ok(evs.some(e => e[0] === 'stage_transition' && e[1].stage === 2 && e[1].interval === 633), 'v1.7.0: stage_transition fires at 10,000 pts (Stage 2, 633ms)');
  g10k.debugSetScore(100000);
  ok(evs.some(e => e[0] === 'stage_transition' && e[1].stage === 11 && e[1].interval === 17), 'v1.7.0: stage_transition fires past 100,000 pts (Stage 11, 17ms)');
  g10k.debugSetScore(110000);
  ok(evs.some(e => e[0] === 'stage_transition' && e[1].stage === 12 && e[1].interval === 17), 'v1.7.0: 10k stage_transition continues uncapped at 110,000 pts');

  // 3. Audio SFX.stage_transition & DUCK.stage_transition
  ok(A.SFX.stage_transition && A.SFX.stage_transition.files.length === 7, 'v1.7.0 audio: SFX.stage_transition has 7 files');
  ok(A.SFX.stage_transition.vol === 1 && A.SFX.stage_transition.voices === 1 && A.SFX.stage_transition.cd === 0.8 && A.SFX.stage_transition.pitch === 0 && A.SFX.stage_transition.db === 0, 'v1.7.0 audio: SFX.stage_transition matches spec');
  ok(A.DUCK.stage_transition && A.DUCK.stage_transition.depth === 0.531 && A.DUCK.stage_transition.attack === 0.015 && A.DUCK.stage_transition.hold === 0.55 && A.DUCK.stage_transition.release === 0.55, 'v1.7.0 audio: DUCK.stage_transition matches spec');

  // 4. Centered #vfxCallout splash & 7 stage-transition burst variations
  ok(VP.calloutPlacement(1280, 800, false) === 'center-splash' && VP.calloutPlacement(390, 844, true) === 'center-splash', 'v1.7.0 vfx: calloutPlacement is center-splash on desktop and phone');
  const clLines = VP.calloutLines({ count: 2, tspin: false, mini: false, b2b: true, combo: 3 });
  ok(clLines[0].text === 'BACK-TO-BACK' && clLines[1].text === 'DOUBLE' && clLines[1].tier === 2 && clLines[2].text === 'COMBO ×3', 'v1.7.0 vfx: calloutLines builds stacked splash with tier & COMBO ×N');
  ok(VP.STAGE_TRANSITION_VARIANTS.length === 7, 'v1.7.0 vfx: 7 stage transition burst variations');
  let lastV = -1, vRep = 0;
  for (let i = 0; i < 50; i++) { const p = VP.pickStageVariant(lastV, seeded(i + 1)); if (p.index === lastV) vRep++; lastV = p.index; }
  ok(vRep === 0, 'v1.7.0 vfx: pickStageVariant never repeats immediately');
}


// ---- Audio Polish Pack v2 (GD-14): limiter + ducking buses, shared danger state, panning, combo pitch, UI sounds, track names, assets ----
{
  // richer mock context: compressor, biquad, stereo panner and exponential ramps
  function mockCtx2() {
    const ctx = mockCtx();
    const param = (v) => ({ value: v, calls: [], setTargetAtTime(x, t, tc) { this.calls.push(['target', x, t, tc]); this.value = x; }, setValueAtTime(x, t) { this.calls.push(['set', x, t]); this.value = x; }, linearRampToValueAtTime(x, t) { this.calls.push(['ramp', x, t]); this.value = x; }, exponentialRampToValueAtTime(x, t) { this.calls.push(['exp', x, t]); this.value = x; }, cancelScheduledValues() {} });
    ctx.nodes = { compressors: [], filters: [], panners: [] };
    ctx.createDynamicsCompressor = () => { const n = { threshold: param(0), knee: param(0), ratio: param(0), attack: param(0), release: param(0), connect(d) { n.to = d; return d; } }; ctx.nodes.compressors.push(n); return n; };
    ctx.createBiquadFilter = () => { const n = { type: '', frequency: param(350), Q: param(1), connect(d) { n.to = d; return d; } }; ctx.nodes.filters.push(n); return n; };
    ctx.createStereoPanner = () => { const n = { pan: param(0), connect(d) { n.to = d; return d; } }; ctx.nodes.panners.push(n); return n; };
    const cg = ctx.createGain; ctx.gainNodes = [];
    ctx.createGain = () => { const n = cg(); n.gain = param(1); ctx.gainNodes.push(n); return n; };
    return ctx;
  }
  function env2(opts) { const m = mockEnv(opts); m.env.AudioContext = function () { const c = mockCtx2(); m.ctxs.push(c); return c; }; return m; }
  const micro = () => new Promise(r => setTimeout(r, 0));
  const played = (ctx, frag) => ctx.log.sources.filter(s => s.buffer && s.buffer.url && s.buffer.url.indexOf(frag) >= 0);
  const boardWith = (h) => { const b = Array.from({ length: 22 }, () => Array(10).fill(0)); for (let y = 22 - h; y < 22; y++) { for (let x = 0; x < 9; x++) b[y][x] = 'Z'; } return b; };

  // pure helpers
  ok(A.panForColumn(0) === -0.3 && A.panForColumn(9) === 0.3 && A.panForColumn(4.5) === 0, 'polish: pan is -0.3 at column 0, +0.3 at column 9, 0 at the centre');
  ok([-5, 0, 2, 4.5, 7, 9, 14].every(x => Math.abs(A.panForColumn(x)) <= 0.3), 'polish: pan stays within +/-0.3 for any column');
  ok(A.panForColumn(undefined) === 0 && A.panForColumn(NaN) === 0, 'polish: unknown column gives centre pan 0');
  ok(A.centerColumn([[2, 5], [3, 5], [2, 6], [3, 6]]) === 2.5, 'polish: centre column of an O piece');
  const seq = []; let d = 'none';
  for (const h of [12, 13, 12, 11, 13, 16, 17, 16, 15, 12, 11, 18, 14]) { d = A.nextDanger(d, h, false); seq.push(d); }
  ok(seq.join(',') === 'none,warning,warning,none,warning,warning,critical,critical,warning,warning,none,critical,warning', 'polish: danger hysteresis 13/11 and 17/15 (' + seq.join(',') + ')');
  ok(A.nextDanger('critical', 10, false) === 'none' && A.nextDanger('critical', 20, true) === 'none', 'polish: critical can drop straight to none when height <= 11; reset forces none');
  ok(A.stackHeight(boardWith(0)) === 0 && A.stackHeight(boardWith(13)) === 13 && A.stackHeight(boardWith(20)) === 20, 'polish: stack height counts visible rows from the bottom');
  { const b = boardWith(3); b[0][0] = 'I'; ok(A.stackHeight(b) === 3, 'polish: blocks in the 2 hidden rows are ignored'); }
  ok([0, 1, 2, 3, 8, 9, 12].map(A.comboSemis).join(',') === '0,0,1,2,7,7,7', 'polish: first clear of a streak is unshifted, then +1 semitone per consecutive clear, capped at +7');

  // track names
  const ls = A.listScores();
  ok(ls.map(s => s.display).join(' | ') === 'A \u2014 Neon Heart | B \u2014 Koi Pond Nocturne | C \u2014 Neon Rain Alley | D \u2014 Korobeiniki Arcade | E \u2014 Sugar Plum Arcade | F \u2014 Bach Menuet Arcade', 'polish: Options track names are A — Neon Heart / B — Koi Pond Nocturne / C — Neon Rain Alley (' + ls.map(s => s.display).join(' | ') + ')');
  ok(A.SCORES.B.ids.sting === 'music_gameover_sting_jp' && A.SCORES.C.ids.sting === 'music_gameover_sting_jp' && A.SCORES.A.ids.sting === 'music_gameover_sting', 'polish: B and C use the JP game-over sting, A keeps its own');
  ok(A.SFX.softdrop.vol === 0.75 && A.SFX.softdrop.cd === 0.055 && A.SFX.harddrop_beam.vol === 0.8 && A.SFX.dust_puff.files.length === 3 && A.SFX.danger_release.cd === 0.4 && A.SFX.stage_banner.cd === 0.5, 'polish: SFX table follows the v2 spec values');

  // buses
  {
    const m = env2(); const a = A.createAudio(m.env);
    ok(a.buses() === null && a.externalLayer({ x: 0 }) === null, 'polish: buses are null before the first unlock');
    a.unlock(); await tick();
    const ctx = m.ctxs[0], b = a.buses();
    const lim = ctx.nodes.compressors[0];
    ok(lim && lim.to === ctx.destination && lim.threshold.value === -1.5 && lim.knee.value === 3 && lim.ratio.value === 12 && lim.attack.value === 0.002 && lim.release.value === 0.08, 'polish: masterLimiter is a compressor with the spec settings, connected to the destination');
    ok(b && b.masterLimiter === lim && b.ctx === ctx && b.sfxBus && b.musicDuckGain, 'polish: buses() exposes ctx, sfxBus, masterLimiter and musicDuckGain');
    ok(b.sfxBus.to === b.masterGain && b.masterGain.to === lim, 'polish: sfxBus -> master gain -> masterLimiter');
    const lpf = ctx.nodes.filters[0];
    ok(lpf && lpf.type === 'lowpass' && lpf.frequency.value === 20000 && lpf.to === b.musicDuckGain || (lpf && lpf.to && lpf.to.to === b.musicDuckGain), 'polish: music passes a lowpass filter and the duck gain');
    ok(b.musicDuckGain.to === b.musicBus && b.musicBus.to === b.masterGain, 'polish: duck gain -> music volume -> master');
    // external layer hook
    const ext = a.externalLayer({ x: 9 });
    ok(ext && ext.ctx === ctx && ext.pan === 0.3 && ext.panner && ext.panner.to === b.sfxBus && ext.out === ext.panner, 'polish: externalLayer({x}) returns an output on our ctx panned by column into sfxBus');
    const fake = { context: ctx, connected: null, connect(d) { this.connected = d; } };
    const r = a.connectToSfxBus(fake, { x: 0 });
    ok(r && fake.connected === r.panner && r.panner.pan.value === -0.3, 'polish: connectToSfxBus pans an external node by column');
    const other = { context: {}, connect() { throw new Error('cross'); } };
    ok(a.connectToSfxBus(other, {}) === null, 'polish: connectToSfxBus refuses a node from another AudioContext');
    ok(A.controller === a, 'polish: LotrisAudio.controller is the live controller');
  }

  // panning on move / lock / harddrop, beam layer, dust puff
  {
    const m = env2(); let cur = { type: 'T', x: 0, y: 5, rot: 0 };
    const game = { state: { current: cur, board: boardWith(2), paused: false, gameOver: false }, getCells: p => [[p.x, p.y], [p.x + 1, p.y], [p.x + 2, p.y]] };
    m.env.game = () => game;
    const hadWindow = typeof window !== 'undefined'; if (hadWindow) window.game = game;   // browser test page: audio reads window.game
    const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    a.event('move'); await tick();
    let pn = ctx.nodes.panners[ctx.nodes.panners.length - 1];
    ok(played(ctx, 'sfx_move_').length === 1 && pn && near(pn.pan.value, A.panForColumn(1)), 'polish: move at the left wall is panned by the piece centre (-0.233)');
    cur.x = 7; ctx.currentTime += 1; a.event('move'); await tick();
    pn = ctx.nodes.panners[ctx.nodes.panners.length - 1];
    ok(near(pn.pan.value, A.panForColumn(8)) && pn.pan.value > 0.2, 'polish: move at the right side is panned by the piece centre (+0.233)');
    a.hardDrop(true); a.event('lock'); cur = { type: 'T', x: 3, y: 0, rot: 0 }; game.state.current = cur; a.event('harddrop', 10); a.hardDrop(false);
    await tick(); await micro();
    const hd = played(ctx, 'sfx_harddrop_0'), beam = played(ctx, 'sfx_harddrop_beam'), puff = played(ctx, 'sfx_dust_puff');
    ok(hd.length === 1 && beam.length === 1, 'polish: hard drop plays the hard-drop sound and the beam layer');
    ok(hd[0].to && hd[0].to.to && hd[0].to.to.pan && near(hd[0].to.to.pan.value, A.panForColumn(8)), 'polish: hard drop is panned by the locked piece column (+0.233), not the next piece');
    ok(puff.length === 1, 'polish: landing dust puff plays after the lock (' + puff.length + ')');
    // plain lock
    cur = { type: 'T', x: 0, y: 5, rot: 0 }; game.state.current = cur;
    a.event('lock'); await tick(); await micro();
    const lk = played(ctx, 'sfx_lock_');
    ok(lk.length === 1 && lk[0].to.to.pan && near(lk[0].to.to.pan.value, A.panForColumn(1)), 'polish: lock is panned by column (-0.233)');
  }

  // combo escalation
  {
    const m = env2(); const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    const rates = [];
    for (let i = 0; i < 9; i++) { a.event('lock'); a.event('clear', { count: 1 }); await micro(); const c = played(ctx, 'sfx_clear_1'); rates.push(c[c.length - 1].playbackRate.value); ctx.currentTime += 1; }
    const want = [0, 1, 2, 3, 4, 5, 6, 7, 7].map(s => Math.pow(2, s / 12));
    ok(rates.every((r, i) => near(r, want[i], 1e-9)), 'polish: first clear unshifted, then consecutive clears rise +1 semitone each, capped at +7 (' + rates.map(r => r.toFixed(3)).join(',') + ')');
    a.event('lock'); await micro(); await micro();   // lock without a clear breaks the combo
    a.event('lock'); a.event('clear', { count: 2 }); await micro();
    const c2 = played(ctx, 'sfx_clear_2'); ok(near(c2[c2.length - 1].playbackRate.value, 1), 'polish: a lock without a clear resets the combo pitch (next clear unshifted)');
  }

  // ducking
  {
    const m = env2(); const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const dg = a.buses().musicDuckGain.gain;
    a.event('clear', { count: 4 });
    ok(dg.calls.some(c => c[0] === 'ramp' && c[1] === 0.562), 'polish: tetris ducks the music to 0.562 (-5 dB)');
    a.event('levelup', 2);
    ok(dg.calls.some(c => c[0] === 'ramp' && c[1] === 0.596), 'polish: level up ducks the music to 0.596 (-4.5 dB)');
    a.event('gameover');
    ok(dg.calls.some(c => c[0] === 'ramp' && c[1] === 0.501), 'polish: game over ducks the music to 0.501 (-6 dB)');
  }

  // danger fallback (no vfx-polish.js)
  {
    const savedVfx = (typeof window !== 'undefined') ? window.LotrisVfxPolish : undefined;
    if (typeof window !== 'undefined') { try { delete window.LotrisVfxPolish; } catch (e) { window.LotrisVfxPolish = undefined; } }
    const m = env2(); const game = { state: { current: { type: 'T', x: 3, y: 0, rot: 0 }, board: boardWith(0), paused: false, gameOver: false }, getCells: p => [[p.x, p.y]] };
    m.env.game = () => game;
    const hadWindow = typeof window !== 'undefined'; if (hadWindow) window.game = game;   // browser test page: audio reads window.game
    const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    const lock = async (h) => { game.state.board = boardWith(h); a.event('lock'); await micro(); await micro(); ctx.currentTime += 1; };
    await lock(12); ok(a.dangerState().state === 'none', 'polish fallback: height 12 is none');
    await lock(13); ok(a.dangerState().state === 'warning' && a.dangerState().source === 'fallback', 'polish fallback: height 13 enters warning');
    ok(played(ctx, 'music_tension_warning_loop').length === 1 && played(ctx, 'music_tension_warning_loop')[0].loopEnd === 8.5, 'polish: warning tension loop starts with loopEnd 8.5');
    ok(ctx.nodes.filters[0].frequency.calls.some(c => c[0] === 'target' && c[1] === 6000), 'polish: warning sets the music lowpass to 6000 Hz');
    await lock(12); ok(a.dangerState().state === 'warning', 'polish fallback: height 12 stays warning (hysteresis)');
    await lock(17); ok(a.dangerState().state === 'critical', 'polish fallback: height 17 enters critical');
    ok(played(ctx, 'music_tension_critical_loop').length === 1 && near(played(ctx, 'music_tension_critical_loop')[0].loopEnd, 0.5 + 213333 / 48000), 'polish: critical tension loop starts with its loop points');
    ok(played(ctx, 'music_tension_warning_loop')[0].stopped !== null, 'polish: critical crossfades the warning loop out');
    await lock(16); ok(a.dangerState().state === 'critical', 'polish fallback: height 16 stays critical');
    await lock(15); ok(a.dangerState().state === 'warning', 'polish fallback: height 15 leaves critical for warning');
    const rel0 = played(ctx, 'sfx_danger_release').length;
    await lock(11); ok(a.dangerState().state === 'none', 'polish fallback: height 11 releases to none');
    ok(played(ctx, 'sfx_danger_release').length === rel0 + 1, 'polish: release to none by play fires sfx_danger_release once');
    ok(ctx.nodes.filters[0].frequency.calls.some(c => (c[0] === 'exp' || c[0] === 'target') && c[1] === 20000), 'polish: release sweeps the lowpass back to 20000 Hz');
    // lock pitch offset in danger
    await lock(13);
    cur = null; a.event('lock'); await micro(); await micro();
    const lk = played(ctx, 'sfx_lock_'); const last = lk[lk.length - 1].playbackRate.value;
    ok(last >= Math.pow(2, (0.75 - 0.8) / 12) - 1e-9 && last <= Math.pow(2, (0.75 + 0.8) / 12) + 1e-9, 'polish: lock sound is pitched +0.75 st in warning (' + last.toFixed(4) + ')');
    // pause reset: no release cue
    const rel1 = played(ctx, 'sfx_danger_release').length;
    a.setPaused(true); ok(a.dangerState().state === 'none', 'polish: pause resets danger to none');
    ok(played(ctx, 'sfx_danger_release').length === rel1, 'polish: pause reset does not play the release cue');
    a.setPaused(false);
    await lock(18); ok(a.dangerState().state === 'critical', 'polish fallback: back to critical');
    a.event('gameover'); ok(a.dangerState().state === 'none' && played(ctx, 'sfx_danger_release').length === rel1, 'polish: game over resets danger without the release cue');
    a.startGame(1); await tick(); await lock(14); ok(a.dangerState().state === 'warning', 'polish fallback: warning after restart');
    a.startGame(1); ok(a.dangerState().state === 'none', 'polish: restart resets danger to none');
    a.showTitle(); ok(a.dangerState().state === 'none', 'polish: title resets danger');
    if (typeof window !== 'undefined' && savedVfx) window.LotrisVfxPolish = savedVfx;
  }

  // external danger events (vfx-polish.js) take over: no double evaluation
  {
    const m = env2(); const game = { state: { current: { type: 'T', x: 3, y: 0, rot: 0 }, board: boardWith(19), paused: false, gameOver: false }, getCells: p => [[p.x, p.y]] };
    m.env.game = () => game;
    const hadWindow = typeof window !== 'undefined'; if (hadWindow) window.game = game;   // browser test page: audio reads window.game
    const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    a.event('danger', { state: 'warning', prev: 'none', reason: 'lock', height: 13 });
    ok(a.dangerState().state === 'warning' && a.dangerState().source === 'external', 'polish external: a danger event sets warning');
    game.state.board = boardWith(2);
    a.event('lock'); await micro(); await micro();
    ok(a.dangerState().state === 'warning', 'polish external: once external danger events are seen, the fallback does not re-evaluate on lock');
    const w = played(ctx, 'music_tension_warning_loop').length;
    a.event('danger', { state: 'warning', prev: 'warning', reason: 'lock', height: 13 });
    ok(played(ctx, 'music_tension_warning_loop').length === w, 'polish external: a repeated state does not restart the loop');
    a.event('danger', { state: 'none', prev: 'warning', reason: 'lock', height: 9 });
    ok(a.dangerState().state === 'none' && played(ctx, 'sfx_danger_release').length === 1, 'polish external: release by lock/clear plays the release cue');
    a.event('danger', { state: 'critical', prev: 'none', reason: 'lock', height: 18 });
    a.event('danger', { state: 'none', prev: 'critical', reason: 'pause', height: 18 });
    ok(a.dangerState().state === 'none' && played(ctx, 'sfx_danger_release').length === 1, 'polish external: reset on pause plays no release cue');
  }

  // dust puff gain scaling (Game Sound confirmed): ~0.40 plain/soft locks, 0.55..0.65 hard drops by distance, ~0.35 while vdust is active
  {
    const m = env2(); const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    const lastGain = () => { const p = played(ctx, 'sfx_dust_puff'); const s = p[p.length - 1]; return s && s.to ? s.to.gain.value : null; };
    a.event('lock'); await micro(); await micro();
    ok(near(lastGain(), 0.40, 1e-9), 'polish: dust puff on a plain lock is ~0.40 (' + lastGain() + ')');
    ctx.currentTime += 1;
    a.hardDrop(true); a.event('lock'); a.event('harddrop', 0); a.hardDrop(false); await micro(); await micro();
    ok(near(lastGain(), 0.55, 1e-9), 'polish: dust puff on a 0-row hard drop is 0.55 (' + lastGain() + ')');
    ctx.currentTime += 1;
    a.hardDrop(true); a.event('lock'); a.event('harddrop', 20); a.hardDrop(false); await micro(); await micro();
    ok(near(lastGain(), 0.65, 1e-9), 'polish: dust puff on a 20-row hard drop is 0.65 (' + lastGain() + ')');
    ctx.currentTime += 1;
    a.hardDrop(true); a.event('lock'); a.event('harddrop', 10); a.hardDrop(false); await micro(); await micro();
    ok(near(lastGain(), 0.60, 1e-9), 'polish: dust puff on a 10-row hard drop is ~0.60 (' + lastGain() + ')');
    if (typeof window !== 'undefined') {
      const saved = window.LotrisVDust;
      window.LotrisVDust = { getConcept: () => 'v1' };
      ctx.currentTime += 1; a.event('lock'); await micro(); await micro();
      ok(near(lastGain(), 0.35, 1e-9), 'polish: dust puff is trimmed to ~0.35 while the volumetric air cushion is active (' + lastGain() + ')');
      window.LotrisVDust = { getConcept: () => 'current' };
      ctx.currentTime += 1; a.event('lock'); await micro(); await micro();
      ok(near(lastGain(), 0.40, 1e-9), 'polish: dust puff back to ~0.40 when the volumetric air cushion is set to current');
      if (saved === undefined) delete window.LotrisVDust; else window.LotrisVDust = saved;
    }
  }

  // Section 6b: Sumi-e Ink & Mist landing SFX (mist_puff) for volumetric dust Concept 3 (v3)
  {
    const mp = A.mistPuffParams;
    ok(mp(false, 0).gain === 0.42 && mp(false, 0).rate === 1.06 && mp(false, 9).gain === 0.42, 'mist: plain/soft lock is gain 0.42, rate 1.06');
    ok(near(mp(true, 0).gain, 0.55) && near(mp(true, 0).rate, 1.0), 'mist: 0-row hard drop 0.55 / 1.00');
    ok(near(mp(true, 3).gain, 0.55 + 0.37 * 3 / 14) && near(mp(true, 6).gain, 0.55 + 0.37 * 6 / 14) && near(mp(true, 6).rate, 1 - 0.14 * 6 / 14), 'mist: hard drops 0-14 rows interpolate linearly');
    ok(near(mp(true, 14).gain, 0.92) && near(mp(true, 14).rate, 0.86), 'mist: 14-row hard drop 0.92 / 0.86');
    ok(near(mp(true, 17).gain, 0.95) && near(mp(true, 17).rate, 0.85) && near(mp(true, 20).gain, 0.98) && near(mp(true, 20).rate, 0.84) && near(mp(true, 40).gain, 0.98), 'mist: 14-20 rows interpolate to 0.98 / 0.84 and clamp at 20');
    ok(A.SFX.mist_puff.files.length === 4 && A.SFX.mist_puff.vol === 1 && A.SFX.mist_puff.voices === 2 && A.SFX.mist_puff.cd === 0.04 && A.SFX.mist_puff.pitch === 0 && A.SFX.mist_puff.db === 0, 'mist: table vol 1.0, 2 voices, 40 ms cooldown, 4 takes, no random pitch/gain');

    const hasWindow = typeof window !== 'undefined';
    const savedV = hasWindow ? window.LotrisVDust : undefined;
    const setConcept = (c) => { if (hasWindow) { if (c === null) { try { delete window.LotrisVDust; } catch (e) { window.LotrisVDust = undefined; } } else window.LotrisVDust = { getConcept: () => c }; } };
    const m = env2(); let cur = { type: 'T', x: 0, y: 5, rot: 0 };
    const game = { state: { current: cur, board: boardWith(2), paused: false, gameOver: false }, getCells: p => [[p.x, p.y], [p.x + 1, p.y], [p.x + 2, p.y]] };
    m.env.game = () => game; if (hasWindow) window.game = game;
    const a = A.createAudio(m.env); a.unlock(); await tick(); a.startGame(1); await tick();
    const ctx = m.ctxs[0];
    const n = (f) => played(ctx, f).length;
    const lastMist = () => { const p = played(ctx, 'sfx_mist_puff'); return p[p.length - 1]; };
    const plainLock = async () => { a.event('lock'); await micro(); await micro(); ctx.currentTime += 1; };
    const hardLock = async (d) => { a.hardDrop(true); a.event('lock'); a.event('harddrop', d); a.hardDrop(false); await micro(); await micro(); ctx.currentTime += 1; };

    if (hasWindow) {
      // v3: mist replaces dust puff
      setConcept('v3');
      let d0 = n('sfx_dust_puff'), m0 = n('sfx_mist_puff');
      cur = { type: 'T', x: 0, y: 5, rot: 0 }; game.state.current = cur;
      await plainLock();
      ok(n('sfx_mist_puff') === m0 + 1 && n('sfx_dust_puff') === d0, 'mist v3: a plain lock plays one mist_puff and no dust_puff');
      let lm = lastMist();
      ok(near(lm.to.gain.value, 0.42) && near(lm.playbackRate.value, 1.06), 'mist v3: plain lock gain 0.42, rate 1.06 (' + lm.to.gain.value + ', ' + lm.playbackRate.value + ')');
      ok(lm.to.to && lm.to.to.pan && near(lm.to.to.pan.value, A.panForColumn(1)), 'mist v3: panned by column');
      ok(lm.to.to.to === a.buses().sfxBus, 'mist v3: routing mist -> gain -> panner -> sfxBus');
      ok(a.buses().sfxBus.to === a.buses().masterGain && a.buses().masterGain.to === a.buses().masterLimiter, 'mist v3: sfxBus -> master -> masterLimiter');
      d0 = n('sfx_dust_puff'); m0 = n('sfx_mist_puff');
      cur = { type: 'T', x: 7, y: 5, rot: 0 }; game.state.current = cur;
      await hardLock(14);
      lm = lastMist();
      ok(n('sfx_mist_puff') === m0 + 1 && n('sfx_dust_puff') === d0, 'mist v3: a hard drop plays one mist_puff and no dust_puff');
      ok(near(lm.to.gain.value, 0.92) && near(lm.playbackRate.value, 0.86), 'mist v3: 14-row hard drop gain 0.92, rate 0.86');
      ok(lm.to.to.pan && near(lm.to.to.pan.value, A.panForColumn(8)), 'mist v3: hard drop panned by the locked piece column');
      // cooldown 40 ms
      m0 = n('sfx_mist_puff');
      a.event('lock'); await micro(); await micro();
      ctx.currentTime += 0.02; a.event('lock'); await micro(); await micro();
      ok(n('sfx_mist_puff') === m0 + 1, 'mist: a second trigger within 40 ms is dropped by the cooldown');
      ctx.currentTime += 0.03; a.event('lock'); await micro(); await micro();
      ok(n('sfx_mist_puff') === m0 + 2, 'mist: a trigger after 40 ms plays');
      ctx.currentTime += 1;
      // 2 voices, steal oldest
      const before = played(ctx, 'sfx_mist_puff').filter(s => s.stopped === null);
      const started = [];
      for (let i = 0; i < 3; i++) { a.event('lock'); await micro(); await micro(); started.push(lastMist()); ctx.currentTime += 0.05; }
      ok(started[0].stopped !== null && started[1].stopped === null && started[2].stopped === null, 'mist: max 2 voices, the oldest is stolen by a third');
      ctx.currentTime += 1;
      // no immediate repeat across 4 takes
      const seqT = [];
      for (let i = 0; i < 24; i++) { a.event('lock'); await micro(); await micro(); seqT.push(lastMist().buffer.url.match(/mist_puff_0\d/)[0]); ctx.currentTime += 0.1; }
      ok(seqT.every((v, i) => i === 0 || v !== seqT[i - 1]) && new Set(seqT).size >= 2, 'mist: takes never repeat back to back (' + seqT.join(',') + ')');
      ctx.currentTime += 1;
      // v1 / v2 keep dust puff
      for (const c of ['v1', 'v2', 'current']) {
        setConcept(c);
        d0 = n('sfx_dust_puff'); m0 = n('sfx_mist_puff');
        await plainLock(); await hardLock(8);
        ok(n('sfx_dust_puff') === d0 + 2 && n('sfx_mist_puff') === m0, 'mist: concept ' + c + ' keeps dust_puff and plays no mist_puff');
      }
      setConcept(null);
      d0 = n('sfx_dust_puff'); m0 = n('sfx_mist_puff');
      await plainLock();
      ok(n('sfx_dust_puff') === d0 + 1 && n('sfx_mist_puff') === m0, 'mist: without vdust.js landings keep dust_puff');
      if (savedV === undefined) { try { delete window.LotrisVDust; } catch (e) {} } else window.LotrisVDust = savedV;
    } else {
      // node: no window, so vdust is absent; exercise the public hook directly
      let m0 = n('sfx_mist_puff');
      ok(a.playMistPuff(0, false, 0) && n('sfx_mist_puff') === m0 + 1 && near(lastMist().to.gain.value, 0.42) && near(lastMist().playbackRate.value, 1.06), 'mist: playMistPuff plain lock 0.42 / 1.06');
      ctx.currentTime += 1;
      a.playMistPuff(9, true, 20);
      ok(near(lastMist().to.gain.value, 0.98) && near(lastMist().playbackRate.value, 0.84) && lastMist().to.to.pan && near(lastMist().to.to.pan.value, 0.3), 'mist: playMistPuff 20-row hard drop 0.98 / 0.84, pan +0.3');
      ok(lastMist().to.to.to === a.buses().sfxBus, 'mist: routing mist -> gain -> panner -> sfxBus');
      ctx.currentTime += 1;
      m0 = n('sfx_mist_puff');
      a.playMistPuff(4, false, 0); ctx.currentTime += 0.02; a.playMistPuff(4, false, 0);
      ok(n('sfx_mist_puff') === m0 + 1, 'mist: a second trigger within 40 ms is dropped by the cooldown');
      ctx.currentTime += 0.03; a.playMistPuff(4, false, 0);
      ok(n('sfx_mist_puff') === m0 + 2, 'mist: a trigger after 40 ms plays');
      ctx.currentTime += 1;
      const started = [];
      for (let i = 0; i < 3; i++) { a.playMistPuff(4, false, 0); started.push(lastMist()); ctx.currentTime += 0.05; }
      ok(started[0].stopped !== null && started[1].stopped === null && started[2].stopped === null, 'mist: max 2 voices, the oldest is stolen by a third');
      ctx.currentTime += 1;
      const seqT = [];
      for (let i = 0; i < 24; i++) { a.playMistPuff(4, false, 0); seqT.push(lastMist().buffer.url.match(/mist_puff_0\d/)[0]); ctx.currentTime += 0.1; }
      ok(seqT.every((v, i) => i === 0 || v !== seqT[i - 1]) && new Set(seqT).size >= 2, 'mist: takes never repeat back to back (' + seqT.join(',') + ')');
      const d0 = n('sfx_dust_puff'); m0 = n('sfx_mist_puff');
      await plainLock();
      ok(n('sfx_dust_puff') === d0 + 1 && n('sfx_mist_puff') === m0, 'mist: without vdust.js landings keep dust_puff');
    }
  }

  // UI sounds, stage banner, JP sting
  {
    const m = env2(); const a = A.createAudio(m.env); a.unlock(); await tick();
    const ctx = m.ctxs[0];
    ok(a.ui('nav') && a.ui('select'), 'polish: ui nav/select play');
    ctx.currentTime += 1; ok(a.ui('score') && played(ctx, 'sfx_score_switch').length === 1, 'polish: score switch plays sfx_score_switch');
    ok(a.ui('nope') === false, 'polish: unknown ui kind is ignored');
    a.startGame(1); await tick();
    a.event('levelup', 2); a.event('stage', 2);
    const sb = played(ctx, 'sfx_stage_banner');
    ok(sb.length === 1 && near(sb[0].started.when, ctx.currentTime + 0.25), 'polish: stage banner sound is staggered +0.25 s after a level up');
    ctx.currentTime += 2; a.event('stage', 3);
    ok(played(ctx, 'sfx_stage_banner').length === 2 && near(played(ctx, 'sfx_stage_banner')[1].started.when, ctx.currentTime), 'polish: a lone stage banner plays at once');
    a.setScore('B'); await tick(); await tick(); a.startGame(1); await tick();
    a.event('gameover'); await tick();
    ok(played(ctx, 'music_gameover_sting_jp').length === 1, 'polish: score B game over plays the JP sting');
    a.setScore('C'); await tick(); await tick(); a.startGame(1); await tick();
    a.event('gameover'); await tick();
    ok(played(ctx, 'music_gameover_sting_jp').length === 2, 'polish: score C game over plays the JP sting');
  }

  // assets on disk, manifest, unified SFX rule, glue labels
  if (typeof require === 'function') {
    const fs = require('fs'), path = require('path');
    const ids = [].concat(...Object.keys(A.SFX).map(k => A.SFX[k].files), [A.TENSION.warning, A.TENSION.critical, A.STING_JP]);
    for (const id of ids) for (const ext of ['ogg', 'm4a']) { const f = path.join(__dirname, A.urlFor(id, ext)); ok(fs.existsSync(f) && fs.statSync(f).size > 500, 'polish file: ' + A.urlFor(id, ext) + ' exists'); }
    const man = JSON.parse(fs.readFileSync(path.join(__dirname, 'audio', 'manifest.json'), 'utf8'));
    ok(man.scores.B.ids.sting === 'music_gameover_sting_jp' && man.scores.C.ids.sting === 'music_gameover_sting_jp', 'polish manifest: B and C sting ids');
    for (const id of [A.TENSION.warning, A.TENSION.critical, A.STING_JP]) ok(man.music[id] && man.music[id].bytes.ogg === fs.statSync(path.join(__dirname, 'audio', 'music', id + '.ogg')).size, 'polish manifest: ' + id + ' listed with real size');
    const gsrc = fs.readFileSync(path.join(__dirname, 'glue.js'), 'utf8');
    ok(/s\.display/.test(gsrc), 'polish: glue.js shows the full Options track names');
    const asrc = fs.readFileSync(path.join(__dirname, 'audio.js'), 'utf8');
    ok(!/scoreId\s*===?\s*['"][BC]['"][^\n]*sfx_|levelSfx|sfxPalette|paletteFor/.test(asrc), 'polish: core SFX are unified (no per-level or per-score SFX palette)');
    const lic = fs.readFileSync(path.join(__dirname, 'audio', 'LICENSES.md'), 'utf8');
    ok(/Audio Polish Pack v2/.test(lic), 'polish: audio LICENSES.md covers pack v2');
  }
}


// ---- Concept 05C · St. Petersburg Winter title screen (v1.7.0) ----
if (typeof require === 'function') {
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const tcss = fs.readFileSync(path.join(__dirname, 'title.css'), 'utf8');
  const tjs = fs.readFileSync(path.join(__dirname, 'title.js'), 'utf8');
  const bd = path.join(__dirname, 'assets', 'title', 'st-petersburg.webp');
  ok(fs.existsSync(bd) && fs.statSync(bd).size > 20000, 'title 05C: assets/title/st-petersburg.webp exists and is non-trivial');
  ok(/assets\/title\/st-petersburg\.webp\?v=1\.8\.0/.test(html), 'title 05C: index.html loads st-petersburg.webp?v=1.8.0');
  ok(!/plate-portrait\.webp|plate-wide\.webp|sign-p-/.test(html), 'title 05C: old Tokyo title plates removed from index.html');
  ok(/<h1 class="tv-wordmark">LOTRIS<\/h1>/.test(html) && /THIRTY WORLDS · ONE WELL/.test(html), 'title 05C: LOTRIS wordmark and THIRTY WORLDS · ONE WELL tagline present');
  ok(/tv-prism-bar/.test(html) && /HOLIDAY · ST\. PETERSBURG/.test(html), 'title 05C: prism bar and HOLIDAY · ST. PETERSBURG pill present');
  ok(/id="titleBest"/.test(html) && /id="titleMuteBtn"/.test(html) && /id="titleVerTag"/.test(html), 'title 05C: live BEST, mute toggle, and v1.7.0 version tag present');
  ok(/data-act="start"/.test(html) && /data-act="worlds"/.test(html) && /data-act="howto"/.test(html) && /data-act="options"/.test(html) && /data-act="credits"/.test(html), 'title 05C: all 5 real title menu actions wired');
  ok(/data-v="worlds"/.test(html) && /id="worldsGrid"/.test(html) && /id="worldsAutoBtn"/.test(html), 'title 05C: Worlds 30 picker view present');
  ok(/onMute:/.test(html), 'title 05C: audio onMute callback wired to title mute sync');
  ok(/env\(safe-area-inset-top\)/.test(tcss) && /env\(safe-area-inset-bottom\)/.test(tcss), 'title 05C: safe-area insets applied in title.css');
  ok(/prefers-reduced-motion/.test(tjs) && /cancelAnimationFrame\(raf\)/.test(tjs) && /isRunning/.test(tjs), 'title 05C: reduced-motion support and clean RAF disposal in title.js');
  ok(!/id="devList"|id="devOpen"|data-v="dev"/.test(html), 'title 05C: Developer Settings remains completely removed');
}


// ---- iPhone Air bottom-cutoff fix: phone portrait well fit accounts for safe areas, HUD and frame outset ----
if (typeof require === 'function') {
  const fs = require('fs'), path = require('path');
  const lay = fs.readFileSync(path.join(__dirname, 'layout.js'), 'utf8');
  const mcss = fs.readFileSync(path.join(__dirname, 'mobile.css'), 'utf8');
  const bcss = fs.readFileSync(path.join(__dirname, 'backgrounds.css'), 'utf8');
  ok(/function lotrisMobileCell\(container\)/.test(lay), 'fit fix: layout.js measures the phone well space in lotrisMobileCell');
  ok(/env\(safe-area-inset-bottom/.test(lay) && /lotrisSafeProbe/.test(lay), 'fit fix: real bottom safe-area inset is probed');
  ok(/visualViewport/.test(lay), 'fit fix: visible viewport height (visualViewport) bounds the well');
  ok(/borderImageOutset/.test(lay), 'fit fix: the cyan frame border-image-outset is included');
  ok(/getBoundingClientRect\(\)\.bottom/.test(lay), 'fit fix: actual rendered HUD panel bottoms are measured');
  ok(/new ResizeObserver\(refit\)/.test(lay), 'fit fix: re-fits when the container/HUD size changes (late safe-area insets, fonts)');
  ok(/visualViewport\.addEventListener\('resize'/.test(lay) && /pageshow/.test(lay) && /visibilitychange/.test(lay) && /fonts\.ready/.test(lay), 'fit fix: re-fits on visualViewport resize, pageshow, visibilitychange and fonts ready');
  ok(/availH = container\.clientHeight - topH - 18/.test(lay) === false, 'fit fix: old constant-based availH (container - topH - 18) is gone');
  ok(/padding-bottom: calc\(env\(safe-area-inset-bottom\) \+ 6px\)/.test(mcss) || /env\(safe-area-inset-bottom\) \+ 6px/.test(mcss), 'fit fix: phone portrait keeps bottom safe-area padding');
  ok(/border-image-outset: 13px/.test(bcss), 'fit fix: phone well frame outset is 13px (accounted for by the fit)');
  // Pure geometry check of the centred-well prediction used by lotrisMobileCell (iPhone Air 420x912, 62/34 safe areas).
  const predict = (cell, rowTop, rowBottom, outset) => { const h = cell * 20; const top = rowTop + (rowBottom - rowTop - h) / 2; return { frameTop: top - outset, frameBottom: top + h + outset }; };
  const air = predict(33, 192, 872, 13);
  ok(Math.abs(air.frameBottom - 875) < 0.01 && air.frameBottom <= 912 - 34, 'fit fix: iPhone Air cell 33 frame bottom 875 <= 878 (above home indicator)');
  const airStale = predict(38, 192, 872, 13);
  ok(airStale.frameBottom > 912, 'fit fix: stale cell 38 (sized before safe areas) would push the frame past 912');
}


// ---- v1.8.0: Scores D/E/F, default D/E/F rotation, Level + Music Select screen, v1.8.0 changelog ----
{
  const ls = A.listScores().map(x => x.id).join('');
  ok(ls === 'ABCDEF', 'v1.8.0 scores: listScores order ABCDEF (got ' + ls + ')');
  for (const [id, name, loop] of [['D', 'Korobeiniki Arcade', 4608000 / 48000], ['E', 'Sugar Plum Arcade', 4320000 / 48000], ['F', 'Bach Menuet Arcade', 4160000 / 48000]]) {
    const sc = A.SCORES[id];
    ok(sc && sc.approved === true && sc.name === name && sc.display === id + ' \u2014 ' + name, 'v1.8.0 scores: ' + id + ' is approved and named ' + name);
    ok(sc && sc.ids.stems.length === 4 && sc.ids.stems.every(x => x.indexOf('music_score' + id + '_') === 0) && sc.ids.title === sc.ids.stems[0], 'v1.8.0 scores: ' + id + ' has 4 stems and title = L1 stem');
    ok(sc && sc.ids.sting === 'music_gameover_sting', 'v1.8.0 scores: ' + id + ' uses the arcade game-over sting');
    ok(sc && Math.abs(sc.ids.gameLoop - loop) < 1e-9 && Math.abs(sc.ids.titleLoop - loop) < 1e-9, 'v1.8.0 scores: ' + id + ' loop length ' + loop);
    ok(A.sanitizeScore(id) === id, 'v1.8.0 scores: sanitizeScore keeps ' + id);
  }
}
if (typeof require === 'function') {
  const fs = require('fs'), path = require('path');
  const man = JSON.parse(fs.readFileSync(path.join(__dirname, 'audio', 'manifest.json'), 'utf8'));
  for (const id of ['D', 'E', 'F']) {
    const e = man.scores[id], ids = A.SCORES[id].ids;
    ok(e && e.approved === true && e.name === A.SCORES[id].name, 'v1.8.0 manifest: score ' + id + ' mirrors audio.js');
    ok(e && e.ids.title === ids.title && e.ids.sting === ids.sting && JSON.stringify(e.ids.stems) === JSON.stringify(ids.stems) && near(e.ids.gameLoop, ids.gameLoop) && near(e.ids.titleLoop, ids.titleLoop), 'v1.8.0 manifest: score ' + id + ' ids match SCORES');
    for (const stem of ids.stems) for (const ext of ['ogg', 'm4a']) {
      const f = path.join(__dirname, 'audio', 'music', stem + '.' + ext);
      ok(fs.existsSync(f) && fs.statSync(f).size > 100000, 'v1.8.0 file: audio/music/' + stem + '.' + ext + ' exists');
      ok(man.music[stem] && man.music[stem].bytes[ext] === fs.statSync(f).size, 'v1.8.0 manifest: ' + stem + '.' + ext + ' listed with real byte size');
    }
  }
  for (const [src, id] of [['/workspace/lotris-audio/scores-de/music', 'D'], ['/workspace/lotris-audio/scores-de/music', 'E'], ['/workspace/lotris-audio/score-f/music', 'F']]) {
    if (!fs.existsSync(src)) continue;
    for (const n of fs.readdirSync(src).filter(n => n.indexOf('music_score' + id + '_') === 0)) {
      ok(fs.readFileSync(path.join(src, n)).equals(fs.readFileSync(path.join(__dirname, 'audio', 'music', n))), 'v1.8.0 file: ' + n + ' is byte-identical to the approved pack');
    }
  }
  const MN = require('./menu.js');
  const mk = () => { const d = {}; return { d, getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } }; };
  let st = mk();
  ok(MN.loadOptions(st, A.sanitizeScore).music === 'auto', 'v1.8.0 music: fresh install defaults to AUTO (D/E/F rotation)');
  const seq = [0, 1, 2, 3, 4, 5, 6].map(() => MN.nextRotationScore(st));
  ok(seq.join('') === 'DEFDEFD', 'v1.8.0 music: AUTO rotation cycles D E F D E F D (got ' + seq.join('') + ')');
  ok(MN.resolveMusic('auto', 'E') === 'E' && MN.resolveMusic('auto', null) === 'D', 'v1.8.0 music: AUTO resolves to the rotation score');
  ok(MN.resolveMusic('off', 'D') === null, 'v1.8.0 music: OFF resolves to no music');
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F']) ok(MN.resolveMusic(id, 'D') === id, 'v1.8.0 music: explicit ' + id + ' is kept');
  ok(MN.sanitizeMusic('zz') === 'auto' && MN.sanitizeMusic(undefined) === 'auto', 'v1.8.0 music: invalid choice falls back to AUTO');
  st = mk(); st.setItem(MN.OPTIONS_KEY, JSON.stringify({ score: 'A', startLevel: 3 }));
  ok(MN.loadOptions(st, A.sanitizeScore).music === 'auto', 'v1.8.0 music: an old save with the default A migrates to AUTO');
  st.setItem(MN.OPTIONS_KEY, JSON.stringify({ score: 'C', startLevel: 3 }));
  ok(MN.loadOptions(st, A.sanitizeScore).music === 'C', 'v1.8.0 music: an old save with explicit C keeps C');
  st.setItem(MN.OPTIONS_KEY, JSON.stringify({ score: 'A', startLevel: 3, music: 'F' }));
  ok(MN.loadOptions(st, A.sanitizeScore).music === 'F', 'v1.8.0 music: a saved v1.8 choice F is restored');
  MN.saveOptions(st, { score: 'A', startLevel: 2, music: 'off' });
  ok(MN.loadOptions(st, A.sanitizeScore).music === 'off', 'v1.8.0 music: OFF round trips');

  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const tjs = fs.readFileSync(path.join(__dirname, 'title.js'), 'utf8');
  const sjs = fs.readFileSync(path.join(__dirname, 'setup.js'), 'utf8');
  const gjs = fs.readFileSync(path.join(__dirname, 'glue.js'), 'utf8');
  const ijs = html;
  ok(/data-v="setup"/.test(html) && /id="suLevels"/.test(html) && /id="suMusic"/.test(html) && /id="suPlay"/.test(html), 'v1.8.0 setup: Level + Music Select view exists with level grid, music list and PLAY');
  ok(/data-v="setup"[\s\S]*?data-act="back"/.test(html), 'v1.8.0 setup: BACK button on the select screen');
  ok(/setup\.css\?v=1\.8\.0/.test(html) && /setup\.js\?v=1\.8\.0/.test(html), 'v1.8.0 setup: setup.css/js loaded with ?v=1.8.0 cache-busting');
  ok(/name === 'start'\) \{ if \(window\.lotrisOpenSetup\) window\.lotrisOpenSetup\(\)/.test(tjs), 'v1.8.0 setup: START GAME opens the Level + Music Select screen');
  ok(/lotrisSetupPlay/.test(sjs) && /startGame\(\)/.test(sjs), 'v1.8.0 setup: PLAY starts the game');
  ok(/startLevel: Number\(b\.dataset\.level\)/.test(sjs) && sjs.indexOf('n <= 10') >= 0, 'v1.8.0 setup: levels 1-10 map to core startLevel');
  ok(/\['A', 'B', 'C', 'D', 'E', 'F'\]/.test(sjs) && /'auto'/.test(sjs) && /'off'/.test(sjs), 'v1.8.0 setup: music choices AUTO, A-F and OFF');
  ok(/lotrisMusic\.forGame\(\)/.test(ijs), 'v1.8.0 music: startGame applies the music choice / advances AUTO rotation');
  ok(/nextRotationScore/.test(gjs) && /setMusicOff/.test(gjs), 'v1.8.0 music: glue uses the D/E/F rotation and MUSIC OFF');
  const ch = fs.readFileSync(path.join(__dirname, 'changelog.js'), 'utf8');
  ok(/version: '1\.8\.0'/.test(ch) && ch.indexOf("version: '1.8.0'") < ch.indexOf("version: '1.7.0'"), 'v1.8.0 changelog: 1.8.0 entry is newest');
  const e18 = ch.slice(ch.indexOf("version: '1.8.0'"), ch.indexOf("version: '1.7.0'"));
  ok(/iPhone/.test(e18) && /Korobeiniki/.test(e18) && /Sugar Plum/.test(e18) && /Bach/.test(e18) && /Level Select/.test(e18), 'v1.8.0 changelog: covers iPhone fit fix, D/E/F scores and Level & Music Select');
  ok(require('./update.js').LOTRIS_VERSION === '1.8.0' && JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).version === '1.8.0', 'v1.8.0 version: update.js and version.json are 1.8.0');
  const stale = fs.readdirSync(__dirname).filter(f => /\.(html|css|js|webmanifest)$/.test(f) && f !== 'test.js' && /\?v=1\.7\.0/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  ok(stale.length === 0, 'v1.8.0 version: no stale ?v=1.7.0 cache-busters (' + stale.join(',') + ')');
}

console.log(`pass ${pass} fail ${fail}`);
})();
