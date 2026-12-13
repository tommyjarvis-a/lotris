function createFx(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let cell = 28, dpr = 1, last = 0, raf = 0;
  let anims = [];      // { rows, colors, t }  t = scaled ms since start
  let particles = [];  // { x, y, vx, vy, age, life, size, color }
  let shake = null;    // { t } or null
  const fx = {
    timeScale: 1,
    get running() { return anims.length > 0 || particles.length > 0 || shake !== null; },
    setSize, start
  };

  function setSize(c, d) {
    cell = c; dpr = d; canvas.width = cell*10*dpr; canvas.height = cell*20*dpr; canvas.style.width = cell*10+'px'; canvas.style.height = cell*20+'px';
  }

  function start(rows, colors) {
    anims.push({ rows: rows, colors: colors, t: 0 });
    for (let ri = 0; ri < rows.length; ri++) {
      const i = rows[ri];
      const filled = colors[ri].filter(c => c);
      for (let j = 0; j < 14; j++) {
        let x = Math.random() * cell * 10;
        let y = i * cell + cell / 2;
        let vx = (Math.random() * 320 - 160) * cell / 28;
        let vy = (Math.random() * 320 - 260) * cell / 28;
        let age = 0;
        let life = 450 + Math.random() * 250;
        let size = cell * (0.08 + Math.random() * 0.1);
        let color = filled.length ? filled[Math.floor(Math.random() * filled.length)] : '#00f0ff';
        particles.push({ x, y, vx, vy, age, life, size, color });
      }
    }
    if (rows.length === 4) {
      shake = { t: 0 };
      opts.textEl.style.transition = 'none';
      opts.textEl.textContent = 'TETRIS!';
      opts.textEl.style.opacity = '1';
      opts.textEl.style.transform = 'translate(-50%,-50%) scale(1.25)';
      setTimeout(function() {
        opts.textEl.style.transition = 'opacity 0.4s, transform 0.4s';
        opts.textEl.style.opacity = '0';
        opts.textEl.style.transform = 'translate(-50%,-50%) scale(1)';
      }, 900);
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  }

  function step(now) {
    var dt = (now - last) * fx.timeScale; last = now;
    anims = anims.filter(anim => (anim.t += dt) <= 320);
    particles = particles.filter(particle => (particle.age += dt) < particle.life);
    if (shake) {
      shake.t += dt;
      if (shake.t >= 240) {
        shake = null;
        opts.shakeEl.style.transform = '';
      } else {
        var m = cell * 0.25 * (1 - shake.t / 240);
        opts.shakeEl.style.transform = 'translate(' + ((Math.random() * 2 - 1) * m) + 'px,' + ((Math.random() * 2 - 1) * m) + 'px)';
      }
    }
    draw();
    if (fx.running) raf = requestAnimationFrame(step); else raf = 0;
  }

  function drawRow(anim, i) {
    var row = anim.rows[i], cols = anim.colors[i], t = anim.t;
    if (t < 130) {
      for (let col = 0; col < 10; col++) {
        let color = cols[col];
        if (color) {
          ctx.shadowBlur = cell * 0.6;
          ctx.shadowColor = color;
          ctx.fillStyle = color;
          roundRect(col * cell, row * cell, cell, cell, cell * 0.15);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1 - t / 130;
      ctx.fillStyle = '#fff';
      for (let col = 0; col < 10; col++) {
        let color = cols[col];
        if (color) {
          roundRect(col * cell, row * cell, cell, cell, cell * 0.15);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    } else if (130 <= t && t <= 320) {
      let u = (t - 130) / 190;
      let e = u * u;
      let scaleY = 1 - e;
      let alpha = 1 - e;
      ctx.globalAlpha = alpha;
      for (let col = 0; col < 10; col++) {
        let color = cols[col];
        if (color) {
          ctx.fillStyle = color;
          roundRect(col * cell, (row + 0.5) * cell - cell * scaleY / 2, cell, cell * scaleY, cell * 0.15);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cell * 10, cell * 20);
    for (let anim of anims) {
      for (let i = 0; i < anim.rows.length; i++) {
        drawRow(anim, i);
      }
    }
    for (let particle of particles) {
      ctx.globalAlpha = 1 - particle.age / particle.life;
      ctx.shadowBlur = particle.size * 3;
      ctx.shadowColor = particle.color;
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  return fx;
}
