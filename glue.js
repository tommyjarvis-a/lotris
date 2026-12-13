(function() {
  const enabled = () => phase === 'play' && !g.state.paused;
  // Touch setup
  setupTouch(document.querySelector('.well'), {
    left: () => { if (enabled()) { g.moveLeft(); tone(220, 0.03, 'square', 0.015); } },
    right: () => { if (enabled()) { g.moveRight(); tone(220, 0.03, 'square', 0.015); } },
    rotate: () => { if (enabled()) { g.rotateCW(); tone(440, 0.05, 'triangle', 0.04); } },
    hardDrop: () => { if (enabled()) { g.hardDrop(); } },
    hold: () => { if (enabled() && g.state.canHold) { g.hold(); tone(220, 0.03, 'square', 0.015); } },
    enabled: enabled,
    cell: () => cellSize
  });

  document.addEventListener('pointerdown', () => ensureAudio(), { passive: true });

  // Corner buttons
  document.getElementById('pauseBtn').addEventListener('click', () => {
    if (phase === 'play') {
      g.togglePause();
      showOverlay(g.state.paused ? 'pause' : null);
    }
  });

  document.getElementById('soundLabel').addEventListener('click', toggleMute);

  // Line-clear animation
  const fx = createFx(document.getElementById('fx'), { shakeEl: document.querySelector('.container'), textEl: document.getElementById('tetrisText') });
  window.fx = fx;
  let snapshot = null;

  window.onNeonEvent = function(name, data) {
    if (name === 'lock') {
      snapshot = g.state.board.map(row => row.slice());
    } else if (name === 'clear' && snapshot) {
      const visRows = data.rows.filter(r => r >= 2).map(r => r - 2);
      const rowColors = visRows.map(r => snapshot[r + 2].map(cell => cell ? colors[cell] : ''));
      if (visRows.length > 0) {
        fx.start(visRows, rowColors);
      }
    }
  };

  // Wrap resizeBoard
  const baseResize = resizeBoard;
  resizeBoard = function() {
    baseResize();
    fx.setSize(cellSize, window.devicePixelRatio || 1);
  };

  document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') toggleMute(); });
  window.addEventListener('orientationchange', () => setTimeout(() => resizeBoard(), 200));
  resizeBoard();

  // Controls text
  const originalControlsText = document.getElementById('controlsText').innerHTML;

  function applyControlsText() {
    if (window.matchMedia('(pointer: coarse)').matches) {
      document.getElementById('controlsText').innerHTML = `
        <p>Controls:</p>
        <p>SWIPE LEFT / RIGHT: MOVE</p>
        <p>TAP: ROTATE</p>
        <p>SWIPE UP: HOLD</p>
        <p>HOLD FINGER 1 SECOND: DROP</p>
      `;
    } else {
      document.getElementById('controlsText').innerHTML = originalControlsText;
    }
  }

  applyControlsText();
  window.matchMedia('(pointer: coarse)').addEventListener('change', applyControlsText);
})();
