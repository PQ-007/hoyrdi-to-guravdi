(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const f3 = (v) => UI.f(v, 3);
  const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
  const n2 = (a) => {
    const l = Math.hypot(a[0], a[1]) || 1;
    return [a[0] / l, a[1] / l];
  };
  // ray o + t·d against segment a–b; returns t or Infinity
  function raySeg(o, d, a, b) {
    const e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-12) return Infinity;
    const ao = [a[0] - o[0], a[1] - o[1]], t = (ao[0] * e[1] - ao[1] * e[0]) / den, s = (ao[0] * d[1] - ao[1] * d[0]) / den;
    return t > 1e-6 && s >= 0 && s <= 1 ? t : Infinity;
  }
  // segments with outward normals; the normal is to the left when walking a → b
  const seg = (a, b) => ({ a, b, n: n2([-(b[1] - a[1]), b[0] - a[0]]) });

  // ------------------------------------------------------------------ widget: shadow maps, acne and bias
  const SCENE = [
    seg([4, 0], [-4, 0]),
    seg([-0.5, 0], [-0.5, 1.1]),
    seg([-0.5, 1.1], [0.5, 1.1]),
    seg([0.5, 1.1], [0.5, 0]),
    seg([1.5, 0], [3.8, 1.0]),
    seg([3.8, 1.0], [3.8, 0]),
  ];
  // the ground is walked right → left so that its normal points up
  SCENE[0] = { a: [-4, 0], b: [4, 0], n: [0, 1] };
  SCENE[4] = { a: [1.5, 0], b: [3.8, 1.0], n: n2([-1.0, 2.3]) };
  SCENE[1].n = [-1, 0];
  SCENE[2].n = [0, 1];
  SCENE[3].n = [1, 0];
  SCENE[5].n = [1, 0];
  // a thin board leaning on the ground: close to the ground near its foot, so bias shows there first
  SCENE.push({ a: [-3.6, 0], b: [-2.1, 0.75], n: n2([-0.75, 1.5]), board: true });
  function shadowmap(el) {
    const w = UI.frame(el, { aspect: 0.95 });
    const st = { res: 24, bias: 0, ang: 38, pcf: false };
    UI.slider(w.controls, { label: { en: 'Shadow map resolution (texels)', mn: 'Shadow map-ийн нарийвчлал (текстел)', ja: 'シャドウマップの解像度（テクセル）' }, min: 8, max: 160, step: 1, digits: 0, value: st.res, onInput: (v) => (st.res = v) });
    UI.slider(w.controls, { label: 'Bias', min: 0, max: 0.4, step: 0.005, digits: 3, unit: ' m', value: st.bias, onInput: (v) => (st.bias = v) });
    UI.slider(w.controls, { label: { en: 'Sun angle from straight down', mn: 'Нарны өнцөг (шууд доошоос)', ja: '真下からの太陽の角度' }, min: -70, max: 70, step: 1, digits: 0, unit: '°', value: st.ang, onInput: (v) => (st.ang = v) });
    UI.toggle(w.controls, { label: { en: 'Soft filtering (average 3 texels)', mn: 'Зөөлөн шүүлтүүр (3 текстел дундажлах)', ja: 'ソフトフィルター（3テクセルを平均）' }, value: st.pcf, onChange: (v) => (st.pcf = v) });
    let lastKey = '', data = null;
    const build = () => {
      const a = st.ang * DEG, Ld = [Math.sin(a), -Math.cos(a)], perp = [Math.cos(a), Math.sin(a)];
      let umin = Infinity, umax = -Infinity;
      SCENE.forEach((s) => [s.a, s.b].forEach((p) => ((umin = Math.min(umin, dot2(p, perp))), (umax = Math.max(umax, dot2(p, perp))))));
      umin -= 0.05;
      umax += 0.05;
      const ts = (umax - umin) / st.res, map = [];
      const hit = (o, d) => SCENE.reduce((m, s) => Math.min(m, raySeg(o, d, s.a, s.b)), Infinity);
      // render the depth map: one ray from the light through each texel centre
      for (let i = 0; i < st.res; i++) {
        const uc = umin + (i + 0.5) * ts, o = [perp[0] * uc - Ld[0] * 20, perp[1] * uc - Ld[1] * 20], t = hit(o, Ld);
        map.push(t === Infinity ? Infinity : dot2([o[0] + Ld[0] * t, o[1] + Ld[1] * t], Ld));
      }
      const samples = [];
      let acne = 0, leak = 0, lit = 0;
      SCENE.forEach((s) => {
        const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), n = Math.ceil(len / 0.012);
        for (let k = 0; k <= n; k++) {
          const p = [lerp(s.a[0], s.b[0], k / n), lerp(s.a[1], s.b[1], k / n)];
          if (s === SCENE[0] && ((p[0] > -0.5 && p[0] < 0.5) || (p[0] > 1.5 && p[0] < 3.8))) continue;
          const facing = -dot2(s.n, Ld) > 0;
          if (!facing) {
            samples.push({ p, s, v: -1 });
            continue;
          }
          const truth = hit([p[0] + s.n[0] * 1e-4, p[1] + s.n[1] * 1e-4], [-Ld[0], -Ld[1]]) === Infinity ? 1 : 0;
          const d = dot2(p, Ld), i = Math.floor((dot2(p, perp) - umin) / ts);
          const test = (k2) => (k2 < 0 || k2 >= st.res || d <= map[k2] + st.bias ? 1 : 0);
          const v = st.pcf ? (test(i - 1) + test(i) + test(i + 1)) / 3 : test(i);
          if (truth && v < 0.5) acne++;
          if (!truth && v >= 0.5) leak++;
          lit++;
          samples.push({ p, s, v, truth });
        }
      });
      data = { Ld, perp, umin, ts, map, samples, acne, leak, lit };
    };
    APP.anim(el, () => {
      const key = JSON.stringify(st) + w.g.w;
      if (key === lastKey) return;
      lastKey = key;
      build();
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h, D = data;
      const sc = W / 8.8, X = (x) => W / 2 + x * sc, Y = (y) => H * 0.66 - y * sc, P = (p) => [X(p[0]), Y(p[1])];
      g.begin(C.bg);
      // texel bands: each column of the map, seen as a beam from the light
      const every = Math.max(1, Math.ceil(st.res / 40));
      for (let k = 0; k <= st.res; k += every) {
        const u = D.umin + k * D.ts, a = [D.perp[0] * u - D.Ld[0] * 6, D.perp[1] * u - D.Ld[1] * 6], b = [D.perp[0] * u + D.Ld[0] * 3, D.perp[1] * u + D.Ld[1] * 3];
        UI.draw.line(ctx, ...P(a), ...P(b), 'rgba(255,224,102,.08)', 1);
      }
      // solids
      ctx.fillStyle = '#2b3038';
      [[[-0.5, 0], [-0.5, 1.1], [0.5, 1.1], [0.5, 0]], [[1.5, 0], [3.8, 1.0], [3.8, 0]]].forEach((poly) => {
        ctx.beginPath();
        poly.forEach((p, i) => (i ? ctx.lineTo(...P(p)) : ctx.moveTo(...P(p))));
        ctx.closePath();
        ctx.fill();
      });
      ctx.fillStyle = '#20242b';
      ctx.fillRect(X(-4.4), Y(0), X(4.4) - X(-4.4), H - Y(0));
      UI.draw.line(ctx, X(-3.6), Y(0), X(-2.1), Y(0.75), '#3a404b', 5);
      // the depth map drawn back into the scene: a staircase of stored depths
      D.map.forEach((d, i) => {
        if (d === Infinity) return;
        const u0 = D.umin + i * D.ts, u1 = u0 + D.ts, a = [D.perp[0] * u0 + D.Ld[0] * d, D.perp[1] * u0 + D.Ld[1] * d], b = [D.perp[0] * u1 + D.Ld[0] * d, D.perp[1] * u1 + D.Ld[1] * d];
        UI.draw.line(ctx, ...P(a), ...P(b), C.cyan, 1.4);
      });
      // surfaces coloured by the shadow test
      D.samples.forEach((q) => {
        const col = q.v < 0 ? '#3a404b' : `rgb(${Math.round(lerp(40, 255, q.v))},${Math.round(lerp(48, 214, q.v))},${Math.round(lerp(66, 110, q.v))})`;
        const p = P(q.p);
        ctx.fillStyle = col;
        ctx.fillRect(p[0] - 1.6, p[1] - 1.6, 3.2, 3.2);
        if (q.v >= 0 && (q.truth ? q.v < 0.5 : q.v >= 0.5)) {
          ctx.fillStyle = C.x;
          ctx.fillRect(p[0] + q.s.n[0] * 6 - 1.5, p[1] - q.s.n[1] * 6 - 1.5, 3, 3);
        }
      });
      // the sun
      const sun = P([-D.Ld[0] * 3.4, 0.4 - D.Ld[1] * 3.4]);
      UI.draw.dot(ctx, sun[0], sun[1], 11, C.yellow);
      UI.draw.arrow(ctx, sun[0], sun[1], sun[0] + D.Ld[0] * 40, sun[1] - D.Ld[1] * 40, C.yellow, 2);
      // the map as a strip of texels
      const sx0 = 14, sw = W - 28, sy = 14;
      UI.draw.text(ctx, L({ en: 'the shadow map: distance from the sun per texel (bright = near)', mn: 'shadow map: текстел бүрийн нарнаас хүрэх зай (гэгээтэй = ойр)', ja: 'シャドウマップ：テクセルごとの太陽からの距離（明るい = 近い）' }), sx0, sy, C.dim, { size: 10 });
      const ds = D.map.filter((d) => d !== Infinity), dmin = Math.min(...ds), dmax = Math.max(...ds);
      D.map.forEach((d, i) => {
        const v = d === Infinity ? 0 : 1 - (d - dmin) / (dmax - dmin || 1);
        const c = Math.round(40 + 200 * v);
        ctx.fillStyle = `rgb(${c},${c},${c})`;
        ctx.fillRect(sx0 + (i * sw) / st.res, sy + 8, sw / st.res + 0.5, 12);
      });
      UI.draw.text(ctx, L({ en: 'cyan steps = the surface as the map remembers it', mn: 'цэнхэр шат = map-ын санасан гадаргуу', ja: 'シアンの段 = マップが覚えている表面' }), 14, H - 10, C.cyan, { size: 10 });
      const pA = (100 * D.acne) / D.lit, pL = (100 * D.leak) / D.lit;
      w.readout.innerHTML =
        `<div class="calc wrap">${L({ en: 'texel width', mn: 'текстелийн өргөн', ja: 'テクセルの幅' })} = ${f3(D.ts)} m</div>` +
        `<div class="calc wrap">${L({ en: 'lit if', mn: 'гэрэлтэй байх нөхцөл', ja: '明るい条件' })}: d<sub>${L({ en: 'point', mn: 'цэг', ja: '点' })}</sub> ≤ d<sub>map</sub> + bias</div>` +
        `<div class="calc wrap">${L({ en: 'on the ground, the surface drifts from the stored depth by up to', mn: 'газар дээр гадаргуу хадгалсан гүнээс хазайх хэмжээ', ja: '地面では、表面が保存された深さからずれる量は最大' })} ½·${f3(D.ts)}·tan ${Math.abs(st.ang)}° = ${f3(0.5 * D.ts * Math.tan(Math.abs(st.ang) * DEG))} m</div>` +
        `<div class="calc wrap">${L({ en: 'wrongly in shadow (acne)', mn: 'буруу сүүдэрт (acne)', ja: '誤って影（アクネ）' })}: <b style="color:${pA > 1 ? C.x : C.text}">${UI.f(pA, 1)}%</b> · ${L({ en: 'wrongly lit (leaks)', mn: 'буруу гэрэлтсэн (нэвчилт)', ja: '誤って明るい（もれ）' })}: <b style="color:${pL > 1 ? C.x : C.text}">${UI.f(pL, 1)}%</b></div>` +
        `<div class="calc wrap muted">${L(
          pA > 1 && pL > 1
            ? { en: 'Both at once: the bias is big enough to lift the shadow off the leaning board’s foot, but still too small for the steep ramp. At this resolution no single bias is right; raise the resolution.', mn: 'Хоёул зэрэг: bias налсан хавтангийн хөлөөс сүүдрийг салгахад хангалттай том ч эгц налууд хэтэрхий бага. Энэ нарийвчлалд ганц зөв bias байхгүй; нарийвчлалыг өсгө.', ja: '両方同時：バイアスは立てかけた板の足元から影をはがすほど大きいのに、急なスロープにはまだ小さすぎる。この解像度では正しいバイアスが1つもない。解像度を上げよう。' }
            : pA > 1
            ? { en: 'Shadow acne: each texel stores one depth, but a sloped surface inside that texel is partly further away, so it shadows itself in stripes. Raise the bias a little, or raise the resolution.', mn: 'Shadow acne: текстел бүр нэг гүн хадгалах ч тэр текстел доторх налуу гадаргуугийн хэсэг илүү хол байх тул өөрийгөө судал хэлбэрээр сүүдэрлэнэ. Bias-ыг бага зэрэг өсгө, эсвэл нарийвчлалыг өсгө.', ja: 'シャドウアクネ：テクセルごとに深さは1つだが、テクセルの中の傾いた面は一部がより遠いので、自分自身を縞状に影にしてしまう。バイアスを少し上げるか、解像度を上げよう。' }
            : pL > 1
              ? { en: 'Too much bias: points just behind the occluder now count as lit, so the shadow comes loose from the leaning board’s foot (“Peter Panning”) and thin parts stop casting shadows.', mn: 'Хэт их bias: саадын яг ард байгаа цэгүүд гэрэлтэй гэж тооцогдох тул сүүдэр налсан хавтангийн хөлөөс салж («Peter Panning»), нимгэн хэсэг сүүдэр тусгахаа больно.', ja: 'バイアスが大きすぎる：遮るものの真後ろの点まで明るいとみなされ、影が立てかけた板の足元から離れ（「ピーターパンニング」）、薄い部分が影を落とさなくなる。' }
              : { en: 'Clean: every lit surface passes the test, and the shadows still touch what casts them. Notice how the bias needed grows with the texel size and with the sun’s slant.', mn: 'Цэвэр: гэрэлтэй гадаргуу бүр шалгалтыг давж, сүүдэр тусгагчдаа хүрсэн хэвээр. Шаардлагатай bias текстелийн хэмжээ ба нарны налуугаар өсөхийг анзаар.', ja: 'きれい：明るい面はすべてテストを通り、影はまだ落とす物に接している。必要なバイアスは、テクセルの大きさと太陽の傾きとともに増えることに注目。' }
        )}</div>`;
    });
  }

  // ------------------------------------------------------------------ widget: ambient occlusion, ray traced vs screen space
  const AOS = [
    seg([-4, 0], [-1.6, 0]),
    seg([-1.6, 0], [-1.6, -0.6]),
    seg([-1.6, -0.6], [-0.8, -0.6]),
    seg([-0.8, -0.6], [-0.8, 0]),
    seg([-0.8, 0], [4, 0]),
    seg([0.2, 0], [0.2, 0.9]),
    seg([0.2, 0.9], [1.0, 0.9]),
    seg([1.0, 0.9], [1.0, 0]),
    seg([1.8, 1.3], [1.8, 1.5]),
    seg([1.8, 1.5], [3.4, 1.5]),
    seg([3.4, 1.5], [3.4, 1.3]),
    seg([3.4, 1.3], [1.8, 1.3]),
  ];
  // fix the normals so they point out of the solids
  [[0, [0, 1]], [1, [1, 0]], [2, [0, 1]], [3, [-1, 0]], [4, [0, 1]], [5, [-1, 0]], [6, [0, 1]], [7, [1, 0]], [8, [-1, 0]], [9, [0, 1]], [10, [1, 0]], [11, [0, -1]]].forEach(([i, n]) => (AOS[i].n = n));
  function ssao(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'hover the surface to see its samples', mn: 'гадаргуу дээр хулгана аваачиж дээжийг хар', ja: '表面にマウスを重ねてサンプルを見る' } });
    const st = { m: 'ssao', R: 0.6, K: 16, range: false };
    UI.seg(w.controls, { label: { en: 'Shade the surface with', mn: 'Гадаргууг сүүдэрлэх арга', ja: '表面の陰影の計算' }, options: [['rt', { en: 'Ray-traced AO', mn: 'Ray-traced AO', ja: 'レイトレースAO' }], ['ssao', { en: 'Screen-space AO', mn: 'Screen-space AO', ja: 'スクリーンスペースAO' }]], value: st.m, onChange: (v) => (st.m = v) });
    UI.slider(w.controls, { label: { en: 'Distance (radius)', mn: 'Зай (радиус)', ja: '距離（半径）' }, min: 0.15, max: 1.5, step: 0.01, unit: ' m', value: st.R, onInput: (v) => (st.R = v) });
    UI.slider(w.controls, { label: { en: 'Samples per pixel', mn: 'Пиксел бүрийн дээж', ja: '1ピクセルのサンプル数' }, min: 4, max: 32, step: 1, digits: 0, value: st.K, onInput: (v) => (st.K = v) });
    UI.toggle(w.controls, { label: { en: 'Range check (ignore depth jumps bigger than the radius)', mn: 'Range check (радиусаас их гүний үсрэлтийг үл тоох)', ja: 'レンジチェック（半径より大きい深さの段差は無視）' }, value: st.range, onChange: (v) => (st.range = v) });
    const NX = 320, X0 = -4, X1 = 4;
    // the depth buffer of a camera looking straight down: the topmost surface in each column
    const top = [];
    for (let i = 0; i < NX; i++) {
      const x = X0 + ((i + 0.5) / NX) * (X1 - X0);
      let best = null;
      AOS.forEach((s) => {
        const t = raySeg([x, 10], [0, -1], s.a, s.b);
        if (t < Infinity && (!best || t < best.t)) best = { t, s, p: [x, 10 - t] };
      });
      top.push(best);
    }
    const depthAt = (x) => {
      const i = Math.floor(((x - X0) / (X1 - X0)) * NX);
      return i < 0 || i >= NX || !top[i] ? null : top[i].p[1];
    };
    const sampleDirs = (n, K) => {
      const out = [];
      for (let k = 0; k < K; k++) {
        const a = -Math.PI / 2 + ((k + 0.5) / K) * Math.PI, r = 0.25 + 0.75 * (((k * 0.6180339) % 1) * 0.9 + 0.1);
        const d = [n[0] * Math.cos(a) - n[1] * Math.sin(a), n[1] * Math.cos(a) + n[0] * Math.sin(a)];
        out.push({ d, r });
      }
      return out;
    };
    const ao = (i, m) => {
      const h = top[i];
      if (!h) return { v: 1, smp: [] };
      const p = [h.p[0] + h.s.n[0] * 1e-3, h.p[1] + h.s.n[1] * 1e-3], smp = [];
      let occ = 0, cnt = 0;
      sampleDirs(h.s.n, st.K).forEach(({ d, r }) => {
        if (m === 'rt') {
          const t = AOS.reduce((mm, s) => Math.min(mm, raySeg(p, d, s.a, s.b)), Infinity), blocked = t < st.R;
          occ += blocked;
          cnt++;
          smp.push({ a: p, b: [p[0] + d[0] * Math.min(t, st.R), p[1] + d[1] * Math.min(t, st.R)], o: blocked });
        } else {
          const s2 = [p[0] + d[0] * r * st.R, p[1] + d[1] * r * st.R], z = depthAt(s2[0]);
          let o = z != null && s2[1] < z - 0.02;
          if (o && st.range && z - s2[1] > st.R) o = false;
          occ += o;
          cnt++;
          smp.push({ a: p, b: s2, o, dot: true });
        }
      });
      return { v: 1 - occ / cnt, smp };
    };
    let hoverI = -1, M = {}, lastKey = '';
    UI.pointer(w.canvas, {
      hover: (x) => {
        const wx = (x - M.x0) / M.s;
        hoverI = wx < X0 || wx > X1 ? -1 : clamp(Math.floor(((wx - X0) / (X1 - X0)) * NX), 0, NX - 1);
      },
      leave: () => (hoverI = -1),
    });
    let cache = null;
    APP.anim(el, () => {
      const k0 = JSON.stringify(st);
      if (!cache || cache.k !== k0) cache = { k: k0, rt: top.map((_, i) => ao(i, 'rt').v), ss: top.map((_, i) => ao(i, 'ssao').v) };
      const key = k0 + hoverI + w.g.w;
      if (key === lastKey) return;
      lastKey = key;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      M = { s: W / 8.6, x0: W / 2 };
      const X = (x) => M.x0 + x * M.s, Y = (y) => H * 0.5 - y * M.s;
      g.begin(C.bg);
      UI.draw.text(ctx, L({ en: 'camera looks straight down ↓', mn: 'камер шууд доош харна ↓', ja: 'カメラは真下を見る ↓' }), 14, 16, C.dim, { size: 11 });
      // solids
      ctx.fillStyle = '#2b3038';
      ctx.beginPath();
      [[-4.3, 0], [-1.6, 0], [-1.6, -0.6], [-0.8, -0.6], [-0.8, 0], [4.3, 0], [4.3, -1.2], [-4.3, -1.2]].forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      ctx.fill();
      ctx.fillRect(X(0.2), Y(0.9), 0.8 * M.s, 0.9 * M.s);
      ctx.fillRect(X(1.8), Y(1.5), 1.6 * M.s, 0.2 * M.s);
      // what the depth buffer knows
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(79,227,227,.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      top.forEach((h, i) => h && (i ? ctx.lineTo(X(h.p[0]), Y(h.p[1]) - 4) : ctx.moveTo(X(h.p[0]), Y(h.p[1]) - 4)));
      ctx.stroke();
      ctx.setLineDash([]);
      // the visible surface, shaded by the chosen AO
      const vals = st.m === 'rt' ? cache.rt : cache.ss;
      top.forEach((h, i) => {
        if (!h) return;
        const c = Math.round(255 * Math.pow(vals[i], 1 / 1.6));
        ctx.fillStyle = `rgb(${c},${c},${c})`;
        ctx.fillRect(X(h.p[0]) - M.s * 0.0135, Y(h.p[1]) - 2, M.s * 0.028, 5);
      });
      // samples of the hovered pixel
      if (hoverI >= 0) {
        ao(hoverI, st.m).smp.forEach((q) => {
          const col = q.o ? C.x : C.y;
          if (q.dot) {
            UI.draw.line(ctx, X(q.a[0]), Y(q.a[1]), X(q.b[0]), Y(q.b[1]), 'rgba(255,255,255,.12)', 1);
            UI.draw.dot(ctx, X(q.b[0]), Y(q.b[1]), 3, col);
          } else UI.draw.line(ctx, X(q.a[0]), Y(q.a[1]), X(q.b[0]), Y(q.b[1]), col, 1.3);
        });
        const h = top[hoverI];
        if (h) UI.draw.dot(ctx, X(h.p[0]), Y(h.p[1]), 4, C.yellow);
      }
      // two strips: ray traced and screen space, as the camera's image
      const sy = H * 0.72;
      [['rt', { en: 'ray-traced AO (what Cycles computes)', mn: 'ray-traced AO (Cycles-ийн тооцдог)', ja: 'レイトレースAO（Cyclesが計算するもの）' }], ['ss', { en: 'screen-space AO (from the depth buffer only)', mn: 'screen-space AO (зөвхөн гүний буферээс)', ja: 'スクリーンスペースAO（深度バッファだけから）' }]].forEach(([k, lab], j) => {
        const y = sy + j * 36;
        UI.draw.text(ctx, L(lab), X(X0), y - 6, C.dim, { size: 10 });
        cache[k].forEach((v, i) => {
          const c = Math.round(255 * Math.pow(v, 1 / 1.6));
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(X(X0) + (i * (X(X1) - X(X0))) / NX, y, (X(X1) - X(X0)) / NX + 0.6, 16);
        });
        if (hoverI >= 0) {
          ctx.strokeStyle = C.yellow;
          ctx.strokeRect(X(X0) + (hoverI * (X(X1) - X(X0))) / NX - 1, y - 1, 3, 18);
        }
      });
      const diff = cache.rt.reduce((m, v, i) => m + Math.abs(v - cache.ss[i]), 0) / NX;
      const hv = hoverI >= 0 && top[hoverI] ? `<div class="calc wrap">${L({ en: 'this pixel', mn: 'энэ пиксел', ja: 'このピクセル' })}: ${L({ en: 'ray traced', mn: 'ray traced', ja: 'レイトレース' })} ${f2(cache.rt[hoverI])} · ${L({ en: 'screen space', mn: 'screen space', ja: 'スクリーンスペース' })} ${f2(cache.ss[hoverI])}</div>` : '';
      w.readout.innerHTML =
        `<div class="calc wrap">AO = 1 − ${L({ en: 'blocked samples', mn: 'хаагдсан дээж', ja: '遮られたサンプル' })} / ${st.K}</div>` +
        `<div class="calc wrap">${st.m === 'rt' ? L({ en: 'ray traced: a sample is blocked if its ray hits any geometry within the radius', mn: 'ray traced: цацраг радиус дотор ямар нэг геометрт тусвал дээж хаагдсан', ja: 'レイトレース：レイが半径内でどこかの形に当たればサンプルは遮られている' }) : L({ en: 'screen space: a sample is blocked if it lies below the depth buffer', mn: 'screen space: дээж гүний буферээс доор байвал хаагдсан', ja: 'スクリーンスペース：サンプルが深度バッファより下にあれば遮られている' })}</div>` +
        hv +
        `<div class="calc wrap">${L({ en: 'average difference between the two', mn: 'хоёрын дундаж зөрүү', ja: '2つの平均の差' })}: ${f2(diff)}</div>` +
        `<div class="calc wrap muted">${L(
          st.m === 'rt'
            ? { en: 'Rays see all the geometry, including the underside of the floating shelf. Correct, but each pixel needs real ray tests against the scene.', mn: 'Цацраг бүх геометрийг, хөвөгч тавиурын доод талыг ч хардаг. Зөв ч пиксел бүрт үзэгдэлтэй жинхэнэ цацрагийн шалгалт хэрэгтэй.', ja: 'レイは浮いた棚の裏側も含めて、すべての形を見る。正確だが、ピクセルごとにシーンとの本物のレイ判定が必要。' }
            : st.range
              ? { en: 'With the range check, a sample only counts if the surface that hides it is within the radius. The dark halo on the floor next to the shelf is gone.', mn: 'Range check-тэй үед дээжийг нуусан гадаргуу радиус дотор байвал л тооцно. Тавиурын хажуугийн шалан дээрх бараан хүрээ алга болов.', ja: 'レンジチェックありでは、サンプルを隠す面が半径内にあるときだけ数える。棚の横の床の暗い輪が消えた。' }
              : { en: 'The depth buffer only knows the top surface. Samples under the floating shelf look “buried”, so the floor next to it gets a dark halo even though the shelf is far above. Turn on the range check.', mn: 'Гүний буфер зөвхөн дээд гадаргууг мэднэ. Хөвөгч тавиурын доорх дээж «булагдсан» мэт харагдах тул тавиур хол дээр байсан ч хажуугийн шал бараан хүрээтэй болно. Range check-ийг асаа.', ja: '深度バッファは上の面しか知らない。浮いた棚の下のサンプルは「埋まって」見えるので、棚がずっと上にあっても横の床に暗い輪ができる。レンジチェックをオンに。' }
        )}</div>`;
    });
  }

  // ------------------------------------------------------------------ widget: screen-space reflections and probes
  const OBJ = [
    { k: 'rect', x0: 8.5, x1: 9, y0: 0, y1: 1.4, col: [255, 107, 107] },
    { k: 'circ', c: [8.2, 3.8], r: 0.35, col: [255, 214, 92] },
    { k: 'rect', x0: 11, x1: 11.5, y0: 0, y1: 4.6, col: [111, 143, 191] },
  ];
  const sky = (d) => {
    const t = clamp(d[1] * 1.6, 0, 1);
    return [lerp(200, 70, t), lerp(184, 110, t), lerp(160, 190, t)];
  };
  function trace(o, d) {
    let best = null;
    const take = (t, p, n, obj) => t > 1e-5 && (!best || t < best.t) && (best = { t, p, n, obj });
    if (d[1] < 0) {
      const t = -o[1] / d[1], x = o[0] + d[0] * t;
      if (x >= 0 && x <= 12) take(t, [x, 0], [0, 1], 'floor');
    }
    OBJ.forEach((ob) => {
      if (ob.k === 'rect') {
        [[ob.x0, [-1, 0]], [ob.x1, [1, 0]]].forEach(([x, n]) => {
          if (Math.abs(d[0]) < 1e-9) return;
          const t = (x - o[0]) / d[0], y = o[1] + d[1] * t;
          if (y >= ob.y0 && y <= ob.y1) take(t, [x, y], n, ob);
        });
        [[ob.y1, [0, 1]]].forEach(([y, n]) => {
          if (Math.abs(d[1]) < 1e-9) return;
          const t = (y - o[1]) / d[1], x = o[0] + d[0] * t;
          if (x >= ob.x0 && x <= ob.x1) take(t, [x, y], n, ob);
        });
      } else {
        const oc = [o[0] - ob.c[0], o[1] - ob.c[1]], b = dot2(oc, d), c = dot2(oc, oc) - ob.r * ob.r, disc = b * b - c;
        if (disc >= 0) {
          const t = -b - Math.sqrt(disc), p = [o[0] + d[0] * t, o[1] + d[1] * t];
          take(t, p, n2([p[0] - ob.c[0], p[1] - ob.c[1]]), ob);
        }
      }
    });
    return best;
  }
  const shade = (h) => {
    const k = 0.55 + 0.45 * Math.max(0, dot2(h.n, n2([-0.4, 0.9])));
    return h.obj.col.map((c) => c * k);
  };
  function ssr(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'hover the camera image to follow a pixel', mn: 'камерын зураг дээр хулгана аваачиж пикселийг дага', ja: 'カメラ画像にマウスを重ねてピクセルを追う' } });
    const st = { m: 'ssr', tilt: -12 };
    UI.seg(w.controls, { label: { en: 'Floor reflections by', mn: 'Шалны ойлтыг гаргах арга', ja: '床の反射の作り方' }, options: [['rt', { en: 'Ray tracing', mn: 'Ray tracing', ja: 'レイトレーシング' }], ['ssr', { en: 'Screen space only', mn: 'Зөвхөн screen space', ja: 'スクリーンスペースのみ' }], ['probe', { en: 'Screen space + probe', mn: 'Screen space + probe', ja: 'スクリーンスペース＋プローブ' }]], value: st.m, onChange: (v) => (st.m = v) });
    UI.slider(w.controls, { label: { en: 'Camera tilt', mn: 'Камерын хазайлт', ja: 'カメラの傾き' }, min: -30, max: 12, step: 1, digits: 0, unit: '°', value: st.tilt, onInput: (v) => (st.tilt = v) });
    const CAM = [0.2, 1.4], FOV = 50 * DEG, N = 120, PROBE = [6, 1.2];
    let hoverJ = -1, M = {}, lastKey = '';
    UI.pointer(w.canvas, {
      hover: (x, y) => (hoverJ = x >= M.ix && x <= M.ix + M.iw && y >= M.iy && y <= M.iy + M.ih ? clamp(Math.floor(((y - M.iy) / M.ih) * N), 0, N - 1) : -1),
      leave: () => (hoverJ = -1),
    });
    const camDir = (j) => {
      const a = st.tilt * DEG + FOV / 2 - ((j + 0.5) / N) * FOV;
      return [Math.cos(a), Math.sin(a)];
    };
    const onScreen = (p) => {
      const v = [p[0] - CAM[0], p[1] - CAM[1]], a = Math.atan2(v[1], v[0]) - st.tilt * DEG;
      if (Math.abs(a) > FOV / 2) return 'off';
      const h = trace(CAM, n2(v));
      return h && Math.hypot(h.p[0] - p[0], h.p[1] - p[1]) < 1e-3 ? 'on' : 'hidden';
    };
    const probe = (d) => {
      const acc = [0, 0, 0];
      for (let k = -2; k <= 2; k++) {
        const a = Math.atan2(d[1], d[0]) + k * 4 * DEG, dd = [Math.cos(a), Math.sin(a)], h = trace(PROBE, dd), c = h ? (h.obj === 'floor' ? [43, 47, 54] : shade(h)) : sky(dd);
        c.forEach((v, i) => (acc[i] += v / 5));
      }
      return acc;
    };
    const pixel = (j) => {
      const d = camDir(j), h = trace(CAM, d);
      if (!h) return { col: sky(d) };
      if (h.obj !== 'floor') return { col: shade(h), h };
      const r = [d[0], -d[1]], o2 = [h.p[0], 1e-4], h2 = trace(o2, r);
      let refl, status = 'on';
      if (st.m === 'rt') refl = h2 ? (h2.obj === 'floor' ? [43, 47, 54] : shade(h2)) : sky(r);
      else {
        status = h2 ? onScreen(h2.p) : 'off';
        if (status === 'on') refl = shade(h2);
        else refl = st.m === 'probe' ? probe(r) : [8, 8, 10];
      }
      return { col: [43, 47, 54].map((b, i) => b * 0.3 + refl[i] * 0.7), h, h2, r, status, floor: true };
    };
    APP.anim(el, () => {
      const key = JSON.stringify(st) + hoverJ + w.g.w;
      if (key === lastKey) return;
      lastKey = key;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const sw = W * 0.7, sc = (sw - 20) / 12.2, X = (x) => 14 + x * sc, Y = (y) => H * 0.66 - y * sc;
      const pix = [];
      for (let j = 0; j < N; j++) pix.push(pixel(j));
      // sky band and floor
      ctx.fillStyle = '#1b2230';
      ctx.fillRect(X(0), Y(5), X(12) - X(0), Y(0) - Y(5));
      ctx.fillStyle = '#5c6778';
      ctx.fillRect(X(0), Y(0), X(12) - X(0), 3);
      UI.draw.text(ctx, L({ en: 'mirror floor', mn: 'толин шал', ja: '鏡の床' }), X(1.5), Y(0) + 14, C.dim, { size: 10 });
      OBJ.forEach((ob) => {
        ctx.fillStyle = `rgb(${ob.col.join(',')})`;
        if (ob.k === 'rect') ctx.fillRect(X(ob.x0), Y(ob.y1), (ob.x1 - ob.x0) * sc, (ob.y1 - ob.y0) * sc);
        else {
          ctx.beginPath();
          ctx.arc(X(ob.c[0]), Y(ob.c[1]), ob.r * sc, 0, 2 * Math.PI);
          ctx.fill();
        }
      });
      // frustum
      [FOV / 2, -FOV / 2].forEach((a) => {
        const aa = st.tilt * DEG + a;
        UI.draw.line(ctx, X(CAM[0]), Y(CAM[1]), X(CAM[0] + Math.cos(aa) * 13), Y(CAM[1] + Math.sin(aa) * 13), 'rgba(255,255,255,.35)', 1, [4, 4]);
      });
      UI.draw.dot(ctx, X(CAM[0]), Y(CAM[1]), 6, '#fff');
      UI.draw.text(ctx, L({ en: 'camera', mn: 'камер', ja: 'カメラ' }), X(CAM[0]) + 4, Y(CAM[1]) - 12, C.text, { size: 10 });
      if (st.m === 'probe') {
        UI.draw.dot(ctx, X(PROBE[0]), Y(PROBE[1]), 6, null, C.cyan);
        UI.draw.text(ctx, L({ en: 'probe', mn: 'probe', ja: 'プローブ' }), X(PROBE[0]) + 8, Y(PROBE[1]), C.cyan, { size: 10 });
      }
      // the followed pixel
      if (hoverJ >= 0) {
        const q = pix[hoverJ], d = camDir(hoverJ), end = q.h ? q.h.p : [CAM[0] + d[0] * 13, CAM[1] + d[1] * 13];
        UI.draw.line(ctx, X(CAM[0]), Y(CAM[1]), X(end[0]), Y(end[1]), C.yellow, 1.6);
        if (q.floor) {
          const e2 = q.h2 ? q.h2.p : [q.h.p[0] + q.r[0] * 13, q.r[1] * 13];
          const col = st.m === 'rt' || q.status === 'on' ? C.y : C.x;
          UI.draw.line(ctx, X(q.h.p[0]), Y(q.h.p[1]), X(e2[0]), Y(e2[1]), col, 1.6);
          if (q.h2) UI.draw.dot(ctx, X(e2[0]), Y(e2[1]), 4, col);
          if (st.m === 'probe' && q.status !== 'on') UI.draw.line(ctx, X(PROBE[0]), Y(PROBE[1]), X(PROBE[0] + q.r[0] * 2), Y(PROBE[1] + q.r[1] * 2), C.cyan, 1.4, [3, 3]);
        }
      }
      // the camera image, one column of pixels
      M = { ix: sw + 20, iy: 30, iw: Math.min(60, W - sw - 34), ih: H - 60 };
      UI.draw.text(ctx, L({ en: 'image', mn: 'зураг', ja: '画像' }), M.ix, 16, C.dim, { size: 10 });
      pix.forEach((q, j) => {
        ctx.fillStyle = `rgb(${q.col.map((c) => Math.round(clamp(c, 0, 255))).join(',')})`;
        ctx.fillRect(M.ix, M.iy + (j * M.ih) / N, M.iw, M.ih / N + 0.6);
        if (st.m !== 'rt' && q.floor && q.status !== 'on') {
          ctx.fillStyle = C.x;
          ctx.fillRect(M.ix - 6, M.iy + (j * M.ih) / N, 4, M.ih / N + 0.6);
        }
      });
      if (hoverJ >= 0) {
        ctx.strokeStyle = C.yellow;
        ctx.strokeRect(M.ix - 1, M.iy + (hoverJ * M.ih) / N - 1, M.iw + 2, M.ih / N + 2);
      }
      const fl = pix.filter((q) => q.floor), off = fl.filter((q) => q.status === 'off').length, hid = fl.filter((q) => q.status === 'hidden').length;
      const hq = hoverJ >= 0 ? pix[hoverJ] : null;
      w.readout.innerHTML =
        `<div class="calc wrap">${L({ en: 'reflected ray', mn: 'ойсон цацраг', ja: '反射レイ' })}: r = d − 2(d·n)n</div>` +
        `<div class="calc wrap">${L({ en: 'floor pixels', mn: 'шалны пиксел', ja: '床のピクセル' })}: ${fl.length}${st.m === 'rt' ? '' : ` · ${L({ en: 'reflection found on screen', mn: 'ойлт дэлгэц дээр олдсон', ja: '反射を画面内で発見' })}: ${fl.length - off - hid} · <b style="color:${off + hid ? C.x : C.text}">${L({ en: 'missing', mn: 'дутуу', ja: '見つからない' })}: ${off + hid}</b> (${L({ en: 'off screen', mn: 'дэлгэцээс гадна', ja: '画面外' })} ${off}, ${L({ en: 'hidden', mn: 'нуугдсан', ja: '隠れている' })} ${hid})`}</div>` +
        (hq && hq.floor && st.m !== 'rt' ? `<div class="calc wrap">${L({ en: 'this pixel’s reflection is', mn: 'энэ пикселийн ойлт', ja: 'このピクセルの反射は' })}: <b>${L({ on: { en: 'on screen', mn: 'дэлгэц дээр', ja: '画面内' }, off: { en: 'off screen', mn: 'дэлгэцээс гадна', ja: '画面外' }, hidden: { en: 'hidden behind something', mn: 'ямар нэг зүйлийн ард нуугдсан', ja: '何かの後ろに隠れている' } }[hq.status])}</b></div>` : '') +
        `<div class="calc wrap muted">${L(
          st.m === 'rt'
            ? { en: 'Ray tracing follows the reflected ray through the whole scene: the yellow ball above the frame appears in the floor even though the camera cannot see it directly.', mn: 'Ray tracing ойсон цацрагийг бүх үзэгдлээр дагана: камер шууд харж чадахгүй ч кадраас дээрх шар бөмбөг шалан дээр харагдана.', ja: 'レイトレーシングは反射レイをシーン全体で追う。フレームの上の黄色い球は、カメラから直接見えなくても床に映る。' }
            : st.m === 'ssr'
              ? { en: 'Screen-space reflections can only reuse pixels that are already in the image. The ball and the top of the wall are outside the frame, so their reflections are missing (black). Tilt the camera up until the ball enters the frame: its reflection pops in.', mn: 'Screen-space ойлт зөвхөн зурагт аль хэдийн байгаа пикселийг дахин ашиглана. Бөмбөг ба хананы орой кадраас гадна тул ойлт нь дутуу (хар). Бөмбөг кадрт орох хүртэл камерыг дээш хазайлга: ойлт нь гэнэт гарч ирнэ.', ja: 'スクリーンスペース反射は、すでに画像にあるピクセルしか使えない。球と壁の上部はフレームの外なので、その反射が欠ける（黒）。球がフレームに入るまでカメラを上げると、反射が突然現れる。' }
              : { en: 'Where screen space finds nothing, the engine falls back to a reflection probe: a picture of the surroundings captured once from the probe’s position. It fills the holes, but it was taken from another place, so its reflections are blurry and a little misplaced.', mn: 'Screen space юу ч олохгүй газар хөдөлгүүр reflection probe руу шилжинэ: probe-ийн байрлалаас нэг удаа авсан орчны зураг. Нүхийг дүүргэх ч өөр газраас авсан тул ойлт нь бүдэг, бага зэрэг байрнаасаа зөрсөн.', ja: 'スクリーンスペースで何も見つからない所では、エンジンは反射プローブに切りかえる。プローブの位置から一度だけ撮った周囲の画像だ。穴は埋まるが、別の場所から撮ったので反射はぼやけ、少しずれる。' }
        )}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>What a rasterizer does not know</h2>
<p>In chapter 8 the GPU shaded each pixel of a triangle with a small program that knew the surface’s normal, its material and the lights. That is enough for a lit surface, but not for the things that make an image look real: <strong>shadows</strong> (is something between this point and the light?), <strong>reflections</strong> (what does this point see in the mirror direction?), and <strong>bounce light</strong> (how much light reaches it from other surfaces?). All three depend on the rest of the scene, and a fragment shader cannot see the rest of the scene.</p>
<p>A path tracer such as Cycles answers them by casting rays through the scene (chapter {{#render}}). A real-time renderer such as EEVEE, or a game engine, uses three cheaper ideas instead:</p>
<ul><li><strong>Render the scene from somewhere else</strong> first, and look it up later: shadow maps, reflection probes.</li>
<li><strong>Reuse the image already on screen</strong>: its depth buffer and colours. These are the screen-space effects.</li>
<li><strong>Compute it ahead of time</strong> and store it: baked light, irradiance probes.</li></ul>
<p>Every one of these tricks has its own typical artefacts. Once you know where each one comes from, you also know which setting fixes it.</p>

<h2>Shadow maps</h2>
<p>To know whether a point is in shadow, the renderer first draws the scene <em>from the light</em>, keeping only the depth buffer (chapter 7): for each texel, the distance to the nearest surface the light can see. That image is the <strong>shadow map</strong>. Then, while shading the camera’s image, each point is moved into the light’s view and compared:</p>
<p class="eq">lit if d<sub>point</sub> ≤ d<sub>map</sub> + bias</p>
<p>If something nearer to the light was stored in that texel, the point is in shadow. Two problems come straight from the fact that the map is a grid of texels:</p>
<ul><li><strong>Shadow acne</strong>: one texel stores the depth at its centre, but a surface at an angle to the light is a little further away across the rest of the texel, so it fails the test against itself, in stripes. A small <strong>bias</strong> fixes it.</li>
<li><strong>Peter Panning</strong>: too much bias, and points just behind an occluder count as lit. The shadow detaches from the object’s foot, like Peter Pan’s shadow.</li></ul>
<p>The resolution sets the size of a texel, and so how blocky the shadow edges are and how much bias is needed. Soft shadows are made by averaging several neighbouring texels, which is called <em>filtering</em> or PCF.</p>
<div data-w="shadowmap"></div>
${box('try', 'en', `<ul><li>With bias 0, look at the ground and the ramp: stripes of false shadow. Every red mark is a wrong result. The cyan staircase shows why: the stored depth is flat within each texel, while the surface slopes through it.</li>
<li>Raise the bias slowly until the acne just disappears, then keep going to 0.3: the shadow under the leaning board comes loose from its foot (<b>wrongly lit</b> rises). At 24 texels there is no bias that fixes both.</li>
<li>Raise the resolution: the staircase gets finer and a much smaller bias is enough. Tilt the sun more: the slope inside each texel grows, and so does the acne.</li></ul>`)}

<h2>Ambient occlusion and the screen-space idea</h2>
<p><strong>Ambient occlusion</strong> (AO) estimates how open a point is to its surroundings: corners, cracks and contact points receive less light from the sky and from other surfaces, so they get darker. Ray-traced AO sends rays over the hemisphere above each point and counts how many hit something within a short distance.</p>
<p><strong>Screen-space AO</strong> (SSAO) is much cheaper. It uses only the depth buffer of the image being drawn. For each pixel it picks sample points in the hemisphere around the surface and checks whether they lie behind the depth buffer, that is, inside something. The catch is that the depth buffer only holds what the camera sees, as a single layer:</p>
<ul><li>things that are hidden, or outside the frame, do not exist for it;</li>
<li>a gap in depth looks solid, so objects in front of a far background cast dark <em>halos</em> onto it. A <strong>range check</strong> ignores samples hidden by surfaces much further than the radius.</li></ul>
<div data-w="ssao"></div>
${box('try', 'en', `<ul><li>Compare the two strips: the pit and the box corners get darker in both. Then look at the floor just left and right of the floating shelf: screen space makes it dark, ray tracing does not.</li>
<li>Hover over that floor: red dots are samples that look buried, because they lie under the shelf in the depth buffer even though the shelf is far above. Turn on the <b>range check</b>.</li>
<li>Lower the samples to 4 and see the result get blocky. Real engines use random sample patterns and then blur, which turns that into soft noise.</li></ul>`)}

<h2>Reflections: screen space and probes</h2>
<p>A mirror-like surface shows what lies in the reflected direction r = d − 2(d·n)n. <strong>Screen-space reflections</strong> (SSR) march that ray across the depth buffer, and when it passes behind a surface, they reuse that pixel’s colour. It is fast and sharp, but again it only knows what is on screen: reflections of things outside the frame or behind other objects are missing, and they pop in and out as the camera moves.</p>
<p>The fallback is a <strong>reflection probe</strong>: before rendering, the engine captures the surroundings from one point as a cube map (six square images, or a panorama). Any ray that SSR cannot resolve looks up its direction in the probe. Probes are complete but approximate: blurred, and seen from the probe’s position, not the surface’s. A planar probe, for one flat mirror or a water surface, renders the scene a second time, mirrored.</p>
<div data-w="ssr"></div>
${box('try', 'en', `<ul><li>Start with <b>Ray tracing</b>: the yellow ball, above the frame, appears reflected in the floor. Switch to <b>Screen space only</b>: those pixels turn black (marked red beside the image).</li>
<li>Tilt the camera up slowly. The moment the ball enters the frame, its reflection pops into the floor. This is the most common SSR artefact in games.</li>
<li>Switch to <b>Screen space + probe</b>: the holes fill with a softer, slightly misplaced reflection seen from the probe.</li></ul>`)}

<h2>Bounce light and irradiance probes</h2>
<p>Light that bounces off a red wall tints the floor next to it red. In a path tracer this <em>indirect light</em> appears by itself. A real-time engine usually stores it in advance in an <strong>irradiance volume</strong>: a 3D grid of probes, each storing the light arriving from all directions as a few numbers (spherical harmonics). Objects between the probes blend the nearest ones. Moving lights or objects do not update this <em>baked</em> light until you bake again.</p>
${box('blender', 'en', `<ul><li><b>EEVEE (Blender 4.2 and later)</b>: shadows use <em>virtual shadow maps</em>, which keep texels small near the camera. Per light: <i>Resolution Limit</i> and <i>Jitter</i> (soft shadows). Render Properties ▸ Shadows: Rays and Steps.</li>
<li>Render Properties ▸ <b>Raytracing</b>: Method <i>Light Probe</i> (probes only) or <i>Screen-Trace</i> (screen space with probe fallback), plus Fast GI / horizon scan, the AO-like approximation.</li>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ Light Probe ▸ <b>Sphere</b> (reflection probe), <b>Plane</b> (planar mirror), <b>Volume</b> (irradiance grid). Select a volume probe and press <i>Bake Light Cache</i> in its properties.</li>
<li><b>Older EEVEE (before 4.2)</b>: checkboxes Ambient Occlusion and Screen Space Reflections; shadow Cube Size, Cascade Size and per-light Bias; probes are Reflection Cubemap, Reflection Plane and Irradiance Volume, baked with <i>Bake Indirect Lighting</i>.</li>
<li>Cycles needs none of these: shadows, reflections and bounces come from tracing rays. That is the main reason it is slower, and also why it is the reference to compare EEVEE against.</li></ul>`)}
${box('key', 'en', `<p>A rasterizer shades each pixel without seeing the rest of the scene, so real-time renderers fake global effects. Shadow maps store the depth seen from the light; a point is lit if d ≤ d<sub>map</sub> + bias. Too little bias gives acne, too much gives Peter Panning, and resolution sets the texel size. Screen-space effects (SSAO, SSR) reuse the depth buffer: cheap, but blind to what is off screen or hidden, so they leave halos and missing reflections. Probes capture surroundings ahead of time: reflection probes fill SSR’s holes, irradiance volumes store bounce light.</p>`)}`,

    mn: `
<h2>Растержуулагч юуг мэдэхгүй вэ</h2>
<p>8-р бүлэгт GPU гурвалжны пиксел бүрийг гадаргуугийн нормаль, материал, гэрлийг мэддэг жижиг программаар сүүдэрлэсэн. Гэрэлтсэн гадаргууд энэ хангалттай ч зургийг бодит болгодог зүйлд хангалтгүй: <strong>сүүдэр</strong> (энэ цэг ба гэрлийн хооронд ямар нэг зүйл байна уу?), <strong>ойлт</strong> (энэ цэг толины чиглэлд юу харах вэ?), <strong>ойсон гэрэл</strong> (бусад гадаргуугаас түүнд хэр их гэрэл хүрэх вэ?). Гурвуулаа үзэгдлийн бусад хэсгээс хамаардаг ч фрагмент шэйдер үзэгдлийн бусад хэсгийг харж чаддаггүй.</p>
<p>Cycles шиг path tracer үзэгдлээр цацраг шидэж хариулна ({{#render}}-р бүлэг). EEVEE эсвэл тоглоомын хөдөлгүүр шиг бодит цагийн рендерлэгч оронд нь хямд гурван санаа ашиглана:</p>
<ul><li><strong>Үзэгдлийг эхлээд өөр газраас рендерлэж</strong>, дараа нь хайх: shadow map, reflection probe.</li>
<li><strong>Дэлгэц дээр аль хэдийн байгаа зургийг дахин ашиглах</strong>: түүний гүний буфер ба өнгө. Эдгээр нь screen-space эффект.</li>
<li><strong>Урьдчилан тооцоолж</strong> хадгалах: bake хийсэн гэрэл, irradiance probe.</li></ul>
<p>Заль мэх бүр өөрийн ердийн гажигтай. Тус бүр хаанаас үүсдэгийг мэдвэл ямар тохиргоо засахыг ч мэднэ.</p>

<h2>Shadow map</h2>
<p>Цэг сүүдэрт байгаа эсэхийг мэдэхийн тулд рендерлэгч эхлээд үзэгдлийг <em>гэрлээс</em> зурж, зөвхөн гүний буферийг (7-р бүлэг) үлдээнэ: текстел бүрт гэрлийн харж буй хамгийн ойрын гадаргуу хүртэлх зай. Тэр зураг бол <strong>shadow map</strong>. Дараа нь камерын зургийг сүүдэрлэх үед цэг бүрийг гэрлийн харагдац руу шилжүүлж харьцуулна:</p>
<p class="eq">гэрэлтэй ⇔ d<sub>цэг</sub> ≤ d<sub>map</sub> + bias</p>
<p>Тэр текстелд гэрэлд илүү ойр зүйл хадгалагдсан бол цэг сүүдэрт. Map текстелийн тор байдгаас шууд хоёр асуудал гарна:</p>
<ul><li><strong>Shadow acne</strong>: нэг текстел төвийнхөө гүнийг хадгалах ч гэрэлд налуу гадаргуу текстелийн бусад хэсэгт бага зэрэг хол байх тул өөртэйгөө харьцуулахад унаж, судал үүснэ. Бага <strong>bias</strong> засна.</li>
<li><strong>Peter Panning</strong>: хэт их bias бол саадын яг ард байгаа цэгүүд гэрэлтэй гэж тооцогдоно. Сүүдэр объектын хөлөөс Питер Пэний сүүдэр шиг салж одно.</li></ul>
<p>Нарийвчлал текстелийн хэмжээг, улмаар сүүдрийн ирмэг хэр шатлаг, хэр их bias хэрэгтэйг тогтооно. Зөөлөн сүүдрийг хэд хэдэн хөрш текстелийг дундажлах замаар гаргах ба үүнийг <em>шүүлтүүр</em> эсвэл PCF гэнэ.</p>
<div data-w="shadowmap"></div>
${box('try', 'mn', `<ul><li>Bias 0 үед газар ба налууг хар: хуурамч сүүдрийн судал. Улаан тэмдэг бүр буруу үр дүн. Цэнхэр шат шалтгааныг харуулна: хадгалсан гүн текстел бүрт хавтгай, харин гадаргуу түүгээр налж гарна.</li>
<li>Bias-ыг acne дөнгөж алга болтол аажмаар өсгөөд 0.3 хүртэл үргэлжлүүл: налсан хавтангийн доорх сүүдэр хөлөөсөө салж (<b>буруу гэрэлтсэн</b> өснө). 24 текстелд хоёуланг засах bias байхгүй.</li>
<li>Нарийвчлалыг өсгө: шат нарийсч, хамаагүй бага bias хангалттай. Нарыг илүү хазайлга: текстел доторх налуу өсөж, acne ч өснө.</li></ul>`)}

<h2>Ambient occlusion ба screen-space санаа</h2>
<p><strong>Ambient occlusion</strong> (AO) цэг орчиндоо хэр нээлттэйг тооцно: булан, ан цав, хүрэлцэх цэгүүд тэнгэр ба бусад гадаргуугаас бага гэрэл хүлээн авах тул бараан болно. Ray-traced AO цэг бүрийн дээрх хагас бөмбөрцөгт цацраг илгээж, хэд нь ойрхон зайд ямар нэг зүйлд тусахыг тоолно.</p>
<p><strong>Screen-space AO</strong> (SSAO) хамаагүй хямд. Зурж буй зургийн зөвхөн гүний буферийг ашиглана. Пиксел бүрт гадаргуугийн эргэн тойрны хагас бөмбөрцөгт дээжийн цэг сонгож, тэд гүний буферын ард, өөрөөр хэлбэл ямар нэг зүйлийн дотор байгаа эсэхийг шалгана. Саад нь гүний буфер камерын харж буй зүйлийг зөвхөн нэг давхаргаар агуулдаг:</p>
<ul><li>нуугдсан эсвэл кадраас гадуурх зүйл түүний хувьд байхгүй;</li>
<li>гүний зөрүү цул мэт харагдах тул алсын дэвсгэрийн өмнөх объект түүн дээр бараан <em>хүрээ</em> тусгана. <strong>Range check</strong> радиусаас хамаагүй хол гадаргуугаар нуугдсан дээжийг үл тооно.</li></ul>
<div data-w="ssao"></div>
${box('try', 'mn', `<ul><li>Хоёр зурвасыг харьцуул: нүх ба хайрцагны булан хоёуланд нь бараан. Дараа нь хөвөгч тавиурын яг зүүн, баруун талын шалыг хар: screen space бараан болгох ч ray tracing болгохгүй.</li>
<li>Тэр шалан дээр хулгана аваач: улаан цэгүүд булагдсан мэт харагдах дээж; тавиур хол дээр байгаа ч гүний буферт тавиурын доор байгаа юм. <b>Range check</b>-ийг асаа.</li>
<li>Дээжийг 4 болгоход үр дүн шатлаг болно. Жинхэнэ хөдөлгүүр санамсаргүй дээжийн хэв загвар ашиглаад бүдгэрүүлж, түүнийг зөөлөн шуугиан болгоно.</li></ul>`)}

<h2>Ойлт: screen space ба probe</h2>
<p>Толь шиг гадаргуу ойсон чиглэл r = d − 2(d·n)n-д байгаа зүйлийг харуулна. <strong>Screen-space ойлт</strong> (SSR) тэр цацрагийг гүний буфероор алхуулж, гадаргуугийн ард орох үед тэр пикселийн өнгийг дахин ашиглана. Хурдан, тод ч мөн л зөвхөн дэлгэц дээрхийг мэднэ: кадраас гадуур эсвэл бусад объектын ард байгаа зүйлийн ойлт дутуу бөгөөд камер хөдлөхөд гэнэт гарч, алга болно.</p>
<p>Нөөц хувилбар нь <strong>reflection probe</strong>: рендерлэхээс өмнө хөдөлгүүр орчныг нэг цэгээс cube map (зургаан дөрвөлжин зураг, эсвэл панорама) болгон авна. SSR шийдэж чадаагүй цацраг бүр чиглэлээ probe-оос хайна. Probe бүрэн ч ойролцоо: бүдэг, гадаргуугаас биш probe-ийн байрлалаас харсан. Нэг хавтгай толь эсвэл усны гадаргууд зориулсан planar probe үзэгдлийг толин тусгалаар дахин рендерлэнэ.</p>
<div data-w="ssr"></div>
${box('try', 'mn', `<ul><li><b>Ray tracing</b>-ээс эхэл: кадраас дээрх шар бөмбөг шалан дээр ойж харагдана. <b>Зөвхөн screen space</b> руу шилж: тэр пикселүүд хар болно (зургийн хажууд улаанаар тэмдэглэсэн).</li>
<li>Камерыг аажмаар дээш хазайлга. Бөмбөг кадрт орох мөчид ойлт нь шалан дээр гэнэт гарч ирнэ. Энэ бол тоглоом дахь SSR-ийн хамгийн түгээмэл гажиг.</li>
<li><b>Screen space + probe</b> руу шилж: нүхнүүд probe-оос харсан илүү зөөлөн, бага зэрэг зөрсөн ойлтоор дүүрнэ.</li></ul>`)}

<h2>Ойсон гэрэл ба irradiance probe</h2>
<p>Улаан хананаас ойсон гэрэл хажуугийн шалыг улаан туяатай болгоно. Path tracer-т энэ <em>шууд бус гэрэл</em> өөрөө гарч ирнэ. Бодит цагийн хөдөлгүүр ихэвчлэн түүнийг <strong>irradiance volume</strong>-д урьдчилан хадгална: probe-уудын 3D тор, тус бүр бүх чиглэлээс ирэх гэрлийг цөөн тоогоор (spherical harmonics) хадгална. Probe-уудын хоорондох объект хамгийн ойрын probe-уудыг холино. Хөдөлж буй гэрэл эсвэл объект дахин bake хийх хүртэл энэ <em>bake хийсэн</em> гэрлийг шинэчлэхгүй.</p>
${box('blender', 'mn', `<ul><li><b>EEVEE (Blender 4.2 ба түүнээс хойш)</b>: сүүдэр <em>virtual shadow map</em> ашиглах бөгөөд камерын ойролцоо текстелийг жижиг байлгана. Гэрэл бүрт: <i>Resolution Limit</i>, <i>Jitter</i> (зөөлөн сүүдэр). Render Properties ▸ Shadows: Rays, Steps.</li>
<li>Render Properties ▸ <b>Raytracing</b>: Method <i>Light Probe</i> (зөвхөн probe) эсвэл <i>Screen-Trace</i> (probe нөөцтэй screen space), мөн AO-той төстэй ойролцооллын Fast GI / horizon scan.</li>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ Light Probe ▸ <b>Sphere</b> (reflection probe), <b>Plane</b> (хавтгай толь), <b>Volume</b> (irradiance тор). Volume probe-г сонгоод шинж чанараас нь <i>Bake Light Cache</i> дар.</li>
<li><b>Хуучин EEVEE (4.2-оос өмнө)</b>: Ambient Occlusion, Screen Space Reflections чагт; сүүдрийн Cube Size, Cascade Size ба гэрэл бүрийн Bias; probe нь Reflection Cubemap, Reflection Plane, Irradiance Volume бөгөөд <i>Bake Indirect Lighting</i>-ээр bake хийнэ.</li>
<li>Cycles-д эдгээрийн аль нь ч хэрэггүй: сүүдэр, ойлт, ойсон гэрэл цацраг дагахаас гарна. Удаан байгаагийн гол шалтгаан энэ бөгөөд EEVEE-г харьцуулах жишиг байдгийн шалтгаан ч энэ.</li></ul>`)}
${box('key', 'mn', `<p>Растержуулагч үзэгдлийн бусад хэсгийг харалгүй пиксел бүрийг сүүдэрлэх тул бодит цагийн рендерлэгч глобал эффектийг дуурайна. Shadow map гэрлээс харсан гүнийг хадгална; d ≤ d<sub>map</sub> + bias бол цэг гэрэлтэй. Бага bias acne, их bias Peter Panning үүсгэж, нарийвчлал текстелийн хэмжээг тогтооно. Screen-space эффект (SSAO, SSR) гүний буферийг дахин ашиглана: хямд ч дэлгэцээс гадуурх, нуугдсан зүйлд сохор тул хүрээ ба дутуу ойлт үлдээнэ. Probe орчныг урьдчилан авна: reflection probe SSR-ийн нүхийг дүүргэж, irradiance volume ойсон гэрлийг хадгална.</p>`)}`,

    ja: `
<h2>ラスタライザーが知らないこと</h2>
<p>第8章で、GPUは三角形の各ピクセルを、面の法線・マテリアル・ライトを知っている小さなプログラムで陰影づけしました。照らされた面ならそれで足りますが、画像を本物らしくするものには足りません。<strong>影</strong>（この点とライトの間に何かあるか？）、<strong>反射</strong>（この点は鏡の方向に何を見るか？）、<strong>はね返りの光</strong>（ほかの面からどれだけの光が届くか？）。3つともシーンの残りの部分しだいですが、フラグメントシェーダーにはシーンの残りが見えません。</p>
<p>Cyclesのようなパストレーサーは、シーンにレイを飛ばして答えます（第{{#render}}章）。EEVEEやゲームエンジンのようなリアルタイムのレンダラーは、代わりに安い3つの考え方を使います：</p>
<ul><li><strong>先にシーンを別の場所からレンダーし</strong>、あとで引く：シャドウマップ、反射プローブ。</li>
<li><strong>すでに画面にある画像を再利用する</strong>：その深度バッファと色。これがスクリーンスペースの効果。</li>
<li><strong>前もって計算して</strong>保存する：ベイクした光、放射照度プローブ。</li></ul>
<p>どの技にも決まったアーティファクトがあります。それぞれがどこから来るかを知れば、どの設定で直るかもわかります。</p>

<h2>シャドウマップ</h2>
<p>点が影の中かどうかを知るため、レンダラーはまずシーンを<em>ライトから</em>描き、深度バッファ（第7章）だけを残します。テクセルごとに、ライトから見えるいちばん近い面までの距離です。この画像が<strong>シャドウマップ</strong>。カメラの画像を陰影づけするとき、各点をライトの視点へ移して比べます：</p>
<p class="eq">明るい ⇔ d<sub>点</sub> ≤ d<sub>マップ</sub> + バイアス</p>
<p>そのテクセルにライトにより近いものが保存されていれば、点は影の中です。マップがテクセルの格子であることから、すぐに2つの問題が起きます：</p>
<ul><li><strong>シャドウアクネ</strong>：1つのテクセルは中心の深さを保存するが、ライトに対して傾いた面はテクセルの残りの部分で少し遠くなるので、自分自身とのテストに失敗し、縞ができる。小さな<strong>バイアス</strong>で直る。</li>
<li><strong>ピーターパンニング</strong>：バイアスが大きすぎると、遮るものの真後ろの点まで明るいとみなされる。影がピーターパンの影のように物の足元から離れる。</li></ul>
<p>解像度がテクセルの大きさを決め、影のふちがどれだけかくかくするか、どれだけバイアスが要るかが決まります。やわらかい影は、となりのいくつかのテクセルを平均して作ります。これを<em>フィルタリング</em>、またはPCFと呼びます。</p>
<div data-w="shadowmap"></div>
${box('try', 'ja', `<ul><li>バイアス0で地面とスロープを見ると、偽の影の縞。赤い印はどれもまちがった結果です。シアンの段が理由を示します。保存された深さは各テクセルの中で平らなのに、面はその中を傾いて通っています。</li>
<li>アクネがちょうど消えるまでバイアスをゆっくり上げ、さらに0.3まで上げると、立てかけた板の下の影が足元から離れます（<b>誤って明るい</b>が増える）。24テクセルでは両方を直すバイアスはありません。</li>
<li>解像度を上げると段が細かくなり、ずっと小さいバイアスで足ります。太陽をもっと傾けると、テクセル内の傾きが増え、アクネも増えます。</li></ul>`)}

<h2>アンビエントオクルージョンとスクリーンスペースの考え方</h2>
<p><strong>アンビエントオクルージョン</strong>（AO）は、点がまわりに対してどれだけ開けているかを見積もります。角、すき間、接する所は空やほかの面からの光を受けにくいので暗くなります。レイトレースのAOは、各点の上の半球にレイを送り、短い距離内で何かに当たる数を数えます。</p>
<p><strong>スクリーンスペースAO</strong>（SSAO）はずっと安上がりです。描いている画像の深度バッファだけを使います。ピクセルごとに面のまわりの半球にサンプル点を選び、それが深度バッファの奥、つまり何かの中にあるかを調べます。落とし穴は、深度バッファがカメラに見えるものを1枚の層としてしか持たないことです：</p>
<ul><li>隠れているものやフレームの外のものは、存在しないことになる。</li>
<li>深さの段差が中身の詰まったものに見えるので、遠い背景の前の物体がそこに暗い<em>輪（ハロー）</em>を落とす。<strong>レンジチェック</strong>は、半径よりずっと遠い面に隠されたサンプルを無視する。</li></ul>
<div data-w="ssao"></div>
${box('try', 'ja', `<ul><li>2本の帯を比べましょう。穴と箱の角はどちらでも暗くなります。次に、浮いた棚のすぐ左右の床を見ると、スクリーンスペースでは暗く、レイトレースでは暗くありません。</li>
<li>その床にマウスを重ねると、赤い点は埋まって見えるサンプルです。棚はずっと上にあるのに、深度バッファの中では棚の下にあるのです。<b>レンジチェック</b>をオンに。</li>
<li>サンプルを4に下げると、結果がかくかくになります。実際のエンジンはランダムなサンプルの並びを使ってからぼかし、それをやわらかいノイズにします。</li></ul>`)}

<h2>反射：スクリーンスペースとプローブ</h2>
<p>鏡のような面は、反射方向 r = d − 2(d·n)n にあるものを映します。<strong>スクリーンスペース反射</strong>（SSR）はそのレイを深度バッファの上で進め、面の奥に入ったら、そのピクセルの色を再利用します。速くてくっきりしていますが、やはり画面にあるものしか知りません。フレームの外や、ほかの物の後ろにあるものの反射は欠け、カメラが動くと突然現れたり消えたりします。</p>
<p>代わりの手は<strong>反射プローブ</strong>です。レンダーの前に、エンジンは1つの点から周囲をキューブマップ（6枚の正方形の画像、またはパノラマ）として撮っておきます。SSRが解決できなかったレイは、その方向をプローブで引きます。プローブは欠けがないかわりに近似です。ぼやけていて、面からではなくプローブの位置から見たものだからです。1枚の平らな鏡や水面のための平面プローブは、シーンを鏡に映してもう一度レンダーします。</p>
<div data-w="ssr"></div>
${box('try', 'ja', `<ul><li>まず<b>レイトレーシング</b>で：フレームの上の黄色い球が床に映ります。<b>スクリーンスペースのみ</b>にすると、そのピクセルが黒くなります（画像の横に赤い印）。</li>
<li>カメラをゆっくり上に傾けましょう。球がフレームに入った瞬間、その反射が床に突然現れます。ゲームでいちばんよく見るSSRのアーティファクトです。</li>
<li><b>スクリーンスペース＋プローブ</b>にすると、穴がプローブから見た、やわらかく少しずれた反射で埋まります。</li></ul>`)}

<h2>はね返りの光と放射照度プローブ</h2>
<p>赤い壁ではね返った光は、となりの床を赤く染めます。パストレーサーではこの<em>間接光</em>が自然に出ます。リアルタイムのエンジンはふつう、これを前もって<strong>放射照度ボリューム</strong>に保存します。プローブの3Dの格子で、それぞれがあらゆる方向から届く光をいくつかの数（球面調和関数）として持ちます。プローブの間の物体は、近いプローブを混ぜて使います。動くライトや物体は、もう一度ベイクするまでこの<em>ベイクした</em>光を更新しません。</p>
${box('blender', 'ja', `<ul><li><b>EEVEE（Blender 4.2以降）</b>：影は<em>仮想シャドウマップ</em>を使い、カメラの近くのテクセルを小さく保つ。ライトごとに：<i>解像度の上限</i>と<i>ジッター</i>（やわらかい影）。レンダープロパティ ▸ シャドウ：レイ数、ステップ数。</li>
<li>レンダープロパティ ▸ <b>レイトレーシング</b>：方式は<i>ライトプローブ</i>（プローブのみ）か<i>スクリーントレース</i>（プローブを予備にしたスクリーンスペース）。AOに近い近似の Fast GI／ホライズンスキャンも。</li>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ ライトプローブ ▸ <b>球</b>（反射プローブ）、<b>平面</b>（平らな鏡）、<b>ボリューム</b>（放射照度の格子）。ボリュームプローブを選び、プロパティで<i>ライトキャッシュをベイク</i>。</li>
<li><b>以前のEEVEE（4.2より前）</b>：アンビエントオクルージョンとスクリーンスペース反射のチェックボックス、影のキューブサイズとカスケードサイズ、ライトごとのバイアス。プローブは反射キューブマップ、反射平面、放射照度ボリュームで、<i>間接照明をベイク</i>でベイクする。</li>
<li>Cyclesにはどれも要らない。影・反射・はね返りはレイを追えば出てくる。それが遅いいちばんの理由で、EEVEEを比べる基準になる理由でもある。</li></ul>`)}
${box('key', 'ja', `<p>ラスタライザーはシーンの残りを見ずに各ピクセルを陰影づけするので、リアルタイムのレンダラーは大域的な効果をまねる。シャドウマップはライトから見た深さを保存し、d ≤ d<sub>マップ</sub> + バイアス なら点は明るい。バイアスが小さいとアクネ、大きいとピーターパンニング、解像度がテクセルの大きさを決める。スクリーンスペースの効果（SSAO、SSR）は深度バッファを再利用する。安いが、画面外や隠れたものが見えないので、ハローや反射の欠けが残る。プローブは周囲を前もって撮る。反射プローブはSSRの穴を埋め、放射照度ボリュームははね返りの光を保存する。</p>`)}`,
  };

  APP.chapter({
    id: 'realtime',
    num: 10,
    part: 1,
    title: { en: 'Real-time tricks: shadow maps, AO, reflections & probes', mn: 'Бодит цагийн заль: shadow map, AO, ойлт ба probe', ja: 'リアルタイムの技：シャドウマップ、AO、反射、プローブ' },
    lead: {
      en: 'A rasterizer cannot see the rest of the scene, so EEVEE and game engines fake shadows, occlusion, reflections and bounce light. How each trick works, and where its artefacts come from.',
      mn: 'Растержуулагч үзэгдлийн бусад хэсгийг харж чадахгүй тул EEVEE ба тоглоомын хөдөлгүүр сүүдэр, occlusion, ойлт, ойсон гэрлийг дуурайдаг. Заль бүр хэрхэн ажилладаг, гажиг нь хаанаас үүсдэг вэ.',
      ja: 'ラスタライザーにはシーンの残りが見えないので、EEVEEやゲームエンジンは影・遮蔽・反射・はね返りの光をまねる。それぞれの技のしくみと、アーティファクトの出どころ。',
    },
    blurb: { en: 'Shadow maps, acne & bias, SSAO halos, screen-space reflections, reflection & irradiance probes.', mn: 'Shadow map, acne ба bias, SSAO хүрээ, screen-space ойлт, reflection ба irradiance probe.', ja: 'シャドウマップ・アクネとバイアス・SSAOのハロー・スクリーンスペース反射・反射と放射照度のプローブ。' },
    body,
    widgets: { shadowmap, ssao, ssr },
  });
})();
