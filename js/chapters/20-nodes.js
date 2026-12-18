(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;
  const f2 = (v) => UI.f(v, 2);
  const v3 = (p) => `(${p.map(f2).join(', ')})`;

  // Blender's socket colours: vector = purple, float = grey, colour = yellow, shader = green
  const SOCK = { vec: '#6363c7', float: '#a1a1a1', col: '#c7c729', sh: '#4fcf6a' };
  const RAMPS = {
    orange: [[38, 22, 10], [255, 166, 77]],
    bw: [[12, 12, 12], [236, 236, 236]],
    ice: [[16, 42, 70], [196, 232, 255]],
    moss: [[24, 44, 16], [170, 214, 92]],
  };
  const sw = (k) => `<i class="ramp-sw" style="background:linear-gradient(90deg,rgb(${RAMPS[k][0]}),rgb(${RAMPS[k][1]}))"></i>`;
  const node = (title, sub, sock, val) =>
    `<div class="nd"><div class="nd-h">${title}${sub ? ` <span>· ${sub}</span>` : ''}</div><div class="nd-v"><i class="sk" style="background:${SOCK[sock]}"></i>${val}</div></div>`;

  // ---- the textures, as plain functions of a 3D vector (same spirit as Blender's)
  function texFac(tex, q, detail) {
    if (tex === 'checker') return (Math.floor(q[0] * 4) + Math.floor(q[1] * 4) + Math.floor(q[2] * 4)) & 1;
    if (tex === 'wave') return 0.5 + 0.5 * Math.sin(2 * Math.PI * (q[0] * 3) + detail * 1.6 * Noise.fbm(q[0] * 2, q[1] * 2, q[2] * 2, 3));
    if (tex === 'noise') return clamp(0.5 + 0.75 * Noise.fbm(q[0] * 3, q[1] * 3, q[2] * 3, detail + 1), 0, 1);
    // Voronoi F1: distance to the nearest of one random point per grid cell
    const x = q[0] * 4, y = q[1] * 4, z = q[2] * 4, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let best = 9;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const cx = X + i, cy = Y + j, cz = Z + k;
          const dx = cx + Noise.hash3(cx, cy, cz, 1) - x, dy = cy + Noise.hash3(cx, cy, cz, 2) - y, dz = cz + Noise.hash3(cx, cy, cz, 3) - z;
          best = Math.min(best, dx * dx + dy * dy + dz * dz);
        }
    return clamp(Math.sqrt(best), 0, 1);
  }

  // ------------------------------------------------------------------ widget: follow one pixel through a node tree
  function nodeLab(el) {
    const w = UI.frame(el, { aspect: 0.8, hint: { en: 'hover to trace a pixel · drag to turn', mn: 'хулганаар пиксел мөшгөх · чирж эргүүлэх', ja: 'ホバーでピクセルを追跡・ドラッグで回転' } });
    const st = { coord: 'gen', scale: 1, rot: 0, tex: 'noise', detail: 2, a: 0.3, b: 0.7, constant: false, ramp: 'orange' };
    let spin = 0.5, dirty = true, hover = null, lastKey = '';
    const set = (k) => (v) => ((st[k] = v), (dirty = true));
    UI.seg(w.controls, { label: 'Texture Coordinate', options: [['gen', 'Generated'], ['obj', 'Object'], ['uv', 'UV']], value: st.coord, onChange: set('coord') });
    UI.slider(w.controls, { label: 'Mapping · Scale', min: 0.25, max: 6, step: 0.05, value: 1, onInput: set('scale') });
    UI.slider(w.controls, { label: 'Mapping · Rotation Z', min: -180, max: 180, step: 1, digits: 0, unit: '°', value: 0, onInput: (v) => ((st.rot = v * DEG), (dirty = true)) });
    UI.seg(w.controls, { label: { en: 'Texture node', mn: 'Текстур зангилаа', ja: 'テクスチャノード' }, options: [['checker', 'Checker'], ['wave', 'Wave'], ['noise', 'Noise'], ['voronoi', 'Voronoi']], value: st.tex, onChange: set('tex') });
    UI.slider(w.controls, { label: 'Detail', min: 0, max: 6, step: 1, digits: 0, value: st.detail, onInput: set('detail') });
    const sa = UI.slider(w.controls, { label: { en: 'ColorRamp · stop A', mn: 'ColorRamp · A цэг', ja: 'ColorRamp・ストップA' }, min: 0, max: 1, value: st.a, onInput: (v) => ((st.a = Math.min(v, st.b - 0.01)), sa.set(st.a), (dirty = true)) });
    const sb = UI.slider(w.controls, { label: { en: 'ColorRamp · stop B', mn: 'ColorRamp · B цэг', ja: 'ColorRamp・ストップB' }, min: 0, max: 1, value: st.b, onInput: (v) => ((st.b = Math.max(v, st.a + 0.01)), sb.set(st.b), (dirty = true)) });
    UI.seg(w.controls, { label: { en: 'Ramp colours', mn: 'Ramp-ийн өнгө', ja: 'ランプの色' }, options: Object.keys(RAMPS).map((k) => [k, sw(k)]), value: st.ramp, onChange: set('ramp') });
    UI.toggle(w.controls, { label: { en: 'Interpolation: Constant (hard steps)', mn: 'Interpolation: Constant (хурц шат)', ja: '補間：Constant（くっきり段差）' }, onChange: set('constant') });

    const LIGHT = V3.norm([-0.5, -0.75, 0.6]);
    // one shading point, all the way through the tree
    function evalPx(px, py) {
      const r2 = px * px + py * py;
      if (r2 >= 1) return null;
      const wp = [px, -Math.sqrt(1 - r2), py]; // front of a unit sphere, seen from −Y
      const c = Math.cos(-spin), s = Math.sin(-spin);
      const op = [wp[0] * c - wp[1] * s, wp[0] * s + wp[1] * c, wp[2]];
      let co;
      if (st.coord === 'gen') co = op.map((v) => (v + 1) / 2);
      else if (st.coord === 'obj') co = op;
      else co = [Math.atan2(op[1], op[0]) / (2 * Math.PI) + 0.5, 0.5 + Math.asin(clamp(op[2], -1, 1)) / Math.PI, 0];
      const cr = Math.cos(st.rot), sr = Math.sin(st.rot), sx = co[0] * st.scale, sy = co[1] * st.scale;
      const m = [sx * cr - sy * sr, sx * sr + sy * cr, co[2] * st.scale];
      const fac = texFac(st.tex, m, st.detail);
      const t = st.constant ? (fac >= st.b ? 1 : 0) : clamp((fac - st.a) / (st.b - st.a), 0, 1);
      const [c0, c1] = RAMPS[st.ramp];
      const col = c0.map((x, i) => x + (c1[i] - x) * t);
      const k = 0.2 + 0.85 * Math.max(0, V3.dot(wp, LIGHT));
      return { co, m, fac, t, col, k };
    }
    const N = 200, buf = h('canvas', { width: N, height: N }), bctx = buf.getContext('2d'), img = bctx.createImageData(N, N);
    const R = 0.86; // sphere radius as a fraction of the half-size
    function render() {
      const d = img.data;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const e = evalPx(((i + 0.5) / N * 2 - 1) / R, -((j + 0.5) / N * 2 - 1) / R), o = (j * N + i) * 4;
          if (!e) {
            d[o + 3] = 0;
            continue;
          }
          d[o] = Math.min(255, e.col[0] * e.k);
          d[o + 1] = Math.min(255, e.col[1] * e.k);
          d[o + 2] = Math.min(255, e.col[2] * e.k);
          d[o + 3] = 255;
        }
      bctx.putImageData(img, 0, 0);
    }
    const box2 = () => {
      const s = Math.min(w.g.w, w.g.h) * 0.96;
      return { x: (w.g.w - s) / 2, y: (w.g.h - s) / 2, s };
    };
    const toSphere = (x, y) => {
      const b = box2();
      return [((x - b.x) / b.s * 2 - 1) / R, -((y - b.y) / b.s * 2 - 1) / R];
    };
    let lx = 0;
    UI.pointer(w.canvas, {
      down: (x) => (lx = x),
      drag: (x, y) => ((spin += (x - lx) * 0.012), (lx = x), (hover = toSphere(x, y)), (dirty = true)),
      hover: (x, y) => (hover = toSphere(x, y)),
      leave: () => (hover = null),
    });

    APP.anim(el, () => {
      if (dirty) render();
      const g = w.g, ctx = g.ctx, b = box2();
      g.begin(C.bg);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(buf, b.x, b.y, b.s, b.s);
      let tp = hover && hover[0] * hover[0] + hover[1] * hover[1] < 1 ? hover : [-0.3, 0.35];
      const sxp = b.x + ((tp[0] * R + 1) / 2) * b.s, syp = b.y + ((-tp[1] * R + 1) / 2) * b.s;
      UI.draw.dot(ctx, sxp, syp, 6, null, '#fff');
      UI.draw.dot(ctx, sxp, syp, 1.8, '#fff');
      const key = tp.join() + JSON.stringify(st) + spin;
      if (key !== lastKey || dirty) {
        lastKey = key;
        const e = evalPx(tp[0], tp[1]);
        const texName = { checker: 'Checker Texture', wave: 'Wave Texture', noise: 'Noise Texture', voronoi: 'Voronoi Texture · F1' }[st.tex];
        const coordName = { gen: 'Generated', obj: 'Object', uv: 'UV' }[st.coord];
        const swc = `<i class="sk big" style="background:rgb(${e.col.map(Math.round)})"></i>`;
        w.readout.innerHTML = `<div class="nchain">
          ${node('Texture Coordinate', coordName, 'vec', v3(e.co))}
          ${node('Mapping', `S ${f2(st.scale)} · R ${Math.round(st.rot / DEG)}°`, 'vec', v3(e.m))}
          ${node(texName, 'Fac', 'float', f2(e.fac))}
          ${node('ColorRamp', `t = ${f2(e.t)}`, 'col', swc + `rgb(${e.col.map(Math.round).join(', ')})`)}
          ${node('Principled BSDF', 'Base Color', 'sh', '→ Material Output')}</div>
          <div class="calc wrap muted">${L({ en: `The same five steps run for every one of the ${N * N} pixels, every frame.`, mn: `Яг ижил таван алхам ${N * N} пиксел бүрт, кадр бүрт ажилладаг.`, ja: `同じ5ステップが ${N * N} 個のピクセルそれぞれで、毎フレーム実行されます。` })}</div>`;
      }
      dirty = false;
    });
  }

  // ------------------------------------------------------------------ widget: Math nodes are functions
  const OPS = {
    mul: { name: 'Multiply', f: (x, b) => x * b, B: [0, 4, 2], eq: 'x × B' },
    add: { name: 'Add', f: (x, b) => x + b, B: [-1, 1, 0.3], eq: 'x + B' },
    pow: { name: 'Power', f: (x, b) => Math.pow(Math.max(0, x), b), B: [0.1, 5, 2.2], eq: 'x <sup>B</sup>' },
    mod: { name: 'Floored Modulo', f: (x, b) => x - b * Math.floor(x / b), B: [0.05, 1, 0.25], eq: 'x mod B' },
    sin: { name: 'Sine', f: (x, b) => Math.sin(x * b * 2 * Math.PI), B: [0.5, 6, 2], eq: 'sin(2π · B · x)' },
    snap: { name: 'Snap', f: (x, b) => Math.floor(x / b) * b, B: [0.05, 0.5, 0.2], eq: 'floor(x / B) · B' },
    map: { name: 'Map Range', f: (x, b, c) => (x - b) / (c - b || 1e-6), B: [0, 1, 0.3], Cc: [0, 1, 0.7], eq: '(x − From Min) / (From Max − From Min)' },
    smooth: { name: 'Map Range · Smooth Step', f: (x, b, c) => smoothstep(clamp((x - b) / (c - b || 1e-6), 0, 1)), B: [0, 1, 0.3], Cc: [0, 1, 0.7], eq: 'smoothstep((x − From Min) / (From Max − From Min))' },
  };
  function valueLab(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'hover the graph', mn: 'графикийн дээгүүр хулганаа аваач', ja: 'グラフにホバー' } });
    let op = 'mul', B = 2, Cv = 0.7, clampOut = false, src = 'grad', hx = null, dirty = true;
    UI.seg(w.controls, { label: { en: 'Input', mn: 'Оролт', ja: '入力' }, options: [['grad', 'Gradient (x)'], ['noise', 'Noise']], value: src, onChange: (v) => ((src = v), (dirty = true)) });
    UI.seg(w.controls, { label: { en: 'Node', mn: 'Зангилаа', ja: 'ノード' }, options: Object.keys(OPS).map((k) => [k, OPS[k].name]), value: op, onChange: (v) => ((op = v), buildParams(), (dirty = true)) });
    const params = h('div');
    w.controls.append(params);
    UI.toggle(w.controls, { label: 'Clamp', onChange: (v) => ((clampOut = v), (dirty = true)) });
    function buildParams() {
      params.innerHTML = '';
      const o = OPS[op];
      B = o.B[2];
      UI.slider(params, { label: o.Cc ? 'From Min' : 'B', min: o.B[0], max: o.B[1], step: 0.01, value: B, onInput: (v) => ((B = v), (dirty = true)) });
      if (o.Cc) {
        Cv = o.Cc[2];
        UI.slider(params, { label: 'From Max', min: o.Cc[0], max: o.Cc[1], step: 0.01, value: Cv, onInput: (v) => ((Cv = v), (dirty = true)) });
      }
    }
    buildParams();
    const F = (x) => {
      const y = OPS[op].f(x, B, Cv);
      return clampOut ? clamp(y, 0, 1) : y;
    };
    const srcVal = (u, v) => (src === 'grad' ? u : clamp(0.5 + 0.8 * Noise.fbm(u * 4, v * 1.2, 0.5, 4), 0, 1));
    UI.pointer(w.canvas, { hover: (x) => (hx = x), drag: (x) => (hx = x), leave: () => (hx = null) });
    let strips = null;
    function layout() {
      const W = w.g.w, H = w.g.h;
      const x0 = 34, x1 = W - 12, sh = Math.max(18, H * 0.09);
      return { W, H, x0, x1, top: [8, 8 + sh], bot: [H - 8 - sh, H - 8], gy0: 8 + sh + 20, gy1: H - 8 - sh - 20 };
    }
    function buildStrips(Lo) {
      const cols = Math.max(2, Math.round(Lo.x1 - Lo.x0)), rows = 24;
      const mk = (fn) => {
        const cv = h('canvas', { width: cols, height: rows }), cx = cv.getContext('2d'), im = cx.createImageData(cols, rows);
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const val = fn(srcVal(i / (cols - 1), j / rows)), o = (j * cols + i) * 4;
            const vv = Math.round(clamp(val, 0, 1) * 255);
            // values above 1 or below 0 get a faint orange/blue tint so you can see they are still there
            im.data[o] = val > 1 ? 255 : vv;
            im.data[o + 1] = val > 1 ? 214 : vv;
            im.data[o + 2] = val > 1 ? 170 : val < 0 ? 70 : vv;
            im.data[o + 3] = 255;
          }
        cx.putImageData(im, 0, 0);
        return cv;
      };
      return { inp: mk((x) => x), out: mk(F), key: Lo.W + 'x' + Lo.H };
    }
    let lastRead = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, Lo = layout();
      if (dirty || !strips || strips.key !== Lo.W + 'x' + Lo.H) strips = buildStrips(Lo);
      g.begin(C.bg);
      const X = (x) => Lo.x0 + x * (Lo.x1 - Lo.x0), Y = (y) => Lo.gy1 - ((y + 0.5) / 2) * (Lo.gy1 - Lo.gy0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(strips.inp, Lo.x0, Lo.top[0], Lo.x1 - Lo.x0, Lo.top[1] - Lo.top[0]);
      ctx.drawImage(strips.out, Lo.x0, Lo.bot[0], Lo.x1 - Lo.x0, Lo.bot[1] - Lo.bot[0]);
      UI.draw.text(ctx, L({ en: 'in', mn: 'орох', ja: '入力' }), 4, (Lo.top[0] + Lo.top[1]) / 2, C.dim, { size: 11 });
      UI.draw.text(ctx, L({ en: 'out', mn: 'гарах', ja: '出力' }), 4, (Lo.bot[0] + Lo.bot[1]) / 2, C.dim, { size: 11 });
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(Lo.x0, Y(1), Lo.x1 - Lo.x0, Y(0) - Y(1));
      for (const y of [0, 0.5, 1]) {
        UI.draw.line(ctx, Lo.x0, Y(y), Lo.x1, Y(y), y === 0.5 ? C.grid : C.grid2, 1);
        UI.draw.text(ctx, String(y), Lo.x0 - 6, Y(y), C.dim, { size: 10, align: 'right' });
      }
      UI.draw.line(ctx, X(0), Y(-0.5), X(1), Y(1.5), 'rgba(255,255,255,0.18)', 1, [4, 4]);
      ctx.save();
      ctx.beginPath();
      ctx.rect(Lo.x0, Lo.gy0 - 4, Lo.x1 - Lo.x0, Lo.gy1 - Lo.gy0 + 8);
      ctx.clip();
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      let prev = null;
      for (let i = 0; i <= 400; i++) {
        const x = i / 400, y = F(x);
        if (prev != null && Math.abs(y - prev) > 0.6) ctx.moveTo(X(x), Y(y));
        else i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y));
        prev = y;
      }
      ctx.stroke();
      ctx.restore();
      let xv = null;
      if (hx != null && hx >= Lo.x0 && hx <= Lo.x1) {
        xv = (hx - Lo.x0) / (Lo.x1 - Lo.x0);
        const yv = F(xv);
        UI.draw.line(ctx, X(xv), Lo.top[0], X(xv), Lo.bot[1], 'rgba(255,255,255,0.45)', 1, [3, 3]);
        UI.draw.dot(ctx, X(xv), Y(clamp(yv, -0.5, 1.5)), 4.5, C.accent);
      }
      const o = OPS[op];
      const key = op + B + Cv + clampOut + xv;
      if (key !== lastRead) {
        lastRead = key;
        const eq = o.Cc ? o.eq.split('From Min').join(`<b>${f2(B)}</b>`).split('From Max').join(`<b>${f2(Cv)}</b>`) : o.eq.replace('B', `<b>${f2(B)}</b>`);
        w.readout.innerHTML = `<div class="calc wrap">out = ${eq}${clampOut ? ' → clamp(0, 1)' : ''}</div>` +
          (xv != null ? `<div class="calc">x = ${f2(xv)}  →  out = <b>${f2(F(xv))}</b></div>` : '') +
          `<div class="calc wrap muted">${L({ en: 'Out-of-range values are kept by the node; the strip only <em>shows</em> them clipped (orange tint above 1, blue below 0).', mn: 'Хязгаараас гарсан утгыг зангилаа хадгална; зурвас зөвхөн тайрч <em>харуулдаг</em> (1-ээс дээш улбар шар, 0-ээс доош цэнхэр өнгөтэй).', ja: '範囲外の値もノードの中では保たれます。帯は切り詰めて<em>表示</em>しているだけ（1より上はオレンジ、0より下は青みがかる）。' })}</div>`;
      }
      dirty = false;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>A node tree is a function</h2>
<p>In chapter 8 a material was a small program, the <strong>fragment shader</strong>, that runs once for every pixel. Blender lets you build that program without typing code: in the <b>Shader Editor</b> each <strong>node</strong> is one function, and the wires (<em>links</em>) pass values from outputs on the right of a node to inputs on the left of the next. When you press render, Blender turns the whole tree into shader code (GLSL for EEVEE, a small bytecode for Cycles) and runs it for every <em>shading point</em>.</p>
<p>The coloured dots (<strong>sockets</strong>) tell you what kind of value travels along a wire:</p>
<ul><li><span class="sock" style="--c:#a1a1a1"></span><b>grey</b>: one number (a float, often a 0–1 factor called <em>Fac</em>);</li>
<li><span class="sock" style="--c:#6363c7"></span><b>purple</b>: a vector (x, y, z): a position, a direction or a texture coordinate;</li>
<li><span class="sock" style="--c:#c7c729"></span><b>yellow</b>: a colour (r, g, b);</li>
<li><span class="sock" style="--c:#4fcf6a"></span><b>green</b>: a shader (a BSDF: a whole “how light bounces” description, not a number).</li></ul>
<p>Plugging a different type converts it automatically: a colour into a grey socket becomes its brightness, a number into a yellow socket becomes a grey colour. Data always flows left to right, and each pixel runs the tree on its own: a node can never ask what its neighbour pixel got. That is exactly why GPUs can run millions of them in parallel.</p>

<h2>Where am I? Texture Coordinate and Mapping</h2>
<p>Every texture is a function of a <strong>position</strong>. The <b>Texture Coordinate</b> node offers several positions for the same point on the surface:</p>
<ul><li><b>Generated</b>: the object’s bounding box stretched to 0…1 on each axis. The default for procedural textures.</li>
<li><b>Object</b>: the point in the object’s own local space (chapter 6). It follows the object when you move it, and is not stretched.</li>
<li><b>UV</b>: the hand-made 2D address from chapter {{#materials}}. The default for Image Textures.</li></ul>
<p>The <b>Mapping</b> node then moves, rotates and scales that coordinate. It is nothing more than the transform matrix of chapter 5 applied to a vector. There is a famous surprise: scaling the coordinate by 2 makes the texture look <em>half as big</em>, because each point now reads the texture from twice as far along. You are scaling the ruler, not the picture.</p>
<div data-w="nodeLab"></div>
${box('try', 'en', `<ul><li>Hover the sphere. The panel follows <em>that one pixel</em> from coordinate to colour, node by node.</li>
<li>Choose <b>Checker</b> and switch the coordinate between <b>Generated</b>, <b>Object</b> and <b>UV</b>. UV squeezes every check together at the poles, the same pinching you see on a UV sphere in Blender. Generated and Object stay even but slice straight through 3D space.</li>
<li>Raise <b>Mapping · Scale</b>: the pattern gets <em>smaller</em>. Rotate it and drag the sphere: the texture is glued to the object, because every coordinate here is in object space.</li>
<li>Pick <b>Noise</b> and move the two ColorRamp stops close together: soft clouds turn into crisp islands. Turn on <b>Constant</b> for hard steps, the basis of toon shading.</li></ul>`)}

<h2>Textures are functions too</h2>
<p>A procedural texture takes a vector and returns a number (and a colour). Nothing is stored; the pattern is computed fresh for every point, so it never runs out of resolution and never needs UVs.</p>
<ul><li><b>Checker</b>: add up floor(x)+floor(y)+floor(z) and look at whether it is even or odd.</li>
<li><b>Wave</b>: a sine of one coordinate, sin(2π·x), optionally wobbled by noise (<em>Distortion</em>).</li>
<li><b>Noise</b>: Perlin noise. Pick random gradients on a grid and blend them smoothly. <em>Detail</em> adds <strong>octaves</strong>: copies at twice the frequency and <em>Roughness</em> times the strength, summed (fractal noise). Clouds, dirt, rock, almost everything organic starts here.</li>
<li><b>Voronoi</b>: scatter one random point in each grid cell and return the distance to the nearest one. Cells, scales, cracked mud, stone tiles.</li></ul>
<p>A texture’s <em>Fac</em> is just a grey number. To make it useful you reshape it, and that is what the converter nodes do.</p>

<h2>Reshaping numbers: Math, Map Range and ColorRamp</h2>
<p>The <b>Math</b> node applies one operation (Add, Multiply, Power, Modulo, Sine, Snap…). <b>Map Range</b> squeezes a range of values into another range, optionally with a smooth S-curve. <b>ColorRamp</b> is a piecewise-linear function from a number to a colour, defined by its stops. <b>Mix</b> blends two inputs: a + (b − a) · Fac, the same lerp as everywhere in this course. Chaining these is how artists turn a plain noise into “rust only in the cracks” or “moss only on top”.</p>
<div data-w="valueLab"></div>
${box('try', 'en', `<ul><li>With the <b>Gradient</b> input, try <b>Power</b>: B &gt; 1 pushes values down (more dark), B &lt; 1 lifts them. This is the same curve as a gamma correction.</li>
<li><b>Floored Modulo</b> and <b>Snap</b> turn a smooth ramp into repeating stripes and steps, a common trick for bricks, planks and toon bands.</li>
<li>Switch the input to <b>Noise</b> and try <b>Map Range</b>: narrowing From Min and From Max boosts contrast exactly like the ColorRamp stops above. Turn off <b>Clamp</b> and look at the orange tint: the values above 1 are still there and will affect anything you plug them into.</li></ul>`)}

<h2>Bumps without geometry</h2>
<p>The <b>Bump</b> node turns any grey value into a fake surface. It treats the value as a height, measures how fast it changes between neighbouring points (its derivative, the slope) and tilts the normal by that slope, just like the normal map in chapter {{#materials}}. Plug the result into the BSDF’s <em>Normal</em> input and the lighting reacts as if the surface were rough. <em>Strength</em> scales the tilt; <em>Distance</em> says how tall the bumps are in metres.</p>
${box('blender', 'en', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> adds a node; drag from a socket to make a link; <kbd>Ctrl</kbd>+right-drag cuts links; <kbd>M</kbd> mutes a node; <kbd>Ctrl</kbd>+<kbd>G</kbd> groups nodes into your own reusable node and <kbd>Tab</kbd> opens a group.</li>
<li>Turn on the built-in <b>Node Wrangler</b> add-on. Then <kbd>Ctrl</kbd>+<kbd>T</kbd> on a texture adds a Texture Coordinate + Mapping pair, and <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+click on any node previews just that node’s output. It is the best way to debug a tree: look at each step, like the panel above.</li>
<li>A procedural texture with nothing plugged into <em>Vector</em> uses <b>Generated</b>; an Image Texture uses <b>UV</b>. If a texture looks stretched on a scaled object, use <b>Object</b> coordinates or apply the scale (<kbd>Ctrl</kbd>+<kbd>A</kbd>).</li>
<li>Defaults worth knowing: Noise Texture Scale 5, Detail 2, Roughness 0.5; ColorRamp black→white; Map Range 0–1 → 0–1.</li></ul>`)}
${box('key', 'en', `<p>A shader node tree is one function evaluated independently for every shading point: a coordinate goes in (Texture Coordinate → Mapping), textures turn it into numbers, converters (Math, Map Range, ColorRamp, Mix) reshape them, and a BSDF turns them into light.</p>`)}`,

    mn: `
<h2>Зангилааны мод бол функц</h2>
<p>8-р бүлэгт материал бол пиксел бүрт нэг удаа ажилладаг жижиг программ буюу <strong>fragment shader</strong> байсан. Blender энэ программыг код бичихгүйгээр бүтээх боломж олгодог: <b>Shader Editor</b>-т <strong>зангилаа</strong> (node) бүр нэг функц бөгөөд утаснууд (<em>link</em>) зангилааны баруун талын гаралтаас дараагийнхын зүүн талын оролт руу утга дамжуулна. Рендер дарахад Blender бүх модыг шэйдерийн код болгон (EEVEE-д GLSL, Cycles-д жижиг байт код) <em>сүүдэрлэх цэг</em> бүрт ажиллуулна.</p>
<p>Өнгөт цэгүүд (<strong>socket</strong>) утсаар ямар төрлийн утга явж байгааг хэлнэ:</p>
<ul><li><span class="sock" style="--c:#a1a1a1"></span><b>саарал</b>: нэг тоо (float, ихэвчлэн <em>Fac</em> гэдэг 0–1 хүчин зүйл);</li>
<li><span class="sock" style="--c:#6363c7"></span><b>нил ягаан</b>: вектор (x, y, z): байрлал, чиглэл эсвэл текстурын координат;</li>
<li><span class="sock" style="--c:#c7c729"></span><b>шар</b>: өнгө (r, g, b);</li>
<li><span class="sock" style="--c:#4fcf6a"></span><b>ногоон</b>: шэйдер (BSDF: тоо биш, «гэрэл хэрхэн ойдог» бүхэл тодорхойлолт).</li></ul>
<p>Өөр төрлийг залгавал автоматаар хөрвүүлнэ: саарал socket-д өнгө залгавал гэрэлтэлт нь болно, шар socket-д тоо залгавал саарал өнгө болно. Өгөгдөл үргэлж зүүнээс баруун тийш урсах ба пиксел бүр модыг дангаараа ажиллуулна: зангилаа хөрш пиксел юу авсныг хэзээ ч асууж чадахгүй. Яг тиймээс GPU сая саяыг зэрэг ажиллуулж чаддаг.</p>

<h2>Би хаана байна? Texture Coordinate ба Mapping</h2>
<p>Текстур бүр <strong>байрлалын</strong> функц. <b>Texture Coordinate</b> зангилаа гадаргуугийн нэг цэгт хэд хэдэн байрлал санал болгоно:</p>
<ul><li><b>Generated</b>: объектын хүрээлэх хайрцгийг тэнхлэг бүрээр 0…1 болгон сунгасан. Процедур текстурын анхдагч.</li>
<li><b>Object</b>: цэг объектын өөрийн локал огторгуйд (6-р бүлэг). Объектыг хөдөлгөхөд дагаж, сунадаггүй.</li>
<li><b>UV</b>: 10-р бүлгийн гараар хийсэн 2D хаяг. Image Texture-ийн анхдагч.</li></ul>
<p>Дараа нь <b>Mapping</b> зангилаа тэр координатыг шилжүүлж, эргүүлж, томруулна. Энэ нь 5-р бүлгийн хувиргалтын матрицыг векторт хэрэглэсэн л зүйл. Алдартай гэнэтийн зүйл бий: координатыг 2 дахин томруулахад текстур <em>хоёр дахин жижиг</em> харагдана, учир нь цэг бүр одоо текстурыг хоёр дахин холоос уншина. Та зургийг биш, шугамыг томруулж байна.</p>
<div data-w="nodeLab"></div>
${box('try', 'mn', `<ul><li>Бөмбөгний дээгүүр хулганаа аваач. Самбар <em>тэр ганц пикселийг</em> координатаас өнгө хүртэл зангилаа зангилаагаар дагана.</li>
<li><b>Checker</b>-ийг сонгоод координатыг <b>Generated</b>, <b>Object</b>, <b>UV</b>-ийн хооронд солиорой. UV нь туйлууд дээр шатрын нүднүүдийг шахдаг, Blender-ийн UV sphere дээр харагддаг тэр шахалт. Generated, Object жигд хэвээр ч 3D огторгуйг шулуун зүсдэг.</li>
<li><b>Mapping · Scale</b>-ийг өсгө: хээ <em>жижигрэнэ</em>. Эргүүлээд бөмбөгийг чир: текстур объектод наалдсан, учир нь энд бүх координат объектын огторгуйд байна.</li>
<li><b>Noise</b>-ийг сонгоод ColorRamp-ийн хоёр цэгийг ойртуул: зөөлөн үүл тод арлууд болно. Хурц шат авахын тулд <b>Constant</b>-ийг асаа, энэ нь toon сүүдэрлэлтийн үндэс.</li></ul>`)}

<h2>Текстур ч бас функц</h2>
<p>Процедур текстур вектор аваад тоо (ба өнгө) буцаана. Юу ч хадгалагддаггүй; хээ цэг бүрт шинээр тооцоологдох тул нягтрал нь хэзээ ч дуусахгүй, UV ч хэрэггүй.</p>
<ul><li><b>Checker</b>: floor(x)+floor(y)+floor(z)-ийг нэмээд тэгш эсвэл сондгой эсэхийг харна.</li>
<li><b>Wave</b>: нэг координатын синус sin(2π·x), хүсвэл шуугианаар долгиолуулна (<em>Distortion</em>).</li>
<li><b>Noise</b>: Перлиний шуугиан. Тор дээр санамсаргүй градиентуудыг сонгоод жигд холино. <em>Detail</em> нь <strong>октав</strong> нэмнэ: хоёр дахин их давтамжтай, <em>Roughness</em> дахин хүчтэй хуулбаруудыг нийлүүлнэ (фрактал шуугиан). Үүл, шороо, чулуу, бараг бүх органик зүйл эндээс эхэлдэг.</li>
<li><b>Voronoi</b>: торын нүд бүрт нэг санамсаргүй цэг тараагаад хамгийн ойрынх хүртэлх зайг буцаана. Эс, хайрс, хагарсан шавар, чулуун хавтан.</li></ul>
<p>Текстурын <em>Fac</em> бол зүгээр л саарал тоо. Ашигтай болгохын тулд түүнийг дахин хэлбэржүүлнэ, үүнийг хөрвүүлэгч зангилаанууд хийдэг.</p>

<h2>Тоог дахин хэлбэржүүлэх: Math, Map Range, ColorRamp</h2>
<p><b>Math</b> зангилаа нэг үйлдэл хийнэ (Add, Multiply, Power, Modulo, Sine, Snap…). <b>Map Range</b> утгын нэг мужийг өөр муж руу шахна, хүсвэл жигд S муруйгаар. <b>ColorRamp</b> бол цэгүүдээрээ тодорхойлогдсон тооноос өнгө рүү хэсэгчилсэн шугаман функц. <b>Mix</b> хоёр оролтыг холино: a + (b − a) · Fac, энэ хичээлийн хаа сайгүй байдаг тэр lerp. Эдгээрийг гинжлэн холбож уран бүтээлчид энгийн шуугианыг «зөвхөн ан цаванд зэв» эсвэл «зөвхөн оройд хөвд» болгодог.</p>
<div data-w="valueLab"></div>
${box('try', 'mn', `<ul><li><b>Gradient</b> оролттой <b>Power</b>-ийг туршаарай: B &gt; 1 утгыг доош түлхэнэ (илүү харанхуй), B &lt; 1 өргөнө. Энэ бол гамма засвартай ижил муруй.</li>
<li><b>Floored Modulo</b> ба <b>Snap</b> жигд налууг давтагдах судал ба шат болгоно, тоосго, банз, toon зурвасын түгээмэл арга.</li>
<li>Оролтыг <b>Noise</b> болгоод <b>Map Range</b>-ийг туршаарай: From Min, From Max-ийг нарийсгах нь дээрх ColorRamp-ийн цэгүүдтэй яг адил тодролыг өсгөнө. <b>Clamp</b>-ийг унтрааж улбар шар өнгийг хар: 1-ээс их утгууд байсаар байгаа бөгөөд залгасан бүх зүйлд нөлөөлнө.</li></ul>`)}

<h2>Геометргүй товгор</h2>
<p><b>Bump</b> зангилаа ямар ч саарал утгыг хуурамч гадаргуу болгоно. Утгыг өндөр гэж үзээд хөрш цэгүүдийн хооронд хэр хурдан өөрчлөгдөж байгааг (уламжлал, налуу) хэмжиж, 10-р бүлгийн normal map шиг нормалийг тэр налуугаар хазайлгана. Үр дүнг BSDF-ийн <em>Normal</em> оролтод залгавал гэрэлтүүлэг гадаргуу барзгар мэт хариу үйлдэл үзүүлнэ. <em>Strength</em> хазайлтыг томруулна; <em>Distance</em> товгорууд метрээр хэр өндөр болохыг хэлнэ.</p>
${box('blender', 'mn', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> зангилаа нэмнэ; socket-оос чирж холбоос хийнэ; <kbd>Ctrl</kbd>+баруун товчоор чирж холбоос тасална; <kbd>M</kbd> зангилааг унтраана; <kbd>Ctrl</kbd>+<kbd>G</kbd> зангилаануудыг дахин ашиглах өөрийн зангилаа болгон бүлэглэж, <kbd>Tab</kbd> бүлгийг нээнэ.</li>
<li>Суулгасан <b>Node Wrangler</b> нэмэлтийг асаа. Тэгвэл текстур дээр <kbd>Ctrl</kbd>+<kbd>T</kbd> Texture Coordinate + Mapping хос нэмж, дурын зангилаан дээр <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+товших нь зөвхөн тэр зангилааны гаралтыг урьдчилан харуулна. Модыг алдаа засах хамгийн сайн арга: дээрх самбар шиг алхам бүрийг хар.</li>
<li><em>Vector</em>-т юу ч залгаагүй процедур текстур <b>Generated</b>, Image Texture <b>UV</b> ашиглана. Томруулсан объект дээр текстур сунасан харагдвал <b>Object</b> координат ашиглах эсвэл хэмжээг хэрэгжүүл (<kbd>Ctrl</kbd>+<kbd>A</kbd>).</li>
<li>Мэдэх ёстой анхдагч утгууд: Noise Texture Scale 5, Detail 2, Roughness 0.5; ColorRamp хар→цагаан; Map Range 0–1 → 0–1.</li></ul>`)}
${box('key', 'mn', `<p>Шэйдер зангилааны мод бол сүүдэрлэх цэг бүрт бие даан тооцоологддог нэг функц: координат орж ирнэ (Texture Coordinate → Mapping), текстурууд үүнийг тоо болгоно, хөрвүүлэгчид (Math, Map Range, ColorRamp, Mix) дахин хэлбэржүүлж, BSDF гэрэл болгоно.</p>`)}`,

    ja: `
<h2>ノードツリーは関数</h2>
<p>第8章では、マテリアルはピクセルごとに1回実行される小さなプログラム、<strong>フラグメントシェーダー</strong>でした。Blenderでは、そのプログラムをコードを書かずに組み立てられます。<b>シェーダーエディター</b>では<strong>ノード</strong>1つが関数1つで、ワイヤー（<em>リンク</em>）がノード右側の出力から次のノード左側の入力へ値を渡します。レンダーを押すと、Blenderはツリー全体をシェーダーコード（EEVEEならGLSL、Cyclesなら小さなバイトコード）に変換し、<em>シェーディングポイント</em>ごとに実行します。</p>
<p>色つきの丸（<strong>ソケット</strong>）は、ワイヤーを流れる値の種類を表します：</p>
<ul><li><span class="sock" style="--c:#a1a1a1"></span><b>グレー</b>：数1つ（float。たいてい <em>Fac</em> と呼ばれる0〜1の係数）</li>
<li><span class="sock" style="--c:#6363c7"></span><b>紫</b>：ベクトル (x, y, z)。位置、向き、テクスチャ座標</li>
<li><span class="sock" style="--c:#c7c729"></span><b>黄</b>：色 (r, g, b)</li>
<li><span class="sock" style="--c:#4fcf6a"></span><b>緑</b>：シェーダー（BSDF。数ではなく「光がどう跳ね返るか」の記述そのもの）</li></ul>
<p>違う種類をつなぐと自動で変換されます。色をグレーのソケットにつなぐと明るさに、数を黄色のソケットにつなぐとグレーの色になります。データはいつも左から右へ流れ、各ピクセルはツリーを単独で実行します。ノードは隣のピクセルの結果を決して聞けません。だからこそGPUは何百万個も並列に実行できるのです。</p>

<h2>ここはどこ？ テクスチャ座標とマッピング</h2>
<p>テクスチャはすべて<strong>位置</strong>の関数です。<b>Texture Coordinate</b> ノードは、面上の同じ点について複数の位置を提供します：</p>
<ul><li><b>Generated</b>：オブジェクトのバウンディングボックスを各軸0〜1に引き伸ばしたもの。プロシージャルテクスチャの既定値。</li>
<li><b>Object</b>：オブジェクト自身のローカル空間での点（第6章）。オブジェクトを動かすとついてきて、伸びません。</li>
<li><b>UV</b>：第{{#materials}}章の手作りの2D住所。Image Textureの既定値。</li></ul>
<p>次に <b>Mapping</b> ノードがその座標を移動・回転・拡大縮小します。これは第5章のトランスフォーム行列をベクトルに掛けているだけです。有名な落とし穴があります。座標を2倍に拡大すると、テクスチャは<em>半分の大きさ</em>に見えます。各点がテクスチャを2倍遠くまで読みに行くからです。拡大しているのは絵ではなく、ものさしの方なのです。</p>
<div data-w="nodeLab"></div>
${box('try', 'ja', `<ul><li>球の上にホバーしてください。パネルが<em>そのピクセル1つ</em>を、座標から色までノードごとに追いかけます。</li>
<li><b>Checker</b> を選び、座標を <b>Generated</b>・<b>Object</b>・<b>UV</b> で切り替えてみましょう。UVは極でマス目をぎゅっと寄せます。BlenderのUV球で見えるのと同じ縮みです。GeneratedとObjectは均一ですが、3D空間をまっすぐ切った模様になります。</li>
<li><b>Mapping · Scale</b> を上げると、模様は<em>小さく</em>なります。回転させて球をドラッグすると、テクスチャはオブジェクトに貼りついています。ここでの座標はすべてオブジェクト空間だからです。</li>
<li><b>Noise</b> を選んでColorRampの2つのストップを近づけると、ふんわりした雲がくっきりした島に変わります。<b>Constant</b> をオンにすると段差になり、これがトゥーンシェーディングの基本です。</li></ul>`)}

<h2>テクスチャも関数</h2>
<p>プロシージャルテクスチャはベクトルを受け取り、数（と色）を返します。何も保存されず、模様は点ごとに毎回計算されるので、解像度が足りなくなることもUVが必要になることもありません。</p>
<ul><li><b>Checker</b>：floor(x)+floor(y)+floor(z) を足して、偶数か奇数かを見る。</li>
<li><b>Wave</b>：1つの座標のサイン sin(2π·x)。ノイズでゆがませることもできる（<em>Distortion</em>）。</li>
<li><b>Noise</b>：パーリンノイズ。格子点にランダムな勾配を置き、なめらかに補間する。<em>Detail</em> は<strong>オクターブ</strong>を足す。周波数2倍・強さ <em>Roughness</em> 倍のコピーを重ねる（フラクタルノイズ）。雲、汚れ、岩、有機的なものはほとんどここから始まります。</li>
<li><b>Voronoi</b>：格子の各セルにランダムな点を1つずつ置き、いちばん近い点までの距離を返す。細胞、うろこ、ひび割れた泥、石畳。</li></ul>
<p>テクスチャの <em>Fac</em> はただのグレーの数です。役に立てるには形を整える必要があり、それがコンバーター系ノードの仕事です。</p>

<h2>数の形を整える：Math・Map Range・ColorRamp</h2>
<p><b>Math</b> ノードは演算を1つ行います（Add、Multiply、Power、Modulo、Sine、Snap…）。<b>Map Range</b> は値のある範囲を別の範囲に押し込みます。なめらかなS字カーブも選べます。<b>ColorRamp</b> は、ストップで決まる「数→色」の折れ線関数です。<b>Mix</b> は2つの入力を混ぜます：a + (b − a) · Fac。この講座のあちこちに出てきたlerpと同じです。これらをつなげて、アーティストはただのノイズを「すき間にだけサビ」や「上面にだけコケ」に変えています。</p>
<div data-w="valueLab"></div>
${box('try', 'ja', `<ul><li><b>Gradient</b> 入力で <b>Power</b> を試しましょう。B &gt; 1 だと値が下がり（暗い部分が増える）、B &lt; 1 だと持ち上がります。ガンマ補正と同じカーブです。</li>
<li><b>Floored Modulo</b> と <b>Snap</b> は、なめらかな傾斜をくり返す縞や段に変えます。レンガ、板、トゥーンの色帯によく使う技です。</li>
<li>入力を <b>Noise</b> にして <b>Map Range</b> を試しましょう。From MinとFrom Maxを狭めると、上のColorRampのストップとまったく同じようにコントラストが上がります。<b>Clamp</b> をオフにしてオレンジの色みを見てください。1を超えた値はちゃんと残っていて、つないだ先すべてに影響します。</li></ul>`)}

<h2>ジオメトリなしの凹凸</h2>
<p><b>Bump</b> ノードは、どんなグレーの値もニセの表面に変えます。値を高さとみなし、隣り合う点のあいだでどれだけ速く変わるか（微分＝傾き）を測って、その傾きだけ法線を傾けます。第{{#materials}}章のノーマルマップと同じ考え方です。結果をBSDFの <em>Normal</em> 入力につなぐと、ライティングが表面をデコボコだと思って反応します。<em>Strength</em> は傾きの強さ、<em>Distance</em> は凹凸の高さ（メートル）です。</p>
${box('blender', 'ja', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> でノード追加。ソケットからドラッグしてリンク。<kbd>Ctrl</kbd>+右ドラッグでリンクを切断。<kbd>M</kbd> でノードをミュート。<kbd>Ctrl</kbd>+<kbd>G</kbd> でノードをまとめて再利用できる自作ノード（グループ）にし、<kbd>Tab</kbd> で中を開く。</li>
<li>標準アドオン <b>Node Wrangler</b> をオンにしましょう。テクスチャ上で <kbd>Ctrl</kbd>+<kbd>T</kbd> を押すとTexture Coordinate＋Mappingの組が追加され、どのノードでも <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+クリックでそのノードの出力だけをプレビューできます。ツリーのデバッグには最適です。上のパネルのように、1ステップずつ見ましょう。</li>
<li><em>Vector</em> に何もつないでいないプロシージャルテクスチャは <b>Generated</b>、Image Textureは <b>UV</b> を使います。拡大縮小したオブジェクトでテクスチャが伸びて見えたら、<b>Object</b> 座標を使うか、スケールを適用（<kbd>Ctrl</kbd>+<kbd>A</kbd>）しましょう。</li>
<li>覚えておきたい既定値：Noise Texture は Scale 5・Detail 2・Roughness 0.5。ColorRampは黒→白。Map Rangeは 0〜1 → 0〜1。</li></ul>`)}
${box('key', 'ja', `<p>シェーダーノードツリーは、シェーディングポイントごとに独立して評価される1つの関数です。座標が入り（Texture Coordinate → Mapping）、テクスチャがそれを数に変え、コンバーター（Math、Map Range、ColorRamp、Mix）が形を整え、BSDFが光に変えます。</p>`)}`,
  };

  APP.chapter({
    id: 'nodes',
    num: 20,
    part: 3,
    title: { en: 'Shader nodes: materials as math', mn: 'Шэйдер зангилаа: материал бол математик', ja: 'シェーダーノード：マテリアルは数式' },
    lead: {
      en: 'Build a material out of small functions: coordinates, textures, converters and a BSDF, evaluated for every pixel.',
      mn: 'Материалыг жижиг функцуудаас бүтээх: координат, текстур, хөрвүүлэгч ба BSDF, пиксел бүрт тооцоологдоно.',
      ja: '小さな関数を組み合わせてマテリアルを作る：座標、テクスチャ、コンバーター、BSDF。すべてピクセルごとに評価される。',
    },
    blurb: { en: 'Sockets, Texture Coordinate, Mapping, Noise, Voronoi, ColorRamp, Math.', mn: 'Socket, Texture Coordinate, Mapping, Noise, Voronoi, ColorRamp, Math.', ja: 'ソケット・テクスチャ座標・Mapping・Noise・Voronoi・ColorRamp・Math。' },
    body,
    widgets: { nodeLab, valueLab },
  });
})();
