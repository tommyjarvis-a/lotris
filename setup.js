/* LoTris v1.8.0: OG Tetris-style Level Select + Music Selection screen.
   START GAME on the title opens this view (title.js -> window.lotrisOpenSetup). PLAY starts the game with the
   chosen start level (core.js startLevel 1..10) and music choice; BACK returns to the title.
   Music choices: AUTO (D/E/F rotation, default), A..F, OFF. Picking a track auditions it right away (live preview). */
(function () {
  'use strict';
  const levels = document.getElementById('suLevels');
  const music = document.getElementById('suMusic');
  const now = document.getElementById('suNow');
  if (!levels || !music) return;
  const opts = () => (window.lotrisOptions ? window.lotrisOptions() : { startLevel: 1, music: 'auto' });
  const NAMES = { A: 'Neon Heart', B: 'Koi Pond Nocturne', C: 'Neon Rain Alley', D: 'Korobeiniki Arcade', E: 'Sugar Plum Arcade', F: 'Bach Menuet Arcade' };

  function mk(cls, text, data, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    Object.keys(data).forEach(k => { b.dataset[k] = data[k]; });
    b.setAttribute('role', 'radio');
    b.textContent = text;
    if (label) b.setAttribute('aria-label', label);
    return b;
  }
  function build() {
    levels.textContent = '';
    for (let n = 1; n <= 10; n++) levels.appendChild(mk('su-cell', String(n), { level: String(n) }, 'Start level ' + n));
    music.textContent = '';
    music.appendChild(mk('su-track su-auto', 'AUTO (D/E/F)', { music: 'auto' }, 'Auto: rotate Korobeiniki, Sugar Plum and Bach Menuet'));
    ['A', 'B', 'C', 'D', 'E', 'F'].forEach(id => {
      const b = mk('su-track', id, { music: id }, id + ' — ' + NAMES[id]);
      const small = document.createElement('small');
      small.textContent = NAMES[id];
      b.appendChild(small);
      music.appendChild(b);
    });
    music.appendChild(mk('su-track su-off', 'OFF', { music: 'off' }, 'Music off'));
  }
  function sync() {
    const o = opts();
    levels.querySelectorAll('.su-cell').forEach(b => {
      const on = Number(b.dataset.level) === o.startLevel;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
    music.querySelectorAll('.su-track').forEach(b => {
      const on = b.dataset.music === o.music;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
    if (now) {
      const m = o.music;
      if (m === 'auto') {
        const r = window.lotrisMusic && window.lotrisMusic.rotationScore();
        now.textContent = 'AUTO · NEXT: ' + (r ? r + ' — ' + NAMES[r] : 'D / E / F');
      } else if (m === 'off') now.textContent = 'MUSIC OFF · SOUND EFFECTS STAY ON';
      else now.textContent = 'NOW PLAYING: ' + m + ' — ' + NAMES[m];
    }
  }
  window.lotrisSetupSync = sync;

  levels.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button[data-level]');
    if (b && window.lotrisSetOption) window.lotrisSetOption({ startLevel: Number(b.dataset.level) });
  });
  music.addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('button[data-music]');
    if (b && window.lotrisSetOption) window.lotrisSetOption({ music: b.dataset.music });
  });

  window.lotrisOpenSetup = function () {
    sync();
    if (window.lotrisTitleSetView) window.lotrisTitleSetView('setup');
  };
  window.lotrisSetupPlay = function () {
    if (window.lotrisMusic) window.lotrisMusic.endPreview();
    startGame();
  };
  build();
  sync();
})();
