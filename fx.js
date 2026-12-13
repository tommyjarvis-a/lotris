function createFx(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let cell = 28, dpr = 1, last = 0, raf = 0;
  let anims = [];      // { rows, colors, t }  t = scaled ms since start
  let particles = [];  // { x, y, vx, vy, age, life, size, color, kind, rot, vr }
  let shake = null;    // { t } or null
  // Art (LoTris <3 art pass): 12-frame beam sheet, 4 glass shards and a spark, all white art tinted at runtime.
  const BEAM_W = 1200, BEAM_H = 360, BEAM_FRAMES = 12, BEAM_MS = 27;  // frame i is the BEAM_W x BEAM_H block at (0, i*BEAM_H)
  const ART = 'assets/fx/';
  const beam = img(ART + 'beam.webp');
  const sprites = [img(ART + 'particle_shard0.png'), img(ART + 'particle_shard1.png'), img(ART + 'particle_shard2.png'), img(ART + 'particle_shard3.png'), img(ART + 'particle_spark.png')];
  const tintCache = new Map();  // key kind+color -> 64x64 canvas
  const fx = {
    timeScale: 1,
    get running() { return anims.length > 0 || particles.length > 0 || shake !== null; },
    setSize, start
  };

  function img(src) {
    const im = new Image();
    im.src = src;
    return im;
  }

  function ok(im) {
    return im.complete && im.naturalWidth > 0;
  }

  function tinted(kind, color) {
    const key = kind + color;
    if (tintCache.has(key)) {
      return tintCache.get(key);
    }
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(sprites[kind], 0, 0, 64, 64);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 64, 64);
    tintCache.set(key, canvas);
    return canvas;
  }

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
        let size = cell * (0.25 + Math.random() * 0.35);
        let color = filled.length ? filled[Math.floor(Math.random() * filled.length)] : '#00f0ff';
        particles.push({ x, y, vx, vy, age, life, size, color, kind: j % 5, rot: Math.random() * 6.28, vr: (Math.random() * 2 - 1) * 8 });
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
    for (let particle of particles) {
      particle.x += particle.vx * dt / 1000;
      particle.y += particle.vy * dt / 1000;
      particle.vy += 900 * (cell / 28) * dt / 1000;
      particle.rot += particle.vr * dt / 1000;
    }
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

  function drawBeam(anim, i) {
    if (!ok(beam)) {
      drawRow(anim, i);
      return;
    }
    // Otherwise frame f = Math.min(BEAM_FRAMES - 1, Math.floor(anim.t / BEAM_MS)), k = cell / 120, row = anim.rows[i];
    let f = Math.min(BEAM_FRAMES - 1, Math.floor(anim.t / BEAM_MS));
    let k = cell / 120;
    let row = anim.rows[i];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(beam, 0, f * BEAM_H, BEAM_W, BEAM_H, 0, (row + 0.5) * cell - BEAM_H / 2 * k, BEAM_W * k, BEAM_H * k);
    ctx.restore();
  }

  function drawParticle(p) {
    let a = 1 - p.age / p.life;
    if (!ok(sprites[p.kind])) {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.3 / 2, p.y - p.size * 0.3 / 2, p.size * 0.3, p.size * 0.3);
      ctx.globalAlpha = 1;
      return;
    }
    // Otherwise ctx.save(); translate(p.x, p.y); rotate(p.rot); globalAlpha = 0.9 * a;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = 0.9 * a;
    // if p.kind === 4 use globalCompositeOperation 'lighter' and draw sprites[4] untinted, else draw tinted(p.kind, p.color);
    if (p.kind === 4) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(sprites[4], -p.size / 2, -p.size / 2, p.size, p.size);
    } else {
      ctx.drawImage(tinted(p.kind, p.color), -p.size / 2, -p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cell * 10, cell * 20);
    for (let anim of anims) {
      for (let i = 0; i < anim.rows.length; i++) {
        drawBeam(anim, i);
      }
    }
    for (let particle of particles) {
      drawParticle(particle);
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
