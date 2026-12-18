(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul2 = (a, k) => [a[0] * k, a[1] * k];
  const len2 = (a) => Math.hypot(a[0], a[1]);
  const norm2 = (a) => {
    const l = len2(a) || 1;
    return [a[0] / l, a[1] / l];
  };
  const cross2 = (a, b) => a[0] * b[1] - a[1] * b[0];
  // a cubic Bézier segment: point, first and second derivative
  const bz = (P, t) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]);
  };
  const bz1 = (P, t) => {
    const u = 1 - t;
    return [0, 1].map((k) => 3 * u * u * (P[1][k] - P[0][k]) + 6 * u * t * (P[2][k] - P[1][k]) + 3 * t * t * (P[3][k] - P[2][k]));
  };
  const bz2 = (P, t) => [0, 1].map((k) => 6 * (1 - t) * (P[2][k] - 2 * P[1][k] + P[0][k]) + 6 * t * (P[3][k] - 2 * P[2][k] + P[1][k]));
  const curvature = (P, t) => {
    const d1 = bz1(P, t), d2 = bz2(P, t), l = len2(d1);
    return l < 1e-9 ? 0 : cross2(d1, d2) / (l * l * l);
  };
  // map a unit box [0,1]² into the canvas with a margin (y down on screen, up in the readout)
  const mapper = (g, box) => {
    const x0 = box[0] * g.w, y0 = box[1] * g.h, w = (box[2] - box[0]) * g.w, h = (box[3] - box[1]) * g.h, s = Math.min(w, h);
    const ox = x0 + (w - s) / 2, oy = y0 + (h - s) / 2;
    return { to: (p) => [ox + p[0] * s, oy + p[1] * s], from: (x, y) => [(x - ox) / s, (y - oy) / s], s };
  };
  const pick = (pts, M, x, y, r = 16) => {
    let best = -1, bd = r;
    pts.forEach((p, i) => {
      const q = M.to(p), d = Math.hypot(q[0] - x, q[1] - y);
      if (d < bd) (bd = d), (best = i);
    });
    return best;
  };
  const poly = (ctx, pts, col, w = 1.5, dash) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const PCOL = [C.text, C.pink, C.cyan, C.yellow];
  const BCOL = ['#ff4f6a', '#8bdc2a', '#3d9bff', '#ffa64d'];

  // ------------------------------------------------------------------ widget: one cubic Bézier, built by de Casteljau
  function bezier(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'drag the 4 control points', mn: '4 удирдах цэгийг чир', ja: '4つの制御点をドラッグ' } });
    const P = [[0.06, 0.78], [0.22, 0.08], [0.78, 0.06], [0.95, 0.7]];
    let t = 0.35, play = true, res = 12, construct = true, grab = -1;
    const tS = UI.slider(w.controls, { label: 't', min: 0, max: 1, step: 0.001, value: t, onInput: (v) => ((t = v), (play = false), playT.set(false)) });
    const playT = UI.toggle(w.controls, { label: { en: 'Animate t', mn: 't-г хөдөлгөх', ja: 't を動かす' }, value: play, onChange: (v) => (play = v) });
    UI.slider(w.controls, { label: { en: 'Resolution Preview U (segments)', mn: 'Resolution Preview U (хэрчим)', ja: 'Resolution Preview U（分割数）' }, min: 1, max: 32, step: 1, digits: 0, value: res, onInput: (v) => (res = v) });
    UI.toggle(w.controls, { label: { en: 'Show the de Casteljau construction', mn: 'де Кастельжогийн байгуулалтыг харуулах', ja: 'ド・カステリョの作図を表示' }, value: construct, onChange: (v) => (construct = v) });
    let M;
    UI.pointer(w.canvas, {
      down: (x, y) => (grab = pick(P, M, x, y)),
      drag: (x, y) => {
        if (grab < 0) return;
        const q = M.from(x, y);
        P[grab] = [clamp(q[0], -0.02, 1.02), clamp(q[1], -0.02, 1.02)];
      },
      up: () => (grab = -1),
    });
    let last = '';
    APP.anim(el, (now, dt) => {
      if (play) {
        t = (now * 0.12) % 1.2;
        t = Math.min(1, t);
        tS.set(t);
      }
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      M = mapper(g, [0.06, 0.04, 0.94, 0.68]);
      const S = P.map(M.to);
      // exact curve, faint and thick
      const fine = [];
      for (let i = 0; i <= 120; i++) fine.push(M.to(bz(P, i / 120)));
      poly(ctx, fine, 'rgba(255,166,77,.18)', 6);
      // the polyline Blender actually draws: Resolution U straight segments
      const seg = [];
      for (let i = 0; i <= res; i++) seg.push(M.to(bz(P, i / res)));
      poly(ctx, seg, C.accent, 1.8);
      seg.forEach((p) => UI.draw.dot(ctx, p[0], p[1], 2.2, C.accent));
      // control polygon
      poly(ctx, S, 'rgba(255,255,255,.35)', 1, [4, 4]);
      if (construct) {
        let lv = P.slice();
        const cols = [C.pink, C.cyan];
        for (let k = 0; k < 2; k++) {
          const nx = [];
          for (let i = 0; i < lv.length - 1; i++) nx.push(lerp2(lv[i], lv[i + 1], t));
          const ns = nx.map(M.to);
          poly(ctx, ns, cols[k], k ? 2 : 1.3);
          ns.forEach((p) => UI.draw.dot(ctx, p[0], p[1], 3.5, cols[k]));
          lv = nx;
        }
      }
      const B = M.to(bz(P, t)), d = norm2(bz1(P, t));
      UI.draw.arrow(ctx, B[0], B[1], B[0] + d[0] * 40, B[1] + d[1] * 40, C.yellow, 1.6, 7);
      UI.draw.dot(ctx, B[0], B[1], 6, C.yellow, '#000');
      S.forEach((p, i) => {
        UI.draw.dot(ctx, p[0], p[1], i === grab ? 8 : 6.5, '#16181c', PCOL[0]);
        UI.draw.text(ctx, 'P' + i, p[0] + 9, p[1] - 10, C.text, { size: 12, weight: 700 });
      });
      // bottom: the four Bernstein weights over t
      const gx0 = 36, gx1 = W - 14, gy0 = H * 0.73, gy1 = H - 22;
      const X = (u) => gx0 + u * (gx1 - gx0), Y = (v) => gy1 - v * (gy1 - gy0);
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      UI.draw.line(ctx, gx0, gy0, gx0, gy1, C.grid2);
      UI.draw.text(ctx, '1', gx0 - 6, Y(1), C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, '0', gx0 - 6, Y(0), C.dim, { size: 10, align: 'right' });
      const bern = (u) => [(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3];
      for (let k = 0; k < 4; k++) {
        const pts = [];
        for (let i = 0; i <= 60; i++) pts.push([X(i / 60), Y(bern(i / 60)[k])]);
        poly(ctx, pts, BCOL[k], 1.6);
      }
      UI.draw.line(ctx, X(t), gy0, X(t), gy1, 'rgba(255,255,255,.5)', 1);
      bern(t).forEach((v, k) => UI.draw.dot(ctx, X(t), Y(v), 3, BCOL[k]));
      UI.draw.text(ctx, 't', gx1, gy1 + 11, C.dim, { size: 10, align: 'right' });
      const key = P.flat().map((v) => v.toFixed(3)).join() + '|' + t.toFixed(3) + '|' + res;
      if (key !== last) {
        last = key;
        const b = bern(t), Q = bz(P, t);
        const pt = (p) => `(${f2(p[0] * 4)}, ${f2((1 - p[1]) * 4)})`;
        w.readout.innerHTML =
          `<div class="ro-h">${L({ en: 'The point at t', mn: 't дахь цэг', ja: 't での点' })}</div>` +
          `<div class="calc wrap">B(t) = (1−t)³·P0 + 3(1−t)²t·P1 + 3(1−t)t²·P2 + t³·P3</div>` +
          `<div class="calc">t = <b>${UI.f(t, 3)}</b><br>` +
          b.map((v, k) => `<span style="color:${BCOL[k]}">■</span> ${['(1−t)³', '3(1−t)²t', '3(1−t)t²', 't³'][k]} = <b>${UI.f(v, 3)}</b>`).join('<br>') +
          `<br>${L({ en: 'sum', mn: 'нийлбэр', ja: '合計' })} = ${UI.f(b.reduce((a, c) => a + c, 0), 3)}<br>B(t) = <b>${pt(Q)}</b></div>` +
          `<div class="calc wrap muted">${L({ en: `The curve is drawn as <b>${res}</b> straight segments. The weights always add up to 1, so B(t) is a weighted average of the four points and never leaves their hull.`, mn: `Муруйг <b>${res}</b> шулуун хэрчмээр зурна. Жингийн нийлбэр үргэлж 1 тул B(t) бол дөрвөн цэгийн жигнэсэн дундаж бөгөөд тэдний бүрхүүлээс гардаггүй.`, ja: `曲線は <b>${res}</b> 本の線分で描かれる。重みの合計は常に1なので、B(t) は4点の加重平均で、その凸包から出ない。` })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: a path of knots with Blender's handle types + curvature comb
  const HT = [
    ['auto', { en: 'Automatic', mn: 'Automatic', ja: '自動' }],
    ['vector', { en: 'Vector', mn: 'Vector', ja: 'ベクトル' }],
    ['aligned', { en: 'Aligned', mn: 'Aligned', ja: 'アライン' }],
    ['free', { en: 'Free', mn: 'Free', ja: 'フリー' }],
  ];
  const HCOL = { auto: '#ffe066', vector: '#8bdc2a', aligned: '#ff7ad9', free: '#ff4f6a' };
  function handles(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'click a knot · drag knots and handles', mn: 'зангилаа дээр дар · зангилаа, бариулыг чир', ja: '制御点をクリック・点とハンドルをドラッグ' } });
    const K = [
      { p: [0.05, 0.62], t: 'auto' },
      { p: [0.32, 0.3], t: 'auto' },
      { p: [0.62, 0.7], t: 'auto' },
      { p: [0.95, 0.35], t: 'auto' },
    ];
    K.forEach((k) => ((k.l = k.p.slice()), (k.r = k.p.slice())));
    let sel = 1, comb = true, combK = 1, grab = null;
    const segT = UI.seg(w.controls, { label: { en: 'Handle type of the selected knot (V in Blender)', mn: 'Сонгосон зангилааны бариулын төрөл (Blender-т V)', ja: '選択点のハンドルタイプ（BlenderではV）' }, options: HT, value: K[sel].t, onChange: (v) => setType(sel, v) });
    UI.toggle(w.controls, { label: { en: 'Curvature comb', mn: 'Муруйлтын сам (curvature comb)', ja: '曲率コーム' }, value: comb, onChange: (v) => (comb = v) });
    UI.slider(w.controls, { label: { en: 'Comb length', mn: 'Самны урт', ja: 'コームの長さ' }, min: 0.2, max: 3, step: 0.05, value: combK, onInput: (v) => (combK = v) });
    function autoH(i) {
      const k = K[i], a = K[i - 1], b = K[i + 1];
      if (k.t === 'vector') {
        k.l = a ? lerp2(k.p, a.p, 1 / 3) : k.p.slice();
        k.r = b ? lerp2(k.p, b.p, 1 / 3) : k.p.slice();
        return;
      }
      if (k.t !== 'auto') return;
      // Blender-style automatic handle: along the bisector of the two neighbour directions, 1/3 of each neighbour distance
      const da = a ? sub2(k.p, a.p) : null, db = b ? sub2(b.p, k.p) : null;
      const la = da ? len2(da) : 0, lb = db ? len2(db) : 0;
      let dir = [0, 0];
      if (da) dir = add2(dir, mul2(da, 1 / (la || 1)));
      if (db) dir = add2(dir, mul2(db, 1 / (lb || 1)));
      dir = norm2(dir);
      const L1 = (la || lb) / 3, L2 = (lb || la) / 3;
      k.l = sub2(k.p, mul2(dir, L1));
      k.r = add2(k.p, mul2(dir, L2));
    }
    const refresh = () => K.forEach((_, i) => autoH(i));
    function setType(i, v) {
      refresh();
      K[i].t = v;
      if (v === 'aligned') {
        const dl = sub2(K[i].l, K[i].p), dr = sub2(K[i].r, K[i].p), d = norm2(sub2(dr, dl));
        K[i].l = sub2(K[i].p, mul2(d, len2(dl) || 0.08));
        K[i].r = add2(K[i].p, mul2(d, len2(dr) || 0.08));
      }
      refresh();
    }
    refresh();
    const segs = () => K.slice(0, -1).map((k, i) => [k.p, k.r, K[i + 1].l, K[i + 1].p]);
    let M;
    UI.pointer(w.canvas, {
      down: (x, y) => {
        grab = null;
        let bd = 14;
        K.forEach((k, i) => {
          for (const part of ['p', 'l', 'r']) {
            if (part !== 'p' && (i !== sel || (part === 'l' && i === 0) || (part === 'r' && i === K.length - 1))) continue;
            const q = M.to(k[part]), d = Math.hypot(q[0] - x, q[1] - y) - (part === 'p' ? 2 : 0);
            if (d < bd) (bd = d), (grab = { i, part });
          }
        });
        if (grab && grab.part === 'p') sel = grab.i;
        segT.set(K[sel].t);
      },
      drag: (x, y) => {
        if (!grab) return;
        const k = K[grab.i], q = M.from(x, y);
        q[0] = clamp(q[0], -0.05, 1.05);
        q[1] = clamp(q[1], -0.05, 1.05);
        if (grab.part === 'p') {
          const d = sub2(q, k.p);
          k.p = q;
          k.l = add2(k.l, d);
          k.r = add2(k.r, d);
        } else {
          // dragging a handle: Automatic becomes Aligned, Vector becomes Free (as in Blender)
          if (k.t === 'auto') k.t = 'aligned';
          if (k.t === 'vector') k.t = 'free';
          segT.set(k.t);
          k[grab.part] = q;
          if (k.t === 'aligned') {
            const other = grab.part === 'l' ? 'r' : 'l', lo = len2(sub2(k[other], k.p)) || 0.08;
            k[other] = sub2(k.p, mul2(norm2(sub2(q, k.p)), lo));
          }
        }
        refresh();
      },
      up: () => (grab = null),
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx;
      g.begin(C.bg);
      M = mapper(g, [0.04, 0.06, 0.96, 0.94]);
      const SG = segs();
      if (comb) {
        const scale = combK * 0.012 * M.s;
        SG.forEach((P) => {
          const tips = [];
          for (let i = 0; i <= 40; i++) {
            const t = i / 40, p = M.to(bz(P, t)), d = norm2(bz1(P, t)), n = [-d[1], d[0]], k = curvature(P, t);
            const tip = [p[0] - n[0] * k * scale, p[1] - n[1] * k * scale];
            if (i % 2 === 0) UI.draw.line(ctx, p[0], p[1], tip[0], tip[1], 'rgba(79,227,227,.35)', 1);
            tips.push(tip);
          }
          poly(ctx, tips, 'rgba(79,227,227,.75)', 1.2);
        });
      }
      SG.forEach((P) => {
        const pts = [];
        for (let i = 0; i <= 60; i++) pts.push(M.to(bz(P, i / 60)));
        poly(ctx, pts, C.text, 2.4);
      });
      K.forEach((k, i) => {
        const p = M.to(k.p), col = HCOL[k.t], show = i === sel;
        for (const part of ['l', 'r']) {
          if ((part === 'l' && i === 0) || (part === 'r' && i === K.length - 1)) continue;
          const q = M.to(k[part]);
          UI.draw.line(ctx, p[0], p[1], q[0], q[1], show ? col : 'rgba(255,255,255,.18)', show ? 1.6 : 1);
          UI.draw.dot(ctx, q[0], q[1], show ? 4.5 : 2.5, show ? col : 'rgba(255,255,255,.3)');
        }
        UI.draw.dot(ctx, p[0], p[1], show ? 7 : 5.5, show ? C.accent : '#16181c', show ? '#fff' : C.text);
        UI.draw.text(ctx, String(i), p[0] + 10, p[1] + 14, show ? C.accent : C.dim, { size: 12, weight: 700 });
      });
      const k = K[sel], key = K.map((q) => q.t + q.p.concat(q.l, q.r).map((v) => v.toFixed(3)).join()).join('|') + sel;
      if (key !== last) {
        last = key;
        const dl = sub2(k.l, k.p), dr = sub2(k.r, k.p);
        const hasL = sel > 0, hasR = sel < K.length - 1;
        let ang = null;
        if (hasL && hasR && len2(dl) > 1e-6 && len2(dr) > 1e-6) ang = Math.acos(clamp((dl[0] * dr[0] + dl[1] * dr[1]) / (len2(dl) * len2(dr)), -1, 1)) / DEG;
        const kl = hasL ? curvature(SG[sel - 1], 1) : null, kr = hasR ? curvature(SG[sel], 0) : null;
        const smooth = ang != null && ang > 179.5;
        const g2 = smooth && kl != null && kr != null && Math.abs(kl - kr) < 0.08 * Math.max(Math.abs(kl), Math.abs(kr), 0.5);
        const cont = !hasL || !hasR ? L({ en: 'end point', mn: 'төгсгөлийн цэг', ja: '端点' }) : g2 ? 'G2 ≈ ' + L({ en: 'curvature matches', mn: 'муруйлт тэнцүү', ja: '曲率が一致' }) : smooth ? 'G1: ' + L({ en: 'tangent, but curvature jumps', mn: 'шүргэгч нийлсэн ч муруйлт үсэрнэ', ja: '接線は連続、曲率は不連続' }) : 'G0: ' + L({ en: 'a corner', mn: 'булан', ja: '角' });
        const tName = L(HT.find((h2) => h2[0] === k.t)[1]);
        w.readout.innerHTML =
          `<div class="ro-h">${L({ en: 'Knot', mn: 'Зангилаа', ja: '制御点' })} ${sel} · <span style="color:${HCOL[k.t]}">${tName}</span></div>` +
          `<div class="calc">${ang != null ? `${L({ en: 'angle between handles', mn: 'бариулын хоорондох өнцөг', ja: 'ハンドル間の角度' })} = <b>${UI.f(ang, 1)}°</b><br>` : ''}` +
          `${hasL ? `|${L({ en: 'left', mn: 'зүүн', ja: '左' })}| = ${f2(len2(dl) * 4)} m` : ''}${hasL && hasR ? ' · ' : ''}${hasR ? `|${L({ en: 'right', mn: 'баруун', ja: '右' })}| = ${f2(len2(dr) * 4)} m` : ''}<br>` +
          `${kl != null ? `κ⁻ = ${f2(kl / 4)}` : ''}${kl != null && kr != null ? ' · ' : ''}${kr != null ? `κ⁺ = ${f2(kr / 4)}` : ''}</div>` +
          `<div class="calc wrap">${L({ en: 'continuity', mn: 'тасралтгүй байдал', ja: '連続性' })}: <b>${cont}</b></div>` +
          `<div class="calc wrap muted">${L({ en: 'κ = curvature = 1 / radius of the circle that best fits the curve there. The cyan comb draws κ along the normal.', mn: 'κ = муруйлт = тухайн цэгт муруйд хамгийн сайн таарах тойргийн 1 / радиус. Цэнхэр сам κ-г нормалийн дагуу зурна.', ja: 'κ = 曲率 = その点で曲線にいちばん合う円の 1 / 半径。シアンのコームは κ を法線方向に描く。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: NURBS = weighted B-spline
  function nurbs(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'click a point · drag points', mn: 'цэг дээр дар · цэгийг чир', ja: '点をクリック・ドラッグ' } });
    const START = () => [[0.03, 0.62], [0.1, 0.18], [0.22, 0.52], [0.36, 0.14], [0.5, 0.5], [0.64, 0.14], [0.78, 0.52], [0.9, 0.18], [0.97, 0.62]].map((p) => ({ p, w: 1 }));
    let P = START(), order = 4, endpoint = true, sel = 4, knots = null, grab = -1, cyclicCircle = false;
    const ordS = UI.seg(w.controls, { label: { en: 'Order U (degree + 1)', mn: 'Order U (зэрэг + 1)', ja: 'Order U（次数 + 1）' }, options: [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], value: order, onChange: (v) => ((order = v), (knots = null), (cyclicCircle = false)) });
    const endT = UI.toggle(w.controls, { label: { en: 'Endpoint (clamped knots: touch the ends)', mn: 'Endpoint (төгсгөлд хүрэх)', ja: 'Endpoint（両端を通る）' }, value: endpoint, onChange: (v) => ((endpoint = v), (knots = null), (cyclicCircle = false)) });
    const wS = UI.slider(w.controls, {
      label: { en: 'Weight W of the selected point', mn: 'Сонгосон цэгийн жин W', ja: '選択点のウェイト W' },
      min: -1.3, max: 1.3, step: 0.01, value: 0, format: (x) => UI.f(10 ** x, 2),
      onInput: (x) => (P[sel].w = 10 ** x),
    });
    UI.button(w.controls, { en: 'Preset: exact circle', mn: 'Бэлэн: яг тойрог', ja: 'プリセット：正確な円' }, () => {
      const r = 0.42, c = [0.5, 0.5], s = Math.SQRT1_2;
      P = [[1, 0, 1], [1, 1, s], [0, 1, 1], [-1, 1, s], [-1, 0, 1], [-1, -1, s], [0, -1, 1], [1, -1, s], [1, 0, 1]].map(([x, y, ww]) => ({ p: [c[0] + x * r, c[1] - y * r], w: ww }));
      order = 3;
      ordS.set(3);
      knots = [0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4];
      cyclicCircle = true;
      sel = 1;
      wS.set(Math.log10(P[sel].w));
    });
    UI.button(w.controls, { en: 'Reset', mn: 'Эхлүүлэх', ja: 'リセット' }, () => {
      P = START();
      order = 4;
      ordS.set(4);
      endpoint = true;
      endT.set(true);
      knots = null;
      cyclicCircle = false;
      sel = 4;
      wS.set(0);
    });
    function knotVec() {
      if (knots) return knots;
      const n = P.length, k = Math.min(order, n), m = n + k, out = [];
      for (let i = 0; i < m; i++) out.push(endpoint ? clamp(i - k + 1, 0, n - k + 1) : i);
      return out;
    }
    // Cox–de Boor recursion for the basis functions N_i,k(u)
    function basis(U, i, k, u) {
      if (k === 1) return (U[i] <= u && u < U[i + 1]) || (u === U[U.length - 1] && U[i] < u && u <= U[i + 1]) ? 1 : 0;
      let a = 0, b = 0;
      const d1 = U[i + k - 1] - U[i], d2 = U[i + k] - U[i + 1];
      if (d1 > 0) a = ((u - U[i]) / d1) * basis(U, i, k - 1, u);
      if (d2 > 0) b = ((U[i + k] - u) / d2) * basis(U, i + 1, k - 1, u);
      return a + b;
    }
    let M;
    UI.pointer(w.canvas, {
      down: (x, y) => {
        grab = pick(P.map((q) => q.p), M, x, y);
        if (grab >= 0) {
          sel = grab;
          wS.set(Math.log10(P[sel].w));
        }
      },
      drag: (x, y) => {
        if (grab < 0) return;
        const q = M.from(x, y);
        P[grab].p = [clamp(q[0], -0.02, 1.02), clamp(q[1], -0.02, 1.02)];
        if (cyclicCircle && (grab === 0 || grab === P.length - 1)) P[grab === 0 ? P.length - 1 : 0].p = P[grab].p.slice();
      },
      up: () => (grab = -1),
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      M = mapper(g, [0.05, 0.03, 0.95, 0.66]);
      const U = knotVec(), n = P.length, k = Math.min(order, n), u0 = U[k - 1], u1 = U[n];
      const N = 160, curve = [], selPts = [];
      const Bs = [];
      for (let s = 0; s <= N; s++) {
        const u = u0 + ((u1 - u0) * s) / N, b = [];
        let x = 0, y = 0, den = 0;
        for (let i = 0; i < n; i++) {
          const v = basis(U, i, k, u);
          b.push(v);
          x += v * P[i].w * P[i].p[0];
          y += v * P[i].w * P[i].p[1];
          den += v * P[i].w;
        }
        Bs.push(b);
        const q = den > 1e-9 ? M.to([x / den, y / den]) : null;
        curve.push(q);
        if (q && b[sel] > 1e-6) selPts.push(q);
        else selPts.push(null);
      }
      poly(ctx, P.map((q) => M.to(q.p)), 'rgba(255,255,255,.3)', 1, [4, 4]);
      poly(ctx, curve.filter(Boolean), C.text, 2.2);
      // the part of the curve this point can move: its basis function is non-zero there
      let run = [];
      selPts.forEach((q) => {
        if (q) run.push(q);
        else if (run.length) poly(ctx, run, C.accent, 4.5), (run = []);
      });
      if (run.length) poly(ctx, run, C.accent, 4.5);
      P.forEach((q, i) => {
        const s = M.to(q.p), r = 3 + 3 * Math.sqrt(q.w);
        UI.draw.dot(ctx, s[0], s[1], Math.min(r, 14), i === sel ? C.accent : '#16181c', i === sel ? '#fff' : C.text);
      });
      // bottom: basis functions
      const gx0 = 30, gx1 = W - 12, gy0 = H * 0.71, gy1 = H - 18;
      const X = (s) => gx0 + (s / N) * (gx1 - gx0), Y = (v) => gy1 - v * (gy1 - gy0);
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      for (let i = 0; i < n; i++) {
        const pts = Bs.map((b, s) => [X(s), Y(b[i])]);
        poly(ctx, pts, i === sel ? C.accent : 'rgba(255,255,255,.28)', i === sel ? 2.2 : 1);
      }
      UI.draw.text(ctx, 'N' + '₀₁₂₃₄₅₆₇₈'[sel] + ',' + k + '(u)', gx0 + 4, gy0 - 4, C.accent, { size: 11 });
      const key = P.map((q) => q.p.concat(q.w).map((v) => v.toFixed(3)).join()).join('|') + sel + U.join();
      if (key !== last) {
        last = key;
        w.readout.innerHTML =
          `<div class="calc wrap">C(u) = Σ N<sub>i,k</sub>(u)·w<sub>i</sub>·P<sub>i</sub> / Σ N<sub>i,k</sub>(u)·w<sub>i</sub></div>` +
          `<div class="calc wrap">${L({ en: 'knot vector', mn: 'зангилааны вектор', ja: 'ノットベクトル' })} = [${U.join(', ')}]</div>` +
          `<div class="calc wrap">P${sel}: w = <b>${f2(P[sel].w)}</b> · ${L({ en: 'moves only', mn: 'зөвхөн', ja: '影響範囲' })} u ∈ [${U[sel]}, ${U[sel + k]}]${L({ en: '', mn: ' хэсгийг хөдөлгөнө', ja: '' })}<br>${L({ en: `order ${k} → each point shapes at most ${k} spans`, mn: `order ${k} → цэг бүр хамгийн ихдээ ${k} хэсгийг хэлбэржүүлнэ`, ja: `Order ${k} → 各点が形を決めるのは最大 ${k} 区間` })}</div>` +
          `<div class="calc wrap muted">${cyclicCircle ? L({ en: 'Order 3 with corner weights √2/2 = 0.707 gives a perfect circle. No Bézier curve can do that: a 4-point Bézier circle is off by 0.03%.', mn: 'Order 3, булангийн жин √2/2 = 0.707 үед яг тойрог гарна. Ямар ч Безье муруй үүнийг чадахгүй: 4 цэгийн Безье тойрог 0.03%-иар зөрнө.', ja: 'Order 3、角のウェイト √2/2 = 0.707 で完全な円になる。ベジェ曲線ではできない（4点のベジェ円は0.03%ずれる）。' }) : L({ en: 'Weight > 1 pulls the curve towards the point, < 1 pushes it away. Order 2 is just the polygon.', mn: 'Жин > 1 муруйг цэг рүү татна, < 1 түлхэнэ. Order 2 бол зүгээр олон өнцөгт.', ja: 'ウェイト > 1 で曲線は点に引き寄せられ、< 1 で離れる。Order 2 は折れ線そのもの。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: bevel = sweep a profile along the curve; the twist problem
  function bevel(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 6.6, yaw: -0.5, pitch: 0.45, target: [0, 0, 0.95] });
    const st = { method: 'frenet', tilt: 0, depth: 0.22, res: 0, prof: 'square', frames: true };
    let dirty = true;
    const set = (k) => (v) => ((st[k] = v), (dirty = true));
    UI.seg(w.controls, { label: 'Twist Method', options: [['minimum', 'Minimum'], ['frenet', 'Tangent'], ['zup', 'Z-Up']], value: st.method, onChange: set('method') });
    UI.slider(w.controls, { label: { en: 'Tilt of the last point', mn: 'Сүүлийн цэгийн Tilt', ja: '最後の点の Tilt' }, min: -360, max: 360, step: 5, digits: 0, unit: '°', value: st.tilt, onInput: set('tilt') });
    UI.slider(w.controls, { label: 'Bevel · Depth', min: 0.03, max: 0.4, step: 0.01, unit: ' m', value: st.depth, onInput: set('depth') });
    UI.seg(w.controls, { label: { en: 'Profile', mn: 'Профайл', ja: 'プロファイル' }, options: [['square', { en: 'square (shows twist)', mn: 'дөрвөлжин (мушгиралт харагдана)', ja: '四角（ねじれが見える）' }], ['round', 'Round']], value: st.prof, onChange: set('prof') });
    UI.slider(w.controls, { label: 'Bevel · Resolution', min: 0, max: 8, step: 1, digits: 0, value: st.res, onInput: set('res') });
    UI.toggle(w.controls, { label: { en: 'Show the frame at each sample', mn: 'Дээж бүрийн хүрээг харуулах', ja: '各サンプルのフレームを表示' }, value: st.frames, onChange: set('frames') });
    view.onchange = () => (dirty = true);
    w.g.onresize = () => (dirty = true);
    // a 3D path with a straight middle part and an S-bend: exactly where the Frenet frame breaks
    const path = (t) => [-2.6 + 5.2 * t, 1.1 * Math.sin(2 * Math.PI * t) * (1 - 0.3 * t), 0.35 + 1.4 * t * t];
    const NS = 64;
    function frames() {
      const pts = [], T = [], Nn = [];
      for (let i = 0; i <= NS; i++) pts.push(path(i / NS));
      for (let i = 0; i <= NS; i++) T.push(V3.norm(V3.sub(pts[Math.min(NS, i + 1)], pts[Math.max(0, i - 1)])));
      for (let i = 0; i <= NS; i++) {
        let n;
        if (st.method === 'frenet') {
          // normal = direction the curve turns: second derivative without its tangent part
          const j = clamp(i, 1, NS - 1), a = pts[j - 1], b = pts[j], c = pts[j + 1];
          const acc = V3.sub(V3.add(a, c), V3.scale(b, 2));
          const perp = V3.sub(acc, V3.scale(T[i], V3.dot(acc, T[i])));
          n = V3.len(perp) > 1e-6 ? V3.norm(perp) : Nn[i - 1] || [0, 0, 1];
        } else if (st.method === 'zup') {
          const z = [0, 0, 1];
          n = V3.norm(V3.sub(z, V3.scale(T[i], V3.dot(z, T[i]))));
        } else {
          // minimum twist = parallel transport: carry the previous normal along, removing only what the turn forces
          if (i === 0) n = V3.norm(V3.sub([0, 0, 1], V3.scale(T[0], T[0][2])));
          else {
            const p = Nn[i - 1];
            n = V3.norm(V3.sub(p, V3.scale(T[i], V3.dot(p, T[i]))));
          }
        }
        Nn.push(n);
      }
      return { pts, T, Nn };
    }
    let cache = null, stats = null;
    function build() {
      const { pts, T, Nn } = frames();
      const segs = st.prof === 'square' ? 4 : 4 + 2 * st.res;
      const ring = [], out = { v: [], f: [] }, fr = [];
      let maxJump = 0;
      for (let i = 0; i <= NS; i++) {
        const tilt = (st.tilt * DEG * i) / NS;
        const b0 = V3.cross(T[i], Nn[i]);
        const n = V3.add(V3.scale(Nn[i], Math.cos(tilt)), V3.scale(b0, Math.sin(tilt)));
        const b = V3.cross(T[i], n);
        fr.push({ p: pts[i], n, b });
        if (i) maxJump = Math.max(maxJump, Math.acos(clamp(V3.dot(n, fr[i - 1].n), -1, 1)) / DEG);
        for (let j = 0; j < segs; j++) {
          const a = st.prof === 'square' ? Math.PI / 4 + (j * Math.PI) / 2 : (j * 2 * Math.PI) / segs;
          const r = st.prof === 'square' ? st.depth * Math.SQRT2 : st.depth;
          out.v.push(V3.add(pts[i], V3.add(V3.scale(n, r * Math.cos(a)), V3.scale(b, r * Math.sin(a)))));
        }
      }
      for (let i = 0; i < NS; i++)
        for (let j = 0; j < segs; j++) {
          const a = i * segs + j, b = i * segs + ((j + 1) % segs);
          out.f.push([a, b, b + segs, a + segs]);
        }
      // flat caps (Fill Caps)
      out.f.push(Array.from({ length: segs }, (_, j) => segs - 1 - j));
      out.f.push(Array.from({ length: segs }, (_, j) => NS * segs + j));
      stats = { maxJump, segs, verts: out.v.length };
      return { mesh: out, fr, segs };
    }
    let last = '';
    APP.anim(el, (now, dt) => {
      view.update(dt);
      if (!dirty && !view.dragging) return;
      dirty = false;
      if (!cache || cache.key !== JSON.stringify(st)) cache = { key: JSON.stringify(st), ...build() };
      view.begin();
      view.grid(4, 1);
      const segs = cache.segs;
      view.zmesh([{ mesh: cache.mesh, cull: false, color: (fi) => (st.prof === 'square' ? ['#ffa64d', '#9aa3ad', '#c98545', '#6f7782'][fi % segs] || '#9aa3ad' : '#c9a27a') }]);
      if (st.frames)
        cache.fr.forEach((f, i) => {
          if (i % 4) return;
          view.line(f.p, V3.add(f.p, V3.scale(f.n, 0.55)), C.x, 1.6);
          view.line(f.p, V3.add(f.p, V3.scale(f.b, 0.55)), C.y, 1.6);
        });
      const key = cache.key;
      if (key !== last) {
        last = key;
        const methodTxt = {
          frenet: L({ en: 'Tangent (Frenet): the normal points where the curve turns. In the straight part and at the S-bend that direction is undefined or flips side, so the profile snaps around.', mn: 'Tangent (Френе): нормаль муруй эргэх зүг рүү чиглэнэ. Шулуун хэсэг ба S нугаралтад тэр чиглэл тодорхойгүй эсвэл тал солих тул профайл гэнэт эргэнэ.', ja: 'Tangent（フレネ）：法線は曲線が曲がる方向を向く。直線部分やS字の変わり目ではその向きが決まらない、または反転するので、断面がくるっと回る。' }),
          zup: L({ en: 'Z-Up: the normal tries to stay as close to world +Z as possible. Calm for paths that stay near the ground; breaks if the curve points straight up.', mn: 'Z-Up: нормаль дэлхийн +Z-д аль болох ойр байхыг хичээнэ. Газарт ойр замд тайван; муруй шулуун дээш чиглэвэл эвдэрнэ.', ja: 'Z-Up：法線をできるだけワールドの +Z に近づける。地面に近い経路では安定、まっすぐ上を向くと崩れる。' }),
          minimum: L({ en: 'Minimum (parallel transport): each frame is the previous one, turned only as much as the tangent turned. No sudden flips. Blender’s default.', mn: 'Minimum (параллель зөөлт): хүрээ бүр өмнөхөө зөвхөн шүргэгч эргэсэн хэмжээгээр эргүүлсэн нь. Гэнэтийн эргэлт байхгүй. Blender-ийн анхдагч.', ja: 'Minimum（平行移動）：各フレームは直前のフレームを、接線が回った分だけ回したもの。急な反転がない。Blender の既定。' }),
        }[st.method];
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'profile', mn: 'профайл', ja: '断面' })}: <b>${stats.segs}</b> ${L({ en: 'vertices', mn: 'орой', ja: '頂点' })} × ${NS + 1} ${L({ en: 'samples', mn: 'дээж', ja: 'サンプル' })} = <b>${stats.verts}</b><br>${L({ en: 'largest frame jump between samples', mn: 'дээж хоорондын хамгийн их эргэлт', ja: 'サンプル間の最大の回転' })}: <b style="color:${stats.maxJump > 30 ? C.x : C.accent}">${UI.f(stats.maxJump, 0)}°</b></div>` +
          `<div class="calc wrap muted">${methodTxt}</div>` +
          `<div class="calc wrap muted"><span style="color:${C.x}">■</span> ${L({ en: 'normal', mn: 'нормаль', ja: '法線' })} · <span style="color:${C.y}">■</span> ${L({ en: 'binormal', mn: 'бинормаль', ja: '従法線' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Why curves at all?</h2>
<p>A mesh stores a shape as many flat pieces. A <strong>curve</strong> stores it as a few <em>control points</em> plus a rule that fills in everything between them. Five points can describe a smooth logo outline, a camera path, a cable, a road or the stem of a flower, at any zoom and any resolution. Blender has two kinds of curve object, <b>Bézier</b> and <b>NURBS</b>, and the newer hair-and-Geometry-Nodes <b>Curves</b> object uses the same math. When Blender displays or renders a curve, it turns it into straight segments, and how many it uses is your choice.</p>

<h2>Bézier curves: repeated lerp</h2>
<p>A cubic Bézier segment has four points: it starts at P0, ends at P3, and the two “handles” P1 and P2 pull the curve towards themselves without touching it. The cleanest way to compute a point on it is <strong>de Casteljau’s algorithm</strong>, which only ever does linear interpolation (lerp, chapter {{#animation}}). Pick t between 0 and 1. Lerp along each of the three legs of the control polygon (the pink points), then along the two pink lines (cyan), then once more: that last point is on the curve, and the cyan line is exactly its tangent.</p>
<p>Multiply it all out and you get four weights, the <strong>Bernstein polynomials</strong>:</p>
<div class="eq">B(t) = (1−t)³ P0 + 3(1−t)²t P1 + 3(1−t)t² P2 + t³ P3</div>
<p>The weights are never negative and always add up to 1, so every point of the curve is an average of the control points. That gives two useful promises: the curve stays inside the shape the four points enclose (the <em>convex hull</em>), and moving the whole set of points (or rotating or scaling it, chapter 5) moves the curve the same way.</p>
<div data-w="bezier"></div>
${box('try', 'en', `<ul><li>Watch the construction at a slow t: three pink points, two cyan points, one yellow point. The yellow arrow is the cyan line: the tangent comes for free.</li>
<li>Set <b>Resolution Preview U</b> to 3, then 12 (Blender’s default), then 32. The orange line is what the viewport actually draws; the soft glow behind it is the true curve.</li>
<li>Drag P1 far away: the curve leans towards it but never reaches it. Drag P1 onto P0: the start becomes slow and sharp, because the tangent there has length zero.</li></ul>`)}

<h2>Handles and smoothness</h2>
<p>A Bézier curve in Blender is a chain of these segments. Each knot (control point) owns two handles: the left one shapes the segment before it, the right one the segment after. Whether the chain looks smooth at a knot depends only on those two handles, and Blender gives four <strong>handle types</strong> (<kbd>V</kbd> in Edit Mode):</p>
<table class="t"><tr><td><b>Automatic</b></td><td>Blender places both handles for you, along the bisector of the directions to the neighbours, about ⅓ of the distance. Smooth, and it updates when you move the knots.</td></tr>
<tr><td><b>Vector</b></td><td>Each handle points ⅓ of the way at its neighbour knot. The segments become straight lines meeting in a corner: use it for polygons.</td></tr>
<tr><td><b>Aligned</b></td><td>You place the handles, but they always stay on one straight line, so the curve stays smooth. Their lengths can differ.</td></tr>
<tr><td><b>Free</b></td><td>Both handles move independently: you can make a corner.</td></tr></table>
<p>“Smooth” has levels. <strong>G0</strong>: the pieces meet. <strong>G1</strong>: they also share a tangent direction (handles in line, 180°). <strong>G2</strong>: they also share the same <em>curvature</em> κ, which is 1 / the radius of the circle that fits the curve best at that point. A G1 joint with a curvature jump looks smooth in a wireframe but shows as a kink in reflections on a car body. Designers check this with a <strong>curvature comb</strong>: lines along the normal whose length is κ.</p>
<div data-w="handles"></div>
${box('try', 'en', `<ul><li>Select knot 2 and switch to <b>Vector</b>: a corner (G0), and the comb drops to zero on the straight parts.</li>
<li>Back to <b>Automatic</b>, then drag one of its handles. It turns into <b>Aligned</b>, exactly as in Blender. Make one handle much longer: still G1 (180°), but the comb jumps at the knot: the curvature is not continuous.</li>
<li>Adjust the handle lengths until the two comb tips meet at the knot: now it is close to G2.</li></ul>`)}

<h2>NURBS: weights and local control</h2>
<p><strong>NURBS</strong> means Non-Uniform Rational B-Spline. Two ideas are added to Bézier curves. First, the curve no longer passes through the control points at all: each point has a <strong>basis function</strong> N<sub>i</sub>(u), a smooth bump that is non-zero only over a few spans. That is <em>local control</em>: moving one point changes only its own stretch of curve, and the joins between spans are automatically smooth (with order 4, curvature-smooth everywhere). The bumps are set out along the <strong>knot vector</strong>; “Endpoint” repeats the first and last knots so the curve starts and ends exactly at the end points.</p>
<p>Second, each point gets a <strong>weight</strong> w, and the curve divides by the total weight (the “rational” part):</p>
<div class="eq">C(u) = Σ N<sub>i</sub>(u) w<sub>i</sub> P<sub>i</sub> / Σ N<sub>i</sub>(u) w<sub>i</sub></div>
<p>Weights let NURBS draw conic sections exactly: circles, ellipses and arcs, which no polynomial curve can. That is why CAD programs and car design are built on NURBS, while animation and illustration prefer Bézier handles.</p>
<div data-w="nurbs"></div>
${box('try', 'en', `<ul><li>Click the middle point. The orange part of the curve is all it can move, and the orange bump below is its basis function. Change <b>Order</b> from 4 to 6: the bump gets wider and the curve smoother but less local. Order 2 turns it into the control polygon.</li>
<li>Raise the selected point’s <b>weight</b> to 10: the curve is pulled almost onto it. Lower it to 0.1: the point barely matters.</li>
<li>Press <b>exact circle</b>: nine points, order 3, corner weights 0.707. It is a true circle, and Blender’s NURBS Circle is built the same way.</li></ul>`)}

<h2>From curve to geometry: bevel and the twist problem</h2>
<p>To render a curve, Blender sweeps a <strong>profile</strong> along it: Bevel Depth gives a round tube, a custom profile or a second curve (Bevel ▸ Object) gives anything else, and Extrude turns a 2D curve into a ribbon or a wall. To place the profile at each sample, Blender needs a little coordinate frame there: the tangent T plus two perpendicular directions, the normal N and the binormal B. The tangent is obvious; the normal is not, and choosing it is the <b>Twist Method</b>:</p>
<ul><li><b>Tangent</b> uses the Frenet frame from calculus: N points towards where the curve is turning. Where it does not turn (straight parts) N is undefined, and at an S-bend it flips to the other side.</li>
<li><b>Z-Up</b> keeps N as close to world up as possible: good for roads and rails.</li>
<li><b>Minimum</b> carries the frame from each sample to the next and rotates it only as much as the tangent turned (<em>parallel transport</em>). No flips; this is the default.</li></ul>
<p>On top of that, every point has a <b>Tilt</b> (<kbd>Ctrl</kbd>+<kbd>T</kbd>), an extra roll around the tangent, interpolated along the curve.</p>
<div data-w="bevel"></div>
${box('try', 'en', `<ul><li>With <b>Tangent</b>, follow the square profile: around the middle of the S it spins round suddenly; the readout shows a jump of tens of degrees between two neighbouring samples.</li>
<li>Switch to <b>Minimum</b>: the twist is gone. <b>Z-Up</b> also works here because the path never points straight up.</li>
<li>Set Tilt to 360°: one full, even twist along the length, like a twisted ribbon or a rope. Switch to <b>Round</b> and raise <b>Resolution</b>: 4 + 2 × resolution vertices around.</li></ul>`)}
${box('blender', 'en', `<ul><li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ Curve: Bézier, Circle, Path (NURBS). In Edit Mode, <kbd>E</kbd> extrudes a new point, <kbd>V</kbd> sets the handle type, <kbd>Ctrl</kbd>+<kbd>T</kbd> tilts, <kbd>Alt</kbd>+<kbd>S</kbd> scales the bevel radius at a point.</li>
<li>Object Data properties ▸ <b>Shape</b>: Resolution Preview U / Render U, <b>Twist Method</b>, Smooth. ▸ <b>Geometry</b>: Offset, Extrude, Bevel (Round / Object / Profile), Fill Caps.</li>
<li>A curve is also a perfect animation path: <b>Follow Path</b> constraint or <b>Curve</b> modifier (bend a mesh along it). When you are done, <b>Object ▸ Convert ▸ Mesh</b> bakes the current resolution into real polygons.</li>
<li>Geometry Nodes (chapter {{#geonodes}}): <b>Curve to Mesh</b> is the same sweep, with the profile as a second input; <b>Resample Curve</b> controls the segment count; the “Normal” of a curve uses the same three twist methods.</li></ul>`)}
${box('key', 'en', `<p>A Bézier segment is lerp repeated three times; its points are weighted averages of four control points with Bernstein weights. Handle types decide the smoothness at the knots (G0 corner, G1 tangent, G2 curvature). NURBS add basis functions for local control and weights for exact circles. To become geometry a curve is sampled into segments and a profile is swept along a frame whose normal, chosen by the twist method, decides whether it twists.</p>`)}`,

    mn: `
<h2>Муруй яагаад хэрэгтэй вэ?</h2>
<p>Меш хэлбэрийг олон хавтгай хэсгээр хадгалдаг. <strong>Муруй</strong> харин цөөн <em>удирдах цэг</em> ба тэдгээрийн хоорондыг бүгдийг нь нөхөх дүрмээр хадгална. Таван цэг гөлгөр логоны хүрээ, камерын зам, кабель, зам эсвэл цэцгийн ишийг ямар ч томруулалт, ямар ч нягтралтай дүрсэлж чадна. Blender-т хоёр төрлийн муруй объект бий: <b>Bézier</b> ба <b>NURBS</b>; шинэ үс ба Geometry Nodes-ийн <b>Curves</b> объект ч мөн адил математик ашигладаг. Blender муруйг харуулах, рендерлэхдээ шулуун хэрчмүүд болгох бөгөөд хэдийг ашиглахыг та сонгоно.</p>

<h2>Безье муруй: давтсан lerp</h2>
<p>Куб Безье хэсэг дөрвөн цэгтэй: P0-оос эхэлж P3-т дуусах бөгөөд хоёр «бариул» P1, P2 муруйг өөр рүүгээ татах ч хүрдэггүй. Түүн дээрх цэгийг тооцох хамгийн цэвэр арга бол <strong>де Кастельжогийн алгоритм</strong>: зөвхөн шугаман интерполяц (lerp, {{#animation}}-р бүлэг) хийнэ. 0-ээс 1 хүртэлх t сонго. Удирдах олон өнцөгтийн гурван хөл тус бүрээр lerp хий (ягаан цэгүүд), дараа нь хоёр ягаан шугамаар (цэнхэр), дахиад нэг удаа: тэр сүүлийн цэг муруй дээр байх ба цэнхэр шугам яг түүний шүргэгч.</p>
<p>Бүгдийг задалж үржүүлбэл дөрвөн жин буюу <strong>Бернштейний олон гишүүнт</strong> гарна:</p>
<div class="eq">B(t) = (1−t)³ P0 + 3(1−t)²t P1 + 3(1−t)t² P2 + t³ P3</div>
<p>Жингүүд хэзээ ч сөрөг биш, нийлбэр нь үргэлж 1 тул муруйн цэг бүр удирдах цэгүүдийн дундаж. Үүнээс хоёр хэрэгтэй баталгаа гарна: муруй дөрвөн цэгийн хүрээлсэн дүрс дотор (<em>гүдгэр бүрхүүл</em>) үлдэнэ, мөн бүх цэгийг хөдөлгөх (эсвэл эргүүлэх, масштаблах, 5-р бүлэг) нь муруйг ч яг адил хөдөлгөнө.</p>
<div data-w="bezier"></div>
${box('try', 'mn', `<ul><li>Удаан t дээр байгуулалтыг ажигла: гурван ягаан, хоёр цэнхэр, нэг шар цэг. Шар сум бол цэнхэр шугам: шүргэгч үнэгүй гарч ирнэ.</li>
<li><b>Resolution Preview U</b>-г 3, дараа нь 12 (Blender-ийн анхдагч), дараа нь 32 болго. Улбар шар шугам бол viewport-ийн жинхэнэ зурдаг зүйл; ард нь бүдэг гэрэлтэх нь жинхэнэ муруй.</li>
<li>P1-ийг хол чир: муруй түүн рүү хазайх ч хүрэхгүй. P1-ийг P0 дээр чир: шүргэгчийн урт тэг болох тул эхлэл удаан, хурц болно.</li></ul>`)}

<h2>Бариул ба гөлгөр байдал</h2>
<p>Blender-ийн Безье муруй бол эдгээр хэсгийн гинж. Зангилаа (удирдах цэг) бүр хоёр бариултай: зүүн нь өмнөх хэсгийг, баруун нь дараагийн хэсгийг хэлбэржүүлнэ. Гинж зангилаан дээр гөлгөр харагдах эсэх нь зөвхөн тэр хоёр бариулаас хамаарах ба Blender дөрвөн <strong>бариулын төрөл</strong> өгдөг (Edit Mode-д <kbd>V</kbd>):</p>
<table class="t"><tr><td><b>Automatic</b></td><td>Blender хоёр бариулыг хөршүүд рүү чиглэсэн чиглэлүүдийн биссектрисийн дагуу, зайн ⅓ орчимд байрлуулна. Гөлгөр, зангилааг хөдөлгөхөд шинэчлэгдэнэ.</td></tr>
<tr><td><b>Vector</b></td><td>Бариул бүр хөрш зангилаа руу ⅓ зайд чиглэнэ. Хэсгүүд буланд нийлэх шулуун болно: олон өнцөгтөд ашигла.</td></tr>
<tr><td><b>Aligned</b></td><td>Бариулыг та байрлуулах боловч тэд үргэлж нэг шулуун дээр үлдэх тул муруй гөлгөр хэвээр. Урт нь ялгаатай байж болно.</td></tr>
<tr><td><b>Free</b></td><td>Хоёр бариул бие даан хөдөлнө: булан хийж болно.</td></tr></table>
<p>«Гөлгөр» түвшинтэй. <strong>G0</strong>: хэсгүүд нийлнэ. <strong>G1</strong>: мөн шүргэгчийн чиглэл нь нэг (бариулууд нэг шулуун дээр, 180°). <strong>G2</strong>: мөн ижил <em>муруйлт</em> κ-тэй; энэ нь тухайн цэгт муруйд хамгийн сайн таарах тойргийн 1 / радиус. Муруйлт нь үсэрсэн G1 холбоос wireframe-д гөлгөр харагдах ч машины их бие дээрх ойлтод хугарал болж харагдана. Дизайнерууд үүнийг <strong>муруйлтын самаар</strong> шалгадаг: нормалийн дагуух урт нь κ шугамууд.</p>
<div data-w="handles"></div>
${box('try', 'mn', `<ul><li>2-р зангилааг сонгоод <b>Vector</b> болго: булан (G0), шулуун хэсэгт сам тэг болно.</li>
<li><b>Automatic</b> руу буцаад нэг бариулыг нь чир. Яг Blender шиг <b>Aligned</b> болно. Нэг бариулыг нэлээд урт болго: G1 (180°) хэвээр ч сам зангилаан дээр үсэрнэ: муруйлт тасалдалтай.</li>
<li>Хоёр самны үзүүр зангилаан дээр нийлтэл бариулын уртыг тохируул: одоо G2-т ойр.</li></ul>`)}

<h2>NURBS: жин ба орон нутгийн удирдлага</h2>
<p><strong>NURBS</strong> гэдэг нь Non-Uniform Rational B-Spline (жигд бус рационал B-сплайн). Безье муруйд хоёр санаа нэмэгдэнэ. Нэгдүгээрт, муруй удирдах цэгүүдээр огт дайрахаа больдог: цэг бүр <strong>суурь функц</strong> N<sub>i</sub>(u)-тэй; энэ нь цөөн хэдэн хэсэгт л тэгээс ялгаатай гөлгөр товгор. Энэ бол <em>орон нутгийн удирдлага</em>: нэг цэгийг хөдөлгөх нь зөвхөн өөрийн хэсгийг өөрчилж, хэсгүүдийн холбоос автоматаар гөлгөр (order 4 үед хаа сайгүй муруйлтын хувьд гөлгөр). Товгорууд <strong>зангилааны вектороор</strong> (knot vector) байрлана; «Endpoint» нь эхний ба сүүлийн зангилааг давтаж муруйг төгсгөлийн цэгүүдэд яг эхлүүлж, дуусгана.</p>
<p>Хоёрдугаарт, цэг бүр <strong>жин</strong> w авах ба муруй нийт жинд хуваагдана («рационал» хэсэг):</p>
<div class="eq">C(u) = Σ N<sub>i</sub>(u) w<sub>i</sub> P<sub>i</sub> / Σ N<sub>i</sub>(u) w<sub>i</sub></div>
<p>Жингийн ачаар NURBS конус огтлолыг яг зурж чадна: тойрог, эллипс, нум; ямар ч олон гишүүнт муруй үүнийг чадахгүй. Тиймээс CAD программ, машины дизайн NURBS дээр суурилдаг бол анимэйшн, зураг чимэглэл Безьегийн бариулыг илүүд үздэг.</p>
<div data-w="nurbs"></div>
${box('try', 'mn', `<ul><li>Дунд цэг дээр дар. Муруйн улбар шар хэсэг бол түүний хөдөлгөж чадах бүх зүйл, доорх улбар шар товгор бол түүний суурь функц. <b>Order</b>-ыг 4-өөс 6 болго: товгор өргөсөж, муруй гөлгөр боловч орон нутгийн шинж нь багасна. Order 2 үед удирдах олон өнцөгт болно.</li>
<li>Сонгосон цэгийн <b>жинг</b> 10 болго: муруй бараг түүн дээр татагдана. 0.1 болговол цэг бараг нөлөөгүй.</li>
<li><b>яг тойрог</b> дар: есөн цэг, order 3, булангийн жин 0.707. Энэ жинхэнэ тойрог бөгөөд Blender-ийн NURBS Circle яг ингэж бүтээгдсэн.</li></ul>`)}

<h2>Муруйгаас геометр рүү: bevel ба мушгиралтын асуудал</h2>
<p>Муруйг рендерлэхийн тулд Blender түүний дагуу <strong>профайл</strong> шүүрдэнэ: Bevel Depth дугуй хоолой, өөрийн профайл эсвэл хоёр дахь муруй (Bevel ▸ Object) өөр ямар ч хэлбэр, Extrude 2D муруйг тууз эсвэл хана болгоно. Дээж бүрт профайлыг байрлуулахын тулд Blender-т тэнд жижиг координатын хүрээ хэрэгтэй: шүргэгч T ба хоёр перпендикуляр чиглэл, нормаль N ба бинормаль B. Шүргэгч ойлгомжтой; нормаль тийм биш бөгөөд түүнийг сонгох нь <b>Twist Method</b>:</p>
<ul><li><b>Tangent</b> математик анализын Френегийн хүрээг ашиглана: N муруй эргэж буй зүг рүү чиглэнэ. Эргэхгүй газар (шулуун хэсэг) N тодорхойгүй, S нугаралтад нөгөө тал руу эргэнэ.</li>
<li><b>Z-Up</b> N-ийг дэлхийн дээш чиглэлд аль болох ойр байлгана: зам, төмөр замд сайн.</li>
<li><b>Minimum</b> хүрээг дээж бүрээс дараагийнх руу зөөж, зөвхөн шүргэгч эргэсэн хэмжээгээр эргүүлнэ (<em>параллель зөөлт</em>). Гэнэтийн эргэлтгүй; энэ нь анхдагч.</li></ul>
<p>Түүн дээр цэг бүр <b>Tilt</b>-тэй (<kbd>Ctrl</kbd>+<kbd>T</kbd>): шүргэгчийг тойрох нэмэлт эргэлт, муруйн дагуу интерполяц хийгдэнэ.</p>
<div data-w="bevel"></div>
${box('try', 'mn', `<ul><li><b>Tangent</b>-тэй үед дөрвөлжин профайлыг дага: S-ийн дунд орчим гэнэт эргэлдэнэ; уншилт хөрш хоёр дээжийн хооронд хэдэн арван градусын үсрэлт харуулна.</li>
<li><b>Minimum</b> руу шилж: мушгиралт алга болно. Зам хэзээ ч шулуун дээш чиглэдэггүй тул <b>Z-Up</b> ч энд ажиллана.</li>
<li>Tilt-ийг 360° болго: уртын дагуу нэг бүтэн жигд мушгиралт, мушгирсан тууз эсвэл олс шиг. <b>Round</b> руу шилжээд <b>Resolution</b>-ийг өсгө: тойрондоо 4 + 2 × resolution орой.</li></ul>`)}
${box('blender', 'mn', `<ul><li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ Curve: Bézier, Circle, Path (NURBS). Edit Mode-д <kbd>E</kbd> шинэ цэг extrude хийнэ, <kbd>V</kbd> бариулын төрөл, <kbd>Ctrl</kbd>+<kbd>T</kbd> tilt, <kbd>Alt</kbd>+<kbd>S</kbd> цэг дээрх bevel-ийн радиусыг масштаблана.</li>
<li>Object Data тохиргоо ▸ <b>Shape</b>: Resolution Preview U / Render U, <b>Twist Method</b>, Smooth. ▸ <b>Geometry</b>: Offset, Extrude, Bevel (Round / Object / Profile), Fill Caps.</li>
<li>Муруй бол төгс анимэйшны зам: <b>Follow Path</b> constraint эсвэл <b>Curve</b> модификатор (мешийг дагуу нь нугална). Дуусаад <b>Object ▸ Convert ▸ Mesh</b> одоогийн нягтралыг жинхэнэ полигон болгоно.</li>
<li>Geometry Nodes ({{#geonodes}}-р бүлэг): <b>Curve to Mesh</b> бол хоёр дахь оролтоороо профайл авдаг яг адил шүүрдэлт; <b>Resample Curve</b> хэрчмийн тоог удирдана; муруйн «Normal» ижил гурван мушгиралтын аргыг ашиглана.</li></ul>`)}
${box('key', 'mn', `<p>Безье хэсэг бол гурван удаа давтсан lerp; түүний цэгүүд Бернштейний жинтэй дөрвөн удирдах цэгийн жигнэсэн дундаж. Бариулын төрөл зангилаан дээрх гөлгөр байдлыг шийднэ (G0 булан, G1 шүргэгч, G2 муруйлт). NURBS орон нутгийн удирдлагад суурь функц, яг тойрогт жин нэмнэ. Геометр болохын тулд муруйг хэрчмүүдэд хувааж, мушгиралтын аргаар сонгосон нормальтай хүрээний дагуу профайл шүүрдэх ба тэр нормаль мушгирах эсэхийг шийднэ.</p>`)}`,

    ja: `
<h2>なぜ曲線を使うのか</h2>
<p>メッシュは形をたくさんの平らな面で保存します。<strong>曲線</strong>は、少しの<em>制御点</em>と、そのあいだを埋めるルールで形を保存します。5つの点で、なめらかなロゴの輪郭、カメラの軌道、ケーブル、道路、花の茎を、どれだけ拡大しても、どんな解像度でも表せます。Blenderには<b>ベジェ</b>と<b>NURBS</b>の2種類の曲線オブジェクトがあり、新しいヘア／ジオメトリノード用の<b>Curves</b>オブジェクトも同じ数学を使います。表示やレンダリングのとき、Blenderは曲線を直線の線分に変えます。何本に分けるかはあなたが決めます。</p>

<h2>ベジェ曲線：lerpのくり返し</h2>
<p>3次ベジェの1区間は4つの点でできています。P0から始まりP3で終わり、2つの「ハンドル」P1とP2は曲線を自分の方へ引き寄せますが、通りはしません。曲線上の点をいちばんすっきり計算するのが<strong>ド・カステリョのアルゴリズム</strong>で、使うのは線形補間（lerp、第{{#animation}}章）だけです。0〜1のtを選び、制御多角形の3本の辺それぞれでlerp（ピンクの点）、次にピンクの2本の線でlerp（シアン）、最後にもう1回。その点が曲線上の点で、シアンの線がちょうどその接線です。</p>
<p>全部を展開すると、4つの重み、<strong>バーンスタイン多項式</strong>が出てきます：</p>
<div class="eq">B(t) = (1−t)³ P0 + 3(1−t)²t P1 + 3(1−t)t² P2 + t³ P3</div>
<p>重みは決して負にならず、合計は常に1。つまり曲線のどの点も制御点の平均です。ここから2つの便利な約束が出ます。曲線は4点が囲む形（<em>凸包</em>）の中にとどまり、点全体を動かす（回転・拡大縮小も、第5章）と曲線も同じように動きます。</p>
<div data-w="bezier"></div>
${box('try', 'ja', `<ul><li>tがゆっくりのときの作図を見てみましょう。ピンクの点が3つ、シアンが2つ、黄色が1つ。黄色の矢印はシアンの線そのもので、接線がおまけで手に入ります。</li>
<li><b>Resolution Preview U</b> を3、次に12（Blenderの既定）、次に32にしてみましょう。オレンジの線がビューポートが実際に描くもので、後ろのぼんやりした光が本当の曲線です。</li>
<li>P1を遠くへドラッグ：曲線はそちらへ傾きますが、届きません。P1をP0に重ねる：始点で接線の長さが0になるので、出だしがゆっくり鋭くなります。</li></ul>`)}

<h2>ハンドルとなめらかさ</h2>
<p>Blenderのベジェ曲線は、この区間をつないだ鎖です。各制御点は2本のハンドルを持ち、左は前の区間を、右は後ろの区間を形づくります。制御点で鎖がなめらかに見えるかどうかはこの2本だけで決まり、Blenderには4つの<strong>ハンドルタイプ</strong>があります（編集モードで <kbd>V</kbd>）：</p>
<table class="t"><tr><td><b>自動</b></td><td>Blenderが両方のハンドルを、隣の点への方向の二等分線に沿って、距離の約⅓に置く。なめらかで、点を動かすと更新される。</td></tr>
<tr><td><b>ベクトル</b></td><td>各ハンドルが隣の点へ⅓だけ向く。区間は角で出会う直線になる。多角形向け。</td></tr>
<tr><td><b>アライン</b></td><td>ハンドルは自分で置くが、常に一直線に並ぶので曲線はなめらかなまま。長さは違ってよい。</td></tr>
<tr><td><b>フリー</b></td><td>2本が独立に動く。角を作れる。</td></tr></table>
<p>「なめらか」には段階があります。<strong>G0</strong>：つながっている。<strong>G1</strong>：さらに接線の向きが同じ（ハンドルが一直線、180°）。<strong>G2</strong>：さらに<em>曲率</em> κ も同じ。κ はその点で曲線にいちばん合う円の 1 / 半径です。曲率が跳ぶG1のつなぎ目は、ワイヤーフレームではなめらかでも、車のボディの映り込みでは折れ目に見えます。デザイナーは<strong>曲率コーム</strong>（法線方向に長さ κ の線を並べたもの）で確かめます。</p>
<div data-w="handles"></div>
${box('try', 'ja', `<ul><li>制御点2を選んで<b>ベクトル</b>に：角（G0）になり、直線部分ではコームが0になります。</li>
<li><b>自動</b>に戻して、ハンドルの1本をドラッグ。Blenderと同じく<b>アライン</b>に変わります。片方をずっと長くすると、まだG1（180°）ですが、コームが点のところで跳びます。曲率が連続していません。</li>
<li>2つのコームの先が点のところで出会うようにハンドルの長さを調整すると、G2に近づきます。</li></ul>`)}

<h2>NURBS：ウェイトと局所的な制御</h2>
<p><strong>NURBS</strong>は Non-Uniform Rational B-Spline（非一様有理Bスプライン）。ベジェ曲線に2つのアイデアが加わります。1つめ、曲線はもう制御点を通りません。各点は<strong>基底関数</strong> N<sub>i</sub>(u) を持ち、これは数区間だけで0でない、なめらかな山です。これが<em>局所的な制御</em>：1点を動かしても変わるのは自分の範囲だけで、区間のつなぎ目は自動でなめらか（Order 4ならどこでも曲率まで連続）。山は<strong>ノットベクトル</strong>に沿って並び、「Endpoint」は最初と最後のノットをくり返して、曲線がちょうど端点から始まり端点で終わるようにします。</p>
<p>2つめ、各点が<strong>ウェイト</strong> w を持ち、曲線はウェイトの合計で割られます（「有理」の部分）：</p>
<div class="eq">C(u) = Σ N<sub>i</sub>(u) w<sub>i</sub> P<sub>i</sub> / Σ N<sub>i</sub>(u) w<sub>i</sub></div>
<p>ウェイトのおかげで、NURBSは円錐曲線（円、楕円、円弧）を正確に描けます。多項式の曲線にはできません。だからCADや車のデザインはNURBSでできていて、アニメーションやイラストはベジェのハンドルを好みます。</p>
<div data-w="nurbs"></div>
${box('try', 'ja', `<ul><li>真ん中の点をクリック。オレンジの部分がその点で動かせる範囲のすべてで、下のオレンジの山がその基底関数です。<b>Order</b> を4から6にすると、山が広がり、曲線はなめらかになりますが、局所性は弱まります。Order 2 では制御多角形そのものになります。</li>
<li>選択点の<b>ウェイト</b>を10にすると、曲線はほとんどその点まで引き寄せられます。0.1にすると、その点はほとんど効きません。</li>
<li><b>正確な円</b>を押すと、9点、Order 3、角のウェイト0.707。本物の円で、BlenderのNURBS Circleも同じ作りです。</li></ul>`)}

<h2>曲線からジオメトリへ：ベベルとねじれ問題</h2>
<p>曲線をレンダリングするため、Blenderは曲線に沿って<strong>断面（プロファイル）</strong>を掃引します。Bevel Depthなら丸いチューブ、カスタムプロファイルや別の曲線（Bevel ▸ Object）なら何でも、Extrudeは2D曲線をリボンや壁にします。各サンプルに断面を置くには、そこに小さな座標フレームが必要です。接線 T と、それに垂直な2方向、法線 N と従法線 B。接線は明らかですが、法線はそうではなく、その選び方が<b>Twist Method</b>です：</p>
<ul><li><b>Tangent</b> は微分幾何のフレネ標構を使います。N は曲線が曲がっていく方向を向きます。曲がっていないところ（直線部分）では N が決まらず、S字では反対側へ反転します。</li>
<li><b>Z-Up</b> は N をできるだけワールドの上向きに近づけます。道路やレール向け。</li>
<li><b>Minimum</b> はフレームをサンプルからサンプルへ運び、接線が回った分だけ回します（<em>平行移動</em>）。反転がなく、これが既定です。</li></ul>
<p>さらに各点には <b>Tilt</b>（<kbd>Ctrl</kbd>+<kbd>T</kbd>）があり、接線まわりの追加の回転が曲線に沿って補間されます。</p>
<div data-w="bevel"></div>
${box('try', 'ja', `<ul><li><b>Tangent</b> で四角い断面を追いかけると、S字の真ん中あたりで急にくるっと回ります。読み取り欄には、となり合う2つのサンプル間で数十度の跳びが出ます。</li>
<li><b>Minimum</b> に切り替えると、ねじれは消えます。この経路はまっすぐ上を向かないので <b>Z-Up</b> でも大丈夫です。</li>
<li>Tilt を360°にすると、長さ全体で1回、均等にねじれます。ねじったリボンやロープのようです。<b>Round</b> にして <b>Resolution</b> を上げると、周囲の頂点は 4 + 2 × resolution 個。</li></ul>`)}
${box('blender', 'ja', `<ul><li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ カーブ：ベジェ、円、パス（NURBS）。編集モードで <kbd>E</kbd> で点を押し出し、<kbd>V</kbd> でハンドルタイプ、<kbd>Ctrl</kbd>+<kbd>T</kbd> でチルト、<kbd>Alt</kbd>+<kbd>S</kbd> でその点のベベル半径を拡大縮小。</li>
<li>オブジェクトデータプロパティ ▸ <b>シェイプ</b>：Resolution Preview U / Render U、<b>Twist Method</b>、スムーズ。▸ <b>ジオメトリ</b>：オフセット、押し出し、ベベル（Round / Object / Profile）、Fill Caps。</li>
<li>曲線はアニメーションの経路にもぴったり：<b>Follow Path</b> コンストレイントや <b>Curve</b> モディファイアー（メッシュを曲線に沿って曲げる）。仕上がったら <b>オブジェクト ▸ 変換 ▸ メッシュ</b> で今の解像度のまま本物のポリゴンにできます。</li>
<li>ジオメトリノード（第{{#geonodes}}章）：<b>Curve to Mesh</b> は断面を2つめの入力にとる同じ掃引。<b>Resample Curve</b> で分割数を決め、曲線の「Normal」も同じ3つのねじれ方式を使います。</li></ul>`)}
${box('key', 'ja', `<p>ベジェの1区間はlerpを3回くり返したもので、その点はバーンスタインの重みによる4つの制御点の加重平均。ハンドルタイプが制御点でのなめらかさ（G0角、G1接線、G2曲率）を決める。NURBSは局所制御のための基底関数と、正確な円のためのウェイトを加える。ジオメトリにするとき、曲線は線分に分けられ、ねじれ方式で選んだ法線をもつフレームに沿って断面が掃引される。その法線がねじれるかどうかを決める。</p>`)}`,
  };

  APP.chapter({
    id: 'curves',
    num: 24,
    part: 4,
    title: { en: 'Curves: Bézier & NURBS', mn: 'Муруй: Безье ба NURBS', ja: 'カーブ：ベジェとNURBS' },
    lead: {
      en: 'Shapes from a few control points: de Casteljau’s repeated lerp, handle types and smoothness, NURBS weights, and how a curve becomes a tube.',
      mn: 'Цөөн удирдах цэгээс үүсэх хэлбэр: де Кастельжогийн давтсан lerp, бариулын төрөл ба гөлгөр байдал, NURBS жин, муруй хэрхэн хоолой болдог.',
      ja: '少しの制御点から形を作る：ド・カステリョのlerpのくり返し、ハンドルタイプとなめらかさ、NURBSのウェイト、そして曲線がチューブになるまで。',
    },
    blurb: { en: 'de Casteljau, handle types, G1/G2, NURBS weights, bevel & twist.', mn: 'де Кастельжо, бариулын төрөл, G1/G2, NURBS жин, bevel ба мушгиралт.', ja: 'ド・カステリョ・ハンドルタイプ・G1/G2・NURBSのウェイト・ベベルとねじれ。' },
    body,
    widgets: { bezier, handles, nurbs, bevel },
  });
})();
