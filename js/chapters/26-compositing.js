(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const enc = (x) => Math.round(255 * Math.pow(clamp(x, 0, 1), 1 / 2.2)); // linear → sRGB byte
  const v3s = (v) => `(${v.map((x) => f2(x)).join(', ')})`;

  // ------------------------------------------------------------------ widget: render passes and how Combined is built from them
  const PASSES = [
    ['combined', 'Combined'],
    ['diffdir', 'Diffuse Direct'],
    ['diffind', 'Diffuse Indirect'],
    ['diffcol', 'Diffuse Color'],
    ['glossdir', 'Glossy Direct'],
    ['glossind', 'Glossy Indirect'],
    ['emit', 'Emission'],
    ['z', 'Depth (Z)'],
    ['normal', 'Normal'],
    ['mist', 'Mist'],
  ];
  function renderScene(RW, RH) {
    // a pinhole camera looking at a sphere on a checker floor with a sun, a sky and a small glowing ball
    const eye = [5.2, -6.4, 2.6], tgt = [0, 0, 0.8];
    const f = V3.norm(V3.sub(tgt, eye)), r = V3.norm(V3.cross(f, [0, 0, 1])), u = V3.cross(r, f);
    const sun = V3.norm([-0.55, -0.35, 0.76]), SUN = 2.3;
    const S1 = { c: [0, 0, 1], r: 1 }, S2 = { c: [-1.5, -1.1, 0.32], r: 0.32 }, S3 = { c: [1.6, 1.4, 0.55], r: 0.55 };
    const sky = (d) => {
      const t = clamp(d[2] * 0.5 + 0.5, 0, 1);
      return [0.25 + 0.35 * (1 - t), 0.38 + 0.3 * (1 - t), 0.62 + 0.15 * t].map((x) => x * 0.9);
    };
    const hitS = (o, d, S) => {
      const oc = V3.sub(o, S.c), b = V3.dot(oc, d), c = V3.dot(oc, oc) - S.r * S.r, h = b * b - c;
      if (h < 0) return Infinity;
      const t = -b - Math.sqrt(h);
      return t > 1e-4 ? t : Infinity;
    };
    const occl = (p, d) => hitS(p, d, S1) < Infinity || hitS(p, d, S3) < Infinity;
    const N = RW * RH, P = {};
    for (const [k] of PASSES) P[k] = new Float32Array(N * 3);
    P.id = new Uint8Array(N);
    const fov = Math.tan(20 * DEG);
    for (let j = 0; j < RH; j++)
      for (let i = 0; i < RW; i++) {
        const k = j * RW + i, sx = ((i + 0.5) / RW - 0.5) * 2 * fov * (RW / RH), sy = -((j + 0.5) / RH - 0.5) * 2 * fov;
        const d = V3.norm(V3.add(f, V3.add(V3.scale(r, sx), V3.scale(u, sy))));
        let t = Infinity, id = 0, n = null, alb = null, gl = 0;
        const t1 = hitS(eye, d, S1), t2 = hitS(eye, d, S2), t3 = hitS(eye, d, S3), tf = d[2] < 0 ? -eye[2] / d[2] : Infinity;
        if (t1 < t) (t = t1), (id = 2);
        if (t3 < t) (t = t3), (id = 4);
        if (t2 < t) (t = t2), (id = 3);
        if (tf < t) (t = tf), (id = 1);
        const set = (key, v) => ((P[key][k * 3] = v[0]), (P[key][k * 3 + 1] = v[1]), (P[key][k * 3 + 2] = v[2]));
        P.id[k] = id;
        if (!id) {
          set('combined', sky(d));
          set('z', [1e3, 1e3, 1e3]);
          set('mist', [1, 1, 1]);
          continue;
        }
        const p = V3.add(eye, V3.scale(d, t));
        if (id === 1) {
          n = [0, 0, 1];
          const ch = (Math.floor(p[0] * 0.9) + Math.floor(p[1] * 0.9)) & 1;
          alb = ch ? [0.5, 0.5, 0.48] : [0.24, 0.25, 0.26];
          gl = 0.03;
        } else if (id === 2) {
          n = V3.norm(V3.sub(p, S1.c));
          alb = [0.85, 0.36, 0.08];
          gl = 0.35;
        } else if (id === 4) {
          n = V3.norm(V3.sub(p, S3.c));
          alb = [0.18, 0.4, 0.75];
          gl = 0.06;
        } else {
          n = V3.norm(V3.sub(p, S2.c));
        }
        if (id === 3) {
          set('emit', [6, 4.6, 2.2]);
          set('combined', [6, 4.6, 2.2]);
        } else {
          const lit = V3.dot(n, sun) > 0 && !occl(V3.add(p, V3.scale(n, 1e-3)), sun) ? V3.dot(n, sun) * SUN : 0;
          // indirect: sky light times a cheap ambient occlusion, plus orange bounce from the big sphere onto the floor
          let ao = 1;
          for (const S of [S1, S3]) {
            const toC = V3.sub(S.c, p), dist = V3.len(toC);
            if (dist > S.r + 1e-3) ao -= Math.max(0, V3.dot(n, V3.scale(toC, 1 / dist))) * (S.r * S.r) / (dist * dist);
          }
          if (id !== 1) ao *= 0.55 + 0.45 * clamp(n[2] * 0.5 + 0.5, 0, 1);
          ao = clamp(ao, 0, 1);
          const skyAmb = sky([n[0], n[1], Math.max(0.2, n[2])]);
          let ind = skyAmb.map((x) => x * ao * 0.95);
          if (id === 1) {
            const toC = V3.sub(S1.c, p), dist = V3.len(toC), bounce = (Math.max(0, V3.dot(n, V3.scale(toC, 1 / dist))) * 1.1) / (dist * dist);
            ind = ind.map((x, c) => x + bounce * [0.85, 0.36, 0.08][c] * 0.9);
            const g2 = V3.sub(S2.c, p), d2 = V3.len(g2);
            ind = ind.map((x, c) => x + ([6, 4.6, 2.2][c] * 0.04 * Math.max(0, n[2])) / (d2 * d2));
          }
          // glossy: a sharp sun highlight + the reflected sky (or floor)
          const h = V3.norm(V3.sub(sun, d)), spec = lit > 0 ? Math.pow(Math.max(0, V3.dot(n, h)), id === 1 ? 20 : 80) * SUN * 2.4 : 0;
          const rd = V3.sub(d, V3.scale(n, 2 * V3.dot(d, n)));
          let env = sky(rd);
          if (rd[2] < 0 && id !== 1) env = [0.18, 0.18, 0.18];
          if (id === 1 && hitS(p, rd, S1) < Infinity) env = [0.5, 0.2, 0.05];
          const fres = gl + (1 - gl) * Math.pow(1 - Math.max(0, -V3.dot(d, n)), 5);
          set('diffcol', alb);
          set('diffdir', [lit, lit, lit]);
          set('diffind', ind);
          set('glossdir', [spec, spec, spec].map((x) => x * fres));
          set('glossind', env.map((x) => x * fres));
          set('combined', alb.map((a, c) => a * (lit + ind[c]) + spec * fres + env[c] * fres));
        }
        set('z', [t, t, t]);
        set('normal', n);
        const m = clamp((t - 6) / 10, 0, 1);
        set('mist', [m, m, m]);
      }
    return P;
  }
  function passes(el) {
    const w = UI.frame(el, { aspect: 0.86, hint: { en: 'hover a pixel · click a small pass', mn: 'пиксел дээр хулганаа аваач · жижиг pass дээр дар', ja: 'ピクセルにマウス・小さいパスをクリック' } });
    const RW = 240, RH = 160;
    const st = { view: 'combined', gD: 1, gI: 1, gG: 1, gE: 1, fog: 0, ae: 0 };
    let dirty = true, hover = null;
    const set = (k) => (v) => ((st[k] = v), (dirty = true));
    const viewSeg = UI.seg(w.controls, { label: { en: 'View pass', mn: 'Харах pass', ja: '表示するパス' }, options: PASSES, value: st.view, onChange: set('view') });
    UI.slider(w.controls, { label: 'Diffuse Direct ×', min: 0, max: 3, step: 0.05, value: 1, onInput: set('gD') });
    UI.slider(w.controls, { label: 'Diffuse Indirect ×', min: 0, max: 3, step: 0.05, value: 1, onInput: set('gI') });
    UI.slider(w.controls, { label: 'Glossy ×', min: 0, max: 3, step: 0.05, value: 1, onInput: set('gG') });
    UI.slider(w.controls, { label: 'Emission ×', min: 0, max: 4, step: 0.05, value: 1, onInput: set('gE') });
    UI.slider(w.controls, { label: { en: 'Fog from the Mist pass', mn: 'Mist pass-аас манан', ja: 'Mistパスで霧' }, min: 0, max: 1, step: 0.01, value: 0, onInput: set('fog') });
    const P = renderScene(RW, RH);
    const off = document.createElement('canvas');
    off.width = RW;
    off.height = RH;
    const octx = off.getContext('2d'), img = octx.createImageData(RW, RH);
    const comb = (k) => {
      const out = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const a = k * 3 + c;
        let v;
        if (P.id[k] === 0) v = P.combined[a];
        else v = P.diffcol[a] * (P.diffdir[a] * st.gD + P.diffind[a] * st.gI) + (P.glossdir[a] + P.glossind[a]) * st.gG + (P.id[k] === 3 ? P.emit[a] * st.gE : 0);
        const fogC = [0.62, 0.66, 0.72][c];
        out[c] = v + (fogC - v) * P.mist[a] * st.fog;
      }
      return out;
    };
    const pixel = (view, k) => {
      const a = k * 3;
      if (view === 'combined') return comb(k).map((x) => enc(x / (1 + x * 0.3)));
      if (view === 'z') {
        const z = P.z[a];
        return [0, 0, 0].map(() => (z > 999 ? 255 : enc(clamp((z - 5) / 12, 0, 1))));
      }
      if (view === 'normal') return [0, 1, 2].map((c) => Math.round(255 * clamp(P.normal[a + c] * 0.5 + 0.5, 0, 1)));
      if (view === 'mist') return [0, 1, 2].map((c) => enc(P.mist[a + c]));
      return [0, 1, 2].map((c) => enc((P[view][a + c] || 0) / (view === 'emit' ? 4 : view === 'diffdir' || view === 'glossdir' ? 2.5 : 1)));
    };
    function paintTo(view, cx2, im) {
      const d = im.data;
      for (let k = 0; k < RW * RH; k++) {
        const v = pixel(view, k);
        d[k * 4] = v[0];
        d[k * 4 + 1] = v[1];
        d[k * 4 + 2] = v[2];
        d[k * 4 + 3] = 255;
      }
      cx2.putImageData(im, 0, 0);
    }
    const paint = () => paintTo(st.view, octx, img);
    // the formula as small pictures: DiffCol × (DiffDir + DiffInd) + GlossDir + GlossInd + Emission
    const THUMBS = ['diffcol', 'diffdir', 'diffind', 'glossdir', 'glossind', 'emit'].map((k) => {
      const c = document.createElement('canvas');
      c.width = RW;
      c.height = RH;
      const cx2 = c.getContext('2d');
      paintTo(k, cx2, cx2.createImageData(RW, RH));
      return { k, c, r: null };
    });
    const GAIN = { diffdir: 'gD', diffind: 'gI', glossdir: 'gG', glossind: 'gG', emit: 'gE' };
    let rect = null;
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const t = THUMBS.find((q) => q.r && x >= q.r[0] && x <= q.r[0] + q.r[2] && y >= q.r[1] && y <= q.r[1] + q.r[3]);
        if (t) viewSeg.set(t.k, true);
      },
      hover: (x, y) => {
        if (!rect) return;
        const i = Math.floor(((x - rect.x) / rect.w) * RW), j = Math.floor(((y - rect.y) / rect.h) * RH);
        hover = i >= 0 && j >= 0 && i < RW && j < RH ? j * RW + i : null;
        dirty = true;
      },
      leave: () => ((hover = null), (dirty = true)),
    });
    w.g.onresize = () => (dirty = true);
    let lastPaint = '';
    APP.anim(el, () => {
      if (!dirty) return;
      dirty = false;
      const key = JSON.stringify(st);
      if (key !== lastPaint) (lastPaint = key), paint();
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const mh = Math.min(W / 1.5, H * 0.56);
      rect = { x: (W - mh * 1.5) / 2, y: 0, w: mh * 1.5, h: mh };
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, rect.x, rect.y, rect.w, rect.h);
      UI.draw.text(ctx, PASSES.find((p) => p[0] === st.view)[1], rect.x + 8, rect.y + 12, '#fff', { size: 12, weight: 700, bg: 'rgba(0,0,0,.45)' });
      // formula rows
      const ops = [['', '× (', '+', ')'], ['+', '+', '+', '']];
      const opW = 24, tw = Math.min((W - 16 - opW * 4) / 3, ((H - mh - 30) / 2 - 16) * 1.5), th = tw / 1.5;
      [0, 1].forEach((row) => {
        const y = mh + 14 + row * (th + 22);
        let x = (W - (tw * 3 + opW * 4)) / 2;
        for (let c = 0; c < 3; c++) {
          const op = ops[row][c];
          UI.draw.text(ctx, op, x + opW / 2, y + th / 2, C.text, { size: 14, weight: 700, align: 'center' });
          x += opW;
          const t = THUMBS[row * 3 + c];
          t.r = [x, y, tw, th];
          ctx.drawImage(t.c, x, y, tw, th);
          ctx.strokeStyle = st.view === t.k ? C.accent : C.grid2;
          ctx.lineWidth = st.view === t.k ? 2 : 1;
          ctx.strokeRect(x, y, tw, th);
          const gk = GAIN[t.k];
          UI.draw.text(ctx, PASSES.find((p) => p[0] === t.k)[1] + (gk && st[gk] !== 1 ? ' ×' + f2(st[gk]) : ''), x + tw / 2, y + th + 9, st.view === t.k ? C.accent : C.dim, { size: 10, align: 'center' });
          x += tw;
        }
        UI.draw.text(ctx, ops[row][3], x + opW / 2, y + th / 2, C.text, { size: 14, weight: 700, align: 'center' });
      });
      let ro = '';
      if (hover != null) {
        const i = hover % RW, j = Math.floor(hover / RW), px = rect.x + ((i + 0.5) / RW) * rect.w, py = rect.y + ((j + 0.5) / RH) * rect.h;
        UI.draw.dot(ctx, px, py, 5, null, '#fff');
        const a = hover * 3, get = (k) => [0, 1, 2].map((c) => P[k][a + c]), id = P.id[hover];
        if (id === 0) ro = `<div class="calc wrap">${L({ en: 'World (background): its light is in Combined and the Environment pass.', mn: 'World (дэвсгэр): гэрэл нь Combined ба Environment pass-д байна.', ja: 'ワールド（背景）：その光は Combined と Environment パスに入る。' })}</div>`;
        else if (id === 3) ro = `<div class="calc">Emission = ${v3s(get('emit'))} × ${f2(st.gE)}</div>`;
        else {
          const dc = get('diffcol'), dd = get('diffdir'), di = get('diffind'), gd = get('glossdir'), gi = get('glossind'), out = comb(hover);
          ro =
            `<div class="calc wrap">DiffCol × (DiffDir × ${f2(st.gD)} + DiffInd × ${f2(st.gI)})<br>+ (GlossDir + GlossInd) × ${f2(st.gG)}</div>` +
            `<div class="calc">DiffCol ${v3s(dc)}<br>DiffDir ${v3s(dd)}<br>DiffInd ${v3s(di)}<br>GlossDir ${v3s(gd)}<br>GlossInd ${v3s(gi)}<br>= <b>${v3s(out)}</b></div>` +
            `<div class="calc wrap">Z = ${f2(P.z[a])} m · Mist = ${f2(P.mist[a])} · N = ${v3s(get('normal'))}</div>`;
        }
      } else ro = `<div class="calc wrap muted">${L({ en: 'Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + Emission + Environment. Change the gains: the picture is relit without rendering again.', mn: 'Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + Emission + Environment. Үржүүлэгчийг өөрчил: дахин рендерлэлгүйгээр зураг шинээр гэрэлтэнэ.', ja: 'Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + Emission + Environment。倍率を変えると、レンダリングし直さずに照明が変わる。' })}</div>`;
      w.readout.innerHTML = ro;
    });
  }

  // ------------------------------------------------------------------ widget: straight vs premultiplied alpha
  function alpha(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'hover the edge', mn: 'ирмэг дээр хулганаа аваач', ja: '縁にマウスを乗せる' } });
    const st = { mode: 'ok', glow: true, show: 'result' };
    let dirty = true, hover = null;
    const set = (k) => (v) => ((st[k] = v), (dirty = true));
    UI.seg(w.controls, {
      label: { en: 'How the foreground image is read', mn: 'Урд талын зургийг хэрхэн уншсан', ja: '前景画像の読み方' },
      options: [
        ['ok', { en: 'correct (premultiplied over)', mn: 'зөв (premultiplied over)', ja: '正しい（プリマルチプライドで重ねる）' }],
        ['halo', { en: 'straight read as premultiplied', mn: 'straight-ыг premultiplied гэж уншсан', ja: 'ストレートをプリマルチとして読む' }],
        ['fringe', { en: 'premultiplied read as straight', mn: 'premultiplied-ыг straight гэж уншсан', ja: 'プリマルチをストレートとして読む' }],
      ],
      value: st.mode,
      onChange: set('mode'),
    });
    UI.seg(w.controls, { label: { en: 'Show', mn: 'Харуулах', ja: '表示' }, options: [['result', { en: 'result', mn: 'үр дүн', ja: '結果' }], ['alpha', { en: 'alpha channel', mn: 'альфа суваг', ja: 'アルファチャンネル' }], ['fg', { en: 'foreground RGB', mn: 'урд талын RGB', ja: '前景のRGB' }]], value: st.show, onChange: set('show') });
    UI.toggle(w.controls, { label: { en: 'Add a glow with zero alpha (emission)', mn: 'Тэг альфатай туяа нэмэх (emission)', ja: 'アルファ0の発光を足す（エミッション）' }, value: st.glow, onChange: set('glow') });
    const RW = 150, RH = 100, cx = 62, cy = 50, R0 = 26, FE = 5;
    const F = [1.0, 0.5, 0.12];
    const bg = (i, j) => {
      // bright sky on top, dark ground below: one shows dark fringes, the other bright halos
      const t = j / RH;
      return t < 0.5 ? [0.95, 0.92, 0.85].map((x) => x * (1 - t * 0.3)) : [0.02, 0.03, 0.05];
    };
    const px = (i, j) => {
      const r = Math.hypot(i + 0.5 - cx, j + 0.5 - cy);
      const a = clamp((R0 + FE - r) / (2 * FE), 0, 1);
      const glow = st.glow ? 0.9 * Math.exp(-(((r - R0 - 6) / 6) ** 2)) : 0;
      const prem = F.map((c, k) => c * a + glow * [1, 0.75, 0.35][k]);
      const straight = a > 0.002 ? prem.map((c) => c / a) : [0, 0, 0];
      const B = bg(i, j);
      let out;
      if (st.mode === 'ok') out = prem.map((c, k) => c + (1 - a) * B[k]);
      else if (st.mode === 'halo') out = straight.map((c, k) => c + (1 - a) * B[k]);
      else out = prem.map((c, k) => c * a + (1 - a) * B[k]);
      return { a, prem, straight, B, out };
    };
    const off = document.createElement('canvas');
    off.width = RW;
    off.height = RH;
    const octx = off.getContext('2d'), img = octx.createImageData(RW, RH);
    let lastKey = '', rect = null;
    UI.pointer(w.canvas, {
      hover: (x, y) => {
        if (!rect) return;
        const i = Math.floor(((x - rect.x) / rect.w) * RW), j = Math.floor(((y - rect.y) / rect.h) * RH);
        hover = i >= 0 && j >= 0 && i < RW && j < RH ? [i, j] : null;
        dirty = true;
      },
      leave: () => ((hover = null), (dirty = true)),
    });
    w.g.onresize = () => (dirty = true);
    APP.anim(el, () => {
      if (!dirty) return;
      dirty = false;
      const key = JSON.stringify(st);
      if (key !== lastKey) {
        lastKey = key;
        for (let j = 0; j < RH; j++)
          for (let i = 0; i < RW; i++) {
            const p = px(i, j), o = (j * RW + i) * 4;
            const v = st.show === 'alpha' ? [p.a, p.a, p.a] : st.show === 'fg' ? (st.mode === 'halo' ? p.straight : p.prem) : p.out;
            img.data[o] = enc(v[0]);
            img.data[o + 1] = enc(v[1]);
            img.data[o + 2] = enc(v[2]);
            img.data[o + 3] = 255;
          }
        octx.putImageData(img, 0, 0);
      }
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const s = Math.min(W / RW, (H * 0.6) / RH);
      rect = { x: (W - RW * s) / 2, y: 0, w: RW * s, h: RH * s };
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, rect.x, rect.y, rect.w, rect.h);
      // magnifier on the edge where sky meets the disc
      const zi = Math.round(cx + R0 * 0.72), zj = Math.round(cy - R0 * 0.72) - 6, ZN = 16, zs = Math.min(W - 40, H - rect.h - 40) / ZN;
      const zx = (W - ZN * zs) / 2, zy = rect.h + 12;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, zi - ZN / 2, zj - ZN / 2, ZN, ZN, zx, zy, ZN * zs, ZN * zs);
      ctx.strokeStyle = C.grid2;
      ctx.strokeRect(zx, zy, ZN * zs, ZN * zs);
      ctx.strokeRect(rect.x + ((zi - ZN / 2) / RW) * rect.w, rect.y + ((zj - ZN / 2) / RH) * rect.h, (ZN / RW) * rect.w, (ZN / RH) * rect.h);
      UI.draw.text(ctx, '×' + Math.round((zs / s) * 10) / 10, zx + ZN * zs + 6, zy + 8, C.dim, { size: 11 });
      let ro = `<div class="calc wrap">${{ ok: 'out = C<sub>premul</sub> + (1 − α) · B', halo: 'out = C<sub>straight</sub> + (1 − α) · B &nbsp;✗', fringe: 'out = α · C<sub>premul</sub> + (1 − α) · B &nbsp;✗' }[st.mode]}</div>`;
      if (hover) {
        const [i, j] = hover, p = px(i, j);
        UI.draw.dot(ctx, rect.x + ((i + 0.5) / RW) * rect.w, rect.y + ((j + 0.5) / RH) * rect.h, 5, null, '#fff');
        ro += `<div class="calc">α = <b>${f2(p.a)}</b><br>C<sub>straight</sub> = ${p.a > 0.002 ? v3s(p.straight) : L({ en: '— (α = 0: colour lost)', mn: '— (α = 0: өнгө алдагдсан)', ja: '—（α = 0：色が失われる）' })}<br>C<sub>premul</sub> = ${v3s(p.prem)}<br>B = ${v3s(p.B)}<br>out = <b>${v3s(p.out)}</b></div>`;
      }
      ro += `<div class="calc wrap muted">${{ ok: L({ en: 'Premultiplied: the colour is already multiplied by α, so it is simply added on top of what is left of the background. A glow with α = 0 still adds light.', mn: 'Premultiplied: өнгө аль хэдийн α-аар үржигдсэн тул дэвсгэрийн үлдсэн хэсэг дээр зүгээр нэмэгдэнэ. α = 0 туяа ч гэрэл нэмсээр байна.', ja: 'プリマルチプライド：色はすでに α 倍されているので、背景の残りにそのまま足すだけ。α = 0 の発光も光を足せる。' }), halo: L({ en: 'The straight colour is full strength even where α is tiny, so it is added at full strength: a bright halo on the dark ground, too-bright edges everywhere. And the glow is gone: a straight file cannot store colour where α = 0.', mn: 'Straight өнгө α маш бага газар ч бүрэн хүчтэй тул бүрэн хүчээр нэмэгдэнэ: харанхуй газар дээр тод хүрээ, хаа сайгүй хэт тод ирмэг. Туяа ч алга: straight файл α = 0 газар өнгө хадгалж чадахгүй.', ja: 'ストレートの色は α が小さくても全力の強さなので、全力で足されてしまう。暗い地面に明るいふち、どこでも縁が明るすぎる。さらに発光が消える：ストレートのファイルは α = 0 の場所に色を保存できない。' }), fringe: L({ en: 'The colour gets multiplied by α a second time, so edges come out too dark: a dark fringe against the bright sky, and most of the glow disappears.', mn: 'Өнгө α-аар хоёр дахь удаа үржигдэх тул ирмэг хэт бараан: тод тэнгэрийн эсрэг бараан хүрээ, туяаны ихэнх нь алга болно.', ja: '色がもう一度 α 倍されるので縁が暗くなりすぎる。明るい空に対して暗いふちができ、発光もほとんど消える。' }) }[st.mode]}</div>`;
      w.readout.innerHTML = ro;
    });
  }

  // ------------------------------------------------------------------ widget: Glare node (bright pass + blur)
  function glare(el) {
    const w = UI.frame(el, { aspect: 1.05 });
    const st = { type: 'fog', thr: 1, size: 7, mix: 0.5, bright: false };
    let dirty = true;
    const set = (k) => (v) => ((st[k] = v), (dirty = true));
    UI.seg(w.controls, { label: 'Glare Type', options: [['fog', 'Fog Glow'], ['streaks', 'Streaks'], ['star', 'Simple Star']], value: st.type, onChange: set('type') });
    UI.slider(w.controls, { label: 'Threshold', min: 0, max: 8, step: 0.1, value: st.thr, onInput: set('thr') });
    UI.slider(w.controls, { label: 'Size', min: 3, max: 9, step: 1, digits: 0, value: st.size, onInput: set('size') });
    UI.slider(w.controls, { label: 'Strength', min: 0, max: 1.5, step: 0.01, value: st.mix, onInput: set('mix') });
    UI.toggle(w.controls, { label: { en: 'Show only the bright pass', mn: 'Зөвхөн тод хэсгийг харуулах', ja: '明るい部分だけ表示' }, value: st.bright, onChange: set('bright') });
    const RW = 200, RH = 190, N = RW * RH;
    // an HDR night scene: values far above 1 for the lamps
    const src = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
    (function build() {
      for (let j = 0; j < RH; j++)
        for (let i = 0; i < RW; i++) {
          const k = j * RW + i, y = j / RH, x = i / RW;
          let c = y < 0.62 ? [0.02, 0.03, 0.07].map((v) => v * (1 + (0.62 - y))) : [0.035, 0.03, 0.03];
          // buildings with windows
          const bx = Math.floor(x * 9), bh = 0.22 + 0.3 * Noise.hash3(bx, 1, 0);
          if (y > 0.62 - bh && y < 0.62) {
            c = [0.05, 0.05, 0.06];
            const wx = (x * 9 * 4) % 1, wy = (y * 30) % 1, on = Noise.hash3(Math.floor(x * 36), Math.floor(y * 30), 2) > 0.55;
            if (wx > 0.3 && wx < 0.7 && wy > 0.3 && wy < 0.8 && on) c = [2.2, 1.5, 0.7];
          }
          src[0][k] = c[0];
          src[1][k] = c[1];
          src[2][k] = c[2];
        }
      // street lamps and a moon
      const spot = (cx, cy, r, col) => {
        for (let j = Math.max(0, cy - r - 1); j < Math.min(RH, cy + r + 2); j++)
          for (let i = Math.max(0, cx - r - 1); i < Math.min(RW, cx + r + 2); i++) {
            const d = Math.hypot(i - cx, j - cy);
            if (d <= r) for (let c = 0; c < 3; c++) src[c][j * RW + i] = col[c];
          }
      };
      const ly = Math.round(RH * 0.66);
      [28, 80, 132, 182].forEach((x, n) => {
        for (let j = ly + 2; j < RH - 6; j++) for (let c = 0; c < 3; c++) src[c][j * RW + x] = 0.08;
        spot(x, ly, 2, [60, 40, 18].map((v) => v * (1 - n * 0.12)));
      });
      spot(Math.round(RW * 0.8), Math.round(RH * 0.14), 6, [6, 6.2, 6.6]);
    })();
    // box blur along x (dx = 1) or y, with a running sum: cost does not grow with the radius
    const blurBox = (a, r, dx) => {
      const o = new Float32Array(N), len = dx ? RW : RH, lines = dx ? RH : RW;
      for (let l = 0; l < lines; l++) {
        const at = (t) => (dx ? l * RW + t : t * RW + l);
        let s = 0, n = 0;
        for (let t = 0; t <= Math.min(r, len - 1); t++) (s += a[at(t)]), n++;
        for (let t = 0; t < len; t++) {
          o[at(t)] = s / n;
          const add = t + r + 1, rem = t - r;
          if (add < len) (s += a[at(add)]), n++;
          if (rem >= 0) (s -= a[at(rem)]), n--;
        }
      }
      return o;
    };
    // a streak: each bright pixel splats a fading line in one direction
    const streak = (a, dx, dy, len, out) => {
      for (let k = 0; k < N; k++) {
        const v = a[k];
        if (v <= 0) continue;
        const i0 = k % RW, j0 = (k / RW) | 0;
        for (let t = 0; t < len; t++) {
          const x = i0 + Math.round(t * dx), y = j0 + Math.round(t * dy);
          if (x < 0 || y < 0 || x >= RW || y >= RH) break;
          out[y * RW + x] += v * Math.pow(0.86, t) * 0.16;
        }
      }
    };
    const off = document.createElement('canvas');
    off.width = RW;
    off.height = RH;
    const octx = off.getContext('2d'), img = octx.createImageData(RW, RH);
    let stats = null;
    function compute() {
      const br = src.map((ch) => ch.map((v) => Math.max(0, v - st.thr)));
      let gl;
      const size = 1 << (st.size - 3); // Blender’s Size is a power of two
      if (st.type === 'fog') gl = br.map((a) => {
        let b = a;
        for (let k = 0; k < 3; k++) b = blurBox(blurBox(b, size, 1), size, 0);
        return b.map((v) => v * 1.4);
      });
      else {
        const dirs = st.type === 'star' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 0.35], [-1, -0.35], [0.35, -1], [-0.35, 1], [0.8, 0.8], [-0.8, -0.8]];
        const len = 6 + size * 3;
        gl = br.map((a) => {
          const sum = new Float32Array(N);
          for (const [dx, dy] of dirs) streak(a, dx, dy, len, sum);
          return sum;
        });
      }
      let bright = 0;
      for (let k = 0; k < N; k++) if (br[0][k] + br[1][k] + br[2][k] > 0) bright++;
      stats = { bright };
      for (let k = 0; k < N; k++) {
        for (let c = 0; c < 3; c++) {
          let v = st.bright ? br[c][k] : src[c][k] + gl[c][k] * st.mix;
          v = v / (1 + v * 0.35);
          img.data[k * 4 + c] = enc(v);
        }
        img.data[k * 4 + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
    }
    w.g.onresize = () => (dirty = true);
    let lastKey = '';
    APP.anim(el, () => {
      if (!dirty) return;
      dirty = false;
      const key = JSON.stringify(st);
      if (key !== lastKey) (lastKey = key), compute();
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const s = Math.min(W / RW, H / RH);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(off, (W - RW * s) / 2, (H - RH * s) / 2, RW * s, RH * s);
      w.readout.innerHTML =
        `<div class="calc wrap">bright = max(0, pixel − ${UI.f(st.thr, 1)})<br>out = pixel + blur(bright) × ${f2(st.mix)}</div>` +
        `<div class="calc wrap">${L({ en: 'pixels above the threshold', mn: 'босгоос дээш пиксел', ja: 'しきい値を超えたピクセル' })}: <b>${stats.bright}</b> / ${N}</div>` +
        `<div class="calc wrap muted">${L({ en: 'Only light above the threshold glows. This works because the render is linear HDR: the lamps are 40–60, the windows 2, the sky 0.05. A clipped 8-bit image would make every white pixel glow the same.', mn: 'Зөвхөн босгоос дээш гэрэл туяарна. Рендер шугаман HDR учраас ингэж ажилладаг: чийдэн 40–60, цонх 2, тэнгэр 0.05. Тайрсан 8 бит зурагт бүх цагаан пиксел адил туяарна.', ja: 'しきい値より上の光だけが光る。レンダーがリニアなHDRだから成り立つ：街灯は40〜60、窓は2、空は0.05。切り詰めた8ビット画像では、白いピクセルがみな同じように光ってしまう。' })}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>After the render: compositing</h2>
<p>A render engine does not have to hand you one finished picture. It can also save the separate ingredients of that picture, called <strong>render passes</strong> (or AOVs), and the <strong>compositor</strong> mixes them again in a node tree, the same idea as shader nodes (chapter {{#nodes}}) but working on whole images. This is where films get their final look: colour grading, glow, depth fog, lens effects, combining a 3D render with filmed footage, fixing one object without rendering the shot again. A Cycles frame can take minutes; a compositing change takes a fraction of a second.</p>
<p>Compositing happens on <em>linear, scene-referred</em> values (chapter {{#lighting}}), before the view transform. That is not a detail: adding light, blurring, or mixing two images only behaves like real light in linear values, and only HDR values above 1 can tell a lamp from a white wall.</p>

<h2>Passes: the render taken apart</h2>
<p>For every pixel, the path tracer already knows how much light arrived straight from a lamp (<b>Direct</b>), how much came after bounces (<b>Indirect</b>), and the surface colour it hit (<b>Color</b>), separately for diffuse, glossy and transmission. Stored as passes, they rebuild the beauty image exactly:</p>
<div class="eq">Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + TransCol × (…) + Emission + Environment</div>
<p>Data passes describe the scene rather than the light: <b>Depth (Z)</b> is the distance from the camera, <b>Normal</b> the surface direction as RGB, <b>Mist</b> a 0-to-1 fog ramp between a start and an end distance, and <b>Cryptomatte</b> a clean mask for any object or material, which you pick by clicking.</p>
<div data-w="passes"></div>
${box('try', 'en', `<ul><li>Step through the passes. Diffuse Direct is black in the shadow; Diffuse Indirect fills it in (with an orange tint on the floor from the bounce off the ball). Diffuse Color is flat: just the albedo, with no light at all.</li>
<li>Hover a pixel on the orange ball: the readout multiplies and adds the passes and gets the Combined value.</li>
<li>Set Diffuse Direct to 0 and Indirect to 2: an overcast day, without rendering again. Raise Emission to light the little lamp ball. Add <b>Fog from the Mist pass</b>: far things fade first.</li></ul>`)}

<h2>Alpha: straight and premultiplied</h2>
<p>A render with a transparent background stores a fourth channel, <strong>alpha</strong> (α), the coverage of each pixel: 1 inside the object, 0 outside, in between along anti-aliased edges, motion blur and smoke. Putting it over a background B is the <strong>Alpha Over</strong> operation, and the formula depends on how the colour was stored:</p>
<ul><li><strong>Straight</strong> (unassociated): the colour is the object’s own colour, as if it covered the pixel. Over: out = α·C + (1 − α)·B.</li>
<li><strong>Premultiplied</strong> (associated): the colour is already multiplied by α, i.e. the actual amount of light the object adds. Over: out = C + (1 − α)·B.</li></ul>
<p>Renders are premultiplied, and that is the physically sensible form: a pixel can add light while covering nothing (α = 0), like a glow or a flame, which straight alpha cannot store. Mix the two up and you get the classic artifacts: bright halos or dark fringes around every edge.</p>
<div data-w="alpha"></div>
${box('try', 'en', `<ul><li>Hover the soft edge in <b>correct</b> mode and look at the numbers: C<sub>premul</sub> is small where α is small. The magnifier shows a clean edge.</li>
<li>Choose <b>straight read as premultiplied</b>: a bright orange rim on the dark ground, and the glow has vanished. Choose <b>premultiplied read as straight</b>: a dark ring against the bright sky.</li>
<li>Show the <b>alpha channel</b>: the glow is not in it at all, yet with premultiplied alpha it still shows up in the result.</li></ul>`)}

<h2>Glow, glare and other effects</h2>
<p>A real lens and eye scatter a little of very bright light into the surrounding area: lamps get a halo, the sun gets rays. The <b>Glare</b> node fakes this in two steps. First a <strong>bright pass</strong> keeps only what is above a threshold: max(0, pixel − threshold). Then that is blurred (Fog Glow), smeared along a few directions (Streaks, Simple Star), or mirrored (Ghosts), and added back on top. Because the input is linear HDR, a 50-unit lamp glows a lot and a white wall at 0.9 not at all.</p>
<div data-w="glare"></div>
${box('try', 'en', `<ul><li>Turn on <b>Show only the bright pass</b> and raise the <b>Threshold</b>: first the windows drop out, then the moon; only the street lamps are left.</li>
<li>Back to the result, try <b>Streaks</b> and <b>Simple Star</b>: the same bright pass, smeared in fixed directions. <b>Size</b> doubles the reach each step, as in Blender.</li>
<li>Set the threshold to 0: now everything glows a little and the picture just goes milky. A good glare is selective.</li></ul>`)}
${box('blender', 'en', `<ul><li><b>View Layer Properties ▸ Passes</b>: tick Z, Mist, Normal, the Light passes (Diffuse / Glossy Direct, Indirect, Color), Cryptomatte Object/Material. Mist start and depth are in World Properties.</li>
<li>The <b>Compositing</b> workspace: tick <b>Use Nodes</b>. Render Layers (every pass is an output socket) → your nodes → Composite (the final image) and Viewer (shows on the backdrop). Since Blender 4.x the compositor can also run live in the viewport (Viewport Compositor in the shading popover).</li>
<li>Common nodes: <b>Alpha Over</b> (with “Convert Premultiplied” for straight images), <b>Glare</b>, <b>Denoise</b> (feed it the Denoising Albedo and Normal passes), <b>Color Balance</b>, <b>Lens Distortion</b>, <b>Defocus</b> (depth of field from Z), <b>Cryptomatte</b> for masks.</li>
<li>Save passes for later with the <b>OpenEXR MultiLayer</b> format (Output Properties): 32-bit float, every pass in one file, ready for any compositor.</li></ul>`)}
${box('key', 'en', `<p>The renderer can save the parts of an image (direct, indirect and colour per light type, plus emission and the world) and the compositor rebuilds and adjusts them without rendering again; data passes (Z, Normal, Mist, Cryptomatte) add depth effects and masks. Work in linear HDR. Renders use premultiplied alpha: over = C + (1 − α)·B; reading it the wrong way gives halos or dark fringes. Glare keeps only light above a threshold, blurs or smears it, and adds it back.</p>`)}`,

    mn: `
<h2>Рендерийн дараа: compositing</h2>
<p>Рендер хөдөлгүүр танд заавал нэг бэлэн зураг өгөх албагүй. Тэр зургийн тусдаа орцуудыг буюу <strong>рендер pass</strong>-уудыг (AOV) хадгалж чадах ба <strong>compositor</strong> тэдгээрийг зангилааны модонд дахин холино; энэ нь шэйдер зангилааны ({{#nodes}}-р бүлэг) санаатай адил ч бүхэл зураг дээр ажиллана. Кино эцсийн төрхөө эндээс олдог: өнгө засвар, туяа, гүний манан, линзийн эффект, 3D рендерийг зураг авалттай нэгтгэх, кадрыг дахин рендерлэлгүйгээр нэг объектыг засах. Cycles-ийн нэг кадр хэдэн минут болж болох ч compositing-ийн өөрчлөлт секундын хэсэг л болно.</p>
<p>Compositing <em>шугаман, үзэгдэлд суурилсан</em> утга дээр ({{#lighting}}-р бүлэг), view transform-оос өмнө хийгдэнэ. Энэ бол жижиг зүйл биш: гэрэл нэмэх, бүдгэрүүлэх, хоёр зураг холих нь зөвхөн шугаман утгад жинхэнэ гэрэл шиг ажиллах ба зөвхөн 1-ээс дээш HDR утга чийдэнг цагаан ханаас ялгаж чадна.</p>

<h2>Pass: задалсан рендер</h2>
<p>Пиксел бүрт path tracer чийдэнгээс шууд хэдий хэмжээний гэрэл ирснийг (<b>Direct</b>), ойлтын дараа хэд ирснийг (<b>Indirect</b>), тусан гадаргын өнгийг (<b>Color</b>) diffuse, glossy, transmission тус бүрээр аль хэдийн мэддэг. Pass болгон хадгалбал тэд гоо зургийг яг сэргээнэ:</p>
<div class="eq">Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + TransCol × (…) + Emission + Environment</div>
<p>Өгөгдлийн pass гэрэл биш үзэгдлийг дүрсэлнэ: <b>Depth (Z)</b> камераас хүртэлх зай, <b>Normal</b> гадаргын чиглэл RGB-ээр, <b>Mist</b> эхлэл ба төгсгөлийн зайн хооронд 0-ээс 1 хүртэлх мананы налуу, <b>Cryptomatte</b> дарж сонгодог ямар ч объект, материалын цэвэр маск.</p>
<div data-w="passes"></div>
${box('try', 'mn', `<ul><li>Pass-уудыг дараалан үз. Diffuse Direct сүүдэрт хар; Diffuse Indirect түүнийг дүүргэнэ (бөмбөгнөөс ойсон гэрлээр шалан дээр улбар шар өнгө). Diffuse Color хавтгай: зөвхөн albedo, гэрэл огт байхгүй.</li>
<li>Улбар шар бөмбөг дээрх пиксел дээр хулганаа аваач: уншилт pass-уудыг үржүүлж, нэмээд Combined утгыг гаргана.</li>
<li>Diffuse Direct-ийг 0, Indirect-ийг 2 болго: дахин рендерлэлгүйгээр бүрхэг өдөр. Emission-ийг өсгөж жижиг чийдэн бөмбөгийг асаа. <b>Mist pass-аас манан</b> нэм: хол юм хамгийн түрүүнд бүдгэрнэ.</li></ul>`)}

<h2>Альфа: straight ба premultiplied</h2>
<p>Тунгалаг дэвсгэртэй рендер дөрөв дэх суваг <strong>альфа</strong> (α) хадгална: пиксел бүрийн бүрхэлт, объект дотор 1, гадна 0, анти-алиасинг ирмэг, хөдөлгөөний бүдгэрэл, утаанд завсрын утга. Үүнийг дэвсгэр B дээр тавих нь <strong>Alpha Over</strong> үйлдэл бөгөөд томьёо нь өнгийг хэрхэн хадгалснаас хамаарна:</p>
<ul><li><strong>Straight</strong> (холбоогүй): өнгө нь пикселийг бүрхсэн мэт объектын өөрийн өнгө. Over: out = α·C + (1 − α)·B.</li>
<li><strong>Premultiplied</strong> (холбоотой): өнгө аль хэдийн α-аар үржигдсэн, өөрөөр хэлбэл объектын нэмэх гэрлийн жинхэнэ хэмжээ. Over: out = C + (1 − α)·B.</li></ul>
<p>Рендер premultiplied байдаг бөгөөд энэ нь физикийн хувьд утга учиртай: пиксел юу ч бүрхэлгүйгээр (α = 0) гэрэл нэмж чадна, туяа эсвэл дөл шиг; straight альфа үүнийг хадгалж чадахгүй. Хоёрыг андуурвал сонгодог алдаа гарна: ирмэг бүрийн эргэн тойронд тод хүрээ эсвэл бараан зах.</p>
<div data-w="alpha"></div>
${box('try', 'mn', `<ul><li><b>зөв</b> горимд зөөлөн ирмэг дээр хулганаа аваачаад тоог хар: α бага газар C<sub>premul</sub> бага. Томруулагч цэвэр ирмэг харуулна.</li>
<li><b>straight-ыг premultiplied гэж уншсан</b>-ыг сонго: харанхуй газар дээр тод улбар шар хүрээ, туяа алга болсон. <b>premultiplied-ыг straight гэж уншсан</b>-ыг сонго: тод тэнгэрийн эсрэг бараан цагираг.</li>
<li><b>альфа суваг</b>-ийг харуул: туяа огт байхгүй, гэсэн ч premultiplied альфатай үед үр дүнд харагдсаар байна.</li></ul>`)}

<h2>Туяа, glare болон бусад эффект</h2>
<p>Жинхэнэ линз, нүд маш тод гэрлийн багахан хэсгийг эргэн тойронд нь сарниулдаг: чийдэн хүрээтэй, нар цацрагтай болно. <b>Glare</b> зангилаа үүнийг хоёр алхмаар дуурайна. Эхлээд <strong>тод хэсэг</strong> зөвхөн босгоос дээшийг үлдээнэ: max(0, pixel − threshold). Дараа нь түүнийг бүдгэрүүлж (Fog Glow), хэдэн чиглэлд түрхэж (Streaks, Simple Star) эсвэл толин тусгал хийж (Ghosts) дээр нь буцааж нэмнэ. Оролт шугаман HDR тул 50 нэгжийн чийдэн их туяарч, 0.9-ийн цагаан хана огт туяархгүй.</p>
<div data-w="glare"></div>
${box('try', 'mn', `<ul><li><b>Зөвхөн тод хэсгийг харуулах</b>-ыг асааж <b>Threshold</b>-ыг өсгө: эхлээд цонх, дараа нь сар алга болж, зөвхөн гудамжны гэрэл үлдэнэ.</li>
<li>Үр дүн рүү буцаад <b>Streaks</b>, <b>Simple Star</b>-ыг турш: ижил тод хэсгийг тогтсон чиглэлд түрхсэн. <b>Size</b> Blender-ийнх шиг алхам бүрт хүрээг хоёр дахин нэмнэ.</li>
<li>Босгыг 0 болго: одоо бүх зүйл бага зэрэг туяарч зураг сүүн цагаан болно. Сайн glare сонголттой байдаг.</li></ul>`)}
${box('blender', 'mn', `<ul><li><b>View Layer Properties ▸ Passes</b>: Z, Mist, Normal, гэрлийн pass-ууд (Diffuse / Glossy Direct, Indirect, Color), Cryptomatte Object/Material-ыг сонго. Mist-ийн эхлэл, гүн World Properties-д бий.</li>
<li><b>Compositing</b> ажлын орчин: <b>Use Nodes</b>-ийг сонго. Render Layers (pass бүр гаралтын socket) → таны зангилаанууд → Composite (эцсийн зураг) ба Viewer (дэвсгэр дээр харуулна). Blender 4.x-ээс compositor viewport-д шууд ажиллаж чадна (shading popover дахь Viewport Compositor).</li>
<li>Түгээмэл зангилаа: <b>Alpha Over</b> (straight зурагт «Convert Premultiplied»), <b>Glare</b>, <b>Denoise</b> (Denoising Albedo ба Normal pass-ыг өг), <b>Color Balance</b>, <b>Lens Distortion</b>, <b>Defocus</b> (Z-ээс гүний хурц), маскад <b>Cryptomatte</b>.</li>
<li>Pass-уудыг <b>OpenEXR MultiLayer</b> форматаар (Output Properties) хадгал: 32 бит float, бүх pass нэг файлд, ямар ч compositor-т бэлэн.</li></ul>`)}
${box('key', 'mn', `<p>Рендерлэгч зургийн хэсгүүдийг (гэрлийн төрөл тус бүрийн шууд, шууд бус, өнгө, мөн emission, world) хадгалж, compositor тэдгээрийг дахин рендерлэлгүйгээр сэргээж, тохируулна; өгөгдлийн pass (Z, Normal, Mist, Cryptomatte) гүний эффект, маск нэмнэ. Шугаман HDR-ээр ажилла. Рендер premultiplied альфа ашиглана: over = C + (1 − α)·B; буруу уншвал хүрээ эсвэл бараан зах гарна. Glare зөвхөн босгоос дээшх гэрлийг үлдээж, бүдгэрүүлж эсвэл түрхээд буцааж нэмнэ.</p>`)}`,

    ja: `
<h2>レンダリングのあと：コンポジット</h2>
<p>レンダーエンジンは完成した1枚の絵だけを渡す必要はありません。その絵の材料を別々に保存することもでき、それを<strong>レンダーパス</strong>（AOV）と呼びます。<strong>コンポジター</strong>はそれらをノードツリーでもう一度混ぜ合わせます。シェーダーノード（第{{#nodes}}章）と同じ考え方ですが、扱うのは画像全体です。映画の最終的な見た目はここで決まります。カラーグレーディング、グロー、奥行きの霧、レンズ効果、3Dレンダーと実写の合成、ショットをレンダリングし直さずに1つのオブジェクトだけ直す、など。Cyclesの1フレームは数分かかることもありますが、コンポジットの変更は一瞬です。</p>
<p>コンポジットは<em>リニアでシーン基準</em>の値（第{{#lighting}}章）の上で、ビュー変換の前に行います。これは細かい話ではありません。光を足す、ぼかす、2枚を混ぜる、といった処理が本物の光のようにふるまうのはリニアな値だけで、ランプと白い壁を区別できるのは1を超えるHDRの値だけです。</p>

<h2>パス：分解したレンダー</h2>
<p>パストレーサーはピクセルごとに、ランプから直接届いた光（<b>Direct</b>）、跳ね返ってから届いた光（<b>Indirect</b>）、当たった表面の色（<b>Color</b>）を、拡散・光沢・透過それぞれについてすでに知っています。パスとして保存すれば、ビューティー画像をそのまま組み立て直せます：</p>
<div class="eq">Combined = DiffCol × (DiffDir + DiffInd) + GlossCol × (GlossDir + GlossInd) + TransCol × (…) + Emission + Environment</div>
<p>データ系のパスは光ではなくシーンを表します。<b>Depth (Z)</b> はカメラからの距離、<b>Normal</b> は表面の向きをRGBで、<b>Mist</b> は開始距離と終了距離のあいだの0〜1の霧のランプ、<b>Cryptomatte</b> はクリックで選べる、どのオブジェクトやマテリアルにも使えるきれいなマスクです。</p>
<div data-w="passes"></div>
${box('try', 'ja', `<ul><li>パスを順に見てみましょう。Diffuse Direct は影の中が真っ黒で、Diffuse Indirect がそこを埋めます（床にはボールから跳ね返ったオレンジ色）。Diffuse Color は平坦で、アルベドだけ、光はまったく入っていません。</li>
<li>オレンジのボールのピクセルにマウスを乗せると、読み取り欄がパスを掛けて足し、Combined の値を出します。</li>
<li>Diffuse Direct を0、Indirect を2にすると、レンダリングし直さずに曇りの日になります。Emission を上げると小さなランプの球が光ります。<b>Mistパスで霧</b>を足すと、遠いものから先にかすみます。</li></ul>`)}

<h2>アルファ：ストレートとプリマルチプライド</h2>
<p>背景を透明にしたレンダーは4つめのチャンネル、<strong>アルファ</strong>（α）を保存します。各ピクセルの覆われ具合で、オブジェクトの中は1、外は0、アンチエイリアスされた縁、モーションブラー、煙ではその中間です。これを背景 B の上に置くのが <strong>Alpha Over</strong> で、式は色の保存のしかたで変わります：</p>
<ul><li><strong>ストレート</strong>（非関連）：色はオブジェクト自身の色で、ピクセルを覆っているかのような値。重ねる：out = α·C + (1 − α)·B。</li>
<li><strong>プリマルチプライド</strong>（関連）：色はすでに α 倍されていて、オブジェクトが実際に足す光の量。重ねる：out = C + (1 − α)·B。</li></ul>
<p>レンダーはプリマルチプライドで、これが物理的に自然な形です。ピクセルは何も覆わずに（α = 0）光を足せます。グローや炎のように。ストレートではこれを保存できません。2つを取り違えると、おなじみの不具合、縁のまわりの明るい光輪や暗いふちが出ます。</p>
<div data-w="alpha"></div>
${box('try', 'ja', `<ul><li><b>正しい</b>モードでやわらかい縁にマウスを乗せ、数値を見ましょう。α が小さいところでは C<sub>premul</sub> も小さい。拡大鏡にはきれいな縁が見えます。</li>
<li><b>ストレートをプリマルチとして読む</b>を選ぶと、暗い地面に明るいオレンジのふちができ、グローが消えます。<b>プリマルチをストレートとして読む</b>では、明るい空に対して暗い輪ができます。</li>
<li><b>アルファチャンネル</b>を表示すると、グローはまったく入っていません。それでもプリマルチプライドなら結果には現れます。</li></ul>`)}

<h2>グロー、グレア、その他の効果</h2>
<p>本物のレンズや目は、とても明るい光のごく一部をまわりに散らします。ランプには光輪が、太陽には光条ができます。<b>Glare</b> ノードはこれを2段階でまねします。まず<strong>明るい部分の抽出</strong>で、しきい値を超えた分だけを残します：max(0, pixel − threshold)。次にそれをぼかす（Fog Glow）、いくつかの方向に引き伸ばす（Streaks、Simple Star）、鏡像にする（Ghosts）などして、上に足し戻します。入力がリニアなHDRなので、50の街灯は大きく光り、0.9の白い壁はまったく光りません。</p>
<div data-w="glare"></div>
${box('try', 'ja', `<ul><li><b>明るい部分だけ表示</b>をオンにして <b>Threshold</b> を上げると、まず窓が消え、次に月が消え、街灯だけが残ります。</li>
<li>結果表示に戻って <b>Streaks</b> と <b>Simple Star</b> を試しましょう。同じ明るい部分を決まった方向に引き伸ばしたものです。<b>Size</b> はBlenderと同じく1段ごとに届く距離が2倍。</li>
<li>しきい値を0にすると、すべてが少しずつ光って絵がぼやけるだけ。よいグレアは選り好みします。</li></ul>`)}
${box('blender', 'ja', `<ul><li><b>ビューレイヤープロパティ ▸ パス</b>：Z、Mist、Normal、ライト系のパス（Diffuse / Glossy の Direct、Indirect、Color）、Cryptomatte の Object/Material にチェック。Mistの開始と深さはワールドプロパティにあります。</li>
<li><b>Compositing</b> ワークスペースで <b>ノードを使用</b> にチェック。Render Layers（パスごとに出力ソケット）→ ノード → Composite（最終画像）と Viewer（背景に表示）。Blender 4.x からはコンポジターをビューポートでリアルタイムに動かすこともできます（シェーディングのポップオーバーの Viewport Compositor）。</li>
<li>よく使うノード：<b>Alpha Over</b>（ストレート画像には「Convert Premultiplied」）、<b>Glare</b>、<b>Denoise</b>（Denoising Albedo と Normal のパスを入れる）、<b>Color Balance</b>、<b>Lens Distortion</b>、<b>Defocus</b>（Zから被写界深度）、マスク用の <b>Cryptomatte</b>。</li>
<li>パスはあとで使えるように <b>OpenEXR MultiLayer</b> 形式（出力プロパティ）で保存：32ビット浮動小数点で、全パスが1つのファイルに入り、どのコンポジターでも使えます。</li></ul>`)}
${box('key', 'ja', `<p>レンダラーは画像の部品（光の種類ごとの直接・間接・色、エミッション、ワールド）を保存でき、コンポジターはそれをレンダリングし直さずに組み立て直して調整する。データ系のパス（Z、Normal、Mist、Cryptomatte）は奥行き効果やマスクに使う。作業はリニアなHDRで。レンダーはプリマルチプライドのアルファ：重ねる = C + (1 − α)·B。読み方を間違えると光輪や暗いふちが出る。グレアはしきい値を超えた光だけを残し、ぼかしたり引き伸ばしたりして足し戻す。</p>`)}`,
  };

  APP.chapter({
    id: 'compositing',
    num: 26,
    part: 4,
    title: { en: 'Compositing & render passes', mn: 'Compositing ба рендер pass', ja: 'コンポジットとレンダーパス' },
    lead: {
      en: 'Taking a render apart and putting it back together: light passes, data passes, premultiplied alpha and glare, all in linear HDR.',
      mn: 'Рендерийг задлаад буцааж угсрах: гэрлийн pass, өгөгдлийн pass, premultiplied альфа ба glare, бүгд шугаман HDR-ээр.',
      ja: 'レンダーを分解して組み立て直す：ライトパス、データパス、プリマルチプライドのアルファ、グレア。すべてリニアなHDRで。',
    },
    blurb: { en: 'Light passes, Z/Mist, premultiplied alpha, Glare.', mn: 'Гэрлийн pass, Z/Mist, premultiplied альфа, Glare.', ja: 'ライトパス・Z/Mist・プリマルチプライド・グレア。' },
    body,
    widgets: { passes, alpha, glare },
  });
})();
