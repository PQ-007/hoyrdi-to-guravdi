(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const f3 = (v) => UI.f(v, 3);
  const srgbToLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const linToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  function offscreen(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d');
    return { cv, cx, img: cx.createImageData(w, h), w, h };
  }

  // ------------------------------------------------------------------ widget: reading an image at (u, v): Closest, Linear, Cubic and the Extension modes
  // an 8×8 picture, one letter per texel
  const ART = ['..yyyy..', '.yooooy.', 'yoxooxoy', 'yooooooy', 'yoxoooxy', 'yooxxooy', '.yooooy.', '..yyyy..'];
  const PAL = { '.': [34, 56, 92], y: [255, 214, 92], o: [255, 150, 60], x: [70, 30, 20] };
  const TW = 8;
  const texel = (i, j) => PAL[ART[TW - 1 - j][i]] || PAL['.'];
  function sampling(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'drag the sample point', mn: 'дээжийн цэгийг чир', ja: 'サンプル点をドラッグ' } });
    const st = { interp: 'linear', ext: 'repeat' };
    let P = [0.38, 0.58], grab = false, dirty = true;
    UI.seg(w.controls, { label: 'Interpolation', options: [['closest', 'Closest'], ['linear', 'Linear'], ['cubic', 'Cubic']], value: st.interp, onChange: (v) => ((st.interp = v), (dirty = true)) });
    UI.seg(w.controls, { label: 'Extension', options: [['repeat', 'Repeat'], ['extend', 'Extend'], ['clip', 'Clip'], ['mirror', 'Mirror']], value: st.ext, onChange: (v) => ((st.ext = v), (dirty = true)) });
    // texel index outside 0..TW-1: what the Extension mode does
    const wrapI = (i) => {
      if (st.ext === 'repeat') return ((i % TW) + TW) % TW;
      if (st.ext === 'extend') return clamp(i, 0, TW - 1);
      if (st.ext === 'mirror') {
        const m = ((i % (2 * TW)) + 2 * TW) % (2 * TW);
        return m < TW ? m : 2 * TW - 1 - m;
      }
      return i < 0 || i >= TW ? null : i;
    };
    const fetch = (i, j) => {
      const a = wrapI(i), b = wrapI(j);
      return a == null || b == null ? null : texel(a, b);
    };
    const bspline = (t) => {
      const t2 = t * t, t3 = t2 * t;
      return [(1 - 3 * t + 3 * t2 - t3) / 6, (4 - 6 * t2 + 3 * t3) / 6, (1 + 3 * t + 3 * t2 - 3 * t3) / 6, t3 / 6];
    };
    // returns { col: [r,g,b,a], taps: [[i, j, weight]] }
    function sample(u, v) {
      const x = u * TW - 0.5, y = v * TW - 0.5;
      let taps = [];
      if (st.interp === 'closest') taps = [[Math.floor(u * TW), Math.floor(v * TW), 1]];
      else if (st.interp === 'linear') {
        const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
        taps = [[i, j, (1 - fx) * (1 - fy)], [i + 1, j, fx * (1 - fy)], [i, j + 1, (1 - fx) * fy], [i + 1, j + 1, fx * fy]];
      } else {
        const i = Math.floor(x), j = Math.floor(y), wx = bspline(x - i), wy = bspline(y - j);
        for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) taps.push([i - 1 + a, j - 1 + b, wx[a] * wy[b]]);
      }
      const col = [0, 0, 0, 0];
      taps.forEach(([i, j, wt]) => {
        const c = fetch(i, j);
        if (!c) return;
        // blend in linear light, as renderers do
        for (let k = 0; k < 3; k++) col[k] += srgbToLin(c[k] / 255) * wt;
        col[3] += wt;
      });
      for (let k = 0; k < 3; k++) col[k] = col[3] > 0 ? 255 * linToSrgb(col[k] / col[3]) : 0;
      return { col, taps };
    }
    const RES = 220, img = offscreen(RES, RES), U0 = -0.5, U1 = 1.5;
    let M = null;
    const toS = (u, v) => [M.x + ((u - U0) / (U1 - U0)) * M.s, M.y + (1 - (v - U0) / (U1 - U0)) * M.s];
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const p = toS(P[0], P[1]);
        grab = Math.hypot(p[0] - x, p[1] - y) < 40;
        if (!grab && x >= M.x && x <= M.x + M.s) grab = true;
        if (grab) P = [clamp(U0 + ((x - M.x) / M.s) * (U1 - U0), U0, U1), clamp(U0 + (1 - (y - M.y) / M.s) * (U1 - U0), U0, U1)];
      },
      drag: (x, y) => {
        if (!grab) return;
        P = [clamp(U0 + ((x - M.x) / M.s) * (U1 - U0), U0, U1), clamp(U0 + (1 - (y - M.y) / M.s) * (U1 - U0), U0, U1)];
      },
      up: () => (grab = false),
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      if (dirty) {
        dirty = false;
        const d = img.img.data;
        for (let j = 0; j < RES; j++)
          for (let i = 0; i < RES; i++) {
            const u = U0 + ((i + 0.5) / RES) * (U1 - U0), v = U0 + (1 - (j + 0.5) / RES) * (U1 - U0), p = (j * RES + i) * 4;
            const { col } = sample(u, v);
            const chk = (Math.floor(i / 8) + Math.floor(j / 8)) % 2 ? 46 : 30;
            const a = clamp(col[3], 0, 1);
            for (let k = 0; k < 3; k++) d[p + k] = col[k] * a + chk * (1 - a);
            d[p + 3] = 255;
          }
        img.cx.putImageData(img.img, 0, 0);
      }
      g.begin(C.bg);
      const s = Math.min(W - 20, H - 20);
      M = { x: (W - s) / 2, y: (H - s) / 2, s };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img.cv, M.x, M.y, s, s);
      ctx.imageSmoothingEnabled = true;
      // the 0..1 square and the texel grid inside it
      const a = toS(0, 1), b = toS(1, 0);
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      ctx.lineWidth = 1;
      for (let k = 1; k < TW; k++) {
        const p = toS(k / TW, 0), q = toS(0, k / TW);
        UI.draw.line(ctx, p[0], a[1], p[0], b[1], 'rgba(255,255,255,.1)');
        UI.draw.line(ctx, a[0], q[1], b[0], q[1], 'rgba(255,255,255,.1)');
      }
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      ctx.setLineDash([]);
      UI.draw.text(ctx, '(0,0)', a[0] + 3, b[1] - 8, C.dim, { size: 10 });
      UI.draw.text(ctx, '(1,1)', b[0] - 3, a[1] + 9, C.dim, { size: 10, align: 'right' });
      // the taps used for the sample point
      const R = sample(P[0], P[1]);
      R.taps.forEach(([i, j, wt]) => {
        if (wt < 0.002) return;
        const c = toS((i + 0.5) / TW, (j + 0.5) / TW);
        UI.draw.dot(ctx, c[0], c[1], 2 + 9 * Math.sqrt(wt), null, 'rgba(79,227,227,.9)');
      });
      const p = toS(P[0], P[1]);
      UI.draw.line(ctx, p[0] - 12, p[1], p[0] + 12, p[1], C.yellow, 1.5);
      UI.draw.line(ctx, p[0], p[1] - 12, p[0], p[1] + 12, C.yellow, 1.5);
      const key = JSON.stringify(st) + P.map((x) => x.toFixed(3));
      if (key !== last) {
        last = key;
        const x = P[0] * TW - 0.5, y = P[1] * TW - 0.5, sw = (c) => (c ? `<span style="display:inline-block;width:.9em;height:.9em;vertical-align:-.1em;border:1px solid #fff4;background:rgb(${c.map(Math.round).join(',')})"></span>` : '∅');
        let taps = '';
        if (st.interp === 'closest') taps = `texel (${Math.floor(P[0] * TW)}, ${Math.floor(P[1] * TW)}) ${sw(fetch(Math.floor(P[0] * TW), Math.floor(P[1] * TW)))}`;
        else if (st.interp === 'linear')
          taps =
            `fx = ${f2(x - Math.floor(x))}, fy = ${f2(y - Math.floor(y))}<br>` +
            R.taps.map(([i, j, wt]) => `${sw(fetch(i, j))} (${i}, ${j}) × ${f2(wt)}`).join('<br>');
        else taps = L({ en: `16 texels (4 × 4), weights from a cubic B-spline; the biggest is ${f2(Math.max(...R.taps.map((t) => t[2])))}`, mn: `16 текстел (4 × 4), жин нь куб B-сплайнаас; хамгийн том нь ${f2(Math.max(...R.taps.map((t) => t[2])))}`, ja: `16テクセル（4 × 4）、重みは3次Bスプラインから。最大は ${f2(Math.max(...R.taps.map((t) => t[2])))}` });
        w.readout.innerHTML =
          `<div class="calc wrap">(u, v) = (${f3(P[0])}, ${f3(P[1])})<br>${L({ en: 'texel space', mn: 'текстелийн огторгуй', ja: 'テクセル空間' })}: x = u·${TW} − 0.5 = ${f2(x)}, y = ${f2(y)}</div>` +
          `<div class="calc wrap">${taps}</div>` +
          `<div class="calc wrap">= ${sw(R.col[3] > 0.001 ? R.col.slice(0, 3) : null)} ${R.col[3] < 0.999 ? `alpha ${f2(R.col[3])}` : ''}</div>` +
          `<div class="calc wrap muted">${L(
            {
              closest: { en: 'Closest takes the single texel the point lands in: hard, blocky pixels. Right for pixel art.', mn: 'Closest цэгийн буусан ганц текстелийг авна: хатуу, дөрвөлжин пиксел. Пиксел арт-д тохирно.', ja: 'Closest は点が落ちたテクセル1つだけを取る。くっきりしたブロック状。ピクセルアート向き。' },
              linear: { en: 'Linear mixes the four nearest texel centres by distance: smooth, but a little soft when magnified.', mn: 'Linear хамгийн ойрын дөрвөн текстелийн төвийг зайгаар нь холино: зөөлөн ч томруулахад бага зэрэг бүдэг.', ja: 'Linear はいちばん近い4つのテクセル中心を距離で混ぜる。なめらかだが、拡大すると少しぼける。' },
              cubic: { en: 'Cubic uses 16 texels and a smooth curve: no visible grid even when magnified a lot, but blurrier.', mn: 'Cubic 16 текстел ба гөлгөр муруй ашиглана: их томруулсан ч тор харагдахгүй, гэхдээ илүү бүдэг.', ja: 'Cubic は16テクセルとなめらかな曲線を使う。大きく拡大しても格子が見えないが、よりぼける。' },
            }[st.interp]
          )} ${L({ en: 'Outside the dashed square, the Extension mode decides which texels exist.', mn: 'Тасархай дөрвөлжингөөс гадна ямар текстел байхыг Extension горим шийднэ.', ja: '点線の四角の外では、Extension モードがどのテクセルがあるかを決める。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: a checkered floor: aliasing, mipmaps, supersampling
  const TS = 128;
  function buildMips() {
    const lv = [];
    let n = TS, a = new Float32Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const chk = (Math.floor(i / 16) + Math.floor(j / 16)) % 2;
        const line = i % 64 < 2 || j % 64 < 2;
        a[j * n + i] = line ? 0.9 : chk ? 0.85 : 0.06;
      }
    lv.push({ n, a });
    while (n > 1) {
      const m = n / 2, b = new Float32Array(m * m);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) b[j * m + i] = (a[2 * j * n + 2 * i] + a[2 * j * n + 2 * i + 1] + a[(2 * j + 1) * n + 2 * i] + a[(2 * j + 1) * n + 2 * i + 1]) / 4;
      lv.push({ n: m, a: b });
      a = b;
      n = m;
    }
    return lv;
  }
  const MIPS = buildMips();
  const LEVEL_TINT = [[1, 1, 1], [1, 0.55, 0.55], [0.55, 1, 0.55], [0.55, 0.65, 1], [1, 1, 0.45], [1, 0.5, 1], [0.5, 1, 1], [1, 0.75, 0.4]];
  function texNearest(lv, u, v) {
    const { n, a } = MIPS[lv], i = ((Math.floor(u * n) % n) + n) % n, j = ((Math.floor(v * n) % n) + n) % n;
    return a[j * n + i];
  }
  function texLinear(lv, u, v) {
    const { n, a } = MIPS[lv], x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const at = (p, q) => a[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }
  function mipmap(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'hover the floor to read the footprint', mn: 'шалан дээр хулгана аваачиж ул мөрийг унш', ja: '床にマウスを重ねるとフットプリント' } });
    const st = { mode: 'point', pitch: 14, tile: 3, tint: false };
    let dirty = true;
    UI.seg(w.controls, { label: { en: 'Filtering', mn: 'Шүүлтүүр', ja: 'フィルタリング' }, options: [['point', { en: 'One texel per pixel', mn: 'Пиксел бүрт нэг текстел', ja: '1ピクセルに1テクセル' }], ['bilinear', 'Bilinear'], ['trilinear', { en: 'Mipmaps (trilinear)', mn: 'Mipmap (trilinear)', ja: 'ミップマップ（トライリニア）' }], ['super', { en: '16 samples per pixel', mn: 'Пиксел бүрт 16 дээж', ja: '1ピクセルに16サンプル' }]], value: st.mode, onChange: (v) => ((st.mode = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Camera tilt down (lower = more grazing)', mn: 'Камерын доош хазайлт (бага = илүү налуу)', ja: 'カメラの下向きの角度（小さいほど浅い）' }, min: 4, max: 40, step: 1, digits: 0, unit: '°', value: st.pitch, onInput: (v) => ((st.pitch = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Texture size on the floor', mn: 'Шалан дээрх текстурын хэмжээ', ja: '床の上のテクスチャの大きさ' }, min: 0.5, max: 8, step: 0.5, unit: ' m', value: st.tile, onInput: (v) => ((st.tile = v), (dirty = true)) });
    UI.toggle(w.controls, { label: { en: 'Tint by mip level', mn: 'Mip түвшнээр өнгөлөх', ja: 'ミップレベルで色分け' }, value: st.tint, onChange: (v) => ((st.tint = v), (dirty = true)) });
    const RW = 240, RH = 160, img = offscreen(RW, RH);
    let lodBuf = new Float32Array(RW * RH), fpBuf = new Float32Array(RW * RH), hover = null, M = null;
    UI.pointer(w.canvas, { hover: (x, y) => (hover = [x, y]), leave: () => (hover = null) });
    function render() {
      const pitch = st.pitch * DEG, eye = [0, 0, 1.6], fov = 50 * DEG, tanh = Math.tan(fov / 2), asp = RW / RH;
      const fwd = [0, Math.cos(pitch), -Math.sin(pitch)], right = [1, 0, 0], up = V3.cross(right, fwd);
      const uvAt = (px, py) => {
        const sx = ((px / RW) * 2 - 1) * tanh * asp, sy = (1 - (py / RH) * 2) * tanh;
        const d = V3.add(fwd, V3.add(V3.scale(right, sx), V3.scale(up, sy)));
        if (d[2] >= -1e-4) return null;
        const t = -eye[2] / d[2];
        return [(eye[0] + d[0] * t) / st.tile, (eye[1] + d[1] * t) / st.tile];
      };
      const d = img.img.data;
      for (let j = 0; j < RH; j++)
        for (let i = 0; i < RW; i++) {
          const p = (j * RW + i) * 4, uv = uvAt(i + 0.5, j + 0.5);
          if (!uv) {
            const sky = 0.16 + 0.1 * (1 - j / RH);
            d[p] = 255 * sky * 0.8;
            d[p + 1] = 255 * sky * 0.9;
            d[p + 2] = 255 * sky * 1.15;
            d[p + 3] = 255;
            lodBuf[j * RW + i] = -1;
            continue;
          }
          const ux = uvAt(i + 1.5, j + 0.5), uy = uvAt(i + 0.5, j + 1.5);
          const fp = Math.max(ux ? Math.hypot(ux[0] - uv[0], ux[1] - uv[1]) : 0, uy ? Math.hypot(uy[0] - uv[0], uy[1] - uv[1]) : 0) * TS;
          const lod = clamp(Math.log2(Math.max(fp, 1e-6)), 0, MIPS.length - 1);
          fpBuf[j * RW + i] = fp;
          lodBuf[j * RW + i] = lod;
          let val, lvShow = 0;
          if (st.mode === 'point') val = texNearest(0, uv[0], uv[1]);
          else if (st.mode === 'bilinear') val = texLinear(0, uv[0], uv[1]);
          else if (st.mode === 'trilinear') {
            const l0 = Math.floor(lod), l1 = Math.min(MIPS.length - 1, l0 + 1), f = lod - l0;
            val = texLinear(l0, uv[0], uv[1]) * (1 - f) + texLinear(l1, uv[0], uv[1]) * f;
            lvShow = lod;
          } else {
            val = 0;
            for (let b = 0; b < 4; b++)
              for (let a = 0; a < 4; a++) {
                const q = uvAt(i + (a + 0.5) / 4, j + (b + 0.5) / 4);
                val += q ? texNearest(0, q[0], q[1]) : 0;
              }
            val /= 16;
          }
          const tint = st.tint && st.mode === 'trilinear' ? LEVEL_TINT[Math.min(LEVEL_TINT.length - 1, Math.round(lvShow))] : [1, 1, 1];
          for (let k = 0; k < 3; k++) d[p + k] = 255 * linToSrgb(clamp(val * tint[k], 0, 1));
          d[p + 3] = 255;
        }
      img.cx.putImageData(img.img, 0, 0);
    }
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      if (dirty) {
        dirty = false;
        render();
        last = '';
      }
      g.begin(C.bg);
      const iw = W, ih = (W * RH) / RW;
      M = { iw, ih };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img.cv, 0, 0, iw, ih);
      ctx.imageSmoothingEnabled = true;
      // the mip pyramid underneath
      let x = 10;
      const y0 = ih + 24, hmax = Math.min(96, H - y0 - 16);
      UI.draw.text(ctx, L({ en: 'the mip chain: each level half the size', mn: 'mip гинж: түвшин бүр хагас хэмжээтэй', ja: 'ミップチェーン：各レベルは半分の大きさ' }), 10, ih + 11, C.dim, { size: 10 });
      MIPS.forEach((lv, k) => {
        if (k > 7) return;
        const sz = Math.max(3, hmax / Math.pow(2, k) * 1);
        if (!lv.cv) {
          const o = offscreen(lv.n, lv.n), d = o.img.data;
          for (let q = 0; q < lv.n * lv.n; q++) {
            const v = 255 * linToSrgb(lv.a[q]);
            d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = v;
            d[q * 4 + 3] = 255;
          }
          o.cx.putImageData(o.img, 0, 0);
          lv.cv = o.cv;
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(lv.cv, x, y0, sz, sz);
        ctx.imageSmoothingEnabled = true;
        if (st.tint && st.mode === 'trilinear') {
          ctx.strokeStyle = `rgb(${LEVEL_TINT[Math.min(7, k)].map((t) => Math.round(t * 255)).join(',')})`;
          ctx.strokeRect(x - 1, y0 - 1, sz + 2, sz + 2);
        }
        UI.draw.text(ctx, String(lv.n), x + sz / 2, y0 + sz + 8, C.dim, { size: 9, align: 'center' });
        x += sz + 8;
      });
      let hv = null;
      if (hover && hover[1] < ih) {
        const i = Math.floor((hover[0] / iw) * RW), j = Math.floor((hover[1] / ih) * RH), k = j * RW + i;
        if (lodBuf[k] >= 0) hv = { fp: fpBuf[k], lod: lodBuf[k] };
        ctx.strokeStyle = C.yellow;
        ctx.strokeRect(hover[0] - 4, hover[1] - 4, 8, 8);
      }
      const key = JSON.stringify(st) + (hv ? hv.fp.toFixed(2) : '');
      if (key !== last) {
        last = key;
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'footprint = texels crossed by one screen pixel', mn: 'ул мөр = нэг дэлгэцийн пикселийн хамрах текстел', ja: 'フットプリント = 画面1ピクセルがまたぐテクセル数' })}</div>` +
          `<div class="calc wrap">LOD = log₂(${L({ en: 'footprint', mn: 'ул мөр', ja: 'フットプリント' })})</div>` +
          (hv ? `<div class="calc wrap">${L({ en: 'here', mn: 'энд', ja: 'ここ' })}: ${UI.f(hv.fp, 1)} ${L({ en: 'texels per pixel', mn: 'текстел/пиксел', ja: 'テクセル／ピクセル' })} → LOD <b>${f2(hv.lod)}</b> (${MIPS[Math.round(hv.lod)].n}×${MIPS[Math.round(hv.lod)].n})</div>` : '') +
          `<div class="calc wrap">${L({ en: 'memory: 128² + 64² + … ≈ 1.33 × 128²', mn: 'санах ой: 128² + 64² + … ≈ 1.33 × 128²', ja: 'メモリ：128² + 64² + … ≈ 1.33 × 128²' })}</div>` +
          `<div class="calc wrap muted">${L(
            {
              point: { en: 'Far away, one pixel covers many texels but reads only one of them: the squares break into moiré and shimmer when the camera moves.', mn: 'Холд нэг пиксел олон текстелийг хамрах ч зөвхөн нэгийг уншина: дөрвөлжингүүд муар болж задарч, камер хөдлөхөд гялалзана.', ja: '遠くでは1ピクセルが多くのテクセルにまたがるのに1つしか読まない。四角がモアレに崩れ、カメラが動くとちらつく。' },
              bilinear: { en: 'Bilinear only blends 4 texels, so it cannot help when a pixel covers 50: the far floor is still noise.', mn: 'Bilinear зөвхөн 4 текстел холих тул пиксел 50-ыг хамарвал тус болохгүй: холын шал хэвээр шуугиан.', ja: 'バイリニアは4テクセルしか混ぜないので、1ピクセルが50にまたがると役に立たない。遠くの床はノイズのまま。' },
              trilinear: { en: 'Each pixel reads the level whose texels match its footprint, blending between the two nearest levels. The far floor becomes the smooth grey average it should be.', mn: 'Пиксел бүр ул мөртөө тохирох түвшнийг уншиж, хамгийн ойрын хоёр түвшний хооронд холино. Холын шал байх ёстой гөлгөр саарал дундаж болно.', ja: '各ピクセルはフットプリントに合ったレベルを読み、近い2つのレベルの間で混ぜる。遠くの床は本来あるべきなめらかな灰色の平均になる。' },
              super: { en: 'The brute-force answer: average many samples per pixel. This is what Cycles does with its many samples, and it is the reference the others try to match.', mn: 'Хүчээр хийх хариу: пиксел бүрт олон дээжийг дундажлах. Cycles олон дээжээрээ яг ингэдэг бөгөөд бусад нь үүнтэй таарахыг хичээдэг жишиг.', ja: '力ずくの答え：1ピクセルで多くのサンプルを平均する。Cyclesがたくさんのサンプルでしていることで、ほかの方法が目指す基準。' },
            }[st.mode]
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: colour or data? sRGB vs Non-Color
  function colorspace(el) {
    const w = UI.frame(el, { aspect: 1.15 });
    const st = { kind: 'rough', cs: 'srgb' };
    UI.seg(w.controls, { label: { en: 'The image is a…', mn: 'Зураг бол…', ja: 'この画像は…' }, options: [['color', { en: 'Base Color photo', mn: 'Base Color зураг', ja: 'ベースカラーの写真' }], ['rough', { en: 'Roughness map', mn: 'Roughness зураг', ja: 'ラフネスマップ' }], ['normal', { en: 'Normal map', mn: 'Normal map', ja: 'ノーマルマップ' }]], value: st.kind, onChange: (v) => (st.kind = v) });
    UI.seg(w.controls, { label: 'Color Space', options: [['srgb', 'sRGB'], ['non', 'Non-Color']], value: st.cs, onChange: (v) => (st.cs = v) });
    const decode = (v) => (st.cs === 'srgb' ? srgbToLin(v) : v);
    const right = () => (st.kind === 'color' ? 'srgb' : 'non');
    const prev = offscreen(160, 100);
    let last = '';
    APP.anim(el, () => {
      const key = JSON.stringify(st) + w.g.w;
      if (key === last) return;
      last = key;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      // ---- the transfer curve
      const gx0 = 44, gx1 = W * 0.46, gy0 = 24, gy1 = H * 0.46, X = (v) => gx0 + v * (gx1 - gx0), Y = (v) => gy1 - v * (gy1 - gy0);
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      UI.draw.line(ctx, gx0, gy0, gx0, gy1, C.grid2);
      UI.draw.text(ctx, L({ en: 'stored in the file →', mn: 'файлд хадгалсан →', ja: 'ファイルの値 →' }), gx1, gy1 + 26, C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, L({ en: 'value the shader gets', mn: 'шэйдерт очих утга', ja: 'シェーダーが受け取る値' }), gx0, gy0 - 10, C.dim, { size: 10 });
      [['srgb', C.accent], ['non', C.cyan]].forEach(([cs, col]) => {
        ctx.strokeStyle = col;
        ctx.globalAlpha = cs === st.cs ? 1 : 0.3;
        ctx.lineWidth = cs === st.cs ? 2.2 : 1.4;
        ctx.beginPath();
        for (let k = 0; k <= 64; k++) {
          const v = k / 64, o = cs === 'srgb' ? srgbToLin(v) : v;
          k ? ctx.lineTo(X(v), Y(o)) : ctx.moveTo(X(v), Y(o));
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
      const mid = decode(128 / 255);
      UI.draw.line(ctx, X(128 / 255), gy1, X(128 / 255), Y(mid), C.yellow, 1, [3, 3]);
      UI.draw.line(ctx, gx0, Y(mid), X(128 / 255), Y(mid), C.yellow, 1, [3, 3]);
      UI.draw.dot(ctx, X(128 / 255), Y(mid), 4, C.yellow);
      UI.draw.text(ctx, '128', X(128 / 255), gy1 + 12, C.yellow, { size: 10, align: 'center' });
      UI.draw.text(ctx, f2(mid), gx0 - 5, Y(mid), C.yellow, { size: 10, align: 'right' });
      // ---- what the file holds vs what you get
      const px0 = W * 0.54, pw = W * 0.42, ph = H * 0.36, py0 = 22;
      const d = prev.img.data, PW = prev.w, PH = prev.h;
      const bumpN = (x, y) => {
        // four round bumps; the true normal of a height field
        const cx = (Math.floor(x * 2) + 0.5) / 2, cy = (Math.floor(y * 2) + 0.5) / 2, dx = (x - cx) * 4, dy = (y - cy) * 4, r2 = dx * dx + dy * dy;
        if (r2 > 0.8) return [0, 0, 1];
        const h = Math.sqrt(1 - r2 / 0.8 * 0.8);
        return V3.norm([dx * 0.9, dy * 0.9, h + 0.2]);
      };
      for (let j = 0; j < PH; j++)
        for (let i = 0; i < PW; i++) {
          const x = i / PW, y = j / PH, p = (j * PW + i) * 4;
          let out = [0, 0, 0];
          if (st.kind === 'color') {
            // a sunset gradient painted in sRGB: the file holds sRGB numbers
            const t = x, file = [lerp(0.15, 1, t), lerp(0.3, 0.55, t * t), lerp(0.55, 0.2, t)].map((v) => Math.round(v * 255) / 255);
            out = file.map((v) => linToSrgb(clamp(decode(v), 0, 1)));
          } else if (st.kind === 'rough') {
            const file = Math.round(x * 255) / 255, r = decode(file);
            out = [r, r, r];
          } else {
            const n = bumpN(x, 1 - y), file = n.map((c) => Math.round((c * 0.5 + 0.5) * 255) / 255), dn = V3.norm(file.map((v) => decode(v) * 2 - 1)), Ld = V3.norm([-0.5, 0.5, 0.7]);
            const k = 0.12 + 0.88 * Math.max(0, V3.dot(dn, Ld));
            out = [k * 0.75, k * 0.7, k * 0.66].map((v) => linToSrgb(v));
          }
          for (let k = 0; k < 3; k++) d[p + k] = 255 * clamp(out[k], 0, 1);
          d[p + 3] = 255;
        }
      prev.cx.putImageData(prev.img, 0, 0);
      UI.draw.text(ctx, L({ en: 'what the shader sees', mn: 'шэйдерийн харах зүйл', ja: 'シェーダーが見るもの' }), px0, py0 - 10, C.dim, { size: 10 });
      ctx.drawImage(prev.cv, px0, py0, pw, ph);
      ctx.strokeStyle = st.cs === right() ? C.accent : C.x;
      ctx.lineWidth = 2;
      ctx.strokeRect(px0, py0, pw, ph);
      // ---- bottom: roughness balls, or swatches of the stored numbers
      const by = H * 0.6;
      if (st.kind === 'rough') {
        UI.draw.text(ctx, L({ en: 'five spots of the map, as roughness', mn: 'зургийн таван цэг roughness болж', ja: 'マップの5か所をラフネスとして' }), 16, by - 8, C.dim, { size: 10 });
        for (let k = 0; k < 5; k++) {
          const file = Math.round(((k + 0.5) / 5) * 255) / 255, r = decode(file), cx = 16 + ((W - 32) * (k + 0.5)) / 5, cy = by + 46, R = Math.min(34, (W - 32) / 12);
          const gr = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, 1, cx - R * 0.35, cy - R * 0.35, R * (0.08 + r * 0.9));
          gr.addColorStop(0, `rgba(255,255,255,${0.95 - r * 0.6})`);
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = '#2b3038';
          ctx.beginPath();
          ctx.arc(cx, cy, R, 0, 2 * Math.PI);
          ctx.fill();
          ctx.fillStyle = gr;
          ctx.fill();
          UI.draw.text(ctx, `${Math.round(file * 255)} → ${f2(r)}`, cx, cy + R + 14, C.text, { size: 10, align: 'center' });
        }
      } else {
        const items = st.kind === 'color' ? [[0.5, 0.5, 0.5], [0.8, 0.4, 0.2], [0.2, 0.4, 0.8]] : [[0.5, 0.5, 1], [0.8, 0.5, 0.8], [0.5, 0.2, 0.85]];
        UI.draw.text(ctx, L({ en: 'stored RGB → used by the shader', mn: 'хадгалсан RGB → шэйдерт очих', ja: '保存されたRGB → シェーダーが使う値' }), 16, by - 8, C.dim, { size: 10 });
        items.forEach((c, k) => {
          const y = by + 8 + k * 30, used = c.map(decode);
          ctx.fillStyle = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
          ctx.fillRect(16, y, 22, 22);
          let txt = `(${c.map((v) => Math.round(v * 255)).join(', ')}) → (${used.map(f2).join(', ')})`;
          if (st.kind === 'normal') {
            const nn = used.map((v) => v * 2 - 1);
            txt += ` → n = (${nn.map((v) => UI.f(v, 2)).join(', ')})`;
          }
          UI.draw.text(ctx, txt, 46, y + 11, C.text, { size: 11 });
        });
      }
      const ok = st.cs === right();
      w.readout.innerHTML =
        `<div class="calc wrap">sRGB → ${L({ en: 'linear', mn: 'шугаман', ja: 'リニア' })}: v ≤ 0.04045 ? v/12.92 : ((v + 0.055)/1.055)<sup>2.4</sup></div>` +
        `<div class="calc wrap">${L({ en: 'stored 128 (0.50) becomes', mn: 'хадгалсан 128 (0.50) нь', ja: '保存値128（0.50）は' })} <b style="color:${C.yellow}">${f2(mid)}</b></div>` +
        `<div class="calc wrap"><b style="color:${ok ? C.accent : C.x}">${ok ? L({ en: 'Correct setting', mn: 'Зөв тохиргоо', ja: '正しい設定' }) : L({ en: 'Wrong setting', mn: 'Буруу тохиргоо', ja: 'まちがった設定' })}</b></div>` +
        `<div class="calc wrap muted">${L(
          {
            color: ok ? { en: 'A photo or a painted colour was saved in sRGB, so Blender decodes it to linear light before shading.', mn: 'Зураг эсвэл будсан өнгө sRGB-ээр хадгалагдсан тул Blender сүүдэрлэхээс өмнө шугаман гэрэл рүү тайлна.', ja: '写真や塗った色はsRGBで保存されているので、Blenderはシェーディングの前にリニアの光に戻す。' } : { en: 'Read as Non-Color, the sRGB numbers are used as if they were already linear: everything looks washed out and too bright.', mn: 'Non-Color гэж уншвал sRGB тоонуудыг аль хэдийн шугаман мэт ашиглана: бүх зүйл цайвар, хэт гэрэлтэй харагдана.', ja: 'Non-Color として読むと、sRGBの数値がすでにリニアであるかのように使われる。全体が白っぽく明るすぎる。' },
            rough: ok ? { en: 'A roughness map is data: 128 should mean 0.5. Non-Color passes the numbers through untouched.', mn: 'Roughness зураг бол өгөгдөл: 128 нь 0.5 гэсэн үг байх ёстой. Non-Color тоог хөндөхгүй дамжуулна.', ja: 'ラフネスマップはデータ。128は0.5を意味するべき。Non-Color は数値をそのまま渡す。' } : { en: 'Decoded as sRGB, 128 turns into 0.22: the whole surface comes out much shinier than painted.', mn: 'sRGB гэж тайлбал 128 нь 0.22 болно: бүх гадаргуу будсанаас хамаагүй гялгар гарна.', ja: 'sRGBとして戻すと128が0.22に。表面全体が、塗ったよりずっとつやつやになる。' },
            normal: ok ? { en: 'A normal map stores directions: (128, 128, 255) means straight up, (0, 0, 1). Non-Color keeps that.', mn: 'Normal map чиглэл хадгална: (128, 128, 255) нь шууд дээш, (0, 0, 1). Non-Color үүнийг хадгална.', ja: 'ノーマルマップは向きを保存している。(128, 128, 255) は真上の (0, 0, 1)。Non-Color ならそのまま。' } : { en: 'Decoded as sRGB, “straight up” tilts to (−0.57, −0.57, 1): every bump leans the same way and the lighting is wrong.', mn: 'sRGB гэж тайлбал «шууд дээш» (−0.57, −0.57, 1) болж хазайна: товгор бүр нэг тийш хазайж гэрэлтүүлэг буруу болно.', ja: 'sRGBとして戻すと「真上」が (−0.57, −0.57, 1) に傾く。どの凸も同じ向きに傾き、ライティングがおかしくなる。' },
          }[st.kind]
        )}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Reading a picture at a point</h2>
<p>In chapter 8 every pixel of a triangle got its own blended values. One of those values is usually a texture coordinate, (u, v): a position on an image, from (0, 0) in one corner to (1, 1) in the other. (Chapter {{#materials}} shows how those coordinates are made by unwrapping a mesh.) The fragment shader then asks the image for its colour at (u, v). That question, called <strong>sampling</strong>, is harder than it sounds, because (u, v) almost never lands exactly on a pixel of the image.</p>
<p>The pixels of a texture are called <strong>texels</strong>. For an image W texels wide, the position in texels is x = u·W − 0.5: the −0.5 is there because texel centres sit at half-steps. Then there are three common ways to get a colour:</p>
<ul><li><strong>Closest</strong> (nearest): take the one texel the point lands in. Hard square edges.</li>
<li><strong>Linear</strong> (bilinear): mix the four nearest texel centres. With fx and fy the fractional parts of x and y, the weights are (1 − fx)(1 − fy), fx(1 − fy), (1 − fx)fy and fx·fy, and they always add up to 1.</li>
<li><strong>Cubic</strong>: use 4 × 4 texels and a smooth cubic curve. No visible grid, but softer.</li></ul>
<p>What happens outside 0…1 is the <strong>Extension</strong>: <em>Repeat</em> tiles the image, <em>Extend</em> stretches the edge texels outwards, <em>Clip</em> returns nothing (transparent), and <em>Mirror</em> tiles it with every other copy flipped, so the seams match.</p>
<div data-w="sampling"></div>
${box('try', 'en', `<ul><li>In <b>Linear</b>, drag the yellow cross across one texel: the four cyan circles (the weights) grow and shrink, and the colour slides smoothly between them.</li>
<li>Switch to <b>Closest</b>: the same image turns into crisp pixel art. Pixel-art textures in Blender need exactly this setting.</li>
<li>Move the point outside the dashed square and try each Extension. With <b>Linear</b> and <b>Repeat</b>, the edge texels blend with the opposite edge: that is why tiling textures must be made seamless.</li></ul>`)}

<h2>Too many texels per pixel: aliasing and mipmaps</h2>
<p>Close up, one texel covers many screen pixels (magnification), and the filters above work well. Far away it is the other way round: one screen pixel covers dozens of texels (minification). If the pixel reads just one or four of them, it is pure luck which ones it gets. The pattern breaks into <strong>moiré</strong> and shimmers as the camera moves. It is the same aliasing as in chapter 8: the image has more detail than the pixels can show.</p>
<p>The fix is to average the texels first. A <strong>mipmap</strong> chain stores the image again at half size, quarter size, and so on down to 1 × 1, each level the average of the one above. It costs only a third more memory (1 + ¼ + 1⁄16 + … = 4⁄3). For each pixel the GPU measures its <strong>footprint</strong>, the number of texels it spans, and reads the level where one texel is about one pixel:</p>
<p class="eq">LOD = log₂(footprint)</p>
<p><strong>Trilinear</strong> filtering blends bilinear samples from the two nearest levels, so there is no visible step between them. At grazing angles the footprint is long and thin; <strong>anisotropic filtering</strong> takes several samples along its long side, so the floor stays sharp into the distance.</p>
<div data-w="mipmap"></div>
${box('try', 'en', `<ul><li>Start on <b>One texel per pixel</b> and look at the far half of the floor: moiré. Hover over it: each pixel there spans many texels.</li>
<li>Try <b>Bilinear</b>: no better far away, because four texels are still far too few.</li>
<li>Switch to <b>Mipmaps</b> and turn on <b>Tint by mip level</b>: bands of colour show which level each distance reads. White is the full 128 × 128 image; every new colour is a level half as big.</li>
<li><b>16 samples per pixel</b> is the slow, correct answer. Mipmaps get close to it at a fraction of the cost.</li></ul>`)}

<h2>Colour or data? sRGB and Non-Color</h2>
<p>An 8-bit image stores each channel as a whole number from 0 to 255. Our eyes are much more sensitive to differences between dark shades than between bright ones, so ordinary images are stored in <strong>sRGB</strong>, an encoding that spends more of those 256 steps on the darks. A stored value v stands for the light intensity v<sup>2.2</sup>, approximately: stored 128 means only about 22% of full brightness, not 50%.</p>
<p>Lighting math needs real, <strong>linear</strong> intensities, because light adds up (chapters 7 and {{#lighting}}). So Blender <em>decodes</em> every sRGB image to linear before shading. That is right for colours, such as photos and painted Base Color. It is wrong for images that hold <strong>data</strong>: roughness, metallic, masks, height and normal maps. Their 128 really means 0.5, or a direction, and decoding them bends the numbers. Those images must be set to <strong>Non-Color</strong>.</p>
<div data-w="colorspace"></div>
${box('try', 'en', `<ul><li>Choose <b>Roughness map</b> with <b>sRGB</b>: the five balls are much shinier than the numbers in the file say (128 → 0.22). Switch to Non-Color: they spread evenly from shiny to matte.</li>
<li>Choose <b>Normal map</b> with sRGB: the flat colour (128, 128, 255) decodes to a tilted normal, and every bump leans the same way. Non-Color fixes it.</li>
<li>Choose <b>Base Color photo</b> with Non-Color: washed out. Colour images are the one case where sRGB is right.</li></ul>`)}

<h2>Texel density and memory</h2>
<p><strong>Texel density</strong> is how many texels cover one metre of surface (for example 1024 px/m). If a chair has 2048 px/m and the table next to it 256 px/m, the table looks blurry beside the chair. Pack UVs so that similar objects get similar density; Blender’s UV editor can show and average it.</p>
<p>Textures also cost memory on the GPU, whether or not they are compressed on disk: a 4096 × 4096 RGBA image is 4096 × 4096 × 4 bytes = 64 MB, or about 85 MB with mipmaps. A scene with fifty of them no longer fits on many graphics cards. Use 2K or 1K where the camera never gets close, and pack greyscale maps (roughness, metallic, ambient occlusion) into the channels of one image.</p>
${box('blender', 'en', `<ul><li><b>Image Texture</b> node: <b>Interpolation</b> (Linear, Closest, Cubic, Smart), <b>Projection</b> (Flat, Box, Sphere, Tube), <b>Extension</b> (Repeat, Extend, Clip, Mirror), and below the image, <b>Color Space</b>.</li>
<li>Color Space: <b>sRGB</b> for colour images, <b>Non-Color</b> for roughness, metallic, normal, height, masks. EXR and HDR files are already linear (Linear Rec.709).</li>
<li>Cycles takes many samples per pixel, which averages texels by itself. EEVEE and the viewport use the GPU’s mipmaps; <em>Preferences ▸ Viewport ▸ Textures ▸ Anisotropic Filtering</em> sets how sharp they stay at grazing angles.</li>
<li>For pixel art: Interpolation <b>Closest</b> on the texture and, in Render Properties ▸ Film, a small Pixel Filter width.</li>
<li>UV Editor ▸ UV menu ▸ <b>Average Islands Scale</b> evens out texel density between the islands of one mesh.</li></ul>`)}
${box('key', 'en', `<p>A texture is read at (u, v) by converting to texel space, x = u·W − 0.5, and blending neighbours: Closest takes one texel, Linear four with weights from the fractional parts, Cubic sixteen. Extension decides what lies outside 0…1. When one pixel covers many texels, sampling a few aliases into moiré; mipmaps store pre-averaged half-size copies (+33% memory) and each pixel reads LOD = log₂(footprint). Colour images are stored in sRGB and decoded to linear for lighting; data images (roughness, normal, masks) must be Non-Color or their numbers get bent.</p>`)}`,

    mn: `
<h2>Зургийг нэг цэгт унших</h2>
<p>8-р бүлэгт гурвалжны пиксел бүр өөрийн холимог утгатай болсон. Тэдгээрийн нэг нь ихэвчлэн текстурын координат (u, v): нэг булан дахь (0, 0)-оос нөгөө дэх (1, 1) хүртэлх зураг дээрх байрлал. ({{#materials}}-р бүлэг эдгээр координатыг мешийг задлах замаар хэрхэн үүсгэдгийг харуулна.) Дараа нь фрагмент шэйдер зурагнаас (u, v) дээрх өнгийг асууна. <strong>Түүвэрлэлт</strong> (sampling) гэдэг энэ асуулт сонсогдохоосоо хэцүү, учир нь (u, v) зургийн пиксел дээр бараг хэзээ ч яг буудаггүй.</p>
<p>Текстурын пикселийг <strong>текстел</strong> гэнэ. W текстел өргөн зурагт текстелээрх байрлал x = u·W − 0.5: −0.5 нь текстелийн төв хагас алхамд байрладгаас. Дараа нь өнгө авах гурван түгээмэл арга бий:</p>
<ul><li><strong>Closest</strong> (хамгийн ойр): цэгийн буусан ганц текстелийг авна. Хатуу дөрвөлжин ирмэг.</li>
<li><strong>Linear</strong> (bilinear): хамгийн ойрын дөрвөн текстелийн төвийг холино. x, y-ийн бутархай хэсэг fx, fy бол жин нь (1 − fx)(1 − fy), fx(1 − fy), (1 − fx)fy, fx·fy бөгөөд нийлбэр нь үргэлж 1.</li>
<li><strong>Cubic</strong>: 4 × 4 текстел ба гөлгөр куб муруй ашиглана. Тор харагдахгүй ч илүү зөөлөн.</li></ul>
<p>0…1-ээс гадна юу болохыг <strong>Extension</strong> шийднэ: <em>Repeat</em> зургийг хавтанцарлана, <em>Extend</em> ирмэгийн текстелийг гадагш сунгана, <em>Clip</em> юу ч буцаахгүй (тунгалаг), <em>Mirror</em> хуулбар бүрийг ээлжлэн эргүүлж хавтанцарлах тул залгаас таарна.</p>
<div data-w="sampling"></div>
${box('try', 'mn', `<ul><li><b>Linear</b>-д шар загалмайг нэг текстелээр чир: дөрвөн цэнхэр тойрог (жин) томорч жижгэрч, өнгө тэдгээрийн хооронд жигд гулсана.</li>
<li><b>Closest</b> руу шилж: ижил зураг тод пиксел арт болно. Blender дэх пиксел арт текстурт яг энэ тохиргоо хэрэгтэй.</li>
<li>Цэгийг тасархай дөрвөлжингөөс гадна гаргаад Extension бүрийг турш. <b>Linear</b> ба <b>Repeat</b>-тэй үед ирмэгийн текстел эсрэг ирмэгтэй холилдоно: тиймээс хавтанцарлах текстурыг залгаасгүй хийх ёстой.</li></ul>`)}

<h2>Пиксел тутамд хэт олон текстел: aliasing ба mipmap</h2>
<p>Ойроос харахад нэг текстел олон дэлгэцийн пикселийг хамарна (томруулалт), дээрх шүүлтүүр сайн ажиллана. Холоос эсрэгээрээ: нэг дэлгэцийн пиксел хэдэн арван текстелийг хамарна (жижигрүүлэлт). Пиксел тэдгээрийн зөвхөн нэг эсвэл дөрвийг уншвал аль нь таарах нь азын хэрэг. Хээ <strong>муар</strong> болж задарч камер хөдлөхөд гялалзана. Энэ бол 8-р бүлгийн aliasing: зурагт пикселийн харуулж чадахаас их нарийн ширхэг бий.</p>
<p>Засах арга нь текстелүүдийг эхлээд дундажлах. <strong>Mipmap</strong> гинж зургийг хагас, дөрөвний нэг гэх мэт хэмжээгээр 1 × 1 хүртэл дахин хадгалах ба түвшин бүр дээрхийнхээ дундаж. Зөвхөн гуравны нэгээр илүү санах ой зарцуулна (1 + ¼ + 1⁄16 + … = 4⁄3). Пиксел бүрт GPU түүний <strong>ул мөр</strong>, өөрөөр хэлбэл хамрах текстелийн тоог хэмжиж, нэг текстел ойролцоогоор нэг пиксел байх түвшнийг уншина:</p>
<p class="eq">LOD = log₂(ул мөр)</p>
<p><strong>Trilinear</strong> шүүлтүүр хамгийн ойрын хоёр түвшний bilinear дээжийг холих тул тэдгээрийн хооронд үсрэлт харагдахгүй. Налуу өнцөгт ул мөр урт, нарийн; <strong>anisotropic шүүлтүүр</strong> урт талынх нь дагуу хэд хэдэн дээж авах тул шал алс хүртэл тод хэвээр.</p>
<div data-w="mipmap"></div>
${box('try', 'mn', `<ul><li><b>Пиксел бүрт нэг текстел</b>-ээс эхэлж шалны холын хагасыг хар: муар. Түүн дээр хулгана аваач: тэнд пиксел бүр олон текстелийг хамарна.</li>
<li><b>Bilinear</b>-ыг турш: холд дээрдэхгүй, учир нь дөрвөн текстел хэтэрхий цөөн хэвээр.</li>
<li><b>Mipmap</b> руу шилжиж <b>Mip түвшнээр өнгөлөх</b>-ийг асаа: өнгөт зурвас зай бүр аль түвшнийг уншихыг харуулна. Цагаан нь бүтэн 128 × 128 зураг; шинэ өнгө бүр хагас хэмжээтэй түвшин.</li>
<li><b>Пиксел бүрт 16 дээж</b> бол удаан, зөв хариу. Mipmap түүнд багахан зардлаар ойртоно.</li></ul>`)}

<h2>Өнгө үү, өгөгдөл үү? sRGB ба Non-Color</h2>
<p>8 битийн зураг суваг бүрийг 0-ээс 255 хүртэлх бүхэл тоогоор хадгална. Бидний нүд гэгээлэг өнгөнөөс илүү бараан өнгөний ялгаанд мэдрэмтгий тул энгийн зургийг <strong>sRGB</strong>-ээр хадгалдаг; энэ кодчилол 256 алхмын илүү ихийг бараан хэсэгт зарцуулна. Хадгалсан v утга ойролцоогоор v<sup>2.2</sup> гэрлийн эрчмийг илэрхийлнэ: хадгалсан 128 нь 50% биш, бүтэн гэрлийн дөнгөж 22% орчим.</p>
<p>Гэрэлтүүлгийн математикт бодит, <strong>шугаман</strong> эрчим хэрэгтэй, учир нь гэрэл нэмэгддэг (7 ба {{#lighting}}-р бүлэг). Тиймээс Blender sRGB зураг бүрийг сүүдэрлэхээс өмнө шугаман руу <em>тайлна</em>. Зураг, будсан Base Color зэрэг өнгөнд энэ зөв. <strong>Өгөгдөл</strong> агуулсан зурагт буруу: roughness, metallic, маск, өндөр ба normal map. Тэдний 128 үнэхээр 0.5 эсвэл чиглэл гэсэн үг бөгөөд тайлах нь тоог муруйлгана. Эдгээр зургийг <strong>Non-Color</strong> болгох ёстой.</p>
<div data-w="colorspace"></div>
${box('try', 'mn', `<ul><li><b>Roughness зураг</b>-ыг <b>sRGB</b>-тэй сонго: таван бөмбөг файл дахь тооноос хамаагүй гялгар (128 → 0.22). Non-Color руу шилж: гялгараас царцмаг хүртэл жигд тархана.</li>
<li><b>Normal map</b>-ыг sRGB-тэй сонго: хавтгай өнгө (128, 128, 255) хазайсан нормаль болж тайлагдах ба товгор бүр нэг тийш хазайна. Non-Color засна.</li>
<li><b>Base Color зураг</b>-ыг Non-Color-тэй сонго: цайвар. Өнгөт зураг бол sRGB зөв байх ганц тохиолдол.</li></ul>`)}

<h2>Текстелийн нягт ба санах ой</h2>
<p><strong>Текстелийн нягт</strong> гэдэг нь гадаргуугийн нэг метрийг хэдэн текстел хамрах вэ (жишээ нь 1024 px/m). Сандал 2048 px/m, хажуугийн ширээ 256 px/m бол ширээ сандлын дэргэд бүдэг харагдана. Ижил төстэй объектод ойролцоо нягт оногдохоор UV-г багцал; Blender-ийн UV засварлагч үүнийг харуулж, дундажилж чадна.</p>
<p>Текстур диск дээр шахагдсан эсэхээс үл хамааран GPU-д санах ой зарцуулна: 4096 × 4096 RGBA зураг 4096 × 4096 × 4 байт = 64 МБ, mipmap-тай бол 85 МБ орчим. Тийм тавьтай үзэгдэл олон видео картанд багтахаа больно. Камер хэзээ ч ойртдоггүй газар 2K эсвэл 1K ашиглаж, саарал зургуудыг (roughness, metallic, ambient occlusion) нэг зургийн сувгуудад багцал.</p>
${box('blender', 'mn', `<ul><li><b>Image Texture</b> зангилаа: <b>Interpolation</b> (Linear, Closest, Cubic, Smart), <b>Projection</b> (Flat, Box, Sphere, Tube), <b>Extension</b> (Repeat, Extend, Clip, Mirror), зургийн доор <b>Color Space</b>.</li>
<li>Color Space: өнгөт зурагт <b>sRGB</b>, roughness, metallic, normal, өндөр, маскад <b>Non-Color</b>. EXR, HDR файл аль хэдийн шугаман (Linear Rec.709).</li>
<li>Cycles пиксел бүрт олон дээж авдаг тул текстелийг өөрөө дундажилна. EEVEE ба viewport GPU-ийн mipmap ашиглана; <em>Preferences ▸ Viewport ▸ Textures ▸ Anisotropic Filtering</em> налуу өнцөгт хэр тод үлдэхийг тохируулна.</li>
<li>Пиксел арт: текстурт Interpolation <b>Closest</b>, Render Properties ▸ Film-д бага Pixel Filter өргөн.</li>
<li>UV Editor ▸ UV цэс ▸ <b>Average Islands Scale</b> нэг мешийн арлуудын текстелийн нягтыг тэгшилнэ.</li></ul>`)}
${box('key', 'mn', `<p>Текстурыг (u, v)-д текстелийн огторгуй руу x = u·W − 0.5 хөрвүүлж, хөршүүдийг холих замаар уншина: Closest нэг, Linear бутархай хэсгээс гарсан жинтэй дөрөв, Cubic арван зургаан текстел авна. Extension 0…1-ээс гадна юу байхыг шийднэ. Нэг пиксел олон текстелийг хамрахад цөөнийг түүвэрлэх нь муар болно; mipmap урьдчилан дундажилсан хагас хэмжээний хуулбарыг хадгалах (+33% санах ой) ба пиксел бүр LOD = log₂(ул мөр)-ийг уншина. Өнгөт зураг sRGB-ээр хадгалагдаж гэрэлтүүлэгт шугаман руу тайлагдана; өгөгдлийн зураг (roughness, normal, маск) Non-Color байх ёстой, эс бөгөөс тоо нь муруйна.</p>`)}`,

    ja: `
<h2>画像を1点で読む</h2>
<p>第8章で、三角形の各ピクセルが自分用に混ぜた値を持つことを見ました。その値の1つがたいていテクスチャ座標 (u, v)、つまり画像の上の位置で、片方の角の (0, 0) からもう一方の (1, 1) までです（この座標をメッシュの展開で作る方法は第{{#materials}}章）。フラグメントシェーダーは画像に (u, v) での色をたずねます。<strong>サンプリング</strong>と呼ばれるこの問いは、見た目より難しいものです。(u, v) が画像のピクセルにぴったり落ちることはまずないからです。</p>
<p>テクスチャのピクセルを<strong>テクセル</strong>と呼びます。幅Wテクセルの画像では、テクセル単位の位置は x = u·W − 0.5。−0.5 はテクセルの中心が半歩の位置にあるからです。色を得る代表的な方法は3つ：</p>
<ul><li><strong>Closest</strong>（最近傍）：点が落ちたテクセル1つを取る。角ばった四角いふち。</li>
<li><strong>Linear</strong>（バイリニア）：いちばん近い4つのテクセル中心を混ぜる。x と y の小数部分を fx、fy とすると、重みは (1 − fx)(1 − fy)、fx(1 − fy)、(1 − fx)fy、fx·fy で、合計はいつも1。</li>
<li><strong>Cubic</strong>：4 × 4 のテクセルとなめらかな3次曲線を使う。格子は見えないが、やわらかくなる。</li></ul>
<p>0…1 の外で何が起きるかは <strong>Extension</strong> で決まります。<em>Repeat</em> は画像を敷きつめ、<em>Extend</em> はふちのテクセルを外へ引き伸ばし、<em>Clip</em> は何も返さず（透明）、<em>Mirror</em> は1枚おきに反転して敷きつめるので継ぎ目が合います。</p>
<div data-w="sampling"></div>
${box('try', 'ja', `<ul><li><b>Linear</b> で黄色の十字を1つのテクセルの上で動かすと、4つのシアンの円（重み）が大きくなったり小さくなったりし、色がその間をなめらかに移ります。</li>
<li><b>Closest</b> にすると、同じ画像がくっきりしたピクセルアートに。Blenderでピクセルアートのテクスチャを使うときは、まさにこの設定です。</li>
<li>点を点線の四角の外に出して、各 Extension を試しましょう。<b>Linear</b> と <b>Repeat</b> では、ふちのテクセルが反対側のふちと混ざります。だから敷きつめるテクスチャは継ぎ目なしに作る必要があります。</li></ul>`)}

<h2>1ピクセルにテクセルが多すぎる：エイリアシングとミップマップ</h2>
<p>近くでは1テクセルが画面の多くのピクセルを覆い（拡大）、上のフィルターがうまく働きます。遠くでは逆で、画面の1ピクセルが何十ものテクセルを覆います（縮小）。そのピクセルが1つか4つしか読まなければ、どれに当たるかは運しだい。模様は<strong>モアレ</strong>に崩れ、カメラが動くとちらつきます。第8章と同じエイリアシングで、画像がピクセルで表せる以上の細かさを持っているのです。</p>
<p>直し方は、先にテクセルを平均しておくこと。<strong>ミップマップ</strong>のチェーンは、画像を半分、4分の1…と1 × 1 まで縮めて保存し、各レベルは1つ上の平均です。メモリは3分の1増えるだけです（1 + ¼ + 1⁄16 + … = 4⁄3）。GPUはピクセルごとにその<strong>フットプリント</strong>（またがるテクセルの数）を測り、1テクセルがだいたい1ピクセルになるレベルを読みます：</p>
<p class="eq">LOD = log₂(フットプリント)</p>
<p><strong>トライリニア</strong>フィルタリングは、近い2つのレベルのバイリニアのサンプルを混ぜるので、レベルの境目が見えません。浅い角度ではフットプリントが細長くなります。<strong>異方性フィルタリング</strong>はその長い方向に沿って何回かサンプルを取るので、床が遠くまでくっきりします。</p>
<div data-w="mipmap"></div>
${box('try', 'ja', `<ul><li><b>1ピクセルに1テクセル</b>で床の遠い半分を見ると、モアレ。そこにマウスを重ねると、各ピクセルが多くのテクセルにまたがっているのがわかります。</li>
<li><b>Bilinear</b> を試しても、遠くはよくなりません。4テクセルではまだ少なすぎるのです。</li>
<li><b>ミップマップ</b>にして<b>ミップレベルで色分け</b>をオンに：色の帯が、距離ごとにどのレベルを読んでいるかを示します。白が元の128 × 128、色が変わるたびに半分の大きさのレベルです。</li>
<li><b>1ピクセルに16サンプル</b>は遅いけれど正しい答え。ミップマップはごくわずかな手間でそれに近づきます。</li></ul>`)}

<h2>色か、データか？ sRGB と Non-Color</h2>
<p>8ビットの画像は、各チャンネルを0〜255の整数で保存します。人の目は明るい色どうしより暗い色どうしの差に敏感なので、ふつうの画像は<strong>sRGB</strong>で保存されます。256段階のより多くを暗い側に使う符号化です。保存値 v はおよそ v<sup>2.2</sup> の光の強さを表します。保存値128は50%ではなく、最大の明るさの約22%しかないのです。</p>
<p>ライティングの計算には本当の<strong>リニア</strong>な強さが必要です。光は足し算されるからです（第7章と第{{#lighting}}章）。そこでBlenderは、sRGBの画像をすべてシェーディングの前にリニアへ<em>戻し</em>ます。写真や塗ったベースカラーのような色にはそれが正解です。しかし<strong>データ</strong>を持つ画像には誤りです。ラフネス、メタリック、マスク、高さ、ノーマルマップ。その128は本当に0.5や向きを意味していて、戻すと数値が曲がってしまいます。こうした画像は <strong>Non-Color</strong> にしなければなりません。</p>
<div data-w="colorspace"></div>
${box('try', 'ja', `<ul><li><b>ラフネスマップ</b>を <b>sRGB</b> で：5つの球は、ファイルの数値よりずっとつやつやです（128 → 0.22）。Non-Color にすると、つやからつや消しまで均等に並びます。</li>
<li><b>ノーマルマップ</b>を sRGB で：平らな色 (128, 128, 255) が傾いた法線になり、どの凸も同じ向きに傾きます。Non-Color で直ります。</li>
<li><b>ベースカラーの写真</b>を Non-Color で：白っぽく抜けた色に。色の画像だけは sRGB が正解です。</li></ul>`)}

<h2>テクセル密度とメモリ</h2>
<p><strong>テクセル密度</strong>は、表面1メートルを何テクセルが覆うかです（たとえば1024 px/m）。椅子が2048 px/mでとなりのテーブルが256 px/mなら、テーブルは椅子の横でぼやけて見えます。似たオブジェクトが似た密度になるようにUVを配置しましょう。BlenderのUVエディターで表示したり、そろえたりできます。</p>
<p>テクスチャは、ディスク上で圧縮されていてもGPUのメモリを使います。4096 × 4096 のRGBA画像は 4096 × 4096 × 4バイト = 64 MB、ミップマップ込みで約85 MB。それが50枚あるシーンは、多くのグラフィックカードに収まりません。カメラが近づかない所には2Kや1Kを使い、グレースケールのマップ（ラフネス、メタリック、アンビエントオクルージョン）は1枚の画像のチャンネルにまとめましょう。</p>
${box('blender', 'ja', `<ul><li><b>画像テクスチャ</b>ノード：<b>補間</b>（Linear、Closest、Cubic、Smart）、<b>投影</b>（Flat、Box、Sphere、Tube）、<b>Extension</b>（Repeat、Extend、Clip、Mirror）、画像の下に<b>色空間</b>。</li>
<li>色空間：色の画像は <b>sRGB</b>、ラフネス・メタリック・ノーマル・高さ・マスクは <b>Non-Color</b>。EXRやHDRのファイルははじめからリニア（Linear Rec.709）。</li>
<li>Cyclesは1ピクセルに多くのサンプルを取るので、テクセルは自然に平均されます。EEVEEとビューポートはGPUのミップマップを使います。<em>プリファレンス ▸ ビューポート ▸ テクスチャ ▸ 異方性フィルタリング</em>で、浅い角度でのくっきり具合を設定。</li>
<li>ピクセルアートには、テクスチャの補間を <b>Closest</b> にし、レンダープロパティ ▸ フィルムのピクセルフィルターの幅を小さく。</li>
<li>UVエディター ▸ UVメニュー ▸ <b>アイランドの大きさを平均化</b>で、1つのメッシュのアイランド間のテクセル密度をそろえられます。</li></ul>`)}
${box('key', 'ja', `<p>テクスチャは (u, v) をテクセル空間 x = u·W − 0.5 に直し、近くを混ぜて読む。Closestは1つ、Linearは小数部分からの重みで4つ、Cubicは16のテクセル。Extensionが0…1の外を決める。1ピクセルが多くのテクセルを覆うときに少しだけサンプルするとモアレになる。ミップマップは平均済みの半分サイズのコピーを持ち（メモリ +33%）、各ピクセルは LOD = log₂(フットプリント) を読む。色の画像はsRGBで保存され、ライティングのためにリニアへ戻される。データの画像（ラフネス、ノーマル、マスク）は Non-Color にしないと数値が曲がる。</p>`)}`,
  };

  APP.chapter({
    id: 'textures',
    num: 9,
    part: 1,
    title: { en: 'Textures in practice: sampling, mipmaps & colour space', mn: 'Текстур практикт: түүвэрлэлт, mipmap, өнгөний огторгуй', ja: 'テクスチャの実際：サンプリング、ミップマップ、色空間' },
    lead: {
      en: 'How a GPU reads an image at (u, v): Closest, Linear and Cubic filtering, Extension modes, why distant textures shimmer and how mipmaps fix it, and why data images must be Non-Color.',
      mn: 'GPU зургийг (u, v)-д хэрхэн уншдаг вэ: Closest, Linear, Cubic шүүлтүүр, Extension горим, холын текстур яагаад гялалздаг ба mipmap хэрхэн засдаг, өгөгдлийн зураг яагаад Non-Color байх ёстой вэ.',
      ja: 'GPUが画像を (u, v) でどう読むか：Closest・Linear・Cubic のフィルター、Extension、遠くのテクスチャがちらつく理由とミップマップによる解決、データ画像を Non-Color にすべき理由。',
    },
    blurb: { en: 'Texels, bilinear weights, Extension, moiré & mipmaps, sRGB vs Non-Color.', mn: 'Текстел, bilinear жин, Extension, муар ба mipmap, sRGB ба Non-Color.', ja: 'テクセル・バイリニアの重み・Extension・モアレとミップマップ・sRGBとNon-Color。' },
    body,
    widgets: { sampling, mipmap, colorspace },
  });
})();
