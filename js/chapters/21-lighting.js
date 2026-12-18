(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;
  const f2 = (v) => UI.f(v, 2);
  const f1 = (v) => UI.f(v, 1);
  const fE = (v) => (v >= 100 ? UI.f(v, 0) : v >= 10 ? UI.f(v, 1) : UI.f(v, 2));

  // ------------------------------------------------------------------ widget: lights, falloff and soft shadows (side view)
  function lightLab(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'drag the light · hover the floor', mn: 'гэрлийг чирэх · шалан дээр хулганаа аваач', ja: 'ライトをドラッグ・床にホバー' } });
    const st = { type: 'point', P: 1000, S: 4, radius: 0.1, size: 1, spot: 60, blend: 0.15, angle: 2, sunTilt: 30 };
    let light = [-1.4, 3], probe = 0.9, drag = false, dirty = true;
    const BOX = [0.4, 1.5, 0, 1.0]; // x0, x1, y0, y1 in metres: a table-sized block
    UI.seg(w.controls, {
      label: { en: 'Light type', mn: 'Гэрлийн төрөл', ja: 'ライトの種類' },
      options: [['point', 'Point'], ['spot', 'Spot'], ['area', 'Area'], ['sun', 'Sun']],
      value: st.type,
      onChange: (v) => ((st.type = v), build(), (dirty = true)),
    });
    const params = h('div');
    w.controls.append(params);
    const logS = (o) => UI.slider(params, { ...o, min: Math.log10(o.lo), max: Math.log10(o.hi), step: 0.01, value: Math.log10(o.v), format: (x) => fE(10 ** x), onInput: (x) => o.set(10 ** x) });
    function build() {
      params.innerHTML = '';
      const t = st.type, set = (k) => (v) => ((st[k] = v), (dirty = true));
      if (t === 'sun') {
        logS({ label: 'Strength', unit: ' W/m²', lo: 0.2, hi: 20, v: st.S, set: set('S') });
        UI.slider(params, { label: { en: 'Direction (from straight down)', mn: 'Чиглэл (босоо доошоос)', ja: '向き（真下から）' }, min: -70, max: 70, step: 1, digits: 0, unit: '°', value: st.sunTilt, onInput: set('sunTilt') });
        UI.slider(params, { label: { en: 'Angle (sun disc size → shadow softness)', mn: 'Angle (нарны дискний хэмжээ → сүүдрийн зөөлөн)', ja: 'Angle（太陽の見かけの大きさ → 影のやわらかさ）' }, min: 0, max: 30, step: 0.5, digits: 1, unit: '°', value: st.angle, onInput: set('angle') });
        return;
      }
      logS({ label: 'Power', unit: ' W', lo: 10, hi: 5000, v: st.P, set: set('P') });
      if (t === 'area') UI.slider(params, { label: 'Size', min: 0.1, max: 3, step: 0.05, unit: ' m', value: st.size, onInput: set('size') });
      else UI.slider(params, { label: 'Radius', min: 0, max: 0.8, step: 0.01, unit: ' m', value: st.radius, onInput: set('radius') });
      if (t === 'spot') {
        UI.slider(params, { label: 'Spot Size', min: 10, max: 160, step: 1, digits: 0, unit: '°', value: st.spot, onInput: set('spot') });
        UI.slider(params, { label: 'Blend', min: 0, max: 1, step: 0.01, value: st.blend, onInput: set('blend') });
      }
    }
    build();

    // does the segment a→b hit the block? (2D slab test)
    function blocked(ax, ay, bx, by) {
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dy = by - ay;
      for (const [p, q] of [[-dx, ax - BOX[0]], [dx, BOX[1] - ax], [-dy, ay - BOX[2]], [dy, BOX[3] - ay]]) {
        if (Math.abs(p) < 1e-9) {
          if (q < 0) return false;
        } else {
          const r = q / p;
          if (p < 0) t0 = Math.max(t0, r);
          else t1 = Math.min(t1, r);
          if (t0 > t1) return false;
        }
      }
      return t1 > 1e-4 && t0 < 1 - 1e-4;
    }
    const K = 24;
    // irradiance at floor point x (W/m²), plus the pieces for the readout
    function irr(x) {
      const t = st.type;
      if (t === 'sun') {
        const a0 = st.sunTilt * DEG, spread = (st.angle * DEG) / 2;
        let vis = 0;
        for (let i = 0; i < K; i++) {
          const a = a0 + (K > 1 ? ((i / (K - 1)) * 2 - 1) * spread : 0);
          if (!blocked(x, 0, x + Math.sin(a) * 20, Math.cos(a) * 20)) vis++;
        }
        vis /= K;
        const cos = Math.cos(a0);
        return { E: st.S * cos * vis, cos, vis, d: null };
      }
      const dx = light[0] - x, dy = light[1], d = Math.hypot(dx, dy), cos = dy / d;
      const half = t === 'area' ? st.size / 2 : st.radius;
      let vis = 0, sum = 0;
      for (let i = 0; i < K; i++) {
        const o = K > 1 ? ((i + 0.5) / K) * 2 - 1 : 0;
        const sx = light[0] + o * half, sy = light[1];
        if (blocked(x, 0, sx, sy)) continue;
        vis++;
        if (t === 'area') {
          const ddx = sx - x, dd = Math.hypot(ddx, sy);
          sum += (sy / dd) * (sy / dd) / (dd * dd); // cos at the light × cos at the floor / d²
        }
      }
      vis /= K;
      let E;
      if (t === 'area') E = (st.P / Math.PI) * (sum / K);
      else {
        E = ((st.P / (4 * Math.PI)) * cos * vis) / (d * d);
        if (t === 'spot') {
          // the spot points at the middle of the floor
          const ax = 0.2 - light[0], ay = -light[1], al = Math.hypot(ax, ay);
          const ang = Math.acos(clamp(((x - light[0]) * ax + -light[1] * ay) / (d * al), -1, 1));
          const halfA = (st.spot * DEG) / 2;
          const m = ang > halfA ? 0 : st.blend <= 0 ? 1 : smoothstep(clamp((halfA - ang) / (halfA * st.blend), 0, 1));
          E *= m;
        }
      }
      return { E, cos, vis, d };
    }

    const lay = () => {
      const W = w.g.w, H = w.g.h, pad = 14, s = (W - 2 * pad) / 10, fy = H * 0.56;
      return { W, H, s, fy, X: (x) => pad + (x + 5) * s, Y: (y) => fy - y * s, ix: (px) => (px - pad) / s - 5, iy: (py) => (fy - py) / s, gy0: fy + 26, gy1: H - 34 };
    };
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const Lo = lay();
        if (st.type !== 'sun' && Math.hypot(x - Lo.X(light[0]), y - Lo.Y(light[1])) < 24) drag = true;
        else probe = clamp(Lo.ix(x), -5, 5);
      },
      drag: (x, y) => {
        const Lo = lay();
        if (drag) {
          light = [clamp(Lo.ix(x), -4.8, 4.8), clamp(Lo.iy(y), 0.4, Lo.fy / Lo.s - 0.2)];
          if (light[0] > BOX[0] - 0.1 && light[0] < BOX[1] + 0.1 && light[1] < BOX[3] + 0.2) light[1] = BOX[3] + 0.2;
          dirty = true;
        } else probe = clamp(Lo.ix(x), -5, 5);
      },
      up: () => (drag = false),
      hover: (x, y) => {
        const Lo = lay();
        if (y > Lo.fy - 10) probe = clamp(Lo.ix(x), -5, 5);
      },
    });

    let curve = null, lastKey = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, Lo = lay();
      if (dirty || !curve) {
        curve = [];
        for (let i = 0; i <= 160; i++) curve.push(irr(-5 + (i / 160) * 10).E);
        dirty = false;
      }
      const Emax = Math.max(1e-6, ...curve);
      g.begin(C.bg);
      // floor strip, brightness = irradiance (tone-mapped so you can see the falloff)
      const tm = (E) => 1 - Math.exp(-E / (Emax * 0.35));
      for (let i = 0; i < 160; i++) {
        const k = tm((curve[i] + curve[i + 1]) / 2);
        ctx.fillStyle = `rgb(${Math.round(30 + 225 * k)},${Math.round(30 + 190 * k)},${Math.round(34 + 140 * k)})`;
        ctx.fillRect(Lo.X(-5 + (i / 160) * 10), Lo.fy, Lo.s * 10 / 160 + 1, 12);
      }
      UI.draw.line(ctx, Lo.X(-5), Lo.fy, Lo.X(5), Lo.fy, C.dim, 1);
      // the block
      ctx.fillStyle = '#2a2e35';
      ctx.strokeStyle = '#6b717b';
      ctx.fillRect(Lo.X(BOX[0]), Lo.Y(BOX[3]), (BOX[1] - BOX[0]) * Lo.s, (BOX[3] - BOX[2]) * Lo.s);
      ctx.strokeRect(Lo.X(BOX[0]), Lo.Y(BOX[3]), (BOX[1] - BOX[0]) * Lo.s, (BOX[3] - BOX[2]) * Lo.s);
      const pr = irr(probe), px = Lo.X(probe), py = Lo.fy;
      // the light
      if (st.type === 'sun') {
        const a = st.sunTilt * DEG, sp = (st.angle * DEG) / 2;
        for (const x of [-3, -1, 1, 3]) UI.draw.arrow(ctx, Lo.X(x + Math.sin(a) * 2.6), Lo.Y(Math.cos(a) * 2.6), Lo.X(x + Math.sin(a) * 1.7), Lo.Y(Math.cos(a) * 1.7), 'rgba(255,207,138,.75)', 1.5, 7);
        for (const s of [-sp, sp]) UI.draw.line(ctx, px, py, px + Math.sin(a + s) * 400, py - Math.cos(a + s) * 400, 'rgba(255,207,138,.35)', 1, [4, 4]);
      } else {
        const lx = Lo.X(light[0]), ly = Lo.Y(light[1]);
        if (st.type === 'spot') {
          const ax = 0.2 - light[0], ay = -light[1], base = Math.atan2(-ay, ax), halfA = (st.spot * DEG) / 2;
          for (const s of [-halfA, halfA]) UI.draw.line(ctx, lx, ly, lx + Math.cos(base + s) * 600, ly + Math.sin(base + s) * 600, 'rgba(255,207,138,.35)', 1, [5, 4]);
        }
        const half = (st.type === 'area' ? st.size / 2 : st.radius) * Lo.s;
        // rays from the probe to the edges of the light: where they hit the block, the probe is in (part) shadow
        for (const o of [-1, 1]) UI.draw.line(ctx, px, py, lx + o * half, ly, 'rgba(255,207,138,.4)', 1, [3, 4]);
        if (st.type === 'area') {
          UI.draw.line(ctx, lx - half, ly, lx + half, ly, '#ffcf8a', 4);
          for (let i = -2; i <= 2; i++) UI.draw.line(ctx, lx + (i / 2) * half, ly + 3, lx + (i / 2) * half, ly + 10, 'rgba(255,207,138,.6)', 1);
        } else {
          UI.draw.dot(ctx, lx, ly, Math.max(4, half), 'rgba(255,207,138,.25)', '#ffcf8a');
          UI.draw.dot(ctx, lx, ly, 3.5, '#ffcf8a');
        }
      }
      UI.draw.dot(ctx, px, py, 4.5, C.accent, '#fff');
      // the graph E(x)
      const gx = (i) => Lo.X(-5 + (i / 160) * 10), gyv = (E) => Lo.gy1 - (E / Emax) * (Lo.gy1 - Lo.gy0);
      UI.draw.line(ctx, Lo.X(-5), Lo.gy1, Lo.X(5), Lo.gy1, C.grid2, 1);
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      curve.forEach((E, i) => (i ? ctx.lineTo(gx(i), gyv(E)) : ctx.moveTo(gx(i), gyv(E))));
      ctx.stroke();
      UI.draw.line(ctx, px, Lo.fy + 12, px, Lo.gy1, 'rgba(255,255,255,.3)', 1, [3, 3]);
      UI.draw.dot(ctx, px, gyv(pr.E), 4, C.accent);
      UI.draw.text(ctx, `E (W/m²) · max ${fE(Emax)}`, Lo.X(-5), Lo.gy0 - 8, C.dim, { size: 11 });
      UI.draw.text(ctx, '1 m', Lo.X(4.5), Lo.fy + 22, C.dim, { size: 10, align: 'center' });
      UI.draw.line(ctx, Lo.X(4), Lo.fy + 15, Lo.X(5), Lo.fy + 15, C.dim, 1);

      const key = JSON.stringify(st) + light + probe.toFixed(3);
      if (key !== lastKey) {
        lastKey = key;
        const t = st.type;
        let eq;
        if (t === 'sun') eq = `E = Strength · cos θ · ${L({ en: 'visible', mn: 'харагдах', ja: '可視' })}<br>= ${f2(st.S)} · ${f2(pr.cos)} · ${f2(pr.vis)} = <b>${fE(pr.E)}</b> W/m²`;
        else if (t === 'area') eq = `E ≈ (P / π) · Σ cos θ<sub>light</sub> · cos θ<sub>floor</sub> / d²<br>= <b>${fE(pr.E)}</b> W/m²`;
        else eq = `E = P · cos θ / (4π d²)${t === 'spot' ? ' · cone' : ''}${pr.vis < 1 ? ' · vis' : ''}<br>= ${UI.f(st.P, 0)} · ${f2(pr.cos)} / (4π · ${f2(pr.d)}²)${pr.vis < 1 ? ` · ${f2(pr.vis)}` : ''} = <b>${fE(pr.E)}</b> W/m²`;
        w.readout.innerHTML = `<div class="calc wrap">${eq}</div>` +
          (pr.d != null ? `<div class="calc">d = ${f2(pr.d)} m → ${L({ en: 'at 2d it would be', mn: '2d зайд', ja: '2dなら' })} ${fE(pr.E / 4)}</div>` : '') +
          `<div class="calc">${L({ en: 'in light', mn: 'гэрэлд', ja: '光が当たる割合' })}: <b>${Math.round(pr.vis * 100)}%</b> ${pr.vis > 0 && pr.vis < 1 ? L({ en: '(penumbra)', mn: '(хагас сүүдэр)', ja: '（半影）' }) : pr.vis === 0 ? L({ en: '(umbra)', mn: '(бүтэн сүүдэр)', ja: '（本影）' }) : ''}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: exposure and view transforms
  const agxIn = (r, g, b) => [0.842479 * r + 0.078434 * g + 0.079224 * b, 0.042328 * r + 0.878469 * g + 0.079166 * b, 0.042376 * r + 0.078434 * g + 0.879143 * b];
  const agxOut = (r, g, b) => [1.196879 * r - 0.098021 * g - 0.09903 * b, -0.052897 * r + 1.151903 * g - 0.098961 * b, -0.052972 * r - 0.098043 * g + 1.151074 * b];
  const agxCurve = (x) => {
    const x2 = x * x, x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  };
  const LOG0 = -12.47393, LOG1 = 4.026069;
  function agx(c) {
    const i = agxIn(...c).map((v) => clamp((Math.log2(Math.max(v, 1e-10)) - LOG0) / (LOG1 - LOG0), 0, 1)).map(agxCurve);
    return agxOut(...i).map((v) => clamp(v, 0, 1));
  }
  const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const standard = (c) => c.map((v) => srgb(clamp(v, 0, 1)));
  const FALSE = [[-10, [0, 0, 0]], [-6.5, [0.25, 0, 0.45]], [-4.5, [0.05, 0.25, 0.85]], [-2.5, [0, 0.65, 0.7]], [-0.6, [0.5, 0.5, 0.5]], [0.6, [0.5, 0.5, 0.5]], [2.3, [0.35, 0.85, 0.25]], [4, [0.95, 0.85, 0.15]], [5.5, [0.95, 0.45, 0.1]], [6.5, [0.95, 0.1, 0.1]], [7.5, [1, 1, 1]]];
  function falseColor(c) {
    const Y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], s = Math.log2(Math.max(Y, 1e-10) / 0.18);
    if (s <= FALSE[0][0]) return FALSE[0][1];
    for (let i = 1; i < FALSE.length; i++)
      if (s <= FALSE[i][0]) {
        const [a, ca] = FALSE[i - 1], [b, cb] = FALSE[i];
        return ca.map((x, k) => x + (cb[k] - x) * ((s - a) / (b - a)));
      }
    return FALSE[FALSE.length - 1][1];
  }
  // a little HDR "photo": a room with a window, sunlight on the floor and a warm lamp (linear values)
  function room(u, v) {
    const win = u > 0.56 && u < 0.88 && v > 0.12 && v < 0.56;
    if (win) {
      const sky = 5 + 9 * (1 - (v - 0.12) / 0.44);
      let c = [0.55 * sky, 0.75 * sky, 1.0 * sky];
      const ds = Math.hypot(u - 0.79, (v - 0.23) * 0.56);
      if (ds < 0.028) c = [900, 840, 720];
      else c = c.map((x, i) => x + [60, 52, 40][i] / (1 + (ds / 0.03) ** 2));
      return c;
    }
    let c;
    if (v > 0.7) {
      // floor, with a parallelogram of sunlight
      const t = (v - 0.7) / 0.3, a0 = 0.5 + 0.06 * t, a1 = 0.86 + 0.06 * t;
      const sun = u > a0 && u < a1 && t > 0.08 && t < 0.85 ? 22 : 0;
      const amb = 0.25 + 0.5 * Math.exp(-((u - 0.72) ** 2) / 0.05);
      c = [0.42, 0.3, 0.2].map((alb, i) => alb * (amb + sun * [1, 0.92, 0.8][i]));
    } else {
      // wall: lit from the window, darker to the left
      const amb = 0.05 + 0.9 * Math.exp(-((u - 0.72) ** 2) / 0.09);
      c = [0.6, 0.58, 0.55].map((alb) => alb * amb);
      if (u > 0.53 && u < 0.91 && v > 0.09 && v < 0.59) c = [0.9, 0.88, 0.85].map((x) => x * 0.6); // window frame
    }
    // a warm lamp on the left
    const dl = Math.hypot(u - 0.22, (v - 0.45) * 0.56);
    const k = 2.2 / (1 + (dl / 0.035) ** 2);
    c = c.map((x, i) => x + k * [1, 0.62, 0.3][i]);
    if (dl < 0.018) c = [160, 96, 44];
    return c;
  }
  function toneLab(el) {
    const w = UI.frame(el, { aspect: 1.0, hint: { en: 'hover the picture', mn: 'зургийн дээгүүр хулганаа аваач', ja: '画像にホバー' } });
    let ev = 0, vt = 'agx', hover = null, dirty = true;
    UI.seg(w.controls, { label: 'View Transform', options: [['standard', 'Standard'], ['agx', 'AgX'], ['false', 'False Color']], value: vt, onChange: (v) => ((vt = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Exposure (stops)', mn: 'Exposure (stop)', ja: '露出（段）' }, min: -6, max: 6, step: 0.1, digits: 1, value: 0, format: (x) => UI.fs(x, 1), onInput: (v) => ((ev = v), (dirty = true)) });
    const IW = 200, IH = 110, buf = h('canvas', { width: IW, height: IH }), bx = buf.getContext('2d'), im = bx.createImageData(IW, IH);
    const HDR = [];
    for (let j = 0; j < IH; j++) for (let i = 0; i < IW; i++) HDR.push(room((i + 0.5) / IW, (j + 0.5) / IH));
    const view = (c) => (vt === 'standard' ? standard(c) : vt === 'agx' ? agx(c) : falseColor(c));
    function render() {
      const k = 2 ** ev;
      HDR.forEach((c, n) => {
        const o = view(c.map((x) => x * k));
        im.data[n * 4] = o[0] * 255;
        im.data[n * 4 + 1] = o[1] * 255;
        im.data[n * 4 + 2] = o[2] * 255;
        im.data[n * 4 + 3] = 255;
      });
      bx.putImageData(im, 0, 0);
    }
    const lay = () => {
      const W = w.g.w, H = w.g.h, iw = W - 16, ih = (iw * IH) / IW;
      return { W, H, ix: 8, iy: 8, iw, ih, gx0: 36, gx1: W - 12, gy0: 8 + ih + 22, gy1: H - 40 };
    };
    UI.pointer(w.canvas, {
      hover: (x, y) => {
        const Lo = lay();
        const i = Math.floor(((x - Lo.ix) / Lo.iw) * IW), j = Math.floor(((y - Lo.iy) / Lo.ih) * IH);
        hover = i >= 0 && j >= 0 && i < IW && j < IH ? [i, j] : null;
      },
      leave: () => (hover = null),
    });
    let lastKey = '';
    APP.anim(el, () => {
      if (dirty) render();
      const g = w.g, ctx = g.ctx, Lo = lay();
      g.begin(C.bg);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(buf, Lo.ix, Lo.iy, Lo.iw, Lo.ih);
      // transfer curves: scene stops around middle grey → display value
      const S0 = -10, S1 = 8, X = (s) => Lo.gx0 + ((s - S0) / (S1 - S0)) * (Lo.gx1 - Lo.gx0), Y = (d) => Lo.gy1 - d * (Lo.gy1 - Lo.gy0);
      for (let s = -10; s <= 8; s += 2) {
        UI.draw.line(ctx, X(s), Lo.gy0, X(s), Lo.gy1, s === 0 ? C.grid2 : C.grid, 1);
        UI.draw.text(ctx, (s > 0 ? '+' : '') + s, X(s), Lo.gy1 + 10, C.dim, { size: 10, align: 'center' });
      }
      for (const d of [0, 0.5, 1]) {
        UI.draw.line(ctx, Lo.gx0, Y(d), Lo.gx1, Y(d), C.grid, 1);
        UI.draw.text(ctx, String(d), Lo.gx0 - 6, Y(d), C.dim, { size: 10, align: 'right' });
      }
      const k = 2 ** ev;
      const plot = (fn, col, wdt) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = wdt;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const s = S0 + (i / 180) * (S1 - S0), lin = 0.18 * 2 ** s * k, d = fn([lin, lin, lin])[1];
          i ? ctx.lineTo(X(s), Y(d)) : ctx.moveTo(X(s), Y(d));
        }
        ctx.stroke();
      };
      plot(standard, vt === 'standard' ? '#e6e8eb' : 'rgba(230,232,235,.35)', vt === 'standard' ? 2 : 1.2);
      plot(agx, vt === 'agx' ? C.accent : 'rgba(255,166,77,.4)', vt === 'agx' ? 2 : 1.2);
      UI.draw.text(ctx, L({ en: 'stops from middle grey (0.18)', mn: 'дунд саарлаас (0.18) хэдэн stop', ja: '中間グレー（0.18）からの段数' }), Lo.gx1, Lo.gy0 - 8, C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, 'Standard', Lo.gx0 + 4, Lo.gy0 + 4, '#e6e8eb', { size: 10 });
      UI.draw.text(ctx, 'AgX', Lo.gx0 + 56, Lo.gy0 + 4, C.accent, { size: 10 });
      let c = null;
      if (hover) {
        c = HDR[hover[1] * IW + hover[0]];
        const Y2 = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], s = Math.log2(Math.max(Y2, 1e-9) / 0.18);
        UI.draw.line(ctx, X(clamp(s, S0, S1)), Lo.gy0, X(clamp(s, S0, S1)), Lo.gy1, '#fff', 1, [3, 3]);
        const hx = Lo.ix + ((hover[0] + 0.5) / IW) * Lo.iw, hy = Lo.iy + ((hover[1] + 0.5) / IH) * Lo.ih;
        UI.draw.dot(ctx, hx, hy, 5, null, '#fff');
      }
      const key = ev + vt + (hover || '');
      if (key !== lastKey) {
        lastKey = key;
        const rows = [`<div class="calc">${L({ en: 'exposure', mn: 'exposure', ja: '露出' })} ×2<sup>${UI.fs(ev, 1)}</sup> = ×${f2(k)}</div>`];
        if (c) {
          const e = c.map((x) => x * k), o = view(e), clipped = vt === 'standard' && e.some((x) => x > 1);
          rows.push(`<div class="calc">${L({ en: 'scene (linear)', mn: 'үзэгдэл (шугаман)', ja: 'シーン（リニア）' })}: ${c.map(fE).join(', ')}</div>`,
            `<div class="calc">× ${L({ en: 'exposure', mn: 'exposure', ja: '露出' })}: ${e.map(fE).join(', ')}</div>`,
            `<div class="calc">${L({ en: 'display', mn: 'дэлгэц', ja: '表示' })}: <b>${o.map((x) => Math.round(x * 255)).join(', ')}</b>${clipped ? ` <span style="color:var(--x)">${L({ en: 'clipped!', mn: 'тайрагдсан!', ja: 'クリップ！' })}</span>` : ''}</div>`);
        } else rows.push(`<div class="calc wrap muted">${L({ en: 'The sun is about 13 stops (≈ 8 000×) brighter than the dark corner.', mn: 'Нар харанхуй булангаас ойролцоогоор 13 stop (≈ 8 000 дахин) тод.', ja: '太陽は暗い隅より約13段（約8000倍）明るい。' })}</div>`);
        w.readout.innerHTML = rows.join('');
      }
      dirty = false;
    });
  }

  // ------------------------------------------------------------------ widget: depth of field with a thin lens
  const STOPS = [1.2, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
  function dofLab(el) {
    const w = UI.frame(el, { aspect: 1.05 });
    let f = 50, N = 2.8, s = 3;
    const OBJ = [
      { d: 1.2, col: '#ffa64d', name: { en: 'near', mn: 'ойр', ja: '手前' } },
      { d: 3, col: '#e6e8eb', name: { en: 'middle', mn: 'дунд', ja: '中' } },
      { d: 10, col: '#3d9bff', name: { en: 'far', mn: 'хол', ja: '奥' } },
    ];
    UI.slider(w.controls, { label: { en: 'Focal Length', mn: 'Focal Length', ja: '焦点距離' }, min: 24, max: 200, step: 1, digits: 0, unit: ' mm', value: f, onInput: (v) => (f = v) });
    UI.seg(w.controls, { label: 'F-Stop', options: STOPS.map((x) => [x, 'f/' + x]), value: N, onChange: (v) => (N = v) });
    UI.slider(w.controls, { label: { en: 'Focus Distance', mn: 'Focus Distance', ja: 'フォーカス距離' }, min: Math.log10(0.5), max: Math.log10(30), step: 0.005, value: Math.log10(s), format: (x) => f2(10 ** x), unit: ' m', onInput: (x) => (s = 10 ** x) });
    const coc = (d) => {
      const D = d * 1000, S = s * 1000;
      return ((f * f) / (N * (S - f))) * (Math.abs(D - S) / D); // mm on the sensor
    };
    // sharp sprites for the preview, redrawn when the size changes
    let sprites = null;
    function makeSprites(W, H) {
      const mk = (draw) => {
        const cv = h('canvas', { width: W, height: H });
        draw(cv.getContext('2d'));
        return cv;
      };
      return {
        key: W + 'x' + H,
        far: mk((c) => {
          for (let i = 0; i < 4; i++) {
            const x = W * (0.6 + i * 0.1), y = H * 0.48;
            c.fillStyle = '#3d9bff';
            c.beginPath();
            c.moveTo(x, y - H * 0.28);
            c.lineTo(x + W * 0.04, y);
            c.lineTo(x - W * 0.04, y);
            c.fill();
            c.fillRect(x - 1.5, y, 3, H * 0.08);
          }
        }),
        mid: mk((c) => {
          const x = W * 0.48, y = H * 0.62;
          c.fillStyle = '#e6e8eb';
          c.beginPath();
          c.arc(x, y - H * 0.34, H * 0.08, 0, 7);
          c.fill();
          c.fillRect(x - H * 0.08, y - H * 0.24, H * 0.16, H * 0.32);
          c.fillStyle = '#ff4f6a';
          c.fillRect(x - H * 0.08, y - H * 0.24, H * 0.16, H * 0.06);
        }),
        near: mk((c) => {
          c.fillStyle = '#ffa64d';
          c.fillRect(W * 0.06, H * 0.42, W * 0.22, H * 0.5);
          c.fillStyle = '#1b1406';
          for (let i = 0; i < 3; i++) c.fillRect(W * 0.09, H * (0.5 + i * 0.13), W * 0.16, H * 0.04);
        }),
      };
    }
    const DISC = [[0, 0]];
    for (let i = 0; i < 8; i++) DISC.push([0.5 * Math.cos((i * Math.PI) / 4), 0.5 * Math.sin((i * Math.PI) / 4)]);
    for (let i = 0; i < 14; i++) DISC.push([Math.cos((i * Math.PI) / 7 + 0.2), Math.sin((i * Math.PI) / 7 + 0.2)]);
    let layer = null;
    function blurred(ctx, src, r) {
      if (r < 0.6) return ctx.drawImage(src, 0, 0);
      if (!layer || layer.width !== src.width || layer.height !== src.height) layer = h('canvas', { width: src.width, height: src.height });
      const lc = layer.getContext('2d');
      lc.globalCompositeOperation = 'copy';
      lc.globalAlpha = 1;
      lc.drawImage(src, 0, 0);
      lc.clearRect(0, 0, layer.width, layer.height);
      lc.globalCompositeOperation = 'lighter';
      lc.globalAlpha = 1 / DISC.length;
      for (const [dx, dy] of DISC) lc.drawImage(src, dx * r, dy * r);
      ctx.drawImage(layer, 0, 0);
    }
    let lastKey = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      // ---- top: ray diagram (not to scale)
      const dh = H * 0.44, ax = dh * 0.5 + 6, lensX = W * 0.56, A = Math.min(dh * 0.42, (f / N) * 1.6 + 6);
      const vOf = (d) => (f * d * 1000) / (d * 1000 - f); // image distance (mm)
      const vS = vOf(s), extra = Math.max(...OBJ.map((o) => vOf(o.d) - f), vS - f);
      const pxmm = (W - lensX - 40) / (extra * 1.15 || 1), base = 24;
      const XI = (v) => lensX + base + (v - f) * pxmm;
      const XO = (d) => lensX - 20 - (Math.log10(d / 0.4) / Math.log10(40 / 0.4)) * (lensX - 40);
      UI.draw.line(ctx, 8, ax, W - 8, ax, C.grid2, 1);
      // lens
      ctx.strokeStyle = '#9aa1ab';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(lensX, ax, 6, dh * 0.44, 0, 0, 7);
      ctx.stroke();
      UI.draw.line(ctx, lensX, ax - dh * 0.46, lensX, ax - A, '#e6e8eb', 3);
      UI.draw.line(ctx, lensX, ax + A, lensX, ax + dh * 0.46, '#e6e8eb', 3);
      const sx = XI(vS);
      UI.draw.line(ctx, sx, ax - dh * 0.4, sx, ax + dh * 0.4, C.accent, 2);
      UI.draw.text(ctx, L({ en: 'sensor', mn: 'мэдрэгч', ja: 'センサー' }), sx, ax - dh * 0.4 - 8, C.accent, { size: 10, align: 'center' });
      OBJ.forEach((o, i) => {
        const x = XO(o.d), xi = XI(vOf(o.d));
        ctx.globalAlpha = 0.75;
        for (const e of [-A, A]) {
          UI.draw.line(ctx, x, ax, lensX, ax + e, o.col, 1);
          // continue the ray past its focus point to the sensor plane and beyond
          const t = (Math.max(sx, xi) + 12 - lensX) / (xi - lensX);
          UI.draw.line(ctx, lensX, ax + e, lensX + (xi - lensX) * t, ax + e * (1 - t), o.col, 1);
        }
        ctx.globalAlpha = 1;
        UI.draw.dot(ctx, x, ax, 4, o.col);
        UI.draw.text(ctx, `${o.d} m`, x, ax + 14 + i * 0, C.dim, { size: 10, align: 'center' });
        // blur circle on the sensor
        const half = (A * Math.abs(xi - sx)) / Math.max(1, xi - lensX);
        UI.draw.line(ctx, sx + 4 + i * 4, ax - half, sx + 4 + i * 4, ax + half, o.col, 3);
      });
      UI.draw.text(ctx, `f/${N} → ${L({ en: 'aperture', mn: 'диафрагм', ja: '口径' })} ${f1(f / N)} mm`, lensX, ax + dh * 0.5 + 4, C.dim, { size: 10, align: 'center' });
      // ---- bottom: the photo
      const py = dh + 14, ph = H - py - 6, pw = Math.min(W - 16, ph * 1.5), pxo = (W - pw) / 2;
      ctx.save();
      ctx.translate(pxo, py);
      const grad = ctx.createLinearGradient(0, 0, 0, ph);
      grad.addColorStop(0, '#1d2633');
      grad.addColorStop(0.55, '#2a2e35');
      grad.addColorStop(1, '#3a3127');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, pw, ph);
      const sw = Math.round(pw), sh = Math.round(ph);
      if (!sprites || sprites.key !== sw + 'x' + sh) sprites = makeSprites(sw, sh);
      const bpx = (mm) => (mm / 36) * pw; // sensor is 36 mm wide
      blurred(ctx, sprites.far, bpx(coc(10)) / 2);
      blurred(ctx, sprites.mid, bpx(coc(3)) / 2);
      blurred(ctx, sprites.near, bpx(coc(1.2)) / 2);
      ctx.strokeStyle = C.grid2;
      ctx.strokeRect(0.5, 0.5, pw - 1, ph - 1);
      ctx.restore();
      const key = f + '|' + N + '|' + s;
      if (key !== lastKey) {
        lastKey = key;
        const c0 = 0.03, Hf = (f * f) / (N * c0) + f, S = s * 1000;
        const near = (S * (Hf - f)) / (Hf + S - 2 * f) / 1000, far = S < Hf ? (S * (Hf - f)) / (Hf - S) / 1000 : Infinity;
        w.readout.innerHTML = `<div class="calc wrap">c = f² / (N (s − f)) · |d − s| / d</div>` +
          OBJ.map((o) => `<div class="calc"><span style="color:${o.col}">●</span> ${o.d} m: c = <b>${UI.f(coc(o.d), 3)}</b> mm</div>`).join('') +
          `<div class="calc wrap">${L({ en: 'Sharp enough (c ≤ 0.03 mm) from', mn: 'Хангалттай хурц (c ≤ 0.03 мм):', ja: '十分シャープ（c ≤ 0.03 mm）な範囲：' })} <b>${f2(near)}</b> m ${L({ en: 'to', mn: '–', ja: '〜' })} <b>${isFinite(far) ? f2(far) : '∞'}</b> m</div>`;
      }
    });
  }


  function offscreen(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d');
    return { cv, cx, img: cx.createImageData(w, h), w, h };
  }

  // ------------------------------------------------------------------ widget: World HDRI, equirectangular mapping, mirror and diffuse balls
  function envmap(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'hover the panorama or a ball', mn: 'панорам эсвэл бөмбөлөг дээр хулганаа аваач', ja: 'パノラマか球にホバー' } });
    const st = { rot: 0, sunEl: 25, sunAz: 140, strength: 1, tissot: true };
    let hover = null, dirty = true;
    UI.slider(w.controls, { label: { en: 'Mapping ▸ Rotation Z (turn the world)', mn: 'Mapping ▸ Rotation Z (ертөнцийг эргүүлэх)', ja: 'Mapping ▸ 回転 Z（ワールドを回す）' }, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.rot, onInput: (v) => ((st.rot = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Sun height in the photo', mn: 'Зураг дээрх нарны өндөр', ja: '写真の中の太陽の高さ' }, min: 2, max: 85, step: 1, digits: 0, unit: '°', value: st.sunEl, onInput: (v) => ((st.sunEl = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Background ▸ Strength', mn: 'Background ▸ Strength', ja: 'Background ▸ 強さ' }, min: 0.1, max: 3, step: 0.05, digits: 2, value: st.strength, onInput: (v) => ((st.strength = v), (dirty = true)) });
    UI.toggle(w.controls, { label: { en: 'Show stretching (equal circles)', mn: 'Сунгалтыг харуулах (ижил тойрог)', ja: '伸びを表示（同じ大きさの円）' }, value: st.tissot, onChange: (v) => ((st.tissot = v), (dirty = true)) });

    // direction <-> (u, v), Blender's layout: image centre looks along +X, Z is up
    const toUV = (d) => [0.5 - Math.atan2(d[1], d[0]) / (2 * Math.PI), 0.5 + Math.asin(clamp(d[2], -1, 1)) / Math.PI];
    const fromUV = (u, v) => {
      const ph = (0.5 - u) * 2 * Math.PI, th = (v - 0.5) * Math.PI;
      return [Math.cos(th) * Math.cos(ph), Math.cos(th) * Math.sin(ph), Math.sin(th)];
    };
    const rotZ = (d, a) => [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a), d[2]];
    const norm = (d) => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const sunDir = () => fromUV(0.5 - st.sunAz / 360, 0.5 + st.sunEl / 180);
    // the photo itself, in its own (unrotated) frame: sky, mountains, ground, a bright sun disc. Linear RGB, can be >> 1
    function photo(d, withSun = true) {
      const [u, v] = toUV(d), el = d[2];
      const ridge = 0.09 + 0.06 * Math.sin(u * 2 * Math.PI * 3 + 1) + 0.035 * Math.sin(u * 2 * Math.PI * 7) + 0.015 * Math.sin(u * 2 * Math.PI * 17 + 2);
      const s = sunDir(), cs = dot(d, s);
      const warm = Math.max(0, cs) ** 8 * 0.9 * (1 - st.sunEl / 120);
      let c;
      if (el > ridge) {
        const t = Math.min(1, (el - ridge) / 0.9);
        c = [0.55 - 0.35 * t + warm, 0.75 - 0.35 * t + warm * 0.7, 1.15 - 0.3 * t + warm * 0.3];
      } else if (el > 0) {
        const tree = 0.5 + 0.5 * Math.sin(u * 900) * Math.sin(u * 370 + 1), haze = Math.min(1, el / ridge);
        c = [0.1 + 0.03 * tree + 0.12 * haze, 0.15 + 0.04 * tree + 0.13 * haze, 0.13 + 0.03 * tree + 0.2 * haze];
      } else {
        const gx = Math.floor(u * 64), gy = Math.floor(v * 32);
        const k = 0.85 + 0.15 * ((gx + gy) & 1);
        c = [0.22 * k, 0.2 * k, 0.15 * k];
      }
      if (withSun && cs > Math.cos(2.5 * DEG)) c = [400, 360, 300];
      return c;
    }
    // world lookup in scene space: the Mapping rotation turns the photo around Z
    const world = (d, withSun = true) => photo(rotZ(d, -st.rot * DEG), withSun).map((x) => x * st.strength);
    const disp = (x) => Math.round(255 * Math.min(1, x / (1 + x * 0.35)) ** (1 / 2.2));

    const PW = 256, PH = 128, pano = offscreen(PW, PH);
    const BR = 56, mir = offscreen(BR * 2, BR * 2), dif = offscreen(BR * 2, BR * 2);
    const VIEW = [1, 0, 0], RIGHT = [0, -1, 0], UP = [0, 0, 1]; // camera looks along +X at the balls
    function ballNormal(px, py) {
      const r2 = px * px + py * py;
      if (r2 > 1) return null;
      const z = Math.sqrt(1 - r2);
      return [RIGHT[0] * px + UP[0] * py - VIEW[0] * z, RIGHT[1] * px + UP[1] * py - VIEW[1] * z, RIGHT[2] * px + UP[2] * py - VIEW[2] * z];
    }
    const reflect = (v, n) => { const k = 2 * dot(v, n); return [v[0] - k * n[0], v[1] - k * n[1], v[2] - k * n[2]]; };
    // irradiance from a coarse copy of the sky plus the sun as a small source of known solid angle
    let sky = [];
    function buildSky() {
      sky = [];
      const NU = 32, NV = 16;
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const u = (i + 0.5) / NU, v = (j + 0.5) / NV, d = fromUV(u, v);
        const dOm = (2 * Math.PI / NU) * (Math.PI / NV) * Math.cos((v - 0.5) * Math.PI);
        sky.push([d, world(d, false), dOm]);
      }
    }
    const SUN_OMEGA = 2 * Math.PI * (1 - Math.cos(2.5 * DEG));
    function irradiance(n) {
      const E = [0, 0, 0];
      for (const [d, c, dOm] of sky) {
        const k = dot(n, d);
        if (k > 0) for (let q = 0; q < 3; q++) E[q] += c[q] * k * dOm;
      }
      const s = rotZ(sunDir(), st.rot * DEG), k = dot(n, s);
      if (k > 0) [400, 360, 300].forEach((L, q) => (E[q] += L * st.strength * SUN_OMEGA * k));
      return E.map((x) => (x * 0.8) / Math.PI); // albedo 0.8, Lambert: L = ρ E / π
    }
    function render() {
      for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
        const c = world(fromUV((i + 0.5) / PW, 1 - (j + 0.5) / PH)), o = (j * PW + i) * 4;
        pano.img.data[o] = disp(c[0]); pano.img.data[o + 1] = disp(c[1]); pano.img.data[o + 2] = disp(c[2]); pano.img.data[o + 3] = 255;
      }
      pano.cx.putImageData(pano.img, 0, 0);
      buildSky();
      for (let j = 0; j < BR * 2; j++) for (let i = 0; i < BR * 2; i++) {
        const n = ballNormal((i + 0.5 - BR) / BR, -(j + 0.5 - BR) / BR), o = (j * BR * 2 + i) * 4;
        if (!n) { mir.img.data[o + 3] = dif.img.data[o + 3] = 0; continue; }
        const m = world(reflect(VIEW, n)).map((x) => x * 0.9);
        const e = irradiance(n);
        for (let q = 0; q < 3; q++) { mir.img.data[o + q] = disp(m[q]); dif.img.data[o + q] = disp(e[q]); }
        mir.img.data[o + 3] = dif.img.data[o + 3] = 255;
      }
      mir.cx.putImageData(mir.img, 0, 0);
      dif.cx.putImageData(dif.img, 0, 0);
    }

    UI.pointer(w.canvas, {
      hover: (x, y) => ((hover = [x, y]), (dirty = true)),
      drag: (x, y) => ((hover = [x, y]), (dirty = true)),
      down: (x, y) => ((hover = [x, y]), (dirty = true)),
      leave: () => ((hover = null), (dirty = true)),
    });

    APP.anim(el, () => {
      if (!dirty) return;
      const needs = st._k !== [st.rot, st.sunEl, st.strength].join();
      if (needs) { render(); st._k = [st.rot, st.sunEl, st.strength].join(); }
      dirty = false;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const m = 14, pw = W - 2 * m, ph = pw / 2, px0 = m, py0 = 22;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(pano.cv, px0, py0, pw, ph);
      ctx.strokeStyle = C.grid2; ctx.lineWidth = 1; ctx.strokeRect(px0, py0, pw, ph);
      const P = (u, v) => [px0 + u * pw, py0 + (1 - v) * ph];
      // longitude labels for scene axes (rotation moves the photo, not the axes)
      [['+X', [1, 0, 0], C.x], ['+Y', [0, 1, 0], C.y], ['−X', [-1, 0, 0], C.x], ['−Y', [0, -1, 0], C.y]].forEach(([s, d, col]) => {
        const [u] = toUV(d), q = P(u, 0.5);
        UI.draw.line(ctx, q[0], py0, q[0], py0 + ph, col + '66', 1, [3, 3]);
        UI.draw.text(ctx, s, q[0], py0 - 8, col, { size: 11, align: 'center', weight: 600 });
      });
      UI.draw.line(ctx, px0, py0 + ph / 2, px0 + pw, py0 + ph / 2, '#ffffff55', 1, [3, 3]);
      UI.draw.text(ctx, L({ en: 'horizon v = 0.5', mn: 'тэнгэрийн хаяа v = 0.5', ja: '地平線 v = 0.5' }), px0 + pw * 0.77, py0 + ph / 2 - 7, '#ffffffaa', { size: 10 });
      UI.draw.text(ctx, '+Z ↑ v = 1', px0 + pw - 4, py0 + 9, '#ffffffcc', { size: 10, align: 'right' });
      UI.draw.text(ctx, 'u = 0', px0 + 3, py0 + ph + 10, C.dim, { size: 10 });
      UI.draw.text(ctx, 'u = 1', px0 + pw - 3, py0 + ph + 10, C.dim, { size: 10, align: 'right' });
      const plotCircle = (c0, rad, col) => {
        // a small circle of fixed angular radius around direction c0, drawn on the panorama
        const a = Math.abs(c0[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
        let t1 = norm([c0[1] * a[2] - c0[2] * a[1], c0[2] * a[0] - c0[0] * a[2], c0[0] * a[1] - c0[1] * a[0]]);
        const t2 = [c0[1] * t1[2] - c0[2] * t1[1], c0[2] * t1[0] - c0[0] * t1[2], c0[0] * t1[1] - c0[1] * t1[0]];
        ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath();
        let prev = null;
        for (let k = 0; k <= 48; k++) {
          const t = (k / 48) * 2 * Math.PI, cr = Math.cos(rad), sr = Math.sin(rad);
          const d = [0, 1, 2].map((q) => c0[q] * cr + (t1[q] * Math.cos(t) + t2[q] * Math.sin(t)) * sr);
          const [u, v] = toUV(d), q = P(u, v);
          if (prev && Math.abs(q[0] - prev[0]) < pw / 2) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
          prev = q;
        }
        ctx.stroke();
      };
      if (st.tissot) [0, 30, 55, 72].forEach((lat) => [-0.37, 0.13].forEach((uu) => plotCircle(fromUV(uu + 0.5, 0.5 + lat / 180), 9 * DEG, '#ffe06699')));

      // balls
      const by = py0 + ph + 30, bs = Math.min((W - 3 * m) / 2 - 10, H - by - 56), bx1 = W / 2 - bs - 10, bx2 = W / 2 + 10;
      ctx.drawImage(mir.cv, bx1, by, bs, bs);
      ctx.drawImage(dif.cv, bx2, by, bs, bs);
      UI.draw.text(ctx, L({ en: 'mirror ball (reflections)', mn: 'толин бөмбөлөг (тусгал)', ja: '鏡の球（映り込み）' }), bx1 + bs / 2, by + bs + 12, C.text, { size: 11, align: 'center' });
      UI.draw.text(ctx, L({ en: 'white matte ball (lighting)', mn: 'цагаан бүдэг бөмбөлөг (гэрэлтүүлэг)', ja: '白いマットな球（照明）' }), bx2 + bs / 2, by + bs + 12, C.text, { size: 11, align: 'center' });
      UI.draw.text(ctx, L({ en: 'camera looks along +X', mn: 'камер +X чиглэлд харна', ja: 'カメラは+X方向を向く' }), W / 2, by - 10, C.dim, { size: 10, align: 'center' });

      // hover: find the direction, show it everywhere
      let d = null, src = '';
      if (hover) {
        const [x, y] = hover;
        if (x >= px0 && x <= px0 + pw && y >= py0 && y <= py0 + ph) { d = fromUV((x - px0) / pw, 1 - (y - py0) / ph); src = 'pano'; }
        else for (const [bx, kind] of [[bx1, 'mir'], [bx2, 'dif']]) {
          const n = ballNormal(((x - bx) / bs) * 2 - 1, -(((y - by) / bs) * 2 - 1));
          if (n && x >= bx && x <= bx + bs) { d = kind === 'mir' ? reflect(VIEW, n) : n; src = kind; }
        }
      }
      const sunS = rotZ(sunDir(), st.rot * DEG), [su, sv] = toUV(sunS), sq = P(su, sv);
      UI.draw.dot(ctx, sq[0], sq[1], 6, null, C.yellow);
      if (d) {
        const [u, v] = toUV(d), q = P(u, v);
        UI.draw.dot(ctx, q[0], q[1], 5, C.accent, '#fff');
        // where that direction shows up on the mirror ball: normal halfway between -view and d
        const n = norm([d[0] - VIEW[0], d[1] - VIEW[1], d[2] - VIEW[2]]);
        const px = dot(n, RIGHT), py = dot(n, UP), facing = -dot(n, VIEW) > 0;
        if (facing) UI.draw.dot(ctx, bx1 + (px + 1) / 2 * bs, by + (1 - py) / 2 * bs, 5, C.accent, '#fff');
        // on the matte ball the point whose normal = d is lit most by light from d
        if (-dot(d, VIEW) >= 0) UI.draw.dot(ctx, bx2 + (dot(d, RIGHT) + 1) / 2 * bs, by + (1 - dot(d, UP)) / 2 * bs, 5, C.cyan, '#fff');
        const c = world(d), ph_ = Math.atan2(d[1], d[0]), th = Math.asin(clamp(d[2], -1, 1));
        const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        const stretch = 1 / Math.max(0.02, Math.cos(th));
        w.readout.innerHTML = `<div class="calc wrap"><b>d</b> = (${UI.f(d[0], 2)}, ${UI.f(d[1], 2)}, ${UI.f(d[2], 2)})${src === 'mir' ? ' ' + L({ en: '(reflected ray r = v − 2(v·n)n)', mn: '(ойсон цацраг r = v − 2(v·n)n)', ja: '（反射ベクトル r = v − 2(v·n)n）' }) : src === 'dif' ? ' ' + L({ en: '(the surface normal)', mn: '(гадаргын нормаль)', ja: '（面の法線）' }) : ''}<br>
        φ = atan2(y, x) = ${UI.f(ph_ / DEG, 1)}° &nbsp; θ = asin(z) = ${UI.f(th / DEG, 1)}°<br>
        u = 0.5 − φ/2π = <b>${UI.f(u, 3)}</b> &nbsp; v = 0.5 + θ/π = <b>${UI.f(v, 3)}</b><br>
        ${L({ en: 'in a 4096×2048 HDRI: pixel', mn: '4096×2048 HDRI дээр: пиксел', ja: '4096×2048のHDRIでは：ピクセル' })} (${Math.floor(u * 4096)}, ${Math.floor((1 - v) * 2048)}) &nbsp; ${L({ en: 'value', mn: 'утга', ja: '値' })} ≈ <b>${lum >= 10 ? UI.f(lum, 0) : UI.f(lum, 2)}</b>${lum > 1 ? ' (> 1!)' : ''}<br>
        ${L({ en: 'a pixel here is stretched sideways ×', mn: 'энд нэг пиксел хажуу тийш сунасан ×', ja: 'ここでは1ピクセルが横に引き伸ばされている ×' })}${UI.f(stretch, 2)} (1 / cos θ)</div>`;
      } else {
        const E = irradiance([0, 0, 1]);
        const sunPart = 400 * st.strength * SUN_OMEGA * Math.max(0, sunS[2]);
        const tot = E.reduce((a, b) => a + b, 0) / 3 / 0.8 * Math.PI;
        w.readout.innerHTML = `<div class="calc wrap muted">${L({ en: 'Hover anywhere. The yellow ring is the sun:', mn: 'Хаана ч хамаагүй хулганаа аваач. Шар цагираг бол нар:', ja: 'どこでもホバー。黄色い輪が太陽：' })} u = ${UI.f(su, 3)}, v = ${UI.f(sv, 3)}.<br>
        ${L({ en: 'Light arriving on a floor that faces up:', mn: 'Дээшээ харсан шалан дээр ирэх гэрэл:', ja: '上向きの床に届く光：' })} E ≈ ${UI.f(tot, 2)}, ${L({ en: `of which the sun disc gives ${UI.f((100 * sunPart) / Math.max(1e-6, tot), 0)}%, though it covers only ${UI.f((100 * SUN_OMEGA) / (4 * Math.PI), 3)}% of the sky.`, mn: `үүнээс нарны диск ${UI.f((100 * sunPart) / Math.max(1e-6, tot), 0)}%-ийг өгнө, гэхдээ тэнгэрийн зөвхөн ${UI.f((100 * SUN_OMEGA) / (4 * Math.PI), 3)}%-ийг эзэлнэ.`, ja: `そのうち太陽の円盤が${UI.f((100 * sunPart) / Math.max(1e-6, tot), 0)}%。でも空の面積では${UI.f((100 * SUN_OMEGA) / (4 * Math.PI), 3)}%しかない。` })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Four kinds of lamp</h2>
<p>Chapter 7 used one direction for “the light”. Real scenes use several lights, and Blender has four types, each a different answer to <em>where does the light come from?</em></p>
<ul><li><b>Point</b>: light from one spot in all directions, like a bare bulb. Power in watts.</li>
<li><b>Spot</b>: a point light masked to a cone (<em>Spot Size</em>), with a soft edge (<em>Blend</em>).</li>
<li><b>Area</b>: a glowing rectangle or disc that shines to one side, like a softbox or a window. Power in watts.</li>
<li><b>Sun</b>: parallel light from infinitely far away. It has no position, only a direction, and its <em>Strength</em> is in W/m², the light arriving on each square metre.</li></ul>
<p>The three local lights get weaker with distance by the <strong>inverse-square law</strong>. The same light spreads over a sphere of area 4πd², so twice as far away the light covers four times the area and each square metre gets a quarter:</p>
<div class="eq">E = P · cos θ / (4π d²)</div>
<p>E is the <em>irradiance</em> (light arriving per square metre), P the power, d the distance and θ the angle between the light and the surface normal: the same cosine as Lambert’s law in chapter 7. The sun is so far away that d hardly changes across your scene, so it has no falloff at all.</p>
<p><strong>Shadow softness depends on the light’s size</strong>, not its power. A point of zero size gives a hard edge. A bigger light can be partly hidden: between full shadow (<em>umbra</em>) and full light there is a soft band (<em>penumbra</em>), where only some of the lamp is visible.</p>
<div data-w="lightLab"></div>
${box('try', 'en', `<ul><li>With <b>Point</b>, drag the lamp up to twice its height: the graph under the floor drops to about a quarter.</li>
<li>Raise <b>Radius</b> from 0: the shadow of the block gets soft edges. Hover the floor inside the soft band and read the “in light” percentage.</li>
<li>Switch to <b>Area</b> at the same power: it is brighter straight below than a point light (it shines into a half-sphere, not a whole one) and its shadow is softer.</li>
<li>Try <b>Sun</b>: moving it changes nothing but the angle. The graph is flat except in the shadow. A bigger <b>Angle</b> makes shadows blurrier the farther they are from the block, like real shadows of trees.</li></ul>`)}
${box('blender', 'en', `<ul><li>The default scene’s light is a 1000 W Point. Blender’s watts are light output, not the electrical watts printed on a bulb’s box, so do not copy those numbers.</li>
<li><b>Radius</b> (Point/Spot), <b>Size</b> (Area) and <b>Angle</b> (Sun) all control shadow softness.</li>
<li>A classic portrait setup is <strong>three-point lighting</strong>: a bright <em>key</em> light to one side and above, a weaker <em>fill</em> on the other side to lift the shadows, and a <em>rim</em> (back) light behind the subject that draws a bright outline and separates it from the background.</li>
<li>Large soft area lights look flattering and real; tiny strong lights look dramatic. A World HDRI (below) gives soft light from everywhere for free.</li></ul>`)}

<h2>The World: light from every direction</h2>
<p>Lamps are not the only light. Whatever a ray hits when it misses every object comes from the <strong>World</strong>: an infinitely large sphere around the scene. In Blender it is a shader like any material (World Properties, or the Shader Editor set to <em>World</em>), and its <b>Background</b> node gives a colour and a Strength for every direction. A flat grey World is the dim, even light you see in a new scene.</p>
<p>The realistic way to fill it is an <strong>HDRI</strong> (High Dynamic Range Image): a 360° photo of a real place, shot at several exposures and merged, so it stores the true brightness of everything. A normal photo stops at 1 (255); in an HDRI the sky is around 1–5 and the sun’s disc thousands. That range is why it can light a scene: the sun gives sharp shadows, the sky soft blue fill, the ground warm bounce, all in one image. Lighting a scene from a photo of its surroundings is called <strong>image-based lighting</strong>.</p>
<h3>Turning a direction into a pixel</h3>
<p>A sphere of directions has to fit into a flat rectangle. The usual layout is <strong>equirectangular</strong> (latitude–longitude), the same as a world map: the horizontal axis is the compass direction, the vertical axis is the height above the horizon. For a unit direction d = (x, y, z) with Z up:</p>
<div class="eq">φ = atan2(y, x) &nbsp;&nbsp; θ = asin(z)<br>u = 0.5 − φ / 2π &nbsp;&nbsp; v = 0.5 + θ / π</div>
<p>and back again: φ = (0.5 − u)·2π, θ = (v − 0.5)·π, d = (cos θ cos φ, cos θ sin φ, sin θ). So the image is twice as wide as it is tall (360° by 180°), the horizon is the middle row, straight up is the whole top row, and in Blender the centre of the image looks along <b>+X</b>. Every row covers a full circle, but the circles get smaller towards the poles: near the top, one degree of the sky is spread over many pixels. That is the same reason Greenland looks huge on a world map, and why the yellow circles below, all the same size in the sky, get wider as they go up.</p>
<p>A mirror shows the World in the direction of the <em>reflected</em> ray r = v − 2(v·n)n (chapter 7’s reflection). A matte surface instead adds up the light from the whole half-sphere above it, weighted by cos θ: that soft average is why an HDRI makes objects look like they belong in the photo.</p>
<div data-w="envmap"></div>
${box('try', 'en', `<ul><li>Hover the panorama and watch the dot on the mirror ball: the left side of the image (+Y) appears on the right of the ball, because the camera looks along +X. Hover the very top row: every u gives the same direction, straight up.</li>
<li>Turn on <b>Show stretching</b>: the yellow circles are all 9° wide in the sky. Near the top they are smeared sideways by 1 / cos θ.</li>
<li>Drag <b>Rotation Z</b>: the axes stay, the photo turns, and the sunny side of the matte ball moves with it. That is how you aim the sun of an HDRI.</li>
<li>With nothing hovered, read how much of the light on the floor comes from the sun: most of it, from a disc smaller than 0.1% of the sky. Lower the sun and that share falls.</li></ul>`)}
${box('blender', 'en', `<ul><li>World Properties ▸ Surface ▸ Color ▸ <b>Environment Texture</b>, then open the .hdr or .exr file. Free HDRIs: Poly Haven. HDR and EXR files are already linear (Blender reads them as Linear Rec.709), so leave that setting alone.</li>
<li>To rotate it, add a <b>Texture Coordinate</b> (Generated) → <b>Mapping</b> → Environment Texture chain (<kbd>Ctrl</kbd>+<kbd>T</kbd> with Node Wrangler) and change the Mapping’s Z rotation.</li>
<li>To light with the HDRI but show something else behind the objects, mix two Backgrounds with a <b>Light Path ▸ Is Camera Ray</b> factor; or turn on Film ▸ <b>Transparent</b> and composite later.</li>
<li>A very bright sun pixel in an HDRI is a common source of noise in Cycles: World ▸ Settings ▸ <b>Sampling: Auto</b> (importance sampling) finds it. Material Preview mode uses built-in HDRIs that never light the final render.</li></ul>`)}

<h2>Exposure and the view transform</h2>
<p>The render engine computes <strong>scene-referred</strong> values: real amounts of light, in linear numbers with no upper limit. A grey wall might be 0.18, a white sky 10, the sun’s disc 1000. A screen can only show 0 to 1. Something must squeeze 1000 into 1, and that is the job of two settings in <b>Color Management</b>:</p>
<ul><li><b>Exposure</b> multiplies everything by 2<sup>stops</sup>, exactly like a camera’s exposure. +1 stop doubles the light, −1 halves it.</li>
<li>The <b>View Transform</b> is a curve from scene light to display value. <b>Standard</b> just clips everything above 1, so bright areas turn into flat, oversaturated blobs. <b>AgX</b> (Blender’s default since 4.0; <em>Filmic</em> before) rolls highlights off gently the way film does, and drifts very bright colours towards white, the way an overexposed photo of a lamp looks.</li></ul>
<p>Last comes the <strong>display encoding</strong> (sRGB): screens expect values bent by roughly a power of 1/2.2, so that the dark tones get more of the 256 levels. The math, lighting and blending all happen in linear values <em>before</em> this step. That is why image textures holding colour use the sRGB colour space, while textures holding data (roughness, normal maps) must be set to <b>Non-Color</b>: they are numbers, not colours, and must not be bent.</p>
<div data-w="toneLab"></div>
${box('try', 'en', `<ul><li>In <b>Standard</b>, hover the window and the lamp: the scene values are 5 to 900, and they all show as 255. The orange lamp glow turns into a flat yellow disc. Lower <b>Exposure</b> to −4 and the sky comes back, but now the room is black. One curve cannot fit 13 stops.</li>
<li>Switch to <b>AgX</b> at 0: the room, the window and the lamp all keep detail. Compare the two curves: AgX bends instead of cutting.</li>
<li><b>False Color</b> is a real Blender view transform for checking exposure: grey means “around middle grey”, blue and purple are dark, yellow to red is bright, white is close to clipping.</li></ul>`)}

<h2>The camera: depth of field</h2>
<p>Chapter 3’s pinhole camera has everything sharp. A real lens gathers light through a hole of diameter <strong>f / N</strong> (focal length divided by the <strong>f-stop</strong>), and brings only one distance into perfect focus. A point nearer or farther than that focuses in front of or behind the sensor, so on the sensor it becomes a little disc, the <strong>circle of confusion</strong>:</p>
<div class="eq">c = f² / (N · (s − f)) · |d − s| / d</div>
<p>s is the focus distance and d the object’s distance. So blur grows with a <em>longer lens</em> (f²), a <em>wider aperture</em> (smaller N) and a <em>closer focus</em> point. The range of distances where c stays smaller than what the eye notices (about 0.03 mm on a full-frame sensor) is the <strong>depth of field</strong>.</p>
<div data-w="dofLab"></div>
${box('try', 'en', `<ul><li>Set the focus to 3 m: the figure is sharp, the box and the trees blur. Each coloured bar at the sensor is the blur circle for that distance.</li>
<li>Step the F-Stop from f/1.2 to f/22: the aperture closes and everything gets sharper. That is why landscapes are shot at f/11 and portraits at f/1.8.</li>
<li>Keep f/2.8 and change the Focal Length from 24 to 200 mm: telephoto lenses have much shallower depth of field.</li></ul>`)}
${box('blender', 'en', `<ul><li>Camera properties ▸ <b>Depth of Field</b>: turn it on, pick a <b>Focus Object</b> (it stays sharp even as things move) or a <b>Distance</b>, and set the <b>F-Stop</b> (default 2.8). It shows in the viewport through the camera (<kbd>Numpad 0</kbd>) in Material Preview and Rendered mode.</li>
<li>Scene scale matters: depth of field is computed in metres, so a 30 m tall “coffee cup” will look like a toy only if it really is toy-sized.</li>
<li>Render properties ▸ <b>Color Management</b>: View Transform (AgX, Filmic, Standard, Khronos PBR Neutral, False Color), Look (contrast presets) and Exposure. Use <b>Standard</b> only for flat graphics where exact colours matter.</li>
<li>Real-sun numbers work too: a Sun Strength around 1000 W/m² with Exposure near −8 behaves like a physical camera. Values of 3–10 at Exposure 0 look about the same and are easier to work with.</li></ul>`)}
${box('key', 'en', `<p>Lights differ in where their light comes from (point, spot, area, sun); local lights fall off as 1/d², and soft shadows come from large lights. The World is a sphere of light around the scene; an HDRI stores it as an equirectangular image (u from the compass direction, v from the height above the horizon), and its bright sun and soft sky light the scene together. The renderer works in unlimited linear light; Exposure and the View Transform (AgX) turn it into 0–1 display values. A lens blurs everything not at the focus distance by a circle that grows with focal length and aperture.</p>`)}`,

    mn: `
<h2>Дөрвөн төрлийн гэрэл</h2>
<p>7-р бүлэгт «гэрэл» гэж нэг чиглэл ашигласан. Жинхэнэ үзэгдэлд хэд хэдэн гэрэл байх ба Blender дөрвөн төрөлтэй, тус бүр <em>гэрэл хаанаас ирдэг вэ?</em> гэсэн асуултын өөр хариулт.</p>
<ul><li><b>Point</b>: нүцгэн чийдэн шиг нэг цэгээс бүх чиглэлд гэрэлтэнэ. Чадал ваттаар.</li>
<li><b>Spot</b>: конус хэлбэрээр хаалттай (<em>Spot Size</em>), зөөлөн ирмэгтэй (<em>Blend</em>) point гэрэл.</li>
<li><b>Area</b>: softbox эсвэл цонх шиг нэг тал руугаа гэрэлтдэг тэгш өнцөгт эсвэл дугуй. Чадал ваттаар.</li>
<li><b>Sun</b>: хязгааргүй холоос ирэх зэрэгцээ гэрэл. Байрлалгүй, зөвхөн чиглэлтэй бөгөөд <em>Strength</em> нь W/m² буюу квадрат метр бүрт ирэх гэрэл.</li></ul>
<p>Гурван орон нутгийн гэрэл <strong>урвуу квадратын хуулиар</strong> зайнаас хамаарч сулардаг. Нэг гэрэл 4πd² талбайтай бөмбөрцөгт тархах тул хоёр дахин хол байхад гэрэл дөрөв дахин том талбайг хамарч, квадрат метр бүрт дөрөвний нэг нь ногдоно:</p>
<div class="eq">E = P · cos θ / (4π d²)</div>
<p>E бол <em>гэрэлтүүлэг</em> (irradiance, квадрат метрт ирэх гэрэл), P чадал, d зай, θ гэрэл ба гадаргуугийн нормалийн хоорондох өнцөг: 7-р бүлгийн Ламбертын хуулийн тэр косинус. Нар маш хол тул таны үзэгдэл даяар d бараг өөрчлөгдөхгүй, тиймээс огт сулардаггүй.</p>
<p><strong>Сүүдрийн зөөлөн нь гэрлийн хэмжээнээс хамаардаг</strong>, чадлаас биш. Тэг хэмжээтэй цэг хурц ирмэг өгнө. Том гэрэл хэсэгчлэн далдлагдаж болно: бүтэн сүүдэр (<em>umbra</em>) ба бүтэн гэрлийн хооронд чийдэнгийн зөвхөн хэсэг нь харагдах зөөлөн зурвас (<em>penumbra</em>) бий.</p>
<div data-w="lightLab"></div>
${box('try', 'mn', `<ul><li><b>Point</b>-той үед чийдэнг хоёр дахин өндөрт чир: шалны доорх график ойролцоогоор дөрөвний нэг болж буурна.</li>
<li><b>Radius</b>-ийг 0-ээс өсгө: хайрцгийн сүүдэр зөөлөн ирмэгтэй болно. Зөөлөн зурвас дотор шалан дээр хулганаа аваачиж «гэрэлд» хувийг унш.</li>
<li>Ижил чадалтай <b>Area</b> руу шилж: point гэрлээс шууд доор нь илүү тод (бүхэл бөмбөрцөг биш хагас бөмбөрцөг рүү гэрэлтдэг), сүүдэр нь илүү зөөлөн.</li>
<li><b>Sun</b>-ийг туршаарай: хөдөлгөхөд зөвхөн өнцөг өөрчлөгдөнө. График сүүдрээс бусад газарт хавтгай. Том <b>Angle</b> нь модны жинхэнэ сүүдэр шиг хайрцгаас холдох тусам сүүдрийг бүдгэрүүлнэ.</li></ul>`)}
${box('blender', 'mn', `<ul><li>Анхдагч үзэгдлийн гэрэл 1000 W-ын Point. Blender-ийн ватт бол гэрлийн гаралт, чийдэнгийн хайрцаг дээр бичсэн цахилгааны ватт биш, тиймээс тэр тоог бүү хуулаарай.</li>
<li><b>Radius</b> (Point/Spot), <b>Size</b> (Area), <b>Angle</b> (Sun) бүгд сүүдрийн зөөлөнг удирдана.</li>
<li>Хөрөг зургийн сонгодог тохиргоо бол <strong>гурван цэгийн гэрэлтүүлэг</strong>: нэг тал ба дээрээс тод <em>key</em> гэрэл, сүүдрийг өргөх эсрэг талын сул <em>fill</em>, объектын ард тод хүрээ зурж арын дэвсгэрээс салгадаг <em>rim</em> (back) гэрэл.</li>
<li>Том зөөлөн area гэрэл сайхан, бодитой харагдана; жижиг хүчтэй гэрэл драмтай харагдана. World HDRI (доор) хаа сайгүйгээс зөөлөн гэрлийг үнэгүй өгнө.</li></ul>`)}

<h2>World: бүх чиглэлээс ирэх гэрэл</h2>
<p>Гэрэл зөвхөн чийдэнгээс ирэхгүй. Ямар ч объектод тусалгүй өнгөрсөн цацраг юуг «харах» вэ гэдгийг <strong>World</strong> шийднэ: үзэгдлийг тойрсон хязгааргүй том бөмбөрцөг. Blender-т энэ нь бусад материалтай адил shader (World Properties, эсвэл Shader Editor-ыг <em>World</em> болгоно), түүний <b>Background</b> зангилаа чиглэл бүрт өнгө ба Strength өгнө. Шинэ үзэгдлийн бүдэг жигд гэрэл бол энгийн саарал World.</p>
<p>Бодит байдлаар дүүргэх арга бол <strong>HDRI</strong> (High Dynamic Range Image): жинхэнэ газрын 360° зураг, хэд хэдэн exposure-оор авч нэгтгэсэн тул бүх зүйлийн жинхэнэ тод байдлыг хадгална. Энгийн зураг 1 (255)-д зогсдог; HDRI-д тэнгэр ойролцоогоор 1–5, нарны диск хэдэн мянга. Энэ өргөн хүрээ л үзэгдлийг гэрэлтүүлж чадах шалтгаан: нар хурц сүүдэр, тэнгэр зөөлөн цэнхэр гэрэл, газар дулаан ойлт өгнө, бүгд нэг зурагт. Орчныхоо зургаар үзэгдлийг гэрэлтүүлэхийг <strong>зурагт суурилсан гэрэлтүүлэг</strong> (image-based lighting) гэнэ.</p>
<h3>Чиглэлийг пиксел болгох</h3>
<p>Чиглэлийн бөмбөрцгийг хавтгай тэгш өнцөгтөд багтаах хэрэгтэй. Түгээмэл зохион байгуулалт бол <strong>equirectangular</strong> (өргөрөг–уртраг), дэлхийн газрын зурагтай адил: хэвтээ тэнхлэг нь зүг, босоо тэнхлэг нь тэнгэрийн хаяанаас дээших өндөр. Z дээшээ байх нэгж чиглэл d = (x, y, z)-ийн хувьд:</p>
<div class="eq">φ = atan2(y, x) &nbsp;&nbsp; θ = asin(z)<br>u = 0.5 − φ / 2π &nbsp;&nbsp; v = 0.5 + θ / π</div>
<p>буцаад: φ = (0.5 − u)·2π, θ = (v − 0.5)·π, d = (cos θ cos φ, cos θ sin φ, sin θ). Тиймээс зураг өндрөөсөө хоёр дахин өргөн (360° × 180°), тэнгэрийн хаяа дунд мөр, яг дээш нь бүхэл дээд мөр, Blender-т зургийн төв <b>+X</b> чиглэлд харна. Мөр бүр бүтэн тойрог хамардаг ч тойрог туйл руу ойртох тусам жижгэрнэ: дээд хэсэгт тэнгэрийн нэг градус олон пикселд тархана. Дэлхийн газрын зураг дээр Гренланд асар том харагддаг шалтгаан ч мөн адил, доорх тэнгэрт ижил хэмжээтэй шар тойргууд дээшлэх тусам өргөсдөг шалтгаан ч энэ.</p>
<p>Толь World-ийг <em>ойсон</em> цацраг r = v − 2(v·n)n-ийн чиглэлд харуулна (7-р бүлгийн ойлт). Харин бүдэг гадаргуу дээрх бүхэл хагас бөмбөрцгийн гэрлийг cos θ жингээр нэмнэ: тэр зөөлөн дундаж л HDRI объектыг зурагт яг багтаж байгаа мэт харагдуулдаг.</p>
<div data-w="envmap"></div>
${box('try', 'mn', `<ul><li>Панорам дээр хулганаа аваачаад толин бөмбөлөг дээрх цэгийг ажигла: камер +X чиглэлд харж байгаа тул зургийн зүүн тал (+Y) бөмбөлгийн баруун талд гарна. Хамгийн дээд мөрөнд аваач: ямар ч u яг дээш гэсэн нэг чиглэл өгнө.</li>
<li><b>Сунгалтыг харуулах</b>-ыг асаа: шар тойрог бүр тэнгэрт 9° өргөн. Дээд хэсэгт 1 / cos θ дахин хажуу тийш сунана.</li>
<li><b>Rotation Z</b>-г чир: тэнхлэгүүд хэвээр, зураг эргэж, бүдэг бөмбөлгийн нартай тал хамт хөдөлнө. HDRI-ийн нарыг ингэж чиглүүлнэ.</li>
<li>Юу ч сонгоогүй үед шалан дээрх гэрлийн хэдэн хувь нараас ирж байгааг унш: ихэнх нь, тэнгэрийн 0.1%-иас бага дискнээс. Нарыг доошлуулахад тэр хувь буурна.</li></ul>`)}
${box('blender', 'mn', `<ul><li>World Properties ▸ Surface ▸ Color ▸ <b>Environment Texture</b>, дараа нь .hdr эсвэл .exr файлаа нээ. Үнэгүй HDRI: Poly Haven. HDR файл аль хэдийн шугаман тул байгаагаар нь ашигла.</li>
<li>Эргүүлэхийн тулд <b>Texture Coordinate</b> (Generated) → <b>Mapping</b> → Environment Texture гинж нэмж (Node Wrangler-тэй бол <kbd>Ctrl</kbd>+<kbd>T</kbd>), Mapping-ийн Z эргэлтийг өөрчил.</li>
<li>HDRI-ээр гэрэлтүүлээд ард нь өөр зүйл харуулахын тулд хоёр Background-ыг <b>Light Path ▸ Is Camera Ray</b> коэффициентээр холь; эсвэл Film ▸ <b>Transparent</b>-ыг асаагаад дараа нь composite хий.</li>
<li>HDRI доторх маш тод нарны пиксел Cycles-ийн шуугианы түгээмэл эх үүсвэр: World ▸ Settings ▸ <b>Sampling: Auto</b> (importance sampling) түүнийг олно. Material Preview горимын суулгасан HDRI эцсийн рендерийг хэзээ ч гэрэлтүүлэхгүй.</li></ul>`)}

<h2>Exposure ба view transform</h2>
<p>Рендер хөдөлгүүр <strong>үзэгдэлд суурилсан</strong> (scene-referred) утга тооцдог: дээд хязгааргүй шугаман тоогоор илэрхийлсэн гэрлийн жинхэнэ хэмжээ. Саарал хана 0.18, цагаан тэнгэр 10, нарны диск 1000 байж болно. Дэлгэц зөвхөн 0-ээс 1 хүртэл харуулна. Ямар нэг зүйл 1000-г 1 рүү шахах ёстой бөгөөд энэ нь <b>Color Management</b>-ийн хоёр тохиргооны ажил:</p>
<ul><li><b>Exposure</b> бүх зүйлийг 2<sup>stop</sup>-оор үржүүлнэ, яг камерын exposure шиг. +1 stop гэрлийг хоёр дахин, −1 хагас болгоно.</li>
<li><b>View Transform</b> бол үзэгдлийн гэрлээс дэлгэцийн утга руу хийх муруй. <b>Standard</b> 1-ээс дээш бүгдийг тайрах тул тод хэсгүүд хавтгай, хэт ханасан толбо болно. <b>AgX</b> (4.0-ээс хойш Blender-ийн анхдагч; өмнө нь <em>Filmic</em>) хальс шиг тод хэсгийг зөөлөн буулгаж, маш тод өнгийг цагаан руу шилжүүлнэ, яг хэт гэрэлтүүлсэн чийдэнгийн зураг шиг.</li></ul>
<p>Хамгийн сүүлд <strong>дэлгэцийн кодчилол</strong> (sRGB) ирнэ: дэлгэц утгыг ойролцоогоор 1/2.2 зэргээр нугалсан байхыг хүлээдэг бөгөөд ингэснээр харанхуй өнгө 256 түвшний илүү ихийг авна. Математик, гэрэлтүүлэг, холилт бүгд энэ алхмаас <em>өмнө</em> шугаман утгаар хийгддэг. Тиймээс өнгө агуулсан зураг текстур sRGB өнгөний огторгуй ашиглаж, өгөгдөл агуулсан текстурыг (roughness, normal map) <b>Non-Color</b> болгох ёстой: тэд өнгө биш тоо тул нугалж болохгүй.</p>
<div data-w="toneLab"></div>
${box('try', 'mn', `<ul><li><b>Standard</b>-д цонх, чийдэн дээр хулганаа аваач: үзэгдлийн утга 5-аас 900 ба бүгд 255 болж харагдана. Улбар шар чийдэнгийн туяа хавтгай шар диск болно. <b>Exposure</b>-ийг −4 болговол тэнгэр эргэн гарч ирэх ч өрөө хар болно. Нэг муруй 13 stop-ыг багтааж чадахгүй.</li>
<li>0 дээр <b>AgX</b> руу шилж: өрөө, цонх, чийдэн бүгд нарийн ширхэгээ хадгална. Хоёр муруйг харьцуул: AgX тайрахын оронд нугалдаг.</li>
<li><b>False Color</b> бол exposure-ыг шалгадаг Blender-ийн жинхэнэ view transform: саарал нь «дунд саарлын орчим», цэнхэр, нил ягаан нь харанхуй, шараас улаан нь тод, цагаан нь тайрагдахад ойр.</li></ul>`)}

<h2>Камер: гүний хурц (depth of field)</h2>
<p>3-р бүлгийн зүү нүхэн камерт бүх зүйл хурц. Жинхэнэ дуран гэрлийг <strong>f / N</strong> диаметртэй (фокусын зайг <strong>f-stop</strong>-д хуваасан) нүхээр цуглуулж, зөвхөн нэг зайг төгс фокуст оруулна. Түүнээс ойр эсвэл хол цэг мэдрэгчийн өмнө эсвэл ард фокуслах тул мэдрэгч дээр жижиг диск буюу <strong>бүдгэрлийн тойрог</strong> (circle of confusion) болно:</p>
<div class="eq">c = f² / (N · (s − f)) · |d − s| / d</div>
<p>s фокусын зай, d объектын зай. Тиймээс бүдгэрэл <em>урт дуран</em> (f²), <em>өргөн диафрагм</em> (бага N), <em>ойр фокус</em>-оор өсдөг. c нүдэнд мэдрэгдэхээс (бүтэн хүрээний мэдрэгч дээр ойролцоогоор 0.03 мм) бага байх зайн мужийг <strong>гүний хурц</strong> гэнэ.</p>
<div data-w="dofLab"></div>
${box('try', 'mn', `<ul><li>Фокусыг 3 м болго: хүн хурц, хайрцаг ба модод бүдэг. Мэдрэгч дээрх өнгөт зураас бүр тухайн зайн бүдгэрлийн тойрог.</li>
<li>F-Stop-ыг f/1.2-оос f/22 хүртэл алхамчил: диафрагм хаагдаж бүх зүйл хурц болно. Тиймээс байгалийн зургийг f/11-д, хөрөг зургийг f/1.8-д авдаг.</li>
<li>f/2.8 хэвээр үлдээгээд Focal Length-ийг 24-өөс 200 мм болго: телефото дурангийн гүний хурц хамаагүй нимгэн.</li></ul>`)}
${box('blender', 'mn', `<ul><li>Камерын тохиргоо ▸ <b>Depth of Field</b>: асааж, <b>Focus Object</b> (юм хөдлөхөд ч хурц хэвээр) эсвэл <b>Distance</b> сонгоод <b>F-Stop</b>-ыг тохируул (анхдагч 2.8). Камераар (<kbd>Numpad 0</kbd>) Material Preview, Rendered горимд viewport-д харагдана.</li>
<li>Үзэгдлийн масштаб чухал: гүний хурц метрээр тооцоологддог тул 30 м өндөр «кофены аяга» жинхэнэ тоглоомын хэмжээтэй байж л тоглоом шиг харагдана.</li>
<li>Рендерийн тохиргоо ▸ <b>Color Management</b>: View Transform (AgX, Filmic, Standard, Khronos PBR Neutral, False Color), Look (тодролын бэлэн тохиргоо), Exposure. <b>Standard</b>-ийг зөвхөн өнгө яг таарах ёстой хавтгай график дээр ашигла.</li>
<li>Нарны жинхэнэ тоо ч ажиллана: ойролцоогоор 1000 W/m² Sun Strength, −8 орчим Exposure нь физик камер шиг ажиллана. Exposure 0 үед 3–10 утга бараг ижил харагдах бөгөөд ашиглахад хялбар.</li></ul>`)}
${box('key', 'mn', `<p>Гэрлүүд гэрэл хаанаас ирэхээрээ ялгаатай (point, spot, area, sun); орон нутгийн гэрэл 1/d²-аар сулардаг, зөөлөн сүүдэр том гэрлээс гардаг. World бол үзэгдлийг тойрсон гэрлийн бөмбөрцөг; HDRI түүнийг equirectangular зураг болгон хадгална (u нь зүг, v нь тэнгэрийн хаяанаас дээших өндөр), тод нар ба зөөлөн тэнгэр нь хамтдаа үзэгдлийг гэрэлтүүлнэ. Рендерлэгч хязгааргүй шугаман гэрлээр ажилладаг; Exposure ба View Transform (AgX) үүнийг 0–1 дэлгэцийн утга болгоно. Дуран фокусын зайд биш бүх зүйлийг фокусын зай ба диафрагмаар томордог тойргоор бүдгэрүүлнэ.</p>`)}`,

    ja: `
<h2>4種類のライト</h2>
<p>第7章では「光」を1つの向きとして扱いました。本物のシーンではライトをいくつも使い、Blenderには4種類あります。それぞれ<em>光はどこから来るのか？</em>への別々の答えです。</p>
<ul><li><b>Point</b>：裸電球のように、1点から全方向に光る。パワーはワット。</li>
<li><b>Spot</b>：ポイントライトを円すい（<em>Spot Size</em>）で切り取ったもの。ふちのぼかしは <em>Blend</em>。</li>
<li><b>Area</b>：ソフトボックスや窓のように、片側に光る長方形や円盤。パワーはワット。</li>
<li><b>Sun</b>：無限に遠くから来る平行光。位置はなく向きだけを持ち、<em>Strength</em> の単位はW/m²（1平方メートルあたりに届く光）。</li></ul>
<p>3つのローカルライトは、<strong>逆二乗の法則</strong>で距離とともに弱くなります。同じ光が面積4πd²の球面に広がるので、2倍遠いと光は4倍の面積に広がり、1平方メートルあたりは4分の1になります：</p>
<div class="eq">E = P · cos θ / (4π d²)</div>
<p>Eは<em>放射照度</em>（1平方メートルに届く光）、Pはパワー、dは距離、θは光と面の法線のなす角です。第7章のランバートの法則と同じコサインです。太陽はとても遠いので、シーンの中でdはほとんど変わらず、減衰がまったくありません。</p>
<p><strong>影のやわらかさはライトの大きさで決まります</strong>。パワーではありません。大きさゼロの点はくっきりした影を作ります。大きなライトは一部だけ隠れることがあり、完全な影（<em>本影</em>）と完全な光のあいだに、ライトの一部だけが見えるやわらかい帯（<em>半影</em>）ができます。</p>
<div data-w="lightLab"></div>
${box('try', 'ja', `<ul><li><b>Point</b> でライトを2倍の高さまでドラッグすると、床の下のグラフがおよそ4分の1に下がります。</li>
<li><b>Radius</b> を0から上げると、箱の影のふちがやわらかくなります。やわらかい帯の中の床にホバーして「光が当たる割合」を読んでみましょう。</li>
<li>同じパワーのまま <b>Area</b> に切り替えると、真下はポイントライトより明るくなります（球全体ではなく半球にだけ光るから）。影もやわらかくなります。</li>
<li><b>Sun</b> を試しましょう。動かして変わるのは角度だけ。グラフは影以外は平らです。<b>Angle</b> を大きくすると、本物の木の影のように、箱から離れるほど影がぼやけます。</li></ul>`)}
${box('blender', 'ja', `<ul><li>初期シーンのライトは1000 WのPointです。Blenderのワットは光の出力で、電球の箱に書かれた消費電力ではありません。その数字をそのまま使わないように。</li>
<li><b>Radius</b>（Point/Spot）、<b>Size</b>（Area）、<b>Angle</b>（Sun）はどれも影のやわらかさを決めます。</li>
<li>人物撮影の定番は<strong>3点照明</strong>です。斜め上から当てる明るい<em>キーライト</em>、反対側から影を持ち上げる弱めの<em>フィルライト</em>、被写体の後ろから輪郭を光らせて背景から浮かせる<em>リムライト</em>（バックライト）。</li>
<li>大きくやわらかいエリアライトは自然で美しく、小さく強いライトはドラマチックに見えます。ワールドのHDRI（下で説明）なら、あらゆる方向からのやわらかい光がタダで手に入ります。</li></ul>`)}

<h2>ワールド：あらゆる方向からの光</h2>
<p>光はライトからだけ来るわけではありません。どのオブジェクトにも当たらなかった光線が見るものは<strong>ワールド</strong>が決めます。シーンを取り囲む無限に大きな球です。Blenderではマテリアルと同じシェーダーで（World Properties、またはシェーダーエディターを<em>World</em>に切り替え）、<b>Background</b>ノードが方向ごとに色と強さを与えます。新しいシーンの薄暗く均一な光は、ただのグレーのワールドです。</p>
<p>リアルに満たす方法が<strong>HDRI</strong>（High Dynamic Range Image）です。実在の場所の360°写真を複数の露出で撮って合成したもので、すべての本当の明るさを記録しています。普通の写真は1（255）で頭打ちですが、HDRIでは空が1〜5ほど、太陽の円盤は数千になります。この幅があるからシーンを照らせるのです。太陽はくっきりした影、空はやわらかな青い補助光、地面は暖かい照り返しを、1枚の画像でまとめて与えます。周囲の写真でシーンを照らすことを<strong>イメージベースドライティング</strong>と呼びます。</p>
<h3>方向をピクセルに変える</h3>
<p>方向の球を平らな長方形に収める必要があります。よく使う配置は<strong>正距円筒図法</strong>（equirectangular、緯度経度）で、世界地図と同じです。横軸が方位、縦軸が地平線からの高さです。Zが上の単位方向 d = (x, y, z) に対して：</p>
<div class="eq">φ = atan2(y, x) &nbsp;&nbsp; θ = asin(z)<br>u = 0.5 − φ / 2π &nbsp;&nbsp; v = 0.5 + θ / π</div>
<p>逆向きは φ = (0.5 − u)·2π、θ = (v − 0.5)·π、d = (cos θ cos φ, cos θ sin φ, sin θ)。だから画像は横が縦の2倍（360°×180°）、地平線は真ん中の行、真上は一番上の行全体で、Blenderでは画像の中央が<b>+X</b>方向を向きます。どの行も1周分を持ちますが、その円は極に近いほど小さくなるので、上のほうでは空の1度が多くのピクセルに引き伸ばされます。世界地図でグリーンランドが巨大に見えるのと同じ理由で、下の黄色い円（空ではすべて同じ大きさ）が上ほど横長になる理由でもあります。</p>
<p>鏡は<em>反射した</em>光線 r = v − 2(v·n)n の方向のワールドを映します（7章の反射）。マットな面はそうではなく、上の半球全体の光をcos θの重みで足し合わせます。このやわらかな平均こそ、HDRIで照らした物体が写真の中に自然になじむ理由です。</p>
<div data-w="envmap"></div>
${box('try', 'ja', `<ul><li>パノラマにホバーして鏡の球の点を見てみよう。カメラが+Xを向いているので、画像の左側（+Y）は球の右側に映る。一番上の行にホバーすると、どのuでも同じ「真上」の方向になる。</li>
<li><b>伸びを表示</b>をオン：黄色い円はどれも空の中で9°の大きさ。上のほうでは1 / cos θ倍だけ横に伸びる。</li>
<li><b>回転 Z</b>をドラッグ：軸はそのままで写真が回り、マットな球の日の当たる側も一緒に動く。HDRIの太陽の向きはこうして合わせる。</li>
<li>何もホバーしていないとき、床に届く光のうち太陽からの割合を読んでみよう。ほとんどが、空の0.1%にも満たない円盤から来ている。太陽を低くするとその割合は下がる。</li></ul>`)}
${box('blender', 'ja', `<ul><li>World Properties ▸ Surface ▸ Color ▸ <b>Environment Texture</b> を選び、.hdr か .exr を開く。無料のHDRIならPoly Haven。HDRファイルはもともとリニアなので、そのまま使う。</li>
<li>回すには <b>Texture Coordinate</b>（Generated）→ <b>Mapping</b> → Environment Texture とつなぎ（Node Wranglerなら <kbd>Ctrl</kbd>+<kbd>T</kbd>）、MappingのZ回転を変える。</li>
<li>HDRIで照らしつつ背景には別のものを見せたいときは、2つのBackgroundを <b>Light Path ▸ Is Camera Ray</b> を係数にしてミックスする。または Film ▸ <b>Transparent</b> をオンにして後で合成する。</li>
<li>HDRIの中の非常に明るい太陽のピクセルは、Cyclesのノイズのよくある原因。World ▸ Settings ▸ <b>Sampling: Auto</b>（重点的サンプリング）がそれを見つけてくれる。Material Previewモードの組み込みHDRIは、最終レンダーを照らすことはない。</li></ul>`)}

<h2>露出とビュー変換</h2>
<p>レンダーエンジンが計算するのは<strong>シーン参照</strong>の値です。上限のないリニアな数で表した、本物の光の量です。グレーの壁は0.18、白い空は10、太陽の円盤は1000かもしれません。画面に出せるのは0〜1だけ。何かが1000を1に押し込まなければならず、それが <b>Color Management</b> の2つの設定の仕事です：</p>
<ul><li><b>Exposure</b> はすべてを2<sup>段数</sup>倍します。カメラの露出とまったく同じで、+1段で光が2倍、−1段で半分。</li>
<li><b>View Transform</b> は、シーンの光から表示値へのカーブです。<b>Standard</b> は1を超えた部分をただ切り捨てるので、明るい所がのっぺりした、彩度の高すぎるかたまりになります。<b>AgX</b>（Blender 4.0以降の既定。それ以前は <em>Filmic</em>）はフィルムのようにハイライトをなだらかに丸め、とても明るい色を白へ寄せます。露出オーバーで撮ったランプの写真と同じ見え方です。</li></ul>
<p>最後が<strong>ディスプレイ用のエンコード</strong>（sRGB）です。画面は値がおよそ1/2.2乗で曲げられていることを前提にしていて、そうすると暗い階調に256段階の多くが割り当てられます。計算、ライティング、合成はすべてこのステップの<em>前</em>に、リニアな値で行われます。だから色を持つ画像テクスチャはsRGBの色空間を使い、データを持つテクスチャ（ラフネス、ノーマルマップ）は <b>Non-Color</b> にしなければなりません。色ではなく数なので、曲げてはいけないのです。</p>
<div data-w="toneLab"></div>
${box('try', 'ja', `<ul><li><b>Standard</b> で窓とランプにホバーすると、シーンの値は5〜900なのに、どれも255と表示されます。オレンジのランプの光はのっぺりした黄色い円盤に。<b>Exposure</b> を−4に下げると空は戻りますが、今度は部屋が真っ黒。1本のカーブでは13段は収まりません。</li>
<li>0のまま <b>AgX</b> に切り替えると、部屋も窓もランプもディテールが残ります。2本のカーブを比べてください。AgXは切るのではなく曲げています。</li>
<li><b>False Color</b> は露出チェック用の、Blenderに実在するビュー変換です。グレーは「中間グレー付近」、青や紫は暗い、黄〜赤は明るい、白はクリップ寸前。</li></ul>`)}

<h2>カメラ：被写界深度</h2>
<p>第3章のピンホールカメラでは、すべてがシャープでした。本物のレンズは直径 <strong>f / N</strong>（焦点距離を<strong>F値</strong>で割ったもの）の穴から光を集め、ある1つの距離だけを完全にピントが合った状態にします。それより近い点や遠い点はセンサーの手前や奥で焦点を結ぶので、センサー上では小さな円盤、<strong>錯乱円</strong>になります：</p>
<div class="eq">c = f² / (N · (s − f)) · |d − s| / d</div>
<p>sはピントを合わせた距離、dは物体の距離です。つまりボケは<em>長いレンズ</em>（f²）、<em>開いた絞り</em>（小さなN）、<em>近いピント位置</em>で大きくなります。cが目に気づかれない大きさ（フルサイズのセンサーで約0.03 mm）より小さいままの距離の範囲が<strong>被写界深度</strong>です。</p>
<div data-w="dofLab"></div>
${box('try', 'ja', `<ul><li>ピントを3 mにすると、人物はシャープで、箱と木はボケます。センサー上の色つきの棒が、それぞれの距離の錯乱円です。</li>
<li>F値をf/1.2からf/22まで変えると、絞りが閉じてすべてがシャープになります。だから風景はf/11、ポートレートはf/1.8で撮るのです。</li>
<li>f/2.8のまま焦点距離を24から200 mmに変えましょう。望遠レンズは被写界深度がずっと浅くなります。</li></ul>`)}
${box('blender', 'ja', `<ul><li>カメラのプロパティ ▸ <b>Depth of Field</b>：オンにして、<b>Focus Object</b>（動いてもピントが合い続ける）か <b>Distance</b> を選び、<b>F-Stop</b> を設定（既定2.8）。カメラビュー（<kbd>テンキー0</kbd>）のマテリアルプレビューやレンダー表示でビューポートにも反映されます。</li>
<li>シーンのスケールが大事です。被写界深度はメートル単位で計算されるので、高さ30 mの「コーヒーカップ」は、本当にミニチュアサイズでないとミニチュアらしく見えません。</li>
<li>レンダープロパティ ▸ <b>Color Management</b>：View Transform（AgX、Filmic、Standard、Khronos PBR Neutral、False Color）、Look（コントラストのプリセット）、Exposure。<b>Standard</b> は色を正確に合わせたい平面的なグラフィックだけに使いましょう。</li>
<li>本物の太陽の数値でも大丈夫です。Sun Strength 約1000 W/m²、Exposure 約−8で物理的なカメラと同じふるまいになります。Exposure 0でStrength 3〜10でもほぼ同じ見た目になり、扱いやすいです。</li></ul>`)}
${box('key', 'ja', `<p>ライトは光の出どころ（点・スポット・面・太陽）で違い、ローカルライトは1/d²で減衰し、やわらかい影は大きなライトから生まれる。ワールドはシーンを包む光の球で、HDRIはそれを正距円筒図法の画像（uは方位、vは地平線からの高さ）として記録し、明るい太陽とやわらかい空がいっしょにシーンを照らす。レンダラーは上限のないリニアな光で計算し、ExposureとView Transform（AgX）がそれを0〜1の表示値に変える。レンズはピント距離以外のものを、焦点距離と絞りで大きくなる円でぼかす。</p>`)}`,
  };

  APP.chapter({
    id: 'lighting',
    num: 21,
    part: 3,
    title: { en: 'Lights, camera & colour', mn: 'Гэрэл, камер ба өнгө', ja: 'ライト・カメラ・色' },
    lead: {
      en: 'Light types and the inverse-square law, lighting from an HDRI, why AgX exists, and how a lens decides what is sharp.',
      mn: 'Гэрлийн төрөл ба урвуу квадратын хууль, HDRI-ээр гэрэлтүүлэх, AgX яагаад байдаг, дуран юуг хурц болгохыг хэрхэн шийддэг вэ.',
      ja: 'ライトの種類と逆二乗の法則、HDRIによる照明、AgXがある理由、レンズが何をシャープにするか。',
    },
    blurb: { en: 'Point/Spot/Area/Sun, soft shadows, World HDRI, equirectangular maps, exposure, AgX, depth of field.', mn: 'Point/Spot/Area/Sun, зөөлөн сүүдэр, World HDRI, equirectangular зураг, exposure, AgX, гүний хурц.', ja: 'Point/Spot/Area/Sun・やわらかい影・ワールドHDRI・正距円筒図法・露出・AgX・被写界深度。' },
    body,
    widgets: { lightLab, envmap, toneLab, dofLab },
  });
})();
