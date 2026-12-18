(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul2 = (a, k) => [a[0] * k, a[1] * k];
  const len2 = (a) => Math.hypot(a[0], a[1]);
  const norm2 = (a) => {
    const l = len2(a) || 1;
    return [a[0] / l, a[1] / l];
  };
  const rot2 = (p, c, a) => {
    const d = sub2(p, c), co = Math.cos(a), si = Math.sin(a);
    return [c[0] + d[0] * co - d[1] * si, c[1] + d[0] * si + d[1] * co];
  };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // a Blender-style octahedral bone in 2D
  function drawBone(ctx, a, b, fill, stroke) {
    const d = sub2(b, a), l = len2(d), n = [-d[1] / l, d[0] / l], m = add2(a, mul2(d, 0.16)), wd = Math.min(9, l * 0.14);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(m[0] + n[0] * wd, m[1] + n[1] * wd);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(m[0] - n[0] * wd, m[1] - n[1] * wd);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    UI.draw.dot(ctx, a[0], a[1], 3.2, '#16181c', stroke);
  }

  // ------------------------------------------------------------------ widget: IK on a long chain (FABRIK and CCD), with a pole target
  function chainik(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'drag the yellow target (and the pink pole)', mn: 'шар зорилтыг (ягаан pole-ыг) чир', ja: '黄色のターゲット（とピンクのポール）をドラッグ' } });
    const st = { n: 5, solver: 'fabrik', iters: 6, pole: true, ghosts: true };
    let T = [1.5, 0.5], Pole = [-0.6, 1.6], grab = null, prev = null;
    UI.slider(w.controls, { label: { en: 'Bones in the chain (Chain Length)', mn: 'Гинжин дэх яс (Chain Length)', ja: 'チェーンのボーン数（Chain Length）' }, min: 2, max: 9, step: 1, digits: 0, value: st.n, onInput: (v) => ((st.n = v), (prev = null)) });
    UI.seg(w.controls, { label: { en: 'Solver', mn: 'Шийдэгч', ja: 'ソルバー' }, options: [['fabrik', 'FABRIK'], ['ccd', 'CCD']], value: st.solver, onChange: (v) => ((st.solver = v), (prev = null)) });
    UI.slider(w.controls, { label: { en: 'Iterations', mn: 'Давталт', ja: '反復回数' }, min: 1, max: 40, step: 1, digits: 0, value: st.iters, onInput: (v) => (st.iters = v) });
    UI.toggle(w.controls, { label: { en: 'Pole target (decides which way it bends)', mn: 'Pole target (аль тийш нугалахыг шийднэ)', ja: 'ポールターゲット（曲がる向きを決める）' }, value: st.pole, onChange: (v) => (st.pole = v) });
    UI.toggle(w.controls, { label: { en: 'Show every iteration', mn: 'Давталт бүрийг харуулах', ja: '各反復を表示' }, value: st.ghosts, onChange: (v) => (st.ghosts = v) });
    const BASE = [-1.6, -1.3], TOTAL = 4.2;
    function start() {
      const n = st.n, ls = Array(n).fill(TOTAL / n);
      // initial guess: with a pole, a gentle arc bulging towards the pole; without, the last solution (or a straight line)
      if (!st.pole && prev && prev.length === n + 1) return { pts: prev.map((p) => p.slice()), ls };
      const dir = norm2(sub2(T, BASE)), nrm = [-dir[1], dir[0]];
      let side = 1;
      if (st.pole) side = Math.sign((Pole[0] - BASE[0]) * nrm[0] + (Pole[1] - BASE[1]) * nrm[1]) || 1;
      const pts = [BASE.slice()];
      for (let i = 1; i <= n; i++) {
        const t = i / n, along = t * Math.min(len2(sub2(T, BASE)), TOTAL) * 0.85, off = Math.sin(t * Math.PI) * 0.9 * side;
        pts.push(add2(BASE, add2(mul2(dir, along), mul2(nrm, off))));
      }
      // fix the lengths
      for (let i = 0; i < n; i++) pts[i + 1] = add2(pts[i], mul2(norm2(sub2(pts[i + 1], pts[i])), ls[i]));
      return { pts, ls };
    }
    function solve() {
      const { pts, ls } = start(), n = st.n, hist = [pts.map((p) => p.slice())], errs = [];
      const reach = len2(sub2(T, BASE)) <= TOTAL;
      for (let it = 0; it < st.iters; it++) {
        if (st.solver === 'fabrik') {
          if (!reach) {
            const d = norm2(sub2(T, BASE));
            for (let i = 0; i < n; i++) pts[i + 1] = add2(pts[i], mul2(d, ls[i]));
          } else {
            // backward: put the tip on the target, pull each joint along
            pts[n] = T.slice();
            for (let i = n - 1; i >= 0; i--) pts[i] = add2(pts[i + 1], mul2(norm2(sub2(pts[i], pts[i + 1])), ls[i]));
            // forward: put the root back, push each joint along
            pts[0] = BASE.slice();
            for (let i = 0; i < n; i++) pts[i + 1] = add2(pts[i], mul2(norm2(sub2(pts[i + 1], pts[i])), ls[i]));
          }
        } else {
          // CCD: from the last joint to the first, rotate so the tip points at the target
          for (let i = n - 1; i >= 0; i--) {
            const a1 = Math.atan2(pts[n][1] - pts[i][1], pts[n][0] - pts[i][0]), a2 = Math.atan2(T[1] - pts[i][1], T[0] - pts[i][0]);
            const da = wrap(a2 - a1);
            for (let j = i + 1; j <= n; j++) pts[j] = rot2(pts[j], pts[i], da);
          }
        }
        hist.push(pts.map((p) => p.slice()));
        errs.push(len2(sub2(pts[n], T)));
      }
      prev = pts.map((p) => p.slice());
      return { pts, hist, errs, reach };
    }
    let M = null;
    const toS = (p) => [M.ox + p[0] * M.s, M.oy - p[1] * M.s];
    const fromS = (x, y) => [(x - M.ox) / M.s, (M.oy - y) / M.s];
    UI.pointer(w.canvas, {
      down: (x, y) => {
        grab = null;
        const dt = len2(sub2(toS(T), [x, y])), dp = len2(sub2(toS(Pole), [x, y]));
        if (dt < 18) grab = 'T';
        else if (st.pole && dp < 18) grab = 'P';
        else if (dt < 60) grab = 'T';
      },
      drag: (x, y) => {
        const q = fromS(x, y);
        q[0] = clamp(q[0], -2.6, 3.2);
        q[1] = clamp(q[1], -2.4, 2.8);
        if (grab === 'T') T = q;
        if (grab === 'P') Pole = q;
      },
      up: () => (grab = null),
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      M = { s: Math.min(W / 6.4, H / 5.6), ox: W * 0.43, oy: H * 0.52 };
      for (let i = -3; i <= 3; i++) {
        const a = toS([i, -3]), b = toS([i, 3]), c = toS([-3, i]), d = toS([3.4, i]);
        UI.draw.line(ctx, a[0], a[1], b[0], b[1], C.grid);
        UI.draw.line(ctx, c[0], c[1], d[0], d[1], C.grid);
      }
      const R = solve(), n = st.n;
      // reach circle
      const bs = toS(BASE);
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(bs[0], bs[1], TOTAL * M.s, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.setLineDash([]);
      if (st.ghosts)
        R.hist.slice(0, -1).forEach((pts, k) => {
          const a = 0.1 + (0.35 * k) / R.hist.length;
          ctx.strokeStyle = `rgba(79,227,227,${a})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          pts.forEach((p, i) => {
            const s = toS(p);
            i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
          });
          ctx.stroke();
        });
      for (let i = 0; i < n; i++) drawBone(ctx, toS(R.pts[i]), toS(R.pts[i + 1]), i === n - 1 ? 'rgba(255,166,77,.35)' : 'rgba(154,163,173,.22)', i === n - 1 ? C.accent : '#cfd6df');
      UI.draw.dot(ctx, bs[0], bs[1], 6, '#16181c', C.text);
      if (st.pole) {
        const p = toS(Pole);
        UI.draw.dot(ctx, p[0], p[1], 7, C.pink);
        UI.draw.text(ctx, 'pole', p[0] + 10, p[1] - 10, C.pink, { size: 11 });
      }
      const t = toS(T);
      UI.draw.dot(ctx, t[0], t[1], 8, null, C.yellow);
      UI.draw.dot(ctx, t[0], t[1], 3, C.yellow);
      UI.draw.text(ctx, 'IK target', t[0] + 11, t[1] - 11, C.yellow, { size: 11 });
      const key = R.errs.map((e) => e.toFixed(3)).join() + st.solver + st.pole + n;
      if (key !== last) {
        last = key;
        const show = R.errs.slice(0, 10);
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'distance base → target', mn: 'суурь → зорилтын зай', ja: '根元からターゲットまで' })}: ${f2(len2(sub2(T, BASE)))} / ${L({ en: 'chain', mn: 'гинж', ja: 'チェーン' })} ${f2(TOTAL)}${R.reach ? '' : ` <b style="color:${C.x}">${L({ en: 'out of reach', mn: 'хүрэхгүй', ja: '届かない' })}</b>`}</div>` +
          `<div class="ro-h">${L({ en: 'tip error after each iteration', mn: 'давталт бүрийн дараах үзүүрийн алдаа', ja: '各反復後の先端の誤差' })}</div>` +
          `<div class="calc">${show.map((e, i) => `${i + 1}: <b style="color:${e < 0.01 ? C.accent : C.text}">${UI.f(e, 3)}</b>`).join('<br>')}${R.errs.length > 10 ? `<br>…<br>${R.errs.length}: <b>${UI.f(R.errs[R.errs.length - 1], 3)}</b>` : ''}</div>` +
          `<div class="calc wrap muted">${st.pole ? L({ en: 'Every frame starts from the same arc bent towards the pole, so the same target always gives the same pose.', mn: 'Кадр бүр pole руу нугалсан ижил нумаас эхлэх тул ижил зорилт үргэлж ижил байрлал өгнө.', ja: '毎フレーム、ポールの方へ曲げた同じ弧から始めるので、同じターゲットなら必ず同じポーズになる。' }) : L({ en: 'No pole: each frame starts from the previous answer. Sweep the target across the base and back: the chain can end up bent the other way.', mn: 'Pole байхгүй: кадр бүр өмнөх хариунаас эхэлнэ. Зорилтыг суурийн хажуугаар нааш цааш чир: гинж нөгөө тийш нугарч болно.', ja: 'ポールなし：毎フレーム前の答えから始める。ターゲットを根元の向こうへ動かして戻すと、反対向きに曲がったままになることがある。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: the constraint stack (order and influence)
  function stack(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag the yellow target', mn: 'шар зорилтыг чир', ja: '黄色のターゲットをドラッグ' } });
    const st = { own: 0, trackOn: true, trackInf: 1, limOn: true, lim: 45, limInf: 1, limitFirst: false };
    let T = [1.6, 1.5], grab = false;
    UI.slider(w.controls, { label: { en: 'Own rotation (keyframed)', mn: 'Өөрийн эргэлт (түлхүүр кадр)', ja: '自身の回転（キーフレーム）' }, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.own, onInput: (v) => (st.own = v) });
    UI.toggle(w.controls, { label: '<b>Damped Track</b> → target', value: st.trackOn, onChange: (v) => (st.trackOn = v) });
    UI.slider(w.controls, { label: 'Damped Track · Influence', min: 0, max: 1, step: 0.01, value: st.trackInf, onInput: (v) => (st.trackInf = v) });
    UI.toggle(w.controls, { label: '<b>Limit Rotation</b>', value: st.limOn, onChange: (v) => (st.limOn = v) });
    UI.slider(w.controls, { label: 'Limit Rotation · ± Max', min: 0, max: 180, step: 1, digits: 0, unit: '°', value: st.lim, onInput: (v) => (st.lim = v) });
    UI.slider(w.controls, { label: 'Limit Rotation · Influence', min: 0, max: 1, step: 0.01, value: st.limInf, onInput: (v) => (st.limInf = v) });
    UI.seg(w.controls, { label: { en: 'Stack order (top runs first)', mn: 'Стекийн дараалал (дээд нь эхэлж ажиллана)', ja: 'スタックの順序（上から実行）' }, options: [[false, 'Track → Limit'], [true, 'Limit → Track']], value: st.limitFirst, onChange: (v) => (st.limitFirst = v) });
    let M = null;
    const toS = (p) => [M.ox + p[0] * M.s, M.oy - p[1] * M.s];
    UI.pointer(w.canvas, {
      down: (x, y) => (grab = len2(sub2(toS(T), [x, y])) < 40),
      drag: (x, y) => {
        if (!grab) return;
        T = [clamp((x - M.ox) / M.s, -2.4, 2.4), clamp((M.oy - y) / M.s, -2.4, 2.4)];
      },
      up: () => (grab = false),
    });
    // each constraint takes the rotation so far and returns a new one; influence blends old → new along the shortest way
    const blend = (a, b, k) => a + wrap(b - a) * k;
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      M = { s: Math.min(W, H) / 5.6, ox: W / 2, oy: H / 2 };
      const O = [0, 0];
      const steps = [{ name: L({ en: 'own', mn: 'өөрийн', ja: '自身' }), a: st.own * DEG, col: '#8a8f98' }];
      const track = (a) => (st.trackOn ? blend(a, Math.atan2(T[1], T[0]), st.trackInf) : a);
      const limit = (a) => (st.limOn ? blend(a, clamp(wrap(a), -st.lim * DEG, st.lim * DEG), st.limInf) : a);
      const order = st.limitFirst ? [['Limit Rotation', limit, C.pink], ['Damped Track', track, C.cyan]] : [['Damped Track', track, C.cyan], ['Limit Rotation', limit, C.pink]];
      let a = st.own * DEG;
      for (const [nm, fn, col] of order) {
        a = fn(a);
        steps.push({ name: nm, a, col });
      }
      // limit wedge
      if (st.limOn) {
        ctx.fillStyle = 'rgba(255,122,217,.08)';
        ctx.beginPath();
        ctx.moveTo(M.ox, M.oy);
        ctx.arc(M.ox, M.oy, M.s * 2.2, -st.lim * DEG, st.lim * DEG);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,122,217,.4)';
        ctx.stroke();
      }
      ctx.strokeStyle = C.grid2;
      ctx.beginPath();
      ctx.arc(M.ox, M.oy, M.s * 2.2, 0, 2 * Math.PI);
      ctx.stroke();
      // ghosts for every stage, final one solid
      steps.forEach((s, i) => {
        const fin = i === steps.length - 1, r = M.s * (fin ? 1.9 : 1.5 - i * 0.15);
        const tip = [M.ox + Math.cos(s.a) * r, M.oy - Math.sin(s.a) * r];
        UI.draw.arrow(ctx, M.ox, M.oy, tip[0], tip[1], fin ? C.accent : s.col, fin ? 3.2 : 1.4, fin ? 12 : 8);
      });
      // the object: a little head with an eye, rotated by the final angle
      const fa = steps[steps.length - 1].a;
      ctx.save();
      ctx.translate(M.ox, M.oy);
      ctx.rotate(-fa);
      ctx.fillStyle = 'rgba(255,166,77,.15)';
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, M.s * 0.55, M.s * 0.42, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      // nose and eyes: the head faces +x of its own space
      ctx.beginPath();
      ctx.moveTo(M.s * 0.52, -M.s * 0.12);
      ctx.lineTo(M.s * 0.78, 0);
      ctx.lineTo(M.s * 0.52, M.s * 0.12);
      ctx.stroke();
      for (const e of [-1, 1]) UI.draw.dot(ctx, M.s * 0.28, e * M.s * 0.17, 3.5, C.accent);
      ctx.restore();
      UI.draw.dot(ctx, M.ox, M.oy, 4, '#fff');
      const t = toS(T);
      UI.draw.line(ctx, M.ox, M.oy, t[0], t[1], 'rgba(255,224,102,.3)', 1, [3, 4]);
      UI.draw.dot(ctx, t[0], t[1], 8, null, C.yellow);
      UI.draw.dot(ctx, t[0], t[1], 3, C.yellow);
      const key = JSON.stringify(st) + T.map((v) => v.toFixed(2));
      if (key !== last) {
        last = key;
        w.readout.innerHTML =
          `<div class="ro-h">${L({ en: 'Evaluated top to bottom', mn: 'Дээрээс доош тооцоолно', ja: '上から順に評価' })}</div><div class="calc">` +
          steps.map((s, i) => `<span style="color:${i === steps.length - 1 ? C.accent : s.col}">■</span> ${i ? s.name : L({ en: 'own rotation', mn: 'өөрийн эргэлт', ja: '自身の回転' })}: <b>${UI.f(wrap(s.a) / DEG, 0)}°</b>`).join('<br>') +
          `</div><div class="calc wrap">${L({ en: 'each step', mn: 'алхам бүр', ja: '各ステップ' })}: out = lerp(in, constraint(in), influence)</div>` +
          `<div class="calc wrap muted">${st.limitFirst ? L({ en: 'Limit runs first and Damped Track overrides it: the head can still look outside the pink range.', mn: 'Limit эхэлж ажиллаад Damped Track түүнийг дарна: толгой ягаан хүрээнээс гадуур харж чадсаар байна.', ja: 'Limit が先に動き、Damped Track がそれを上書きする：頭はピンクの範囲の外も向けてしまう。' }) : L({ en: 'Track runs first, then Limit clamps the result: the head follows the target but never leaves the pink range.', mn: 'Track эхэлж, дараа нь Limit үр дүнг хязгаарлана: толгой зорилтыг дагах ч ягаан хүрээнээс гарахгүй.', ja: 'Track が先、次に Limit が結果を制限：頭はターゲットを追うが、ピンクの範囲からは出ない。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: a driver runs a corrective shape key
  const EXPRS = [
    ['off', { en: 'no driver', mn: 'driver-гүй', ja: 'ドライバーなし' }, () => 0, '0'],
    ['lin', 'var / 2.6', (v) => v / 2.6, 'var / 2.6'],
    ['late', 'max(0, var − 0.6) × 1.3', (v) => Math.max(0, v - 0.6) * 1.3, 'max(0, var - 0.6) * 1.3'],
    ['sq', 'var² / 6', (v) => (v * v) / 6, 'var**2 / 6'],
  ];
  function driver(el) {
    const w = UI.frame(el, { aspect: 1.1 });
    const st = { ang: 110, ex: 'late', show: true };
    UI.slider(w.controls, { label: { en: 'Elbow bend (the driver variable)', mn: 'Тохойн нугалаа (driver хувьсагч)', ja: 'ひじの曲げ（ドライバー変数）' }, min: 0, max: 150, step: 1, digits: 0, unit: '°', value: st.ang, onInput: (v) => (st.ang = v) });
    UI.seg(w.controls, { label: { en: 'Driver expression', mn: 'Driver илэрхийлэл', ja: 'ドライバーの式' }, options: EXPRS.map((e) => [e[0], e[1]]), value: st.ex, onChange: (v) => (st.ex = v) });
    UI.toggle(w.controls, { label: { en: 'Show the rest-pose outline', mn: 'Амрах байрлалын хүрээг харуулах', ja: 'レストポーズの輪郭を表示' }, value: st.show, onChange: (v) => (st.show = v) });
    // the arm in rest pose: along +x, elbow at x = 0, from x = -2.2 (shoulder) to 2.2 (wrist)
    const NS = 40, xs = Array.from({ length: NS + 1 }, (_, i) => -2.2 + (4.4 * i) / NS);
    const thick = (x) => 0.42 + 0.06 * Math.exp(-(((x + 1.1) / 0.6) ** 2)) - 0.1 * clamp((x - 0.4) / 1.8, 0, 1);
    const top = xs.map((x) => [x, thick(x)]), bot = xs.map((x) => [x, -thick(x) * 0.95]);
    const weight = (x) => smoothstep(clamp((x + 0.45) / 0.9, 0, 1)); // 0 = upper arm, 1 = forearm
    // the corrective shape: restore the inner (top) side around the elbow and add a little biceps
    const delta = (p, isTop) => {
      if (!isTop) return [0.03 * Math.exp(-((p[0] / 0.4) ** 2)), -0.06 * Math.exp(-((p[0] / 0.35) ** 2))];
      return [-0.11 * Math.exp(-(((p[0] - 0.25) / 0.35) ** 2)), 0.17 * Math.exp(-(((p[0] - 0.05) / 0.45) ** 2)) + 0.1 * Math.exp(-(((p[0] + 1.0) / 0.45) ** 2))];
    };
    const skin = (p, a) => {
      const wgt = weight(p[0]), q = rot2(p, [0, 0], a);
      return [p[0] + (q[0] - p[0]) * wgt, p[1] + (q[1] - p[1]) * wgt]; // linear blend skinning (chapter {{#animation}})
    };
    const area = (pts) => {
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        s += a[0] * b[1] - b[0] * a[1];
      }
      return Math.abs(s) / 2;
    };
    const outline = (a, k) => {
      const tp = top.map((p) => skin(add2(p, mul2(delta(p, true), k)), a));
      const bp = bot.map((p) => skin(add2(p, mul2(delta(p, false), k)), a));
      return tp.concat(bp.reverse());
    };
    const A0 = area(outline(0, 0));
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const ex = EXPRS.find((e) => e[0] === st.ex), v = st.ang * DEG, val = clamp(ex[2](v), 0, 1), a = v;
      const s = Math.min(W / 6.2, H / 6.6), ox = W * 0.42, oy = H * 0.5;
      const S = (p) => [ox + p[0] * s, oy - p[1] * s];
      const path = (pts, fill, stroke, dash) => {
        ctx.beginPath();
        pts.forEach((p, i) => {
          const q = S(p);
          i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
        });
        ctx.closePath();
        if (fill) (ctx.fillStyle = fill), ctx.fill();
        ctx.setLineDash(dash || []);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      };
      if (st.show) path(outline(0, 0), null, 'rgba(255,255,255,.18)', [4, 4]);
      const bad = outline(a, 0), fixed = outline(a, val);
      if (val > 0) path(bad, null, 'rgba(255,79,106,.6)', [3, 3]);
      path(fixed, 'rgba(255,166,77,.16)', C.accent);
      // bones
      const sh = S([-2.1, 0]), el2 = S([0, 0]), wr = S(rot2([2.1, 0], [0, 0], a));
      drawBone(ctx, sh, el2, 'rgba(154,163,173,.25)', '#cfd6df');
      drawBone(ctx, el2, wr, 'rgba(154,163,173,.25)', '#cfd6df');
      // bottom: driver curve value(var)
      const gx0 = 34, gx1 = W - 14, gy0 = H * 0.8, gy1 = H - 18, X = (t) => gx0 + (t / (150 * DEG)) * (gx1 - gx0), Y = (y) => gy1 - y * (gy1 - gy0);
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      UI.draw.line(ctx, gx0, gy0, gx0, gy1, C.grid2);
      UI.draw.text(ctx, '1', gx0 - 6, Y(1), C.dim, { size: 10, align: 'right' });
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * 150 * DEG, y = clamp(ex[2](t), 0, 1);
        i ? ctx.lineTo(X(t), Y(y)) : ctx.moveTo(X(t), Y(y));
      }
      ctx.stroke();
      UI.draw.dot(ctx, X(v), Y(val), 4, C.yellow);
      UI.draw.text(ctx, 'var →', gx1, gy1 + 10, C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, L({ en: 'shape key value', mn: 'shape key-ийн утга', ja: 'シェイプキーの値' }), gx0 + 4, gy0 - 6, C.cyan, { size: 10 });
      const key = JSON.stringify(st);
      if (key !== last) {
        last = key;
        const Ab = area(bad) / A0, Af = area(fixed) / A0;
        w.readout.innerHTML =
          `<div class="calc wrap">var = ${L({ en: 'elbow rotation', mn: 'тохойн эргэлт', ja: 'ひじの回転' })} = <b>${f2(v)}</b> rad (${st.ang}°)</div>` +
          `<div class="calc wrap">${L({ en: 'expression', mn: 'илэрхийлэл', ja: '式' })}: <code>${ex[3]}</code><br>${L({ en: 'shape key value', mn: 'shape key-ийн утга', ja: 'シェイプキーの値' })} = <b>${f2(val)}</b></div>` +
          `<div class="calc">${L({ en: 'arm area vs rest pose', mn: 'амрах байрлалтай харьцуулсан талбай', ja: 'レストポーズと比べた面積' })}<br><span style="color:${C.x}">■</span> ${L({ en: 'skinning only', mn: 'зөвхөн skinning', ja: 'スキニングのみ' })}: <b>${UI.f(Ab * 100, 1)}%</b><br><span style="color:${C.accent}">■</span> ${L({ en: '+ corrective', mn: '+ засварын key', ja: '+ 補正' })}: <b>${UI.f(Af * 100, 1)}%</b></div>` +
          `<div class="calc wrap muted">${L({ en: 'Linear blend skinning averages two positions, so the inner side of a bent joint caves in and loses volume. The driver dials in a sculpted fix exactly as far as the elbow bends.', mn: 'Шугаман холих skinning хоёр байрлалыг дундажладаг тул нугалсан үений дотор тал хонхойж эзэлхүүнээ алдана. Driver тохой нугарсан хэмжээгээр яг сийлсэн засварыг нэмнэ.', ja: '線形ブレンドスキニングは2つの位置を平均するので、曲げた関節の内側がへこんで体積が減る。ドライバーは、ひじが曲がった分だけスカルプトした補正を加える。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Beyond two bones: IK on a chain</h2>
<p>Chapter {{#animation}} solved a two-bone arm exactly with the law of cosines. A spine, a tail, a tentacle or a crane arm has more bones, and then there are infinitely many poses that put the tip on the target. The solver has to pick one, and it does so <em>iteratively</em>: start from a guess, improve it, repeat until the tip is close enough. Two classic methods:</p>
<ul><li><strong>CCD</strong> (Cyclic Coordinate Descent): go from the last joint to the first; at each joint, rotate everything below it so the tip points at the target. Simple, but the joints near the tip do most of the work, so chains curl.</li>
<li><strong>FABRIK</strong> (Forward And Backward Reaching IK): forget angles and move points. <em>Backward</em>: put the tip on the target and drag each joint after it, keeping bone lengths. <em>Forward</em>: put the root back where it belongs and push the joints the other way. A few rounds and it converges, with the bend spread evenly.</li></ul>
<p>An iterative solver needs a starting pose, and this is what the <strong>pole target</strong> is for: it says which way the chain should bend (which way a knee points). Without it, the solver starts from wherever the chain was last frame, and a small move of the target can flip the whole limb.</p>
<div data-w="chainik"></div>
${box('try', 'en', `<ul><li>With <b>Show every iteration</b> on, set Iterations to 1, 2, 3: watch the cyan ghosts close in on the target and the error list shrink. FABRIK usually needs 3–10; Blender’s default is 500 as a safe maximum, and it stops early when close enough.</li>
<li>Switch to <b>CCD</b> with 9 bones: the tip snaps over quickly, but the end of the chain coils up.</li>
<li>Drag the pink pole to the other side: the chain bends the other way. Turn the pole off and sweep the target back and forth past the base: the result now depends on history.</li>
<li>Drag the target outside the dashed circle: out of reach, the chain just points at it.</li></ul>`)}

<h2>The constraint stack</h2>
<p>A <strong>constraint</strong> takes an object’s or bone’s transform and changes it by a rule: Copy Location / Rotation / Scale / Transforms from another object, Damped Track or Track To (aim at something), Limit Location / Rotation / Scale, Child Of, Stretch To, IK, Follow Path… They live in a list, the <strong>stack</strong>, and run from top to bottom, each one starting from the result of the one above. Two consequences matter every day:</p>
<ul><li><strong>Order matters.</strong> A limit placed <em>after</em> a tracking constraint clamps what the tracking produced; placed before, the tracking simply overrides it.</li>
<li><strong>Influence</strong> blends: out = lerp(in, constrained, influence). Animating influence from 0 to 1 is how a character picks up a cup (Child Of the hand) or switches between FK and IK.</li></ul>
<p>Each constraint also has <strong>spaces</strong> (World, Local, Pose, Custom): the same “copy rotation” means very different things depending on whose axes are used, the same matrices as chapter 5.</p>
<div data-w="stack"></div>
${box('try', 'en', `<ul><li>Drag the target around with <b>Track → Limit</b>: the head follows inside the pink wedge and stops at its edges.</li>
<li>Switch to <b>Limit → Track</b>: the limit now runs on the keyframed rotation, and Damped Track overrides it; the head looks anywhere.</li>
<li>Set Damped Track influence to 0.5: the head looks halfway between its own rotation and the target. The readout shows every stage.</li></ul>`)}

<h2>Drivers: one value controls another</h2>
<p>A <strong>driver</strong> replaces a property’s animation with a formula. It reads one or more <em>variables</em> (a bone’s rotation, an object’s distance, a custom property, the frame number) and an <em>expression</em> or a curve turns them into the value. A slider on a control bone opens a whole hand; a wheel’s rotation follows the car’s distance travelled; a gear turns another gear.</p>
<p>The classic use in rigging is the <strong>corrective shape key</strong>. Linear blend skinning (chapter {{#animation}}) averages vertex positions between two bones, so the inside of a bent elbow or knee collapses and loses volume (the “candy-wrapper” and “rubber hose” problems). A modeller sculpts the fixed shape once, as a shape key, and a driver turns it on exactly as much as the joint bends.</p>
<div data-w="driver"></div>
${box('try', 'en', `<ul><li>Choose <b>no driver</b> and bend the elbow to 150°: the inner side caves in and the area drops well below 100%.</li>
<li>Choose <b>max(0, var − 0.6) × 1.3</b>: nothing happens until about 35°, then the correction fades in. The red dashed outline is what plain skinning would give.</li>
<li>Compare the three curves in the graph: the driver’s job is to map “how bent” to “how much fix”, and its shape decides where the fix kicks in.</li></ul>`)}
${box('blender', 'en', `<ul><li>Bone Constraints tab (Pose Mode) or Object Constraints: add, reorder by dragging, and set <b>Influence</b> and <b>Owner/Target Space</b>. <kbd>Shift</kbd>+<kbd>I</kbd> adds IK to the active bone with the selected bone as target.</li>
<li>IK settings: <b>Chain Length</b> (0 = all the way to the root), <b>Pole Target</b> and <b>Pole Angle</b> (rotate it until the knee points the right way), Iterations, <b>Stretch</b>. Per-bone IK limits are in Bone Properties ▸ Inverse Kinematics.</li>
<li>Right-click any property ▸ <b>Add Driver</b>. Edit it in the <b>Drivers</b> editor: variables (Single Property, Transform Channel, Rotational Difference, Distance) and the expression. Simple expressions run fast without Python; others need “Auto Run Python Scripts”.</li>
<li>Corrective shape keys: pose the joint, sculpt the fix as a shape key (with the Armature modifier showing in Edit Mode, or use the <em>Corrective Shape Keys</em> add-on), then drive its Value from the bone’s rotation.</li></ul>`)}
${box('key', 'en', `<p>Chains longer than two bones are solved iteratively: CCD rotates joint by joint, FABRIK moves points backward and forward; a pole target fixes the bending direction so the result does not depend on history. Constraints run top to bottom in a stack, each blended by its influence, so their order changes the result. Drivers compute one property from others with an expression or curve; a driver-controlled corrective shape key repairs the volume lost by linear blend skinning.</p>`)}`,

    mn: `
<h2>Хоёр яснаас цааш: гинжин дээрх IK</h2>
<p>{{#animation}}-р бүлэг хоёр ястай гарыг косинусын теоремоор яг шийдсэн. Нуруу, сүүл, тэмтрүүл, кран гар илүү олон ястай бөгөөд үзүүрийг зорилт дээр тавих тоо томшгүй олон байрлал бий. Шийдэгч нэгийг сонгох ёстой бөгөөд үүнийг <em>давталтаар</em> хийнэ: таамгаас эхэлж, сайжруулж, үзүүр хангалттай ойртох хүртэл давтана. Хоёр сонгодог арга:</p>
<ul><li><strong>CCD</strong> (Cyclic Coordinate Descent): сүүлийн үенээс эхний үе хүртэл явна; үе бүрт доорх бүх зүйлийг эргүүлж үзүүрийг зорилт руу чиглүүлнэ. Энгийн ч үзүүрт ойр үеүд ихэнх ажлыг хийх тул гинж мушгирна.</li>
<li><strong>FABRIK</strong> (Forward And Backward Reaching IK): өнцгийг мартаж цэгүүдийг хөдөлгө. <em>Ухрах</em>: үзүүрийг зорилт дээр тавьж ясны уртыг хадгалан үе бүрийг араас нь чир. <em>Урагшлах</em>: үндсийг байранд нь буцааж үеүдийг нөгөө зүг түлх. Хэдэн удаа хийхэд нийлж, нугаралт жигд тархана.</li></ul>
<p>Давталтат шийдэгчид эхлэх байрлал хэрэгтэй бөгөөд <strong>pole target</strong> үүнд зориулагдсан: гинж аль тийш нугарахыг (өвдөг аль зүг рүү харахыг) хэлнэ. Үүнгүйгээр шийдэгч өмнөх кадрт гинж хаана байснаас эхлэх ба зорилтын бага хөдөлгөөн бүх мөчийг эргүүлж болно.</p>
<div data-w="chainik"></div>
${box('try', 'mn', `<ul><li><b>Давталт бүрийг харуулах</b>-ыг асаагаад Iterations-ыг 1, 2, 3 болго: цэнхэр сүүдрүүд зорилт руу ойртож, алдааны жагсаалт багасахыг ажигла. FABRIK ихэвчлэн 3–10 хэрэгтэй; Blender-ийн анхдагч аюулгүй дээд хязгаар 500 бөгөөд хангалттай ойртоход эрт зогсоно.</li>
<li>9 ястайгаар <b>CCD</b> руу шилж: үзүүр хурдан хүрэх ч гинжний төгсгөл ороомог болно.</li>
<li>Ягаан pole-ыг нөгөө тал руу чир: гинж нөгөө тийш нугарна. Pole-ыг унтрааж зорилтыг суурийн хажуугаар нааш цааш чир: үр дүн одоо түүхээс хамаарна.</li>
<li>Зорилтыг тасархай тойргоос гадна чир: хүрэхгүй тул гинж зүгээр л түүн рүү чиглэнэ.</li></ul>`)}

<h2>Constraint-ийн стек</h2>
<p><strong>Constraint</strong> объект эсвэл ясны хувиргалтыг авч дүрмээр өөрчилнө: өөр объектоос Copy Location / Rotation / Scale / Transforms, Damped Track эсвэл Track To (ямар нэг зүйл рүү чиглэх), Limit Location / Rotation / Scale, Child Of, Stretch To, IK, Follow Path… Тэд жагсаалт буюу <strong>стек</strong>-т байрлаж дээрээс доош ажиллах бөгөөд тус бүр дээрхийнхээ үр дүнгээс эхэлнэ. Өдөр бүр чухал хоёр үр дагавар:</p>
<ul><li><strong>Дараалал чухал.</strong> Чиглүүлэх constraint-ийн <em>дараа</em> байрлуулсан хязгаар түүний гаргасныг хязгаарлана; өмнө нь байвал чиглүүлэлт зүгээр л дарна.</li>
<li><strong>Influence</strong> холино: out = lerp(in, constrained, influence). Influence-ийг 0-ээс 1 болгож анимэйшн хийх нь дүр аяга авах (гарын Child Of) эсвэл FK, IK-ийн хооронд шилжих арга.</li></ul>
<p>Constraint бүр мөн <strong>огторгуй</strong>-тай (World, Local, Pose, Custom): нэг «copy rotation» хэний тэнхлэгийг ашиглахаас хамаарч огт өөр утгатай; 5-р бүлгийн яг адил матрицууд.</p>
<div data-w="stack"></div>
${box('try', 'mn', `<ul><li><b>Track → Limit</b>-тэй үед зорилтыг тойруулан чир: толгой ягаан шаантаг дотор дагаж ирмэг дээр нь зогсоно.</li>
<li><b>Limit → Track</b> руу шилж: хязгаар одоо түлхүүр кадрын эргэлт дээр ажиллаж, Damped Track түүнийг дарна; толгой хаашаа ч харна.</li>
<li>Damped Track-ийн influence-ийг 0.5 болго: толгой өөрийн эргэлт ба зорилтын дунд харна. Уншилт үе шат бүрийг харуулна.</li></ul>`)}

<h2>Driver: нэг утга нөгөөг удирдана</h2>
<p><strong>Driver</strong> шинж чанарын анимэйшнийг томьёогоор солино. Нэг буюу хэд хэдэн <em>хувьсагч</em> (ясны эргэлт, объектын зай, өөрийн шинж чанар, кадрын дугаар) уншиж, <em>илэрхийлэл</em> эсвэл муруй тэдгээрийг утга болгоно. Удирдах яс дээрх гулсагч бүхэл гарыг дэлгэнэ; дугуйн эргэлт машины явсан замыг дагана; араа өөр араа эргүүлнэ.</p>
<p>Rigging дэх сонгодог хэрэглээ бол <strong>засварын shape key</strong>. Шугаман холих skinning ({{#animation}}-р бүлэг) оройн байрлалыг хоёр ясны хооронд дундажладаг тул нугалсан тохой, өвдөгний дотор тал хонхойж эзэлхүүнээ алдана («чихрийн цаас», «резин хоолой» асуудал). Загварчлагч засварласан хэлбэрийг нэг удаа shape key болгон сийлж, driver үе нугарсан хэмжээгээр яг асаана.</p>
<div data-w="driver"></div>
${box('try', 'mn', `<ul><li><b>driver-гүй</b>-г сонгоод тохойг 150° нугал: дотор тал хонхойж талбай 100%-иас нэлээд доош унана.</li>
<li><b>max(0, var − 0.6) × 1.3</b>-ыг сонго: 35° орчим хүртэл юу ч болохгүй, дараа нь засвар аажмаар орно. Улаан тасархай хүрээ бол энгийн skinning-ийн гаргах зүйл.</li>
<li>Графикийн гурван муруйг харьцуул: driver-ийн ажил «хэр нугарсан»-ыг «хэр засах» руу буулгах бөгөөд хэлбэр нь засвар хаанаас эхлэхийг шийднэ.</li></ul>`)}
${box('blender', 'mn', `<ul><li>Bone Constraints таб (Pose Mode) эсвэл Object Constraints: нэмэх, чирж дарааллыг өөрчлөх, <b>Influence</b> ба <b>Owner/Target Space</b>-ийг тохируулах. <kbd>Shift</kbd>+<kbd>I</kbd> идэвхтэй ясанд сонгосон ясыг зорилт болгон IK нэмнэ.</li>
<li>IK тохиргоо: <b>Chain Length</b> (0 = үндэс хүртэл бүгд), <b>Pole Target</b> ба <b>Pole Angle</b> (өвдөг зөв зүг рүү харах хүртэл эргүүл), Iterations, <b>Stretch</b>. Яс тус бүрийн IK хязгаар Bone Properties ▸ Inverse Kinematics-д бий.</li>
<li>Ямар ч шинж чанар дээр баруун товч ▸ <b>Add Driver</b>. <b>Drivers</b> засварлагчид засна: хувьсагч (Single Property, Transform Channel, Rotational Difference, Distance) ба илэрхийлэл. Энгийн илэрхийлэл Python-гүй хурдан ажиллана; бусад нь «Auto Run Python Scripts» шаардана.</li>
<li>Засварын shape key: үеийг байрлуулж, засварыг shape key болгон сийл (Armature модификаторыг Edit Mode-д харуулж эсвэл <em>Corrective Shape Keys</em> нэмэлтээр), дараа нь Value-г ясны эргэлтээр жолоод.</li></ul>`)}
${box('key', 'mn', `<p>Хоёроос олон ястай гинжийг давталтаар шийднэ: CCD үе үеэр эргүүлж, FABRIK цэгүүдийг нааш цааш хөдөлгөнө; pole target нугарах чиглэлийг тогтоож үр дүнг түүхээс хамааралгүй болгоно. Constraint-ууд стект дээрээс доош ажиллаж тус бүр influence-ээрээ холигдох тул дараалал үр дүнг өөрчилнө. Driver нэг шинж чанарыг бусдаас илэрхийлэл эсвэл муруйгаар тооцоолно; driver-ээр удирдсан засварын shape key шугаман холих skinning-ийн алдсан эзэлхүүнийг нөхнө.</p>`)}`,

    ja: `
<h2>2本のボーンの先へ：チェーンのIK</h2>
<p>第{{#animation}}章では2本のボーンの腕を余弦定理で正確に解きました。背骨、しっぽ、触手、クレーンのアームはもっと多くのボーンを持ち、先端をターゲットに置くポーズは無数にあります。ソルバーはそのうち1つを選ばなければならず、それを<em>反復</em>で行います。推測から始め、改善し、先端が十分近づくまでくり返します。代表的な2つの方法：</p>
<ul><li><strong>CCD</strong>（Cyclic Coordinate Descent）：最後の関節から最初の関節へ進み、各関節でその先をすべて回して先端をターゲットへ向けます。単純ですが、先端に近い関節が仕事の大半をするので、チェーンが丸まります。</li>
<li><strong>FABRIK</strong>（Forward And Backward Reaching IK）：角度は忘れて点を動かします。<em>後ろ向き</em>：先端をターゲットに置き、ボーンの長さを保ちながら各関節を引っぱっていく。<em>前向き</em>：根元を元の場所に戻し、関節を反対向きに押していく。数回で収束し、曲がりが均等に分かれます。</li></ul>
<p>反復ソルバーには開始ポーズが必要で、そのためにあるのが<strong>ポールターゲット</strong>です。チェーンがどちらへ曲がるか（ひざがどちらを向くか）を指定します。これがないとソルバーは前のフレームの位置から始め、ターゲットを少し動かしただけで手足全体が反転することがあります。</p>
<div data-w="chainik"></div>
${box('try', 'ja', `<ul><li><b>各反復を表示</b>をオンにして反復回数を1、2、3に：シアンの残像がターゲットに近づき、誤差の一覧が小さくなっていきます。FABRIKはふつう3〜10回。Blenderの既定値500は安全のための上限で、十分近づけば早めに止まります。</li>
<li>ボーン9本で <b>CCD</b> に切り替えると、先端はすばやく届きますが、チェーンの先が巻き込まれます。</li>
<li>ピンクのポールを反対側へドラッグすると、チェーンも反対へ曲がります。ポールをオフにしてターゲットを根元の向こうへ行き来させると、結果が履歴しだいになります。</li>
<li>ターゲットを点線の円の外へ：届かないので、チェーンはそちらを指すだけです。</li></ul>`)}

<h2>コンストレイントのスタック</h2>
<p><strong>コンストレイント</strong>は、オブジェクトやボーンのトランスフォームを受け取り、ルールで変えます。ほかのオブジェクトからの Copy Location / Rotation / Scale / Transforms、Damped Track や Track To（何かを向く）、Limit Location / Rotation / Scale、Child Of、Stretch To、IK、Follow Path…。これらは<strong>スタック</strong>というリストに並び、上から下へ順に、それぞれ上の結果から計算されます。毎日効いてくる2つのこと：</p>
<ul><li><strong>順序が大事。</strong>追従系の<em>後</em>に置いた制限は、追従の結果を制限します。前に置くと、追従がそれを上書きするだけです。</li>
<li><strong>Influence（影響）</strong>で混ぜる：out = lerp(in, constrained, influence)。influence を0から1へアニメーションさせるのが、キャラクターがコップを持つ（手への Child Of）ときや、FKとIKを切り替えるときのやり方です。</li></ul>
<p>各コンストレイントには<strong>空間</strong>（World、Local、Pose、Custom）もあります。同じ「回転のコピー」でも、だれの軸を使うかでまったく意味が変わります。第5章と同じ行列の話です。</p>
<div data-w="stack"></div>
${box('try', 'ja', `<ul><li><b>Track → Limit</b> でターゲットを動かすと、頭はピンクのくさびの中で追いかけ、端で止まります。</li>
<li><b>Limit → Track</b> にすると、制限はキーフレームの回転にかかり、Damped Track がそれを上書きするので、頭はどこでも向きます。</li>
<li>Damped Track の influence を0.5にすると、頭は自身の回転とターゲットの中間を向きます。読み取り欄に各段階が出ます。</li></ul>`)}

<h2>ドライバー：ある値が別の値を動かす</h2>
<p><strong>ドライバー</strong>は、プロパティのアニメーションを式に置き換えます。1つ以上の<em>変数</em>（ボーンの回転、オブジェクト間の距離、カスタムプロパティ、フレーム番号）を読み、<em>式</em>やカーブがそれを値に変えます。コントロールボーンのスライダー1本で手全体が開く、車の走った距離にホイールの回転がついてくる、歯車が別の歯車を回す、などです。</p>
<p>リギングでの定番の使い方が<strong>補正シェイプキー</strong>です。線形ブレンドスキニング（第{{#animation}}章）は頂点の位置を2本のボーンのあいだで平均するので、曲げたひじやひざの内側がつぶれて体積が減ります（「キャンディ包み」「ゴムホース」問題）。モデラーが直した形を一度シェイプキーとしてスカルプトし、ドライバーが関節の曲がった分だけそれをオンにします。</p>
<div data-w="driver"></div>
${box('try', 'ja', `<ul><li><b>ドライバーなし</b>でひじを150°曲げると、内側がへこみ、面積は100%を大きく下回ります。</li>
<li><b>max(0, var − 0.6) × 1.3</b> を選ぶと、35°くらいまでは何も起きず、その後で補正がだんだん入ります。赤い点線は普通のスキニングだけの形です。</li>
<li>グラフの3本の曲線を比べましょう。ドライバーの仕事は「どれだけ曲がったか」を「どれだけ直すか」に対応させることで、その形が補正の効き始める場所を決めます。</li></ul>`)}
${box('blender', 'ja', `<ul><li>ボーンコンストレイントタブ（ポーズモード）またはオブジェクトコンストレイント：追加、ドラッグで並べ替え、<b>影響</b>と<b>オーナー／ターゲット空間</b>の設定。<kbd>Shift</kbd>+<kbd>I</kbd> で、選択したボーンをターゲットにしてアクティブボーンにIKを追加。</li>
<li>IKの設定：<b>Chain Length</b>（0 = ルートまで全部）、<b>Pole Target</b> と <b>Pole Angle</b>（ひざが正しい向きになるまで回す）、反復回数、<b>Stretch</b>。ボーンごとのIK制限はボーンプロパティ ▸ インバースキネマティクス。</li>
<li>どのプロパティでも右クリック ▸ <b>ドライバーを追加</b>。<b>ドライバー</b>エディターで編集：変数（Single Property、Transform Channel、Rotational Difference、Distance）と式。単純な式はPythonなしで速く動き、それ以外は「Pythonスクリプトの自動実行」が必要です。</li>
<li>補正シェイプキー：関節をポーズし、補正をシェイプキーとしてスカルプト（編集モードでアーマチュアモディファイアーを表示する、または <em>Corrective Shape Keys</em> アドオンを使う）。その Value をボーンの回転でドライブします。</li></ul>`)}
${box('key', 'ja', `<p>2本より長いチェーンは反復で解く。CCDは関節ごとに回し、FABRIKは点を前後に動かす。ポールターゲットが曲がる向きを固定するので、結果が履歴に左右されない。コンストレイントはスタックの上から下へ動き、それぞれ influence で混ざるので、順序で結果が変わる。ドライバーはあるプロパティをほかの値から式やカーブで計算する。ドライバーで動かす補正シェイプキーは、線形ブレンドスキニングで失われた体積を取り戻す。</p>`)}`,
  };

  APP.chapter({
    id: 'rigdeep',
    num: 27,
    part: 4,
    title: { en: 'Rigging deeper: IK chains, constraints & drivers', mn: 'Rigging-ийг гүнзгийрүүлэх: IK гинж, constraint ба driver', ja: 'リギングをもっと深く：IKチェーン、コンストレイント、ドライバー' },
    lead: {
      en: 'Iterative IK (FABRIK and CCD) with pole targets, why the order of the constraint stack matters, and drivers that fix skinning with corrective shape keys.',
      mn: 'Pole target-тай давталтат IK (FABRIK ба CCD), constraint-ийн стекийн дараалал яагаад чухал вэ, засварын shape key-ээр skinning-ийг засах driver.',
      ja: 'ポールターゲットつきの反復IK（FABRIKとCCD）、コンストレイントのスタックの順序が大事な理由、補正シェイプキーでスキニングを直すドライバー。',
    },
    blurb: { en: 'FABRIK & CCD, pole targets, stack order, influence, drivers.', mn: 'FABRIK ба CCD, pole target, стекийн дараалал, influence, driver.', ja: 'FABRIKとCCD・ポール・スタックの順序・影響・ドライバー。' },
    body,
    widgets: { chainik, stack, driver },
  });
})();
