var { createGame } = (typeof require === 'function') ? require('./core.js') : window; // browser: core.js defines the global createGame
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
} catch(e){ fail++; console.log('CRASH', e.stack.split('\n').slice(0,3).join(' | ')); }
console.log(`pass ${pass} fail ${fail}`);
