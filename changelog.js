/* LoTris <3 What's New (first-launch changelog), modelled on Happy Wife Helper's src/whatsnew.js.
   Shows a What's New card once on the first launch of each new build, then never again for that build.
   Load after update.js (it reads LOTRIS_VERSION) and after title.js / settings-ui.js. No other file has to change:
   the card and the About "WHAT'S NEW" button are built here.

   Storage: localStorage['lotris.changelog.seen'] = the version whose What's New was dismissed (or recorded).
   Suppress auto-show: ?test, ?changelog=0, window.__LOTRIS_NO_CHANGELOG, test.html, or an automated browser
   (navigator.webdriver, i.e. Playwright / Chrome headless tests). Force it for a preview: ?changelog=1.
   Re-open any time: Options > ABOUT > WHAT'S NEW (or window.LotrisChangelog.open()). */
(function (root) {
  'use strict';

  var SEEN_KEY = 'lotris.changelog.seen';

  /* Newest first. Each release: version plus sections like Happy Wife Helper
     (added -> What's new, changed -> What changed, fixed -> Bug fixes). Add the new version at the TOP on every release. */
  var CHANGELOG = [
    {
      version: '1.8.0',
      added: [
        'Three new arcade music scores: D \u2014 Korobeiniki Arcade, E \u2014 Sugar Plum Arcade and F \u2014 Bach Menuet Arcade.',
        'New Level Select + Music Selection screen: START GAME now lets you pick a starting level (1\u201310) and music (AUTO D/E/F, A\u2013F or OFF) before you play.'
      ],
      changed: [
        'Default music now rotates D, E and F from game to game, unless you pick a track yourself. A, B and C stay selectable in Options and on the new select screen.'
      ],
      fixed: [
        'iPhone: the bottom of the playfield and its cyan border could be cut off on tall notched phones (such as iPhone Air) when the safe areas settled after launch. The whole well now always fits above the home indicator.'
      ]
    },
    {
      version: '1.7.0',
      added: [
        'New St. Petersburg Winter title screen (Concept 05C) with falling snow, drifting frosted-glass tetrominoes, quick Worlds picker, live Best score, and mute toggle.',
        '30 animated worlds: 24 brand-new painted worlds join the original 6, shuffled in a random bag with lazy loading and prefetching. Pick Random / Auto Shuffle or any single world in Options.',
        'Grandiose 10,000-point stage transitions: every 10,000 points triggers a flash and 7-variation particle burst paired with 7 new custom audio stingers, swapping into the next world.',
        'Classic NES / SNES speed ramp: gravity steps up noticeably every 10,000 points from 800 ms down to classic 1-frame kill-screen speed while keeping controls and lock delay crisp.'
      ],
      changed: [
        'Line-clear callouts (SINGLE, DOUBLE, TRIPLE, TETRIS, T-SPIN, BACK-TO-BACK, COMBO) now pop as a centered expanding splash right over the playfield.',
        'Streamlined Options and About menus (removed the hidden Developer Settings menu).'
      ],
      fixed: []
    },
    {
      version: '1.6.0',
      added: [
        'New touch controls: drag down slowly to soft-drop, and the piece follows your finger. Slide back up to cancel.',
        'Quick flick straight down to hard-drop the piece.',
        'Down-swipes are direction-locked (axis lock), so steering left and right never drops a piece, and a crooked pull down never shifts it sideways. The swipe angles and flick speed can be tuned in Developer Settings.',
        "This What's New card, shown once after each update."
      ],
      changed: [
        'The DROP button is gone from phones: swipe down instead. The board is larger, with taller cells, and uses the space it left.',
        'Options menu tightened so BACK fits on screen without scrolling, on phone and desktop.'
      ],
      fixed: []
    },
    {
      version: '1.5.0',
      added: [
        'Audio Polish v2: upgraded Neon Heart and rebuilt Neon Rain Alley music, tension loops, new sound effects, and line clears that rise in pitch.',
        'Volumetric landing dust, with Sumi-e Ink & Mist and its soft mist sounds as the default.'
      ],
      changed: [
        'Visual effects polish pass: brighter bloom, glows and line-clear effects.'
      ],
      fixed: []
    }
  ];

  var SECTIONS = [['added', "What's new"], ['changed', 'What changed'], ['fixed', 'Bug fixes']];

  function normVersion(v) {
    if (typeof v !== 'string') return null;
    var s = v.trim().replace(/^v/i, '');
    return /^\d+(\.\d+){0,3}$/.test(s) ? s : null;
  }
  function cmpVersion(a, b) {
    var x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  }
  function entryFor(version, list) {
    list = list || CHANGELOG;
    for (var i = 0; i < list.length; i++) if (normVersion(list[i].version) === version) return list[i];
    return null;
  }
  function hasNotes(e) { return !!e && SECTIONS.some(function (s) { return (e[s[0]] || []).length > 0; }); }

  /* Pure decision (testable in Node): should this launch auto-show What's New?
     Show when the recorded version differs from the current build and the current build has notes.
     Nothing recorded yet (fresh install, or an update from a build before What's New existed) also shows. */
  function shouldAutoShow(seen, version, list) {
    var v = normVersion(version);
    if (!v) return false;
    if (normVersion(seen) === v) return false;
    return hasNotes(entryFor(v, list));
  }

  /* Entries to display: the current build first, then older builds that have notes (recent history). */
  function entriesToShow(version, list) {
    list = list || CHANGELOG;
    var v = normVersion(version);
    var cur = v ? entryFor(v, list) : null;
    var older = list.filter(function (e) { return hasNotes(e) && (!v || cmpVersion(normVersion(e.version) || '0', v) < 0); })
      .sort(function (a, b) { return cmpVersion(normVersion(b.version) || '0', normVersion(a.version) || '0'); });
    return { current: hasNotes(cur) ? cur : null, older: older, version: v };
  }

  /* Why auto-show is suppressed on this page load (null = not suppressed). */
  function suppressReason(win) {
    var search = '', path = '';
    try { search = win.location.search || ''; path = win.location.pathname || ''; } catch (e) {}
    if (win.__LOTRIS_NO_CHANGELOG) return 'flag';
    if (/[?&]changelog=1\b/.test(search)) return null;          // preview / QA override
    if (/[?&]changelog=0\b/.test(search)) return 'query';
    if (/[?&]test\b/.test(search)) return 'test';
    if (/\/test\.html$/i.test(path)) return 'testpage';
    try { if (win.navigator && win.navigator.webdriver) return 'webdriver'; } catch (e) {}
    return null;
  }

  var api = { SEEN_KEY: SEEN_KEY, CHANGELOG: CHANGELOG, normVersion: normVersion, cmpVersion: cmpVersion,
    shouldAutoShow: shouldAutoShow, entriesToShow: entriesToShow, suppressReason: suppressReason };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  /* ---------------- browser ---------------- */
  var VERSION = normVersion(typeof LOTRIS_VERSION === 'string' ? LOTRIS_VERSION : (root.LOTRIS_VERSION || '')) ||
    (CHANGELOG[0] && normVersion(CHANGELOG[0].version));
  function store() { try { return window.localStorage; } catch (e) { return null; } }
  function getSeen() { var s = store(); try { return s ? s.getItem(SEEN_KEY) : null; } catch (e) { return null; } }
  function markSeen() { var s = store(); try { if (s && VERSION) s.setItem(SEEN_KEY, VERSION); } catch (e) {} }

  var layer = null, card = null, closeBtn = null, prevFocus = null, autoShown = false;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function fillSections(box, entry) {
    SECTIONS.forEach(function (s) {
      var list = entry[s[0]] || [];
      if (!list.length) return;
      box.appendChild(el('h3', 'wn-sec', s[1]));
      var ul = el('ul', 'wn-list');
      list.forEach(function (t) { ul.appendChild(el('li', null, t)); });
      box.appendChild(ul);
    });
  }

  function build() {
    if (layer) return;
    layer = el('div', 'wn-layer');
    layer.id = 'whatsNew';
    layer.hidden = true;
    card = el('div', 'wn-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'wnTitle');
    var h = el('h2', 'wn-h', "WHAT'S NEW"); h.id = 'wnTitle';
    h.appendChild(el('small', null, 'しんきのう'));
    var ver = el('p', 'wn-ver'); ver.id = 'wnVer';
    var body = el('div', 'wn-body'); body.id = 'wnBody';
    closeBtn = el('button', 'tv-btn pink wn-close', 'GOT IT');
    closeBtn.type = 'button';
    closeBtn.appendChild(el('small', null, 'りょうかい'));
    card.appendChild(h); card.appendChild(ver); card.appendChild(body); card.appendChild(closeBtn);
    layer.appendChild(card);
    document.body.appendChild(layer);

    closeBtn.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    layer.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === layer) close(); });   // backdrop tap
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (t) {
      layer.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
    });
    // Keys while open: Escape / Enter / Space / Backspace close; everything else is swallowed so the title menu and game never react.
    window.addEventListener('keydown', function (e) {
      if (!isOpen()) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'Backspace') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }
      else e.preventDefault();
    }, true);
    window.addEventListener('keyup', function (e) { if (isOpen()) e.stopImmediatePropagation(); }, true);
  }

  function render() {
    var info = entriesToShow(VERSION);
    var body = document.getElementById('wnBody');
    body.replaceChildren();
    document.getElementById('wnVer').textContent = 'LoTris <3  v' + (VERSION || '');
    if (info.current) {
      fillSections(body, info.current);
    } else if (!info.older.length) {
      body.appendChild(el('p', 'wn-empty', 'No notes for this version yet.'));
    }
    if (info.older.length) {
      var det = el('details', 'wn-older');
      if (!info.current) det.open = true;
      det.appendChild(el('summary', null, info.current ? 'EARLIER VERSIONS' : 'RECENT VERSIONS'));
      info.older.forEach(function (e) {
        var blk = el('div', 'wn-old');
        blk.appendChild(el('h3', 'wn-oldver', 'v' + e.version));
        fillSections(blk, e);
        det.appendChild(blk);
      });
      body.appendChild(det);
    }
    body.scrollTop = 0;
  }

  function isOpen() { return !!layer && !layer.hidden; }

  function open(opts) {
    build();
    if (isOpen()) return true;
    autoShown = !!(opts && opts.auto);
    render();
    prevFocus = document.activeElement;
    layer.hidden = false;
    document.body.classList.add('wn-open');
    try { closeBtn.focus({ preventScroll: true }); } catch (e) { try { closeBtn.focus(); } catch (e2) {} }
    return true;
  }

  function close() {
    if (!isOpen()) return;
    layer.hidden = true;
    document.body.classList.remove('wn-open');
    if (autoShown || normVersion(getSeen()) !== VERSION) markSeen();   // dismissed: this build never auto-shows again
    autoShown = false;
    try { if (prevFocus && prevFocus.focus && prevFocus !== document.body) prevFocus.focus({ preventScroll: true }); else if (closeBtn) closeBtn.blur(); } catch (e) {}
  }

  /* About page: a WHAT'S NEW button above BACK, so the card can be re-read any time.
     */
  function addAboutButton() {
    var about = document.querySelector('.tv-view[data-v="about"] .tv-panel');
    if (!about || document.getElementById('wnAboutBtn')) return;
    var back = about.querySelector('[data-act="back"]');
    var b = el('button', 'tv-btn wn-about-btn', "WHAT'S NEW");
    b.type = 'button'; b.id = 'wnAboutBtn';
    b.appendChild(el('small', null, 'しんきのう'));
    b.addEventListener('click', function (e) { e.stopPropagation(); open({ auto: false }); });
    if (back) about.insertBefore(b, back); else about.appendChild(b);
  }

  function maybeAutoShow() {
    var why = suppressReason(window);
    if (why) return false;
    if (!shouldAutoShow(getSeen(), VERSION)) {
      if (normVersion(getSeen()) !== VERSION && VERSION) markSeen();   // build without notes: record it quietly
      return false;
    }
    var ov = document.getElementById('startOverlay');
    if (ov && ov.classList.contains('hidden')) return false;   // only over the title screen
    open({ auto: true });
    return true;
  }

  function init() { build(); addAboutButton(); maybeAutoShow(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  root.LotrisChangelog = Object.assign(api, { open: function () { return open({ auto: false }); }, close: close, isOpen: isOpen,
    version: VERSION, maybeAutoShow: maybeAutoShow, getSeen: getSeen });
})(typeof window !== 'undefined' ? window : globalThis);
