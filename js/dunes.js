/* Drifting dunes behind the intro panel: Werner's (1995) dune model, drawn as soft bands of the page colour.
   ------------------------------------------------------------------------------------------------------------
   - The model runs in a background worker (its source is the modelMain function below) and sends its slab
     heights a few times a second.
   - The page blurs them, keeps a running average over about a second (so the motion glides and the model's
     slab-by-slab jitter averages away), works out the relief shading per cell, and a WebGL 2 shader draws the
     field at full screen resolution: smooth B-spline heights, soft-edged bands of shade measured from the page
     colour, the field turned 40° so the wind comes from the upper left.
   - Dragging on open parts of the panel pours a little sand (with a mouse or pen; on touch screens a drag
     scrolls the page as usual).
   - It stops working whenever it can't be seen (hidden tab, scrolled away, covered by the next panel), and for
     people who ask for reduced motion it shows one still frame. Without WebGL 2 the panel just keeps its plain
     page colour.
   Settings were tuned on the "Ethan, over drifting dunes" demo page. */
(() => {
  const host = document.querySelector('.slide-intro');
  if (!host) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'dunes';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) return;
  /* Where the canvas lives: on wide screens (html.panels, js/slides.js) at the back of the intro panel, which
     holds the nav, so the sand runs up under the nav's band. Otherwise (narrow windows, phones) it is pinned
     to the screen behind the whole page (css: body > .dunes), and the whole site, see-through, scrolls up
     over it. */
  const root = document.documentElement;
  const pinned = () => !root.classList.contains('panels');
  /* pinned: the canvas's own box (it runs the full screen height, under the phone's bars), else the panel */
  const size = () => { if (!pinned()) return host.getBoundingClientRect(); const r = canvas.getBoundingClientRect(); return r.width ? r : { width: innerWidth, height: innerHeight }; };
  var dirty = true;   /* var: place() sets it before the drawing code below declares its other state */
  function place() { const b = pinned() ? document.body : host; if (canvas.parentNode !== b) { b.prepend(canvas); dirty = true; } }
  place();
  new MutationObserver(place).observe(root, { attributes: true, attributeFilter: ['class'] });
  root.classList.add('has-dunes');

  const S = { grid: 280, sand: 0.5, piles: true, jitter: 0.3, hop: 1, ps: 0.6, pn: 0.4, speed: 23,
              blur: 3, step: 0.13, soft: 0.35, warm: 120 };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SLAB = Math.tan(Math.PI / 6) / 2;
  const ROT = 40 * Math.PI / 180, RC = Math.cos(ROT), RS = Math.sin(ROT);
  const LIGHT = (() => { const az = -Math.PI * 3 / 4, el = Math.PI / 4; return [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)]; })();
  const LG = [RC * LIGHT[0] + RS * LIGHT[1], -RS * LIGHT[0] + RC * LIGHT[1], LIGHT[2]];   /* the light, in the turned grid's directions */

  /* ---- the model ------------------------------------------------------------------------------------- */
  function modelMain() {
    /* ---- Werner's dune model, run in a background worker ---------------------------------------------
       Heights are whole slabs. A slab is tan(30°)/2 of a cell length thick, so two slabs over one cell is
       the 30° angle of repose, and the 15° shadow line drops tan(15°)/slab ≈ 0.93 slabs per cell downwind.
       The grid wraps around at every edge; the wind blows toward +x. One "sweep" is one pick per cell.
       The page sends settings and commands; the worker sends back the heights after each batch of sweeps. */
    const SLAB = Math.tan(Math.PI / 6) / 2;
    const SHADOW = Math.tan(Math.PI / 12) / SLAB;
    const REPOSE = 2;

    let W = 200, H = 200, N = W * H, h = new Uint16Array(N), maxH = 0, sweeps = 0;
    let hop = 1, ps = 0.6, pn = 0.4, jitter = 0.3;
    /* a solid circle (the page's round photo): no sand inside it, nothing slides into it, a slab hopping into
       it stops against its windward side, and it shelters the cells downwind as a tall obstacle would */
    let obst = new Uint8Array(N), obstSpec = null, hasObst = false;
    const OBH = 30;   /* how tall it counts as, in slabs, for its wind shadow */
    function buildObst() {
        obst = new Uint8Array(N); hasObst = false;
        if (!obstSpec) return;
        const { cx, cy, r } = obstSpec, r2 = r * r;
        for (let dy = Math.floor(-r); dy <= Math.ceil(r); dy++) for (let dx = Math.floor(-r); dx <= Math.ceil(r); dx++) {
            const x = Math.floor(cx + dx), y = Math.floor(cy + dy);
            const ddx = x + 0.5 - cx, ddy = y + 0.5 - cy;
            if (ddx * ddx + ddy * ddy > r2) continue;
            const i = ((y % H + H) % H) * W + ((x % W + W) % W);
            obst[i] = 1; h[i] = 0; hasObst = true;
        }
    }
    let running = true, speed = 10, tickNo = 0, timer = 0, sendMs = 0, lastSend = 0;

    let seed = (Math.random() * 2 ** 32) >>> 0 || 1;
    const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };

    function inShadow(x, y) {
        const row = y * W, hx = h[row + x], top = hasObst ? Math.max(maxH, OBH) : maxH;
        for (let d = 1; d < W; d++) {
            const need = d * SHADOW;
            if (need > top - hx) return false;
            const xu = x - d < 0 ? x - d + W : x - d;
            if ((obst[row + xu] ? OBH : h[row + xu]) - hx >= need) return true;
        }
        return false;
    }

    /* after a slab lands: slide down the steepest drop while it's steeper than the angle of repose */
    function slideDown(x, y) {
        for (let guard = 0; guard < 4096; guard++) {
            const i = y * W + x;
            let best = -1, bh = h[i], bx = 0, by = 0;
            for (let k = 0; k < 4; k++) {
                const nx = (x + (k === 0 ? 1 : k === 1 ? -1 : 0) + W) % W, ny = (y + (k === 2 ? 1 : k === 3 ? -1 : 0) + H) % H, j = ny * W + nx;
                if (!obst[j] && h[j] < bh) { bh = h[j]; best = j; bx = nx; by = ny; }
            }
            if (best < 0 || h[i] - bh <= REPOSE) return;
            h[i]--; h[best]++; x = bx; y = by;
        }
    }
    /* after a slab is lifted: the highest neighbour slides into the hole while it's too steep */
    function slideIn(x, y) {
        for (let guard = 0; guard < 4096; guard++) {
            const i = y * W + x;
            let best = -1, bh = h[i], bx = 0, by = 0;
            for (let k = 0; k < 4; k++) {
                const nx = (x + (k === 0 ? 1 : k === 1 ? -1 : 0) + W) % W, ny = (y + (k === 2 ? 1 : k === 3 ? -1 : 0) + H) % H, j = ny * W + nx;
                if (!obst[j] && h[j] > bh) { bh = h[j]; best = j; bx = nx; by = ny; }
            }
            if (best < 0 || bh - h[i] <= REPOSE) return;
            h[best]--; h[i]++; x = bx; y = by;
        }
    }
    function drop(x, y) {
        const i = y * W + x;
        if (obst[i]) return;
        h[i]++; if (h[i] > maxH) maxH = h[i];
        slideDown(x, y);
    }
    function event() {
        const x = (rnd() * W) | 0, y = (rnd() * H) | 0, i = y * W + x;
        if (obst[i] || h[i] === 0 || inShadow(x, y)) return;
        h[i]--;
        slideIn(x, y);
        let cx = x;
        for (let guard = 0; guard < 100000; guard++) {
            const px = cx;
            cx += hop; if (cx >= W) cx -= W;
            const j = y * W + cx;
            if (obst[j]) { drop(px, y); return; }   /* hit the obstacle: stop against its windward side */
            if (inShadow(cx, y) || rnd() < (h[j] > 0 ? ps : pn)) {
                let yy = jitter && rnd() < jitter ? (y + (rnd() < .5 ? 1 : H - 1)) % H : y;
                if (obst[yy * W + cx]) yy = y;
                drop(cx, yy); return;
            }
        }
    }
    function sweep(n) {
        for (let s = 0; s < n; s++) { for (let e = 0; e < N; e++) event(); sweeps++; }
        let m = 0; for (let i = 0; i < N; i++) if (h[i] > m) m = h[i]; maxH = m;
    }

    /* starting sand: spread evenly, or heaped into separate piles on bare ground (piles are where barchans
       come from; an even sprinkle with little sand just merges into long walls) */
    function gauss() { return Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()); }
    function seedSand(size, mean, piles) {
        W = H = size; N = W * H; h = new Uint16Array(N); maxH = 0; sweeps = 0;
        buildObst();
        const total = Math.round(mean * N);
        if (!piles) { for (let k = 0; k < total; k++) drop((rnd() * W) | 0, (rnd() * H) | 0); return; }
        const vol = 520, count = Math.max(1, Math.round(total / vol)), sig = 4.5;
        for (let c = 0; c < count; c++) {
            const px = rnd() * W, py = rnd() * H;
            for (let k = 0; k < vol; k++) drop(((Math.round(px + gauss() * sig) % W) + W) % W, ((Math.round(py + gauss() * sig) % H) + H) % H);
        }
    }
    /* a soft brush: sand falls in a bell-shaped spread around the pointer, densest in the middle and thinning
       smoothly to nothing (no hard rim), so a pour lands as a soft mound and a drag leaves a smooth ridge */
    function pour(fx, fy) {
        /* a thin, wide veil per pour: drags build sand up gradually instead of dropping heaps into the dunes */
        const px = fx * W, py = fy * H, sig = Math.max(1.5, W / 110);
        const n = Math.round(sig * sig * 4);
        for (let k = 0; k < n; k++) {
            const x = Math.floor(px + gauss() * sig), y = Math.floor(py + gauss() * sig);
            drop((x % W + W) % W, (y % H + H) % H);
        }
    }

    function send(cause) {
        let bare = 0, sum = 0;
        for (let i = 0; i < N; i++) { if (h[i] === 0) bare++; sum += h[i]; }
        const copy = h.slice();
        postMessage({ type: 'frame', W, H, h: copy, maxH, sweeps, bare: bare / N, mean: sum / N, cause }, [copy.buffer]);
    }

    /* speed 1..40: the slow end runs one sweep every few ticks, the rest run (speed − 3) sweeps per tick */
    /* the same average speed as before (speed − 3 sweeps every 16 ms, or one every few ticks at the slow end),
       but done one sweep at a time in short slices, so a pour or any other message waits a few ms at most
       instead of for a whole batch */
    let owed = 0, lastTick = 0;
    const rate = () => 0.5 * Math.pow(2, (speed - 1) / 4);   /* sweeps per second: 0.5 at 1, doubling every 4 steps, ~430 at 40 */
    function tick() {
        timer = 0;
        if (!running) { lastTick = 0; return; }
        const now = performance.now();
        if (lastTick) owed = Math.min(owed + (now - lastTick) / 1000 * rate(), 4);
        lastTick = now;
        let did = 0;
        while (owed >= 1 && (did === 0 || performance.now() - now < 8)) { sweep(1); owed--; did++; }
        if (did) { const t = Date.now(); if (t - lastSend >= sendMs) { lastSend = t; send(); } }
        timer = setTimeout(tick, owed >= 1 ? 0 : 6);
    }
    function wake() { if (running && !timer) timer = setTimeout(tick, 0); }

    self.onmessage = e => {
        const m = e.data;
        switch (m.type) {
            case 'rules': hop = m.hop; ps = m.ps; pn = m.pn; jitter = m.jitter; break;
            case 'speed': speed = m.speed; break;
            case 'sendEvery': sendMs = m.ms; break;
            case 'obstacle': obstSpec = m.spec; buildObst(); send(); break;
            case 'run': running = m.running; if (running) wake(); break;
            case 'reset': seedSand(m.size, m.sand, m.piles); if (m.warm) sweep(m.warm); send(); wake(); break;
            case 'step': sweep(1); send(); break;
            case 'sweep': sweep(m.n); send(); break;
            case 'pour': pour(m.x, m.y); send('pour'); break;
        }
    };

  }
  let worker;
  try { worker = new Worker(URL.createObjectURL(new Blob(['(' + modelMain.toString() + ')()'], { type: 'text/javascript' }))); }
  catch (err) { canvas.remove(); document.documentElement.classList.remove('has-dunes'); return; }
  const tell = m => worker.postMessage(m);

  let W = 0, H = 0, h = new Uint16Array(0), fresh = false, urgent = false;
  worker.onmessage = e => {
    const m = e.data; if (m.type !== 'frame') return;
    W = m.W; H = m.H; h = m.h; fresh = true;
    if (m.cause === 'pour') urgent = true;
  };

  /* ---- blur (wraps like the field) ------------------------------------------------------------------- */
  let f = new Float32Array(0), tmp = new Float32Array(0);
  const kernel = (() => { const r = Math.ceil(S.blur * 3), k = []; let s = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * S.blur * S.blur)); k.push(v); s += v; } return k.map(v => v / s); })();
  function blurField() {
    const n = W * H; if (f.length !== n) { f = new Float32Array(n); tmp = new Float32Array(n); }
    const r = (kernel.length - 1) / 2;
    for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) { let xx = x + k; if (xx < 0) xx += W; else if (xx >= W) xx -= W; a += h[row + xx] * kernel[k + r]; } tmp[row + x] = a; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let k = -r; k <= r; k++) { let yy = y + k; if (yy < 0) yy += H; else if (yy >= H) yy -= H; a += tmp[yy * W + x] * kernel[k + r]; } f[y * W + x] = a; }
  }

  /* ---- the shader ------------------------------------------------------------------------------------ */
  const vs = `#version 300 es
      in vec2 pos; void main() { gl_Position = vec4(pos, 0.0, 1.0); }`;
    const fs = `#version 300 es
      precision highp float;
      uniform sampler2D uH;        // blended heights, in slabs (R16F, linear filtering, wraps)
      uniform sampler2D uShade;    // 1 where the wind shadow falls (R8)
      uniform sampler2D uRel;      // relief shading per cell, worked out on the CPU (R16F)
      uniform vec2 uSize;          // grid size in cells
      uniform vec2 uView;          // canvas size in px
      uniform float uCell;         // px per cell
      uniform vec2 uOff;           // the view's centre in px
      uniform vec2 uRot;           // cos, sin of the turn
      uniform float uInterval, uTop, uDpr, uRelief, uShowShadow, uSoft;
      out vec4 o;
      const vec3 FLOOR = vec3(239., 237., 233.) / 255.;
      const vec3 SAND_LO = vec3(243., 242., 238.) / 255.;
      const vec3 SAND_HI = vec3(252., 251., 249.) / 255.;
      const vec3 LIGHT = vec3(-0.5, -0.5, 0.70710678);
      const float SLAB = 0.28867513;  // tan(30°)/2 of a cell
      vec4 cubic(float v) {
        vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v, s = n * n * n;
        float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x, w = 6.0 - x - y - z;
        return vec4(x, y, z, w) * (1.0 / 6.0);
      }
      /* cubic B-spline from 4 bilinear reads (GPU Gems 2, ch. 20); p is in texels, centres at +0.5 */
      float splineAt(sampler2D t, vec2 p) {
        vec2 tc = p - 0.5, f = fract(tc); tc -= f;
        vec4 xc = cubic(f.x), yc = cubic(f.y);
        vec4 c = tc.xxyy + vec2(-0.5, 1.5).xyxy;
        vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
        vec4 off = (c + vec4(xc.yw, yc.yw) / s) / uSize.xxyy;
        float s0 = texture(t, off.xz).r, s1 = texture(t, off.yz).r, s2 = texture(t, off.xw).r, s3 = texture(t, off.yw).r;
        float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
        return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
      }
      float heightAt(vec2 p) { return splineAt(uH, p); }
      float lineMask(float v, float width) {
        float fw = fwidth(v);
        float d = abs(fract(v + 0.5) - 0.5) / max(fw, 1e-5);
        /* where lines crowd closer than ~2px (steep slip faces) they fade, instead of merging into a smear */
        return clamp(width * 0.5 + 0.5 - d, 0.0, 1.0) * clamp(1.6 - fw * 2.2, 0.0, 1.0);
      }
      void main() {
        vec2 px = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y);   // y down, like the grid
        vec2 d = (px - uOff) / uCell;                                // from the centre, in cells
        vec2 p = uSize * 0.5 + vec2(uRot.x * d.x + uRot.y * d.y, -uRot.y * d.x + uRot.x * d.y);   // turned into the grid
        float h = heightAt(p);
        /* bare floor below half a slab, then sand from pale to paler as it rises */
        float sandy = smoothstep(0.0, 3.0, h);   // sand fades in from the ground colour over ~3 slabs, so thin layers have no edge
        vec3 col = mix(FLOOR, mix(SAND_LO, SAND_HI, clamp(h / uTop, 0.0, 1.0)), sandy);
        if (uRelief > 0.5) {
          /* the shading is worked out per cell on the CPU in full precision and only blended here: taking
             slopes on the GPU magnifies its low-precision texture blending into a faint grid on steep faces */
          col *= splineAt(uRel, p);
        }
        if (uShowShadow > 0.5) {
          float s = texture(uShade, p / uSize).r;
          col *= mix(vec3(1.0), vec3(0.9, 0.89, 0.865), s);
        }
        /* solid shapes: the final colour's lightness is stepped into bands, and each band is filled with one
           flat shade, so areas shaded alike (slip faces, the wind shadow, sunlit slopes) become shapes of
           their own, with no outlines. Band edges are blended across one pixel, so they stay smooth. */
        /* bands are measured from the ground colour, on a square-root scale: small steps just above and
           below the ground's shade, getting wider into the deep shadow, so shapes ease away from the base
           colour. Flat ground sits in the middle of its band and keeps its exact colour. */
        float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float base = dot(FLOOR, vec3(0.2126, 0.7152, 0.0722));
        float dl = lum - base, s = sign(dl) * sqrt(max(abs(dl) - 0.006, 0.0));   // tiny bumps stay the ground colour
        /* soft-edged bands: band k is centred on k steps from the ground, and each edge blends across
           uSoft of a band's width (never less than a pixel), so small changes in height shift colour a
           little instead of flipping whole pixels from one band to the next */
        float q = s / uInterval, u = q + 0.5, i = floor(u), f = u - i;
        float hw = max(uSoft * 0.5, fwidth(q));
        float band = i + smoothstep(1.0 - hw, 1.0 + hw, f) - (1.0 - smoothstep(-hw, hw, f));
        float sc = band * uInterval;
        float bandLum = base + sign(sc) * sc * sc;
        col *= bandLum / max(lum, 1e-4);
        o = vec4(min(col, vec3(1.0)), 1.0);
      }`;
  const compile = (type, s) => { const sh = gl.createShader(type); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = gl.createProgram();
  gl.attachShader(pr, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(pr, 0, 'pos'); gl.linkProgram(pr);
  const U = {}; for (const n of ['uH', 'uShade', 'uRel', 'uSoft', 'uSize', 'uView', 'uCell', 'uOff', 'uRot', 'uInterval', 'uTop', 'uDpr', 'uRelief', 'uShowShadow']) U[n] = gl.getUniformLocation(pr, n);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const mkTex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); return t; };
  const texH = mkTex(), texR = mkTex(), texS = mkTex();
  gl.bindTexture(gl.TEXTURE_2D, texS); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  const toHalf = v => { f32[0] = v; const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112, m = x & 0x7fffff; if (e <= 0) return sign; if (e >= 31) return sign | 0x7c00; return sign | (e << 10) | (m >>> 13); };
  let half = new Uint16Array(0), halfR = new Uint16Array(0);
  function upload(tex, field, buf) {
    for (let i = 0; i < field.length; i++) buf[i] = toHalf(field[i]);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, W, H, 0, gl.RED, gl.HALF_FLOAT, buf);
  }

  /* ---- what's shown: a running average of the model's frames ----------------------------------------- */
  let target = new Float32Array(0), shown = new Float32Array(0), rel = new Float32Array(0), top = 6, snap = true, quick = [], lastT = 0;
  function arrive() {
    blurField();
    if (shown.length !== f.length || snap) { target = new Float32Array(f); shown = new Float32Array(f); rel = new Float32Array(f.length); half = new Uint16Array(f.length); halfR = new Uint16Array(f.length); snap = false; }
    else target.set(f);
    /* the colour scale's top: a high percentile of the sand's heights, eased slowly (a poured heap can't move it) */
    const samp = []; for (let k = 0; k < 3000; k++) { const v = f[(Math.random() * f.length) | 0]; if (v > 0.5) samp.push(v); }
    samp.sort((a, b) => a - b);
    top += (Math.max(6, samp.length > 20 ? samp[Math.floor(samp.length * 0.95)] : 6) - top) * 0.05;
  }
  function fit() {
    const r = size(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), hh = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    return dpr;
  }
  function draw(now) {
    const dpr = fit();
    const dt = Math.min(0.1, lastT ? (now - lastT) / 1000 : 0.033); lastT = now;
    const a = reduce ? 1 : 1 - Math.exp(-dt / 0.8), aFast = 1 - Math.exp(-dt / 0.06);
    let left = 0;
    for (let i = 0; i < shown.length; i++) { const d = target[i] - shown[i]; shown[i] += d * a; if (d > left || -d > left) left = d < 0 ? -d : d; }
    /* near a recent pour, catch up faster: strongest at the pointer, fading with distance and time (no edge) */
    quick = quick.filter(q => q.until > now);
    for (const q of quick) {
      const R = q.r, r2 = R * R, s2 = 2 * (R / 2.6) * (R / 2.6), tw = Math.min(1, (q.until - now) / 400);
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const dd = dx * dx + dy * dy; if (dd > r2) continue;
        const i = ((q.y + dy + H) % H) * W + ((q.x + dx + W) % W), d = target[i] - shown[i];
        shown[i] += d * Math.exp(-dd / s2) * tw * (aFast - a) / (1 - a);
      }
    }
    if (quick.length) left = Math.max(left, 0.02);
    /* relief shading per cell, in full precision (blending it on the GPU stays smooth; slopes taken there don't) */
    const k = SLAB * 2.2 / 2;
    for (let y = 0; y < H; y++) { const yu = (y - 1 + H) % H, yd = (y + 1) % H; for (let x = 0; x < W; x++) {
      const xl = (x - 1 + W) % W, xr = (x + 1) % W, gx = (shown[y * W + xr] - shown[y * W + xl]) * k, gy = (shown[yd * W + x] - shown[yu * W + x]) * k;
      rel[y * W + x] = 1 + 0.3 * (Math.max(0, (-gx * LG[0] - gy * LG[1] + LG[2]) / Math.hypot(gx, gy, 1)) - LG[2]); } }
    upload(texH, shown, half); upload(texR, rel, halfR);
    const cw = canvas.width, ch = canvas.height, cell = Math.max(cw / W, ch / H);
    gl.viewport(0, 0, cw, ch); gl.useProgram(pr);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texH); gl.uniform1i(U.uH, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texS); gl.uniform1i(U.uShade, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texR); gl.uniform1i(U.uRel, 2);
    gl.uniform2f(U.uSize, W, H); gl.uniform2f(U.uView, cw, ch); gl.uniform1f(U.uCell, cell);
    gl.uniform2f(U.uOff, cw / 2, ch / 2); gl.uniform2f(U.uRot, RC, RS);
    gl.uniform1f(U.uInterval, S.step); gl.uniform1f(U.uTop, top); gl.uniform1f(U.uDpr, dpr);
    gl.uniform1f(U.uRelief, 1); gl.uniform1f(U.uShowShadow, 0); gl.uniform1f(U.uSoft, S.soft);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
    if (hover) sampleUnderPointer();
    return left > 0.01;
  }

  /* ---- the dot cursor stays visible: it is the sand's darkest shadow colour (#cac9c7), so over the darkest
     shadows it would vanish. Right after each draw, read the one pixel under the pointer and switch the dot to
     white (html.dune-dot-light) while the contrast with the grey dot is too low; two thresholds (1.2 to go
     white, 1.3 to come back) keep it from flickering at the edge of a shadow. */
  const lum = (r, g, b) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const DOT = lum(0xca, 0xc9, 0xc7), px = new Uint8Array(4);
  let hover = null, dotLight = false;
  function sampleUnderPointer() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || hover.x < r.left || hover.x >= r.right || hover.y < r.top || hover.y >= r.bottom) return;
    const x = Math.floor((hover.x - r.left) * canvas.width / r.width), y = canvas.height - 1 - Math.floor((hover.y - r.top) * canvas.height / r.height);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const L = lum(px[0], px[1], px[2]), contrast = (Math.max(L, DOT) + 0.05) / (Math.min(L, DOT) + 0.05);
    const light = dotLight ? contrast < 1.3 : contrast < 1.2;
    if (light !== dotLight) { dotLight = light; document.documentElement.classList.toggle('dune-dot-light', light); }
  }
  /* follow a mouse or pen over the sand; a move asks for a redraw so the sample stays current even when the
     sand is at rest (drawing is capped at 30 frames a second anyway) */
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom) { hover = { x: e.clientX, y: e.clientY }; dirty = true; }
    else hover = null;
  }, { passive: true });

  /* ---- only while it can be seen ---------------------------------------------------------------------- */
  let visible = true;
  const header = document.querySelector('.scene-header');
  function checkVisible() {
    if (document.hidden) return false;
    if (pinned()) return true;                       /* the background of the whole page, always in view */
    const r = host.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
    /* covered by the next panel or section? sample a few points of the panel that are on screen */
    const ys = [Math.max(r.top, 0) + 8, Math.min(r.bottom, innerHeight) - 8, (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2];
    const xs = [r.left + 8, r.right - 8];
    for (const y of ys) for (const x of xs) { const el = document.elementFromPoint(x, y); if (el && host.contains(el)) return true; }
    return false;
  }
  let running = null;
  function applyRun() {
    const want = !reduce && visible;
    if (want !== running) { running = want; tell({ type: 'run', running: want }); }
  }
  function poll() { const v = checkVisible(); if (v !== visible) { visible = v; applyRun(); } }
  setInterval(poll, 400);
  document.addEventListener('visibilitychange', poll);
  addEventListener('scroll', () => { if (!visible) poll(); }, { passive: true });

  let blending = false, lastDraw = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!W || !visible) return;
    if (now - lastDraw < 32 && !urgent) return;
    if (fresh) { fresh = false; arrive(); blending = true; }
    urgent = false;
    if (blending || dirty) { dirty = false; lastDraw = now; blending = draw(now); }
  }
  addEventListener('resize', () => { dirty = true; });

  /* ---- pouring sand (mouse or pen only) --------------------------------------------------------------- */
  function toGrid(cx, cy) {
    const r = canvas.getBoundingClientRect(), cell = Math.max(r.width / W, r.height / H);
    const dx = (cx - r.left - r.width / 2) / cell, dy = (cy - r.top - r.height / 2) / cell;
    return { x: ((W / 2 + RC * dx + RS * dy) % W + W) % W, y: ((H / 2 - RS * dx + RC * dy) % H + H) % H };
  }
  let pouring = false, lastPour = 0;
  function pour(e) {
    const now = performance.now(); if (now - lastPour < 8) return; lastPour = now;
    const g = toGrid(e.clientX, e.clientY);
    tell({ type: 'pour', x: Math.min(.999, g.x / W), y: Math.min(.999, g.y / H) });
    quick.push({ x: Math.floor(g.x), y: Math.floor(g.y), r: Math.ceil(Math.max(1.5, W / 110) * 3 + S.blur * 3 + 2), until: now + 900 });
  }
  /* open sand: the canvas itself, empty parts of the intro panel, or (when pinned) the header outside the nav */
  const openGround = t => t === canvas || (host.contains(t) && !t.closest('a, button, input, label, .header-photo, .intro-text, .scene-header'))
                          || (pinned() && !!header && header.contains(t) && !t.closest('nav, a, button'))
                          || (pinned() && (t.id === 'main-content' || t.classList.contains('slide')));   /* empty parts of any section */
  if (!reduce) {
    document.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button !== 0 || !openGround(e.target) || !W) return;
      pouring = true; canvas.setPointerCapture(e.pointerId); document.documentElement.classList.add('pouring'); lastPour = 0; pour(e); e.preventDefault();
    });
    canvas.addEventListener('pointermove', e => { if (pouring) pour(e); });
    const stopPour = () => { pouring = false; document.documentElement.classList.remove('pouring'); };
    addEventListener('pointerup', stopPour); addEventListener('pointercancel', stopPour);
  }

  /* ---- start --------------------------------------------------------------------------------------------- */
  tell({ type: 'rules', hop: S.hop, ps: S.ps, pn: S.pn, jitter: S.jitter });
  tell({ type: 'speed', speed: S.speed });
  tell({ type: 'sendEvery', ms: 120 });
  visible = checkVisible(); applyRun();
  /* about 5 CSS pixels per cell, so the dunes are the same size on a phone as on a wide screen (and a phone does less work) */
  { const r = size(); S.grid = Math.max(140, Math.min(280, Math.round(Math.max(r.width, r.height) / 5))); }
  tell({ type: 'reset', size: S.grid, sand: S.sand, piles: S.piles, warm: reduce ? 300 : S.warm });
  requestAnimationFrame(frame);
})();
