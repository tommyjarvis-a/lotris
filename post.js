// post.js - LoTris <3 WebGL post-process. Composites the 2D board and fx canvases with bloom, a light vignette,
// faint scanlines and chromatic aberration, and a shockwave ripple. createPost returns null (keep the plain 2D look)
// when WebGL is unavailable or disabled. Renders only when something changed.
// v1.1.1: every texture starts as a defined 1x1 transparent texel (an undefined texture samples opaque black in WebGL, which hid the
// whole board on phones until the first line-clear/hard-drop effect uploaded the fx texture), the backing size is clamped to the GPU
// limits and a memory budget, and a runtime self-check tears the layer down (plain 2D look, same as ?nogl=1) if the output is blank,
// getError is non-zero, an exception is thrown or the context is lost. opts.forceBlank (?glblank=1) forces the blank path for testing.
// v1.2.1: the blank-output check no longer depends on reading the 2D canvases back (that read returned zeros in WebKit, so the check never
// fired on iPhone). The source is read from a framebuffer WE own (a small render of the same board+fx composite the shader samples), whose
// alpha is forced to 1 so an all-zero readback is recognised as "readback unsupported" and not mistaken for an empty board. The output is then
// read from the real drawing buffer in the same task as the draw. The check is a time window (samples every ~120 ms, a verdict after 3
// consecutive blank samples, window of ~3 s after the board first has content), not 120 frames. Pure logic: createSelfCheck().
// Time-window state machine for the blank-output self-check (pure; no GL, no DOM). feed(kind, now) takes one sample result:
//   'ok'          the output is lit where the source has content          -> verified, stop
//   'blank'       the source has content but the output is dark there     -> 'blank' verdict after BLANK_NEEDED consecutive samples
//   'nocontent'   nothing bright in the source yet (title screen)         -> keep looking, until IDLE_CAP_MS since the start
//   'unsupported' readback gives nothing usable (all zeros everywhere, no control alpha) -> stop after 3, keep the layer (cannot judge)
// Returns 'ok' | 'blank' | 'wait' | 'timeout' | 'unsupported' | 'idle'. 'wait' means keep sampling; anything else but 'blank' is a verified/finished state.
var LOTRIS_SELFCHECK = { GAP_MS: 120, WINDOW_MS: 3000, BLANK_NEEDED: 3, IDLE_CAP_MS: 60000, UNSUPPORTED_NEEDED: 3 };
function createSelfCheck(cfg) {
  cfg = Object.assign({}, LOTRIS_SELFCHECK, cfg || {});
  let start = null, firstContent = null, lastSample = -Infinity, blanks = 0, unsup = 0, done = null;
  return {
    // true when it is time to take another sample (rate limit) and the check is still running
    due(now) { if (start === null) start = now; return done === null && now - lastSample >= cfg.GAP_MS; },
    feed(kind, now) {
      if (start === null) start = now;
      if (done !== null) return done;
      lastSample = now;
      if (kind === 'ok') { done = 'ok'; return done; }
      if (kind === 'unsupported') { blanks = 0; if (++unsup >= cfg.UNSUPPORTED_NEEDED) done = 'unsupported'; return done || 'wait'; }
      unsup = 0;
      if (kind === 'blank') {
        if (firstContent === null) firstContent = now;
        if (++blanks >= cfg.BLANK_NEEDED) { done = 'blank'; return done; }
      } else {   // 'nocontent'
        blanks = 0;
        if (firstContent === null && now - start >= cfg.IDLE_CAP_MS) { done = 'idle'; return done; }
      }
      if (firstContent !== null && now - firstContent >= cfg.WINDOW_MS) { done = 'timeout'; return done; }
      return 'wait';
    },
    get state() { return done || 'wait'; }
  };
}

function createPost(well, boardCanvas, fxCanvas, opts) {
  opts = opts || {};
  if (opts.disabled) return null;
  const out = document.createElement('canvas');
  out.id = 'post';
  let gl = null;
  try { gl = out.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) { gl = null; }
  if (!gl) return null;

  const VS = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  // Composite of the two premultiplied textures: fx drawn over board.
  const COMP = 'vec4 comp(vec2 q) { vec4 b = texture2D(uBoard, q); vec4 f = texture2D(uFx, q); return f + b * (1.0 - f.a); }';
  // TODO FS_BRIGHT: uniforms sampler2D uBoard, uFx; varying uv; include COMP (string concatenation);
  //   main: vec4 c = comp(uv); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c.rgb * smoothstep(0.45, 1.0, l), 1.0);
  const FS_BRIGHT = `
    uniform sampler2D uBoard;
    uniform sampler2D uFx;
    varying vec2 uv;
    ${COMP}
    void main() {
      vec4 c = comp(uv);
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c.rgb * smoothstep(0.45, 1.0, l), 1.0);
    }
  `;
  // Source probe (v1.2.1): the same composite the shaders sample, drawn into a small framebuffer we own and read back. Alpha is forced to 1
  // so an all-zero readback means "readPixels returns nothing here" rather than "the board is empty".
  const FS_PROBE = `
    uniform sampler2D uBoard;
    uniform sampler2D uFx;
    varying vec2 uv;
    ${COMP}
    void main() {
      vec4 c = comp(uv);
      gl_FragColor = vec4(c.rgb, 1.0);
    }
  `;
  // TODO FS_BLUR: uniforms sampler2D uTex; vec2 uDir (one texel step times direction); varying uv;
  //   9-tap gaussian: weights 0.227027 (centre), 0.1945946, 0.1216216, 0.054054, 0.016216 at offsets 1..4 * uDir * 1.5 on both sides. Output vec4(sum.rgb, 1.0).
  const FS_BLUR = `
    uniform sampler2D uTex;
    uniform vec2 uDir;
    varying vec2 uv;
    void main() {
      vec4 sum = texture2D(uTex, uv) * 0.227027;
      sum += texture2D(uTex, uv + uDir * 1.5) * 0.1945946;
      sum += texture2D(uTex, uv - uDir * 1.5) * 0.1945946;
      sum += texture2D(uTex, uv + uDir * 3.0) * 0.1216216;
      sum += texture2D(uTex, uv - uDir * 3.0) * 0.1216216;
      sum += texture2D(uTex, uv + uDir * 4.5) * 0.054054;
      sum += texture2D(uTex, uv - uDir * 4.5) * 0.054054;
      sum += texture2D(uTex, uv + uDir * 6.0) * 0.016216;
      sum += texture2D(uTex, uv - uDir * 6.0) * 0.016216;
      gl_FragColor = vec4(sum.rgb, 1.0);
    }
  `;
  // TODO FS_FINAL: uniforms sampler2D uBoard, uFx, uBloom; float uBloomK, uFlash, uDpr, uCA, uScan, uVig; vec3 uRipple (x, y in uv, z = radius in uv, z < 0 means off); float uRippleAmp; vec2 uAspect (width/height, 1.0); varying uv; include COMP.
  //   main:
  //   vec2 q = uv;
  //   if (uRipple.z >= 0.0) { vec2 d = (q - uRipple.xy) * uAspect; float r = length(d); float w = exp(-pow((r - uRipple.z) * 18.0, 2.0)); q -= normalize(d + 1e-5) / uAspect * w * uRippleAmp; }
  //   vec2 off = (q - 0.5) * uCA;   // chromatic aberration grows towards the edges
  //   vec4 c = comp(q); c.r = comp(q + off).r; c.b = comp(q - off).b;
  //   vec3 bl = texture2D(uBloom, q).rgb * uBloomK * (1.0 + uFlash * 0.6);
  //   vec3 col = c.rgb + bl;
  //   float scan = 1.0 - uScan * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159 / uDpr));
  //   col *= scan;
  //   float v = smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.0, 0.8)) * 1.3) * uVig;   // 0 centre .. uVig at the corners
  //   float a = clamp(max(c.a, v), 0.0, 1.0);
  //   gl_FragColor = vec4(col * (1.0 - v), a);   // premultiplied: glow on empty areas adds light, vignette darkens what is behind
  const FS_FINAL = `
    uniform sampler2D uBoard;
    uniform sampler2D uFx;
    uniform sampler2D uBloom;
    uniform float uBloomK;
    uniform float uFlash;
    uniform float uDpr;
    uniform float uCA;
    uniform float uScan;
    uniform float uVig;
    uniform vec3 uRipple;
    uniform float uRippleAmp;
    uniform vec2 uAspect;
    varying vec2 uv;
    ${COMP}
    void main() {
      vec2 q = uv;
      if (uRipple.z >= 0.0) {
        vec2 d = (q - uRipple.xy) * uAspect;
        float r = length(d);
        float w = exp(-pow((r - uRipple.z) * 18.0, 2.0));
        q -= normalize(d + 1e-5) / uAspect * w * uRippleAmp;
      }
      vec2 off = (q - 0.5) * uCA;   // chromatic aberration grows towards the edges
      vec4 c = comp(q); c.r = comp(q + off).r; c.b = comp(q - off).b;
      vec3 bl = texture2D(uBloom, q).rgb * uBloomK * (1.0 + uFlash * 0.6);
      vec3 col = c.rgb + bl;
      float scan = 1.0 - uScan * (0.5 + 0.5 * sin(gl_FragCoord.y * 3.14159 / uDpr));
      col *= scan;
      float v = smoothstep(0.35, 0.95, length((uv - 0.5) * vec2(1.0, 0.8)) * 1.3) * uVig;   // 0 centre .. uVig at the corners
      float a = clamp(max(c.a, v), 0.0, 1.0);
      gl_FragColor = vec4(col * (1.0 - v), a);   // premultiplied: glow on empty areas adds light, vignette darkens what is behind
    }
  `;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(fs) {
    const v = shader(gl.VERTEX_SHADER, VS);
    const f = shader(gl.FRAGMENT_SHADER, 'precision mediump float;\n' + fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return { prog, u: name => gl.getUniformLocation(prog, name) };
  }
  function texture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Define the texture right away: a never-uploaded texture is 'incomplete' and samples (0,0,0,1) = opaque black.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return tex;
  }
  function target(w, h) {
    const tex = texture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }

  const SMALL_W = 40, SMALL_H = 80;
  let progBright, progBlur, progFinal, progProbe = null, probe = null, quad, texBoard, texFx, A = null, B = null;
  try {
    progBright = program(FS_BRIGHT); progBlur = program(FS_BLUR); progFinal = program(FS_FINAL);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    texBoard = texture(); texFx = texture();
  } catch (e) { return null; }
  try {
    progProbe = program(FS_PROBE);
    probe = target(SMALL_W, SMALL_H);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { probe = null; progProbe = null; }
  } catch (e) { probe = null; progProbe = null; }   // no probe: the check falls back to reading the 2D canvases (the old way)
  gl.getError();   // clear any error from the optional probe setup so it is not reported as a render error

  out.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;';
  well.insertBefore(out, fxCanvas.nextSibling);

  // v1.3.2: how many consecutive frames the board canvas is re-uploaded to its texture after every change. WebKit (Safari, iOS) can hand texImage2D the 2D
  // canvas's PREVIOUS frame when the upload happens in the same frame as the redraw; with a single upload the stale shape then stayed on screen until the next
  // change (a rotated piece showed its old orientation, or only the ghost). Uploading again on the following frames always picks up the settled canvas.
  const BOARD_UPLOADS = 2;
  let W = 1, H = 1, dpr = 1, boardDirty = BOARD_UPLOADS, fxWasRunning = false, need = true, lost = false, raf = 0;
  let check = createSelfCheck(), small = null, smallCtx = null;
  const AREA_BUDGET = 4 * 1024 * 1024;   // 4 Mpx: well inside iOS canvas-memory limits
  let maxDim = 4096;
  try {
    const mt = gl.getParameter(gl.MAX_TEXTURE_SIZE), vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    maxDim = Math.max(256, Math.min(4096, mt || 4096, vp && vp.length ? Math.min(vp[0], vp[1]) : 4096));
  } catch (e) { /* keep the default */ }
  let ripple = null;   // { t0, y } y = row centre as a fraction of the board height from the top
  const post = { active: true, reason: null, BOARD_UPLOADS, setSize, markBoard, ripple: startRipple, destroy, get size() { return [W, H, dpr]; } };

  out.addEventListener('webglcontextlost', function (e) { if (e && e.preventDefault) e.preventDefault(); fail('contextlost'); }, false);

  function deleteTarget(t) { if (!t) return; try { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } catch (e) { /* ignore */ } }
  function setSize(cell, d) {
    if (!post.active) return;
    const want = Math.min(d || 1, 3);
    const w0 = cell * 10 * want, h0 = cell * 20 * want;
    // Clamp the backing store to the GPU limits and a memory budget (CSS size is unchanged; the canvas just gets a little softer).
    const s = Math.min(1, maxDim / Math.max(w0, h0), Math.sqrt(AREA_BUDGET / (w0 * h0)));
    dpr = want * s;
    W = Math.max(1, Math.round(w0 * s));
    H = Math.max(1, Math.round(h0 * s));
    out.width = W;
    out.height = H;
    out.style.width = cell * 10 + 'px';
    out.style.height = cell * 20 + 'px';
    deleteTarget(A); deleteTarget(B);
    A = target(W >> 2 || 1, H >> 2 || 1);
    B = target(W >> 2 || 1, H >> 2 || 1);
    boardDirty = BOARD_UPLOADS;
    need = true;
    check = createSelfCheck();   // new backing size: judge the output again
  }
  function markBoard() { boardDirty = BOARD_UPLOADS; need = true; }
  function startRipple(y) { ripple = { t0: performance.now(), y: y }; need = true; }

  function upload(tex, src) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  }
  function pass(p, fb, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  function bindTex(p, name, unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u(name), unit);
  }

  function render(now) {
    const fxOn = !!(window.fx && window.fx.running);
    const flash = (window.fx && window.fx.flashLevel) || 0;
    let r = null;
    if (ripple) {
      const k = (now - ripple.t0) / 650;
      if (k >= 1) ripple = null;
      else r = k;
    }
    if (!A) return;
    const sampling = check.state === 'wait' && check.due(now);   // the self-check needs a freshly drawn frame: force one when a sample is due
    if (!need && !boardDirty && !fxOn && !fxWasRunning && r === null && !sampling) return;
    try {
      if (boardDirty > 0) { upload(texBoard, boardCanvas); boardDirty--; }   // stays > 0 for the next frame(s): see BOARD_UPLOADS
      if (fxOn || fxWasRunning) upload(texFx, fxCanvas);
    } catch (e) { fail('upload: ' + (e && e.message)); return; }   // e.g. tainted canvas when opened from file:// in Chrome: fall back to 2D
    fxWasRunning = fxOn; need = false;
    // bright pass
    pass(progBright, A.fb, A.w, A.h);
    bindTex(progBright, 'uBoard', 0, texBoard);
    bindTex(progBright, 'uFx', 1, texFx);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // blur H
    pass(progBlur, B.fb, B.w, B.h);
    bindTex(progBlur, 'uTex', 0, A.tex);
    gl.uniform2f(progBlur.u('uDir'), 1 / A.w, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // blur V
    pass(progBlur, A.fb, A.w, A.h);
    bindTex(progBlur, 'uTex', 0, B.tex);
    gl.uniform2f(progBlur.u('uDir'), 0, 1 / A.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // final
    pass(progFinal, null, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    bindTex(progFinal, 'uBoard', 0, texBoard);
    bindTex(progFinal, 'uFx', 1, texFx);
    bindTex(progFinal, 'uBloom', 2, A.tex);
    gl.uniform1f(progFinal.u('uBloomK'), 0.85);
    gl.uniform1f(progFinal.u('uFlash'), flash);
    gl.uniform1f(progFinal.u('uDpr'), dpr);
    gl.uniform1f(progFinal.u('uCA'), 0.004);
    gl.uniform1f(progFinal.u('uScan'), 0.035);
    gl.uniform1f(progFinal.u('uVig'), 0.38);
    gl.uniform2f(progFinal.u('uAspect'), W / H, 1);
    gl.uniform3f(progFinal.u('uRipple'), r === null ? 0 : 0.5, r === null ? 0 : 1 - ripple.y, r === null ? -1 : r * 1.1);
    gl.uniform1f(progFinal.u('uRippleAmp'), r === null ? 0 : 0.035 * (1 - r));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (sampling) selfCheck(now);   // must run in the same task as the draw: the drawing buffer is not preserved
  }

  // Runtime self-check: GL errors, a lost context, or a blank output while the source has content => tear the layer down and keep the
  // plain 2D look (the same state as ?nogl=1). Samples are rate-limited and judged over a time window by createSelfCheck().
  function selfCheck(now) {
    const err = gl.getError();
    if (err !== 0) { fail('glerror ' + err); return; }
    if (gl.isContextLost()) { fail('contextlost'); return; }
    const verdict = check.feed(outputCheck(), now);
    if (verdict === 'blank') fail('blank');
  }
  // Bright points of the source (the board + fx composite), as [x, y] on a 40x80 grid with y=0 at the bottom (GL orientation).
  function sourcePoints() {
    // 1. from a framebuffer we own (works where reading the 2D canvases gives zeros, e.g. WebKit)
    if (probe) {
      try {
        pass(progProbe, probe.fb, SMALL_W, SMALL_H);
        bindTex(progProbe, 'uBoard', 0, texBoard);
        bindTex(progProbe, 'uFx', 1, texFx);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const d = new Uint8Array(SMALL_W * SMALL_H * 4);
        gl.readPixels(0, 0, SMALL_W, SMALL_H, gl.RGBA, gl.UNSIGNED_BYTE, d);
        let seen = false;
        const pts = [];
        for (let y = 0; y < SMALL_H; y++) for (let x = 0; x < SMALL_W; x++) {
          const i = (y * SMALL_W + x) * 4;
          if (d[i + 3] !== 0) seen = true;
          if (pts.length < 24 && (x & 1) === 0 && (y & 1) === 0 && Math.max(d[i], d[i + 1], d[i + 2]) > 80) pts.push([x, y]);
        }
        if (seen) return { usable: true, pts: pts };
      } catch (e) { /* fall through */ }
    }
    // 2. the old way: draw the 2D canvases into a small 2D canvas and read that (returns zeros in some WebKit builds)
    try {
      if (!small) { small = document.createElement('canvas'); small.width = SMALL_W; small.height = SMALL_H; smallCtx = small.getContext('2d', { willReadFrequently: true }); }
      smallCtx.clearRect(0, 0, SMALL_W, SMALL_H);
      smallCtx.drawImage(boardCanvas, 0, 0, SMALL_W, SMALL_H);
      smallCtx.drawImage(fxCanvas, 0, 0, SMALL_W, SMALL_H);
      const d = smallCtx.getImageData(0, 0, SMALL_W, SMALL_H).data;
      let seen = false;
      const pts = [];
      for (let y = 0; y < SMALL_H; y++) for (let x = 0; x < SMALL_W; x++) {
        const i = (y * SMALL_W + x) * 4;
        if (d[i + 3] !== 0) seen = true;
        if (pts.length < 24 && (x & 1) === 0 && (y & 1) === 0 && d[i + 3] > 200 && Math.max(d[i], d[i + 1], d[i + 2]) > 80) pts.push([x, SMALL_H - 1 - y]);   // 2D row 0 = top: flip to GL
      }
      if (seen) return { usable: true, pts: pts };
    } catch (e) { /* unusable */ }
    return { usable: false, pts: [] };
  }
  // One sample. Returns 'ok' | 'blank' | 'nocontent' | 'unsupported' (see createSelfCheck).
  function outputCheck() {
    const src = sourcePoints();
    if (opts.forceBlank) return 'blank';   // ?glblank=1: always fail, even where the source cannot be read
    if (!src.usable) return 'unsupported';   // neither readback works: cannot judge, keep the layer
    if (!src.pts.length) return 'nocontent'; // nothing bright yet (title screen)
    const px = new Uint8Array(4);
    let lit = 0;
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);   // read the real drawing buffer (same task as the draw)
      for (const p of src.pts) {
        const gx = Math.min(W - 1, Math.floor((p[0] + 0.5) / SMALL_W * W)), gy = Math.min(H - 1, Math.max(0, Math.floor((p[1] + 0.5) / SMALL_H * H)));
        gl.readPixels(gx, gy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (Math.max(px[0], px[1], px[2]) >= 12) lit++;
      }
    } catch (e) { return 'unsupported'; }
    if (gl.getError() !== 0) return 'blank';
    return lit > 0 ? 'ok' : 'blank';
  }

  function fail(reason) {
    if (!post.active) return;
    post.reason = reason;
    lost = true;
    destroy();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (lost) return;
    try { render(now); } catch (e) { fail('exception: ' + (e && e.message)); }
  }

  function destroy() {
    cancelAnimationFrame(raf);
    const was = post.active;
    post.active = false;
    lost = true;
    if (out.parentNode) out.parentNode.removeChild(out);
    try { const ext = gl.getExtension && gl.getExtension('WEBGL_lose_context'); if (ext && !gl.isContextLost()) ext.loseContext(); } catch (e) { /* ignore */ }
    if (was && opts.onLost) opts.onLost(post.reason);
  }

  raf = requestAnimationFrame(loop);
  return post;
}
if (typeof module !== 'undefined') module.exports = { createPost: createPost, createSelfCheck: createSelfCheck, LOTRIS_SELFCHECK: LOTRIS_SELFCHECK };
