(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const clone = (m) => ({ v: m.v.map((p) => p.slice()), f: m.f.map((f) => f.slice()) });
  const centroid = (m, f) => V3.scale(f.reduce((a, i) => V3.add(a, m.v[i]), [0, 0, 0]), 1 / f.length);
  // drop vertices no face uses, and renumber
  function compact(m) {
    const used = new Map();
    m.f.forEach((f) => f.forEach((i) => used.has(i) || used.set(i, used.size)));
    const v = [];
    used.forEach((n, i) => (v[n] = m.v[i]));
    return { v, f: m.f.map((f) => f.map((i) => used.get(i))) };
  }
  // point in a screen polygon
  const inside = (pts, x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  // a click (not a drag) on the canvas
  function onClick(canvas, fn) {
    let d0 = null;
    canvas.addEventListener('pointerdown', (e) => (d0 = [e.clientX, e.clientY]));
    canvas.addEventListener('pointerup', (e) => {
      if (!d0 || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > 5) return;
      const r = canvas.getBoundingClientRect();
      fn(e.clientX - r.left, e.clientY - r.top);
    });
  }

  // ------------------------------------------------------------------ widget: Edit Mode operators rewrite the vertex and face lists
  function meshops(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'click a face to select it · drag to orbit', mn: 'тал дээр дарж сонго · чирж эргүүл', ja: '面をクリックで選択・ドラッグで回転' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 8, yaw: -0.75, pitch: 0.5, target: [0, 0, 0.3] });
    const st = { d: 0.8, t: 0.3 };
    let mesh, sel, fresh, hist, op;
    const topOf = (m) => m.f.findIndex((f) => f.every((i) => m.v[i][2] > 0.99));
    const reset = () => {
      mesh = clone(Mesh.cube(1));
      sel = topOf(mesh);
      fresh = new Set();
      hist = [];
      op = null;
    };
    reset();
    const stats = (m) => {
      const V = m.v.length, E = Mesh.edges(m).length, F = m.f.length;
      return { V, E, F, chi: V - E + F, tri: m.f.filter((f) => f.length === 3).length, quad: m.f.filter((f) => f.length === 4).length, ngon: m.f.filter((f) => f.length > 4).length };
    };
    const NAMES = {
      extrude: { en: 'Extrude (E)', mn: 'Extrude (E)', ja: '押し出し（E）' },
      inset: { en: 'Inset (I)', mn: 'Inset (I)', ja: '差し込み（I）' },
      poke: { en: 'Poke Faces', mn: 'Poke Faces', ja: '面を突く（Poke）' },
      merge: { en: 'Merge at Center (M)', mn: 'Merge at Center (M)', ja: '中心で結合（M）' },
      del: { en: 'Delete Faces (X)', mn: 'Delete Faces (X)', ja: '面を削除（X）' },
    };
    function run(kind) {
      if (sel == null || sel < 0) return (op = { kind: 'none' });
      const before = stats(mesh), m = clone(mesh), f = m.f[sel], k = f.length, n = Mesh.faceNormal(m, f), c = centroid(m, f);
      hist.push({ mesh, sel });
      const nf = new Set();
      if (kind === 'extrude' || kind === 'inset') {
        const base = m.v.length;
        f.forEach((i) => m.v.push(kind === 'extrude' ? V3.add(m.v[i], V3.scale(n, st.d)) : V3.lerp(m.v[i], c, st.t)));
        const ring = f.map((a, j) => [a, f[(j + 1) % k], base + ((j + 1) % k), base + j]);
        m.f[sel] = f.map((_, j) => base + j);
        nf.add(sel);
        ring.forEach((q) => nf.add(m.f.push(q) - 1));
        mesh = m;
      } else if (kind === 'poke') {
        const ci = m.v.push(c) - 1;
        const tris = f.map((a, j) => [a, f[(j + 1) % k], ci]);
        m.f.splice(sel, 1);
        tris.forEach((t) => nf.add(m.f.push(t) - 1));
        mesh = m;
        sel = m.f.length - 1;
      } else if (kind === 'del') {
        m.f.splice(sel, 1);
        mesh = compact(m);
        sel = null;
      } else if (kind === 'merge') {
        const keep = f[0];
        m.v[keep] = c;
        const map = (i) => (f.includes(i) ? keep : i);
        m.f.splice(sel, 1);
        m.f = m.f
          .map((g) => g.map(map).filter((i, j, a) => i !== a[(j + 1) % a.length]))
          .filter((g) => g.length >= 3);
        mesh = compact(m);
        sel = null;
      }
      fresh = nf;
      const after = stats(mesh);
      op = { kind, dV: after.V - before.V, dE: after.E - before.E, dF: after.F - before.F, k };
    }
    const r1 = UI.row(w.controls), r2 = UI.row(w.controls);
    UI.button(r1, '<kbd>E</kbd> Extrude', () => run('extrude'));
    UI.button(r1, '<kbd>I</kbd> Inset', () => run('inset'));
    UI.button(r1, 'Poke', () => run('poke'));
    UI.button(r2, '<kbd>M</kbd> Merge', () => run('merge'));
    UI.button(r2, '<kbd>X</kbd> Delete', () => run('del'));
    UI.button(r2, '<kbd>Ctrl</kbd>+<kbd>Z</kbd>', () => {
      const h = hist.pop();
      if (h) (mesh = h.mesh), (sel = h.sel), (fresh = new Set()), (op = null);
    });
    UI.button(r2, { en: 'Reset', mn: 'Эхлэл', ja: 'リセット' }, reset);
    UI.slider(w.controls, { label: { en: 'Extrude distance', mn: 'Extrude-ийн зай', ja: '押し出しの距離' }, min: -0.8, max: 1.5, step: 0.05, value: st.d, onInput: (x) => (st.d = x) });
    UI.slider(w.controls, { label: { en: 'Inset thickness', mn: 'Inset-ийн зузаан', ja: '差し込みの厚さ' }, min: 0.05, max: 0.9, step: 0.05, value: st.t, onInput: (x) => (st.t = x) });
    let pick = [];
    onClick(w.canvas, (x, y) => {
      const hit = pick.find((p) => inside(p.pts, x, y));
      if (hit) (sel = hit.i), (op = null);
    });
    let last = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      v.begin();
      v.grid(4, 1);
      v.wire(mesh, { color: 'rgba(255,255,255,.12)', width: 1 });
      const r = v.mesh(mesh, { faceColor: (i) => (i === sel ? '#ffa64d' : fresh.has(i) ? '#c9b48f' : '#8c96a2'), wireColor: 'rgba(0,0,0,.65)' });
      pick = r.faces.slice().reverse().map((F) => ({ i: F.i, pts: F.f.map((k) => r.sv[k]) }));
      const seen = new Set();
      r.faces.forEach((F) => F.f.forEach((k) => seen.add(k)));
      seen.forEach((k) => v.dot(mesh.v[k], 2.2, 'rgba(0,0,0,.8)'));
      const key = JSON.stringify([mesh.f, sel, op]);
      if (key !== last) {
        last = key;
        const s = stats(mesh);
        const d = (x) => `<b style="color:${x > 0 ? C.accent : x < 0 ? C.x : C.dim}">${x > 0 ? '+' : ''}${String(x).replace('-', '−')}</b>`;
        w.readout.innerHTML =
          `<div class="calc wrap">V ${s.V} · E ${s.E} · F ${s.F}<br>V − E + F = <b style="color:${s.chi === 2 ? C.accent : C.x}">${s.chi}</b> ${s.chi === 2 ? L({ en: '(closed, no holes)', mn: '(битүү, нүхгүй)', ja: '（閉じている・穴なし）' }) : L({ en: '(one less per hole)', mn: '(нүх бүрт нэгээр бага)', ja: '（穴1つにつき1減る）' })}</div>` +
          `<div class="calc wrap">${L({ en: 'faces', mn: 'тал', ja: '面' })}: ${s.tri} tri · ${s.quad} quad · ${s.ngon} n-gon</div>` +
          (op && op.kind !== 'none'
            ? `<div class="calc wrap">${L(NAMES[op.kind])}, k = ${op.k}: V ${d(op.dV)} · E ${d(op.dE)} · F ${d(op.dF)}</div><div class="calc wrap muted">${L(
                {
                  extrude: { en: 'A copy of the k corners, pushed along the normal, plus one side quad per edge: +k, +2k, +k.', mn: 'k булангийн хуулбарыг нормалийн дагуу түлхэж, ирмэг бүрт нэг хажуугийн quad: +k, +2k, +k.', ja: 'k個の角のコピーを法線方向に押し出し、辺ごとに側面の四角形を1つ：+k、+2k、+k。' },
                  inset: { en: 'The same lists as Extrude, but the copy shrinks inside the face instead of moving out.', mn: 'Extrude-тэй ижил жагсаалт, гэхдээ хуулбар гадагш гарахын оронд тал дотроо жижгэрнэ.', ja: 'リストの変化は押し出しと同じ。ただしコピーは外へ出ずに面の内側へ縮む。' },
                  poke: { en: 'One new vertex in the middle and a triangle fan: +1, +k, +k−1.', mn: 'Голд нэг шинэ орой ба гурвалжны сэнс: +1, +k, +k−1.', ja: '中心に頂点を1つ足して三角形の扇：+1、+k、+k−1。' },
                  merge: { en: 'k vertices become one: faces that used two of them lose a corner. V − E + F stays 2.', mn: 'k орой нэг болно: тэдгээрийн хоёрыг ашигладаг тал нэг булангаа алдана. V − E + F 2 хэвээр.', ja: 'k個の頂点が1つになり、そのうち2つを使っていた面は角を1つ失う。V − E + F は2のまま。' },
                  del: { en: 'Only the face is gone; its edges still belong to the neighbours. The mesh now has a hole, and V − E + F drops to 1.', mn: 'Зөвхөн тал устсан; ирмэгүүд нь хөршүүдэд харьяалагдсаар байна. Меш одоо нүхтэй, V − E + F 1 болж буурна.', ja: '消えたのは面だけ。辺はまだ隣の面のもの。メッシュに穴があき、V − E + F は1に下がる。' },
                }[op.kind]
              )}</div>`
            : `<div class="calc wrap muted">${sel == null || sel < 0 ? L({ en: 'No face selected: click one.', mn: 'Тал сонгоогүй: нэг дээр дар.', ja: '面が選ばれていない。クリックして選ぶ。' }) : L({ en: 'The orange face is selected. Every tool on the left is a small, exact rewrite of the vertex and face lists.', mn: 'Улбар шар тал сонгогдсон. Зүүн талын багаж бүр оройн ба талсын жагсаалтыг бага зэрэг, нарийн дахин бичнэ.', ja: 'オレンジの面が選択中。左のツールはどれも、頂点と面のリストを小さく正確に書き換える。' })}</div>`);
      }
    });
  }

  // ------------------------------------------------------------------ widget: proportional editing and its falloff curves
  const FALLOFF = {
    smooth: (t) => 3 * t * t - 2 * t * t * t,
    sphere: (t) => Math.sqrt(Math.max(0, 2 * t - t * t)),
    root: (t) => Math.sqrt(t),
    invsq: (t) => t * (2 - t),
    sharp: (t) => t * t,
    linear: (t) => t,
    constant: () => 1,
  };
  const FORM = { smooth: '3t² − 2t³', sphere: '√(2t − t²)', root: '√t', invsq: 't(2 − t)', sharp: 't²', linear: 't', constant: '1' };
  function proportional(el) {
    const w = UI.frame(el, { aspect: 1.1, hint: { en: 'click a vertex to select it · drag to orbit', mn: 'орой дээр дарж сонго · чирж эргүүл', ja: '頂点をクリックで選択・ドラッグで回転' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 8.5, yaw: -0.6, pitch: 0.55, target: [0, 0, 0.4] });
    const N = 15, SP = 0.36, H = (N - 1) / 2;
    const st = { h: 1.3, r: 1.6, fo: 'smooth', on: true };
    let si = H, sj = H;
    UI.toggle(w.controls, { label: { en: 'Proportional Editing (<kbd>O</kbd>)', mn: 'Proportional Editing (<kbd>O</kbd>)', ja: 'プロポーショナル編集（<kbd>O</kbd>）' }, value: st.on, onChange: (x) => (st.on = x) });
    UI.slider(w.controls, { label: { en: 'G Z: move the selected vertex', mn: 'G Z: сонгосон оройг хөдөлгөх', ja: 'G Z：選択頂点を動かす' }, min: -1.5, max: 2, step: 0.01, value: st.h, unit: ' m', onInput: (x) => (st.h = x) });
    UI.slider(w.controls, { label: { en: 'Proportional Size (mouse wheel)', mn: 'Proportional Size (хулганы дугуй)', ja: '影響範囲（マウスホイール）' }, min: 0.2, max: 3.5, step: 0.01, value: st.r, unit: ' m', onInput: (x) => (st.r = x) });
    UI.seg(w.controls, { label: 'Falloff', options: [['smooth', 'Smooth'], ['sphere', 'Sphere'], ['root', 'Root'], ['invsq', 'Inverse Square'], ['sharp', 'Sharp'], ['linear', 'Linear'], ['constant', 'Constant']], value: st.fo, onChange: (x) => (st.fo = x) });
    const P = (i, j) => [(i - H) * SP, (j - H) * SP];
    const fac = (i, j) => {
      if (i === si && j === sj) return 1;
      if (!st.on) return 0;
      const a = P(i, j), b = P(si, sj), d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      return d >= st.r ? 0 : FALLOFF[st.fo](1 - d / st.r);
    };
    let proj = [];
    onClick(w.canvas, (x, y) => {
      let best = null, bd = 14;
      proj.forEach((p) => {
        const d = Math.hypot(p.s.x - x, p.s.y - y);
        if (d < bd) (bd = d), (best = p);
      });
      if (best) (si = best.i), (sj = best.j);
    });
    let last = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      const ctx = v.begin();
      const Z = [];
      for (let i = 0; i < N; i++) {
        Z.push([]);
        for (let j = 0; j < N; j++) Z[i].push(fac(i, j));
      }
      const pt = (i, j) => [...P(i, j), Z[i][j] * st.h];
      // the influence circle on the ground
      const c = P(si, sj);
      if (st.on) {
        let prev = null;
        for (let k = 0; k <= 48; k++) {
          const a = (k / 48) * 2 * Math.PI, p = [c[0] + st.r * Math.cos(a), c[1] + st.r * Math.sin(a), 0];
          if (prev) v.line(prev, p, 'rgba(255,255,255,.35)', 1, [3, 4]);
          prev = p;
        }
      }
      const col = (k) => `rgba(${Math.round(140 + 115 * k)},${Math.round(150 + 16 * k)},${Math.round(162 - 85 * k)},${0.45 + 0.55 * k})`;
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          if (i + 1 < N) v.line(pt(i, j), pt(i + 1, j), col(Math.max(Z[i][j], Z[i + 1][j])), 1.2);
          if (j + 1 < N) v.line(pt(i, j), pt(i, j + 1), col(Math.max(Z[i][j], Z[i][j + 1])), 1.2);
        }
      proj = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) proj.push({ i, j, s: v.project(pt(i, j)) || { x: -99, y: -99 } });
      v.dot(pt(si, sj), 5, C.accent);
      // the falloff curve, drawn flat in a corner
      const gx = 16, gy = v.g.h - 16, gw = Math.min(150, v.g.w * 0.34), gh = 70;
      ctx.fillStyle = 'rgba(22,24,28,.85)';
      ctx.fillRect(gx - 8, gy - gh - 22, gw + 18, gh + 30);
      UI.draw.line(ctx, gx, gy, gx + gw, gy, C.grid2);
      UI.draw.line(ctx, gx, gy, gx, gy - gh, C.grid2);
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 60; k++) {
        const d = k / 60, y = st.on ? FALLOFF[st.fo](1 - d) : d === 0 ? 1 : 0;
        const X = gx + d * gw, Y = gy - y * gh;
        k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      }
      ctx.stroke();
      UI.draw.text(ctx, L({ en: 'distance / size →', mn: 'зай / хэмжээ →', ja: '距離／範囲 →' }), gx + gw, gy + 8, C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, L({ en: 'how much it follows', mn: 'хэр дагах', ja: 'ついてくる割合' }), gx, gy - gh - 12, C.dim, { size: 10 });
      const key = JSON.stringify([st, si, sj]);
      if (key !== last) {
        last = key;
        const moved = Z.flat().filter((k) => k > 0.001).length;
        const ex = st.r * 0.5, fx = st.on ? FALLOFF[st.fo](0.5) : 0;
        w.readout.innerHTML =
          `<div class="calc wrap">t = 1 − d / size &nbsp; (d = ${L({ en: 'distance to the selected vertex', mn: 'сонгосон орой хүртэлх зай', ja: '選択頂点までの距離' })})</div>` +
          `<div class="calc wrap">${st.on ? `${st.fo === 'invsq' ? 'Inverse Square' : st.fo[0].toUpperCase() + st.fo.slice(1)}: f(t) = <b>${FORM[st.fo]}</b>` : L({ en: 'off: only the selected vertex moves', mn: 'унтраастай: зөвхөн сонгосон орой хөдөлнө', ja: 'オフ：選択頂点だけが動く' })}</div>` +
          `<div class="calc wrap">${L({ en: 'each vertex moves', mn: 'орой бүр хөдлөх нь', ja: '各頂点の移動' })}: Δz = f(t) · ${f2(st.h)} m<br>d = ${f2(ex)} m → t = 0.50 → Δz = ${f2(fx * st.h)} m</div>` +
          `<div class="calc wrap">${L({ en: 'vertices that moved', mn: 'хөдөлсөн орой', ja: '動いた頂点' })}: <b>${moved}</b> / ${N * N}</div>` +
          `<div class="calc wrap muted">${L({ en: 'The same falloff curves shape sculpt brushes and weight-paint brushes: a radius and a curve from 1 in the middle to 0 at the edge.', mn: 'Ижил falloff муруй sculpt ба weight paint-ийн бийрийг хэлбэржүүлнэ: радиус ба голдоо 1, ирмэгтээ 0 болох муруй.', ja: '同じフォールオフ曲線が、スカルプトやウェイトペイントのブラシの形も決める。半径と、中心で1・端で0になる曲線。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: face orientation, flipped normals and Recalculate Outside
  const START_FLIP = [1, 4, 7, 11];
  function faceorient(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'click a face to flip it · drag to orbit', mn: 'тал дээр дарж эргүүл · чирж харагдацыг эргүүл', ja: '面をクリックで反転・ドラッグで回転' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 6.2, yaw: -0.5, pitch: 0.45, target: [0, 0, 0] });
    const base = Mesh.cylinder(10, 1, 1.6);
    let mesh, msg;
    const reset = () => {
      mesh = { v: base.v, f: base.f.map((f, i) => (START_FLIP.includes(i) ? f.slice().reverse() : f.slice())) };
      msg = null;
    };
    reset();
    const st = { mode: 'fo' };
    UI.seg(w.controls, { label: { en: 'Show', mn: 'Харуулах', ja: '表示' }, options: [['fo', { en: 'Face Orientation', mn: 'Face Orientation', ja: '面の向き' }], ['lit', { en: 'Lighting', mn: 'Гэрэлтүүлэг', ja: 'ライティング' }], ['cull', { en: 'Game engine (culling)', mn: 'Тоглоомын хөдөлгүүр (culling)', ja: 'ゲームエンジン（カリング）' }]], value: st.mode, onChange: (x) => (st.mode = x) });
    const outward = (f) => V3.dot(Mesh.faceNormal(mesh, f), V3.sub(centroid(mesh, f), [0, 0, 0])) > 0;
    const row = UI.row(w.controls);
    UI.button(row, { en: '<kbd>Shift</kbd>+<kbd>N</kbd> Recalculate Outside', mn: '<kbd>Shift</kbd>+<kbd>N</kbd> Recalculate Outside', ja: '<kbd>Shift</kbd>+<kbd>N</kbd> 外側に再計算' }, () => {
      const n = mesh.f.filter((f) => !outward(f)).length;
      mesh = { v: mesh.v, f: mesh.f.map((f) => (outward(f) ? f : f.slice().reverse())) };
      msg = { en: `${n} face${n === 1 ? '' : 's'} pointed inwards and ${n === 1 ? 'was' : 'were'} flipped back.`, mn: `${n} тал дотогш харж байсныг эргүүлж засав.`, ja: `内向きだった${n}枚の面を反転して戻した。` };
    });
    UI.button(row, { en: 'Flip some faces', mn: 'Хэдэн талыг эргүүлэх', ja: 'いくつか反転' }, () => {
      mesh = { v: mesh.v, f: mesh.f.map((f, i) => (Noise.hash3(i, Math.floor(performance.now()), 3) < 0.35 ? f.slice().reverse() : f)) };
      msg = null;
    });
    let pick = [];
    onClick(w.canvas, (x, y) => {
      const hit = pick.find((p) => inside(p.pts, x, y));
      if (!hit) return;
      mesh = { v: mesh.v, f: mesh.f.map((f, i) => (i === hit.i ? f.slice().reverse() : f)) };
      msg = null;
    });
    let last = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      v.begin();
      v.grid(3, 1);
      let r;
      if (st.mode === 'fo') r = v.mesh(mesh, { cull: false, faceColor: (i, F) => (F.front ? '#4072d9' : '#d9404f'), wireColor: 'rgba(0,0,0,.55)' });
      else if (st.mode === 'lit') r = v.mesh(mesh, { cull: false, oneSidedLight: true, faceColor: () => '#a7b0bb', wireColor: 'rgba(0,0,0,.55)' });
      else r = v.mesh(mesh, { cull: true, faceColor: () => '#a7b0bb', wireColor: 'rgba(0,0,0,.55)' });
      pick = r.faces.slice().reverse().map((F) => ({ i: F.i, pts: F.f.map((k) => r.sv[k]) }));
      // normals as short arrows from each face centre
      // (only on the faces you can see from outside)
      mesh.f.forEach((f) => {
        const c = centroid(mesh, f), n = Mesh.faceNormal(mesh, f), out = outward(f) ? n : V3.scale(n, -1);
        if (V3.dot(out, V3.sub(v.eyePos, c)) <= 0 || (st.mode === 'cull' && !outward(f))) return;
        v.line(c, V3.add(c, V3.scale(n, 0.45)), outward(f) ? C.cyan : C.x, 1.8);
        v.dot(c, 2, outward(f) ? C.cyan : C.x);
      });
      const key = JSON.stringify([mesh.f, st.mode, msg && L(msg)]);
      if (key !== last) {
        last = key;
        const bad = mesh.f.filter((f) => !outward(f)).length;
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'faces pointing inwards', mn: 'дотогш харсан тал', ja: '内向きの面' })}: <b style="color:${bad ? C.x : C.accent}">${bad}</b> / ${mesh.f.length}</div>` +
          `<div class="calc wrap">n = (b − a) × (c − a)<br>${L({ en: 'reverse the corner order → n flips', mn: 'булангийн дарааллыг урвуулбал → n эргэнэ', ja: '角の順番を逆にする → n が反転' })}</div>` +
          (msg ? `<div class="calc wrap">${L(msg)}</div>` : '') +
          `<div class="calc wrap muted">${L(
            {
              fo: { en: 'Blue: you are looking at the front of a face. Red: at its back. From outside, a closed mesh should be all blue.', mn: 'Цэнхэр: талсын урд талыг харж байна. Улаан: ар талыг. Битүү мешийг гаднаас харахад бүгд цэнхэр байх ёстой.', ja: '青：面の表を見ている。赤：裏を見ている。閉じたメッシュを外から見たら、全部青のはず。' },
              lit: { en: 'Lighting uses the normal. A flipped face thinks the light is behind it and goes dark, and smooth shading smears that darkness onto its neighbours.', mn: 'Гэрэлтүүлэг нормалийг ашиглана. Эргэсэн тал гэрлийг ард нь байна гэж бодож харанхуй болох ба smooth shading тэр харанхуйг хөршүүд рүү нь түрхэнэ.', ja: 'ライティングは法線を使う。反転した面は光が裏にあると思って暗くなり、スムーズシェードはその暗さを隣の面にまでにじませる。' },
              cull: { en: 'Game engines skip back faces (chapter 7). Flipped faces vanish, and you see into the object.', mn: 'Тоглоомын хөдөлгүүр арын талыг алгасдаг (7-р бүлэг). Эргэсэн тал алга болж, объект дотор харагдана.', ja: 'ゲームエンジンは裏面を描かない（第7章）。反転した面は消え、物体の中が見える。' },
            }[st.mode]
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: flat, smooth and smooth-by-angle normals
  // a solid of revolution from rings of (radius, z), with caps
  function lathe(seg, rings) {
    const v = [], f = [];
    rings.forEach(([r, z]) => {
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * 2 * Math.PI + Math.PI / seg;
        v.push([r * Math.cos(a), r * Math.sin(a), z]);
      }
    });
    for (let k = 0; k + 1 < rings.length; k++)
      for (let j = 0; j < seg; j++) {
        const a = k * seg + j, b = k * seg + ((j + 1) % seg);
        f.push([a, b, b + seg, a + seg]);
      }
    f.push(Array.from({ length: seg }, (_, j) => seg - 1 - j));
    const top = (rings.length - 1) * seg;
    f.push(Array.from({ length: seg }, (_, j) => top + j));
    return { v, f };
  }
  function autosmooth(el) {
    const w = UI.frame(el, { aspect: 1.1, hint: { en: 'drag to orbit', mn: 'чирж эргүүл', ja: 'ドラッグで回転' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 5.4, yaw: -0.6, pitch: 0.5, target: [0, 0, 0] });
    const st = { mode: 'angle', ang: 30, seg: 12, shape: 'cyl', show: false };
    UI.seg(w.controls, { label: { en: 'Shading', mn: 'Сүүдэрлэлт', ja: 'シェーディング' }, options: [['flat', 'Shade Flat'], ['smooth', 'Shade Smooth'], ['angle', 'Smooth by Angle']], value: st.mode, onChange: (x) => (st.mode = x) });
    UI.slider(w.controls, { label: 'Angle', min: 0, max: 180, step: 1, digits: 0, unit: '°', value: st.ang, onInput: (x) => (st.ang = x) });
    UI.seg(w.controls, { label: { en: 'Shape', mn: 'Хэлбэр', ja: '形' }, options: [['cyl', { en: 'Cylinder', mn: 'Цилиндр', ja: '円柱' }], ['bev', { en: 'Bevelled cylinder', mn: 'Ирмэгийг налуулсан цилиндр', ja: 'ベベルした円柱' }]], value: st.shape, onChange: (x) => (st.shape = x) });
    UI.slider(w.controls, { label: { en: 'Segments', mn: 'Сегмент', ja: '分割数' }, min: 4, max: 32, step: 1, digits: 0, value: st.seg, onInput: (x) => (st.seg = x) });
    UI.toggle(w.controls, { label: { en: 'Show corner normals', mn: 'Булангийн нормалийг харуулах', ja: '角の法線を表示' }, value: st.show, onChange: (x) => (st.show = x) });
    let mesh = null, mkey = '', R = null;
    const build = () => {
      const k = st.shape + st.seg;
      if (k === mkey) return;
      mkey = k;
      const b = 0.12;
      mesh = lathe(st.seg, st.shape === 'cyl' ? [[1, -0.8], [1, 0.8]] : [[1 - b, -0.8], [1, -0.8 + b * 0.6], [1, 0.8 - b * 0.6], [1 - b, 0.8]]);
    };
    // corner normal of face fi at vertex vi: the average of the neighbouring face normals that are within the angle
    const cornerNormals = () => {
      const fn = mesh.f.map((f) => Mesh.faceNormal(mesh, f)), vf = mesh.v.map(() => []);
      mesh.f.forEach((f, i) => f.forEach((k) => vf[k].push(i)));
      const cos = Math.cos(st.ang * DEG), map = new Map();
      let sharp = 0;
      mesh.f.forEach((f, fi) =>
        f.forEach((k) => {
          let n = [0, 0, 0];
          if (st.mode === 'flat') n = fn[fi];
          else
            vf[k].forEach((g) => {
              if (st.mode === 'smooth' || V3.dot(fn[fi], fn[g]) >= cos - 1e-9) n = V3.add(n, fn[g]);
            });
          map.set(fi * 100000 + k, V3.norm(n));
        })
      );
      Mesh.edges(mesh).forEach(([a, b]) => {
        const fs = vf[a].filter((g) => vf[b].includes(g));
        if (fs.length === 2 && V3.dot(fn[fs[0]], fn[fs[1]]) < cos - 1e-9) sharp++;
      });
      return { map, sharp, fn };
    };
    let last = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      const ctx = v.begin();
      v.grid(3, 1);
      build();
      const cn = cornerNormals();
      const g = v.g, W = Math.round(g.w), H = Math.round(g.h);
      if (!R) R = new Raster(W, H);
      else R.resize(W, H);
      R.clear(0, 0, 0, 0);
      const Lt = v.light, E = V3.norm(V3.sub(v.eyePos, v.target)), Hh = V3.norm(V3.add(Lt, E));
      Raster.drawMesh(
        R,
        mesh,
        v.vp,
        (vi, fi) => cn.map.get(fi * 100000 + vi),
        (a) => {
          const n = V3.norm([a[0], a[1], a[2]]), d = Math.max(0, V3.dot(n, Lt)), s = Math.pow(Math.max(0, V3.dot(n, Hh)), 40) * 0.55;
          const k = 0.22 + 0.78 * d;
          return [Math.min(255, 175 * k + 255 * s), Math.min(255, 182 * k + 255 * s), Math.min(255, 192 * k + 255 * s)];
        },
        { cull: true }
      );
      R.present(ctx, 0, 0, g.w, g.h, true);
      if (st.show)
        mesh.f.forEach((f, fi) =>
          f.forEach((k) => {
            const p = V3.lerp(mesh.v[k], centroid(mesh, f), 0.12), n = cn.map.get(fi * 100000 + k);
            if (V3.dot(n, V3.sub(v.eyePos, p)) > 0) v.line(p, V3.add(p, V3.scale(n, 0.3)), C.cyan, 1);
          })
        );
      const key = JSON.stringify(st);
      if (key !== last) {
        last = key;
        const side = 360 / st.seg;
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'angle between side faces', mn: 'хажуугийн талсуудын хоорондох өнцөг', ja: '側面どうしの角度' })}: 360° / ${st.seg} = <b>${UI.f(side, 1)}°</b><br>${L({ en: 'side to cap', mn: 'хажуу ба таг', ja: '側面とふた' })}: <b>${st.shape === 'cyl' ? '90°' : '≈ 45° + 45°'}</b></div>` +
          `<div class="calc wrap">${st.mode === 'flat' ? L({ en: 'each corner uses its own face normal: every face is flat', mn: 'булан бүр өөрийн талсын нормалийг ашиглана: тал бүр хавтгай', ja: '各角は自分の面の法線：どの面も平ら' }) : st.mode === 'smooth' ? L({ en: 'each corner averages all faces around the vertex', mn: 'булан бүр оройн эргэн тойрны бүх талсыг дундажлана', ja: '各角は頂点まわりの全面を平均' }) : L({ en: `each corner averages only faces within ${st.ang}° of its own`, mn: `булан бүр өөрийнхөөсөө ${st.ang}°-аас бага зөрүүтэй талсыг л дундажлана`, ja: `各角は自分の面と${st.ang}°以内の面だけを平均` })}</div>` +
          `<div class="calc wrap">${L({ en: 'edges drawn sharp', mn: 'хурц зурагдах ирмэг', ja: 'シャープに描かれる辺' })}: <b>${st.mode === 'flat' ? Mesh.edges(mesh).length : cn.sharp}</b> / ${Mesh.edges(mesh).length}</div>` +
          `<div class="calc wrap muted">${st.mode === 'smooth' ? L({ en: 'Smooth everywhere: the caps get a dark, bent gradient, because their corners also average in the side faces at 90°.', mn: 'Хаа сайгүй зөөлөн: таг харанхуй, муруй градиенттай болно, учир нь булангууд нь 90°-ын хажуугийн талсыг бас дундажилдаг.', ja: '全部スムーズ：ふたに暗く曲がったグラデーションが出る。角が90°の側面まで平均してしまうから。' }) : st.mode === 'angle' ? L({ en: 'Below the angle: smooth. Above it: a hard edge. The curved side looks round and the caps stay flat.', mn: 'Өнцгөөс бага: зөөлөн. Их: хурц ирмэг. Муруй хажуу бөөрөнхий харагдаж, таг хавтгай хэвээр.', ja: '角度より小さければスムーズ、大きければ硬い辺。曲がった側面は丸く、ふたは平らなまま。' }) : L({ en: 'Flat: the facets show. That is honest, but a 12-sided cylinder looks like a 12-sided prism.', mn: 'Хавтгай: талсууд харагдана. Энэ үнэн ч 12 талт цилиндр 12 талт призм шиг харагдана.', ja: 'フラット：面がそのまま見える。正直だが、12角の円柱は12角柱に見える。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Edit Mode tools rewrite the lists</h2>
<p>Chapter 2 showed that a mesh is two lists: vertex positions, and faces that list vertex numbers. Every Edit Mode tool is a small, exact rewrite of those lists. Knowing what each one adds makes modelling far less mysterious, and it explains why some meshes end up full of n-gons or holes.</p>
<ul><li><strong>Extrude</strong> (<kbd>E</kbd>) copies the k corners of a face, moves the copies along the normal, and adds one quad per edge to join old and new: +k vertices, +2k edges, +k faces.</li>
<li><strong>Inset</strong> (<kbd>I</kbd>) makes the same new lists, but the copies shrink towards the centre and stay in the face’s plane. Inset then Extrude is how you add a panel, a window or a button.</li>
<li><strong>Poke</strong> adds one vertex in the middle and replaces the face with a fan of triangles.</li>
<li><strong>Merge</strong> (<kbd>M</kbd>) turns several vertices into one. Faces that used two of them lose a corner and can collapse.</li>
<li><strong>Delete</strong> (<kbd>X</kbd>) can remove vertices, edges or only faces. Removing only a face leaves a hole.</li></ul>
<p>A quick health check is Euler’s formula from chapter 2: for a closed mesh with no holes, V − E + F = 2. Every hole lowers it by one. Tools that build geometry (Extrude, Inset, Poke, Merge) keep it at 2; a stray Delete does not.</p>
<div data-w="meshops"></div>
${box('try', 'en', `<ul><li>Extrude the top face, select the new top, and Extrude again: each time V +4, E +8, F +4.</li>
<li>Inset, then Extrude with a <em>negative</em> distance: you have cut a recess into the face, the classic way to model a panel.</li>
<li>Select a side face and press <b>Merge</b>: the four corners collapse into one point and the cube becomes a pyramid. V − E + F stays 2.</li>
<li>Press <b>Delete</b>: the formula drops to 1. A hole like this breaks Solidify, booleans and 3D printing.</li></ul>`)}

<h2>Proportional editing: moving a neighbourhood</h2>
<p>Moving one vertex of a dense mesh makes a spike. With <strong>Proportional Editing</strong> (<kbd>O</kbd>) on, the vertices around it follow, less and less with distance. For each vertex, Blender computes t = 1 − d / size, where d is its distance to the selection, puts t through a <strong>falloff curve</strong> f, and moves the vertex by f(t) times the full move. Vertices farther away than the size do not move at all. You change the size with the mouse wheel during the move.</p>
<div data-w="proportional"></div>
${box('try', 'en', `<ul><li>Compare <b>Smooth</b>, <b>Sphere</b> and <b>Sharp</b> at the same size: a gentle hill, a dome, and a spike with a wide base.</li>
<li><b>Constant</b> lifts everything inside the circle by the full amount: a mesa with a cliff edge.</li>
<li>Click another vertex near the edge of the grid: the circle is cut off, and only the vertices inside move.</li></ul>`)}

<h2>Which side is out? Normals in practice</h2>
<p>A face’s normal comes from the order of its corners (chapter 7): n = (b − a) × (c − a). Reverse the order and the normal flips. Meshes from imports, mirroring with negative scale, or careless Extrude often end up with some faces pointing inwards. You cannot see it in plain solid view, but it shows up everywhere else:</p>
<ul><li><strong>Lighting</strong> uses the normal, so a flipped face goes dark, and with smooth shading the dark smears onto the faces around it.</li>
<li><strong>Game engines</strong> skip faces seen from the back (back-face culling, chapter 7), so flipped faces vanish and you look into the object.</li>
<li>Modifiers such as Solidify and Bevel, booleans and 3D-print exporters all depend on knowing which side is outside.</li></ul>
<p>Turn on the <strong>Face Orientation</strong> overlay: blue means you see a face’s front, red its back. From outside, a closed mesh should be all blue. <strong>Recalculate Outside</strong> (<kbd>Shift</kbd>+<kbd>N</kbd>) makes every face point away from the inside.</p>
<div data-w="faceorient"></div>
${box('try', 'en', `<ul><li>In <b>Face Orientation</b>, orbit around: the red faces are the flipped ones. Click one to flip it back.</li>
<li>Switch to <b>Game engine</b>: the flipped faces vanish and you can see the inside of the far wall.</li>
<li>Press <b>Recalculate Outside</b>: everything turns blue, and the cyan normal arrows all point out.</li></ul>`)}

<h2>Smooth, flat and the angle in between</h2>
<p>Shading reads a normal at each <em>corner</em> of each face (chapter 7). <strong>Shade Flat</strong> gives every corner its face’s own normal, so the facets show. <strong>Shade Smooth</strong> gives every corner the average of all the faces around that vertex. That makes a cylinder look round, but it also bends the light across the 90° edge between the side and the cap, and the cap fills with a dark gradient.</p>
<p><strong>Smooth by Angle</strong> (the old “Auto Smooth”) averages only the faces whose normals are within a set angle of the corner’s own face. Gentle bends are smoothed and sharp edges stay sharp. The same corner can have different normals in different faces: these are <strong>split normals</strong>. A small bevel on the hard edges, plus the <strong>Weighted Normal</strong> modifier, gives the clean, crisp look of hard-surface models.</p>
<div data-w="autosmooth"></div>
${box('try', 'en', `<ul><li>Choose <b>Shade Smooth</b>: the side is round, but the caps look dented. Switch to <b>Smooth by Angle</b> at 30°: the caps go flat again.</li>
<li>Lower the angle below 360° / Segments (30° at 12 segments): now the sides go faceted too. Raise Segments and they turn smooth again.</li>
<li>Choose <b>Bevelled cylinder</b> with Smooth by Angle at 50°: the narrow 45° bevels catch a highlight, the look of a real machined edge.</li>
<li>Turn on <b>Show corner normals</b>: at a sharp edge, one vertex carries two different normals.</li></ul>`)}

<h2>A clean-mesh checklist</h2>
<ul><li><strong>Quads where it bends.</strong> Subdivision and deformation like quads (chapter {{#modeling}}). N-gons are fine on flat, rigid areas; triangles are fine in finished game models.</li>
<li><strong>No doubles.</strong> Two vertices at the same place (often after mirroring or joining) look fine but break smoothing. <em>Mesh ▸ Clean Up ▸ Merge by Distance</em>.</li>
<li><strong>Manifold.</strong> Every edge should have exactly two faces. <em>Select ▸ Select All by Trait ▸ Non Manifold</em> finds holes, inner faces and edges shared by three faces.</li>
<li><strong>Normals out.</strong> Face Orientation all blue, or <kbd>Shift</kbd>+<kbd>N</kbd>.</li>
<li><strong>Scale applied</strong> (chapter {{#blender}}) before modifiers and physics.</li></ul>
${box('blender', 'en', `<ul><li><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> vertex / edge / face select. <kbd>Alt</kbd>+click selects a loop. <kbd>L</kbd> selects everything connected under the mouse.</li>
<li><kbd>E</kbd> Extrude, <kbd>I</kbd> Inset (press <kbd>I</kbd> twice for each face separately), <kbd>Ctrl</kbd>+<kbd>B</kbd> Bevel, <kbd>Ctrl</kbd>+<kbd>R</kbd> Loop Cut, <kbd>K</kbd> Knife, <kbd>M</kbd> Merge, <kbd>X</kbd> Delete menu, <kbd>F</kbd> fills a face between selected edges.</li>
<li><kbd>O</kbd> toggles Proportional Editing; the falloff is in the header next to it. Turn on <b>Connected Only</b> so it does not grab nearby but separate parts.</li>
<li>Overlays menu ▸ <b>Face Orientation</b>; <b>Statistics</b> shows V/E/F counts. Normals can be drawn in the Edit Mode overlays.</li>
<li><kbd>Shift</kbd>+<kbd>N</kbd> Recalculate Outside; <kbd>Alt</kbd>+<kbd>N</kbd> is the whole Normals menu (Flip, Set from Faces…).</li>
<li>Right-click ▸ <b>Shade Smooth</b>, <b>Shade Auto Smooth</b> (adds the Smooth by Angle modifier) or <b>Shade Flat</b>. Edges can also be marked sharp by hand: <em>Edge ▸ Mark Sharp</em>.</li></ul>`)}
${box('key', 'en', `<p>Edit Mode tools are exact edits of the vertex and face lists: Extrude and Inset add k vertices, 2k edges and k faces, and V − E + F = 2 says the mesh is still closed. Proportional editing moves neighbours by a falloff curve f(1 − d/size). A normal comes from the corner order, so flipped faces show as red in Face Orientation, go dark in lighting and vanish in game engines; Recalculate Outside fixes them. Smooth shading averages corner normals; Smooth by Angle averages only faces within an angle, so curves look round and hard edges stay sharp.</p>`)}`,

    mn: `
<h2>Edit Mode-ийн багажууд жагсаалтыг дахин бичнэ</h2>
<p>2-р бүлэгт меш бол хоёр жагсаалт гэдгийг харсан: оройн байрлал ба оройн дугаарыг жагсаасан тал. Edit Mode-ийн багаж бүр эдгээр жагсаалтыг бага зэрэг, нарийн дахин бичдэг. Тус бүр юу нэмдгийг мэдвэл загварчлал хамаагүй ойлгомжтой болж, яагаад зарим меш n-gon эсвэл нүхээр дүүрдгийг тайлбарлана.</p>
<ul><li><strong>Extrude</strong> (<kbd>E</kbd>) талсын k булангийн хуулбарыг нормалийн дагуу хөдөлгөж, хуучин шинийг холбох ирмэг бүрт нэг quad нэмнэ: +k орой, +2k ирмэг, +k тал.</li>
<li><strong>Inset</strong> (<kbd>I</kbd>) ижил шинэ жагсаалт үүсгэх ч хуулбарууд төв рүү жижгэрч талсын хавтгайд үлдэнэ. Inset дараа нь Extrude бол самбар, цонх, товч нэмэх арга.</li>
<li><strong>Poke</strong> голд нэг орой нэмж, талыг гурвалжны сэнсээр солино.</li>
<li><strong>Merge</strong> (<kbd>M</kbd>) хэд хэдэн оройг нэг болгоно. Тэдгээрийн хоёрыг ашигладаг тал нэг булангаа алдаж нурж болно.</li>
<li><strong>Delete</strong> (<kbd>X</kbd>) орой, ирмэг эсвэл зөвхөн тал устгаж чадна. Зөвхөн тал устгавал нүх үлдэнэ.</li></ul>
<p>Хурдан эрүүл мэндийн шалгалт бол 2-р бүлгийн Эйлерийн томьёо: нүхгүй битүү мешид V − E + F = 2. Нүх бүр нэгээр бууруулна. Геометри бүтээдэг багажууд (Extrude, Inset, Poke, Merge) 2-ыг хадгална; санамсаргүй Delete хадгалахгүй.</p>
<div data-w="meshops"></div>
${box('try', 'mn', `<ul><li>Дээд талыг Extrude хийж, шинэ дээд талыг сонгоод дахин Extrude хий: удаа бүр V +4, E +8, F +4.</li>
<li>Inset, дараа нь <em>сөрөг</em> зайтай Extrude: талд хонхор зүсч, самбар загварчлах сонгодог аргыг хийлээ.</li>
<li>Хажуугийн тал сонгоод <b>Merge</b> дар: дөрвөн булан нэг цэг болж, куб пирамид болно. V − E + F 2 хэвээр.</li>
<li><b>Delete</b> дар: томьёо 1 болж буурна. Ийм нүх Solidify, boolean, 3D хэвлэлийг эвддэг.</li></ul>`)}

<h2>Proportional editing: хөршийг хамт хөдөлгөх</h2>
<p>Нягт мешийн нэг оройг хөдөлгөхөд шовх гарна. <strong>Proportional Editing</strong> (<kbd>O</kbd>) асаалттай үед эргэн тойрны орой зайнаас хамаарч улам бага дагана. Орой бүрт Blender t = 1 − d / size тооцно (d бол сонголт хүртэлх зай), t-г <strong>falloff муруй</strong> f-ээр дамжуулж, оройг бүтэн шилжилтийн f(t) дахин хөдөлгөнө. Хэмжээнээс хол орой огт хөдлөхгүй. Хөдөлгөх үедээ хулганы дугуйгаар хэмжээг өөрчилнө.</p>
<div data-w="proportional"></div>
${box('try', 'mn', `<ul><li>Ижил хэмжээтэйгээр <b>Smooth</b>, <b>Sphere</b>, <b>Sharp</b>-ыг харьцуул: зөөлөн толгод, бөмбөгөр, өргөн суурьтай шовх.</li>
<li><b>Constant</b> тойрог доторх бүгдийг бүтэн хэмжээгээр өргөнө: хадан ирмэгтэй тэгш оройт уул.</li>
<li>Торны ирмэгт ойр өөр орой дээр дар: тойрог тасарч, зөвхөн доторх орой хөдөлнө.</li></ul>`)}

<h2>Аль тал нь гадна вэ? Нормаль практикт</h2>
<p>Талсын нормаль булангийн дарааллаас гарна (7-р бүлэг): n = (b − a) × (c − a). Дарааллыг урвуулбал нормаль эргэнэ. Импортлосон, сөрөг масштабаар толин тусгасан, эсвэл хайхрамжгүй Extrude хийсэн мешид зарим тал дотогш хардаг. Энгийн solid харагдацад харагдахгүй ч бусад газар хаа сайгүй илэрнэ:</p>
<ul><li><strong>Гэрэлтүүлэг</strong> нормалийг ашигладаг тул эргэсэн тал харанхуй болж, smooth shading-тэй үед харанхуй нь эргэн тойрны тал руу түрхэгдэнэ.</li>
<li><strong>Тоглоомын хөдөлгүүр</strong> араас харагдах талыг алгасдаг (back-face culling, 7-р бүлэг) тул эргэсэн тал алга болж объект дотор харагдана.</li>
<li>Solidify, Bevel зэрэг модификатор, boolean, 3D хэвлэлийн экспорт бүгд аль тал нь гадна болохыг мэдэхээс хамаарна.</li></ul>
<p><strong>Face Orientation</strong> overlay-г асаа: цэнхэр нь талсын урд талыг, улаан нь ар талыг харж байна гэсэн үг. Битүү мешийг гаднаас харахад бүгд цэнхэр байх ёстой. <strong>Recalculate Outside</strong> (<kbd>Shift</kbd>+<kbd>N</kbd>) тал бүрийг дотроос холдох зүг рүү харуулна.</p>
<div data-w="faceorient"></div>
${box('try', 'mn', `<ul><li><b>Face Orientation</b>-д тойрон эргэ: улаан тал бол эргэсэн тал. Нэг дээр дарж буцааж эргүүл.</li>
<li><b>Тоглоомын хөдөлгүүр</b> руу шилж: эргэсэн тал алга болж, цаад хананы дотор тал харагдана.</li>
<li><b>Recalculate Outside</b> дар: бүгд цэнхэр болж, цэнхэр нормалийн сум бүгд гадагш заана.</li></ul>`)}

<h2>Зөөлөн, хавтгай, тэдгээрийн хоорондох өнцөг</h2>
<p>Сүүдэрлэлт тал бүрийн <em>булан</em> бүр дээр нормаль уншдаг (7-р бүлэг). <strong>Shade Flat</strong> булан бүрт өөрийн талсын нормалийг өгөх тул талсууд харагдана. <strong>Shade Smooth</strong> булан бүрт тэр оройг тойрсон бүх талсын дунджийг өгнө. Ингэснээр цилиндр бөөрөнхий харагдах ч хажуу ба тагны хоорондох 90°-ын ирмэгээр гэрлийг нугалж, таг харанхуй градиентаар дүүрнэ.</p>
<p><strong>Smooth by Angle</strong> (хуучин «Auto Smooth») зөвхөн нормаль нь булангийн өөрийн талсаас тогтоосон өнцгөөс бага зөрүүтэй талсуудыг дундажлана. Зөөлөн нугалаа зөөлөрч, хурц ирмэг хурц хэвээр үлдэнэ. Нэг булан өөр өөр талд өөр нормальтай байж болно: эдгээр нь <strong>split normal</strong>. Хурц ирмэг дээр жижиг bevel, мөн <strong>Weighted Normal</strong> модификатор хатуу гадаргуутай загварын цэвэр, тод харагдацыг өгнө.</p>
<div data-w="autosmooth"></div>
${box('try', 'mn', `<ul><li><b>Shade Smooth</b>-ыг сонго: хажуу бөөрөнхий ч таг хонхойсон мэт. 30°-тай <b>Smooth by Angle</b> руу шилж: таг дахин хавтгай болно.</li>
<li>Өнцгийг 360° / Segments-ээс бага болго (12 сегментэд 30°): одоо хажуу ч талсууд болно. Segments-ийг нэмбэл дахин зөөлөрнө.</li>
<li>50°-ын Smooth by Angle-тэй <b>Ирмэгийг налуулсан цилиндр</b> сонго: нарийн 45°-ын bevel гэрэл барьж, жинхэнэ боловсруулсан ирмэг шиг харагдана.</li>
<li><b>Булангийн нормалийг харуулах</b>-ыг асаа: хурц ирмэг дээр нэг орой хоёр өөр нормаль агуулна.</li></ul>`)}

<h2>Цэвэр мешийн шалгах жагсаалт</h2>
<ul><li><strong>Нугардаг газар quad.</strong> Subdivision ба хэв гажилт quad-д дуртай ({{#modeling}}-р бүлэг). N-gon хавтгай, хатуу хэсэгт зүгээр; гурвалжин дууссан тоглоомын загварт зүгээр.</li>
<li><strong>Давхар оройгүй.</strong> Нэг газар байгаа хоёр орой (ихэвчлэн толин тусгал, нэгтгэлийн дараа) зүгээр харагдах ч зөөлрүүлэлтийг эвддэг. <em>Mesh ▸ Clean Up ▸ Merge by Distance</em>.</li>
<li><strong>Manifold.</strong> Ирмэг бүр яг хоёр талтай байх ёстой. <em>Select ▸ Select All by Trait ▸ Non Manifold</em> нүх, дотоод тал, гурван талд хуваалцсан ирмэгийг олно.</li>
<li><strong>Нормаль гадагш.</strong> Face Orientation бүгд цэнхэр, эсвэл <kbd>Shift</kbd>+<kbd>N</kbd>.</li>
<li><strong>Масштаб хэрэгжсэн</strong> ({{#blender}}-р бүлэг), модификатор, физикээс өмнө.</li></ul>
${box('blender', 'mn', `<ul><li><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> орой / ирмэг / тал сонголт. <kbd>Alt</kbd>+дарах гогцоо сонгоно. <kbd>L</kbd> хулганы доорх холбоотой бүгдийг сонгоно.</li>
<li><kbd>E</kbd> Extrude, <kbd>I</kbd> Inset (тал тус бүрээр хийх бол <kbd>I</kbd>-г хоёр дар), <kbd>Ctrl</kbd>+<kbd>B</kbd> Bevel, <kbd>Ctrl</kbd>+<kbd>R</kbd> Loop Cut, <kbd>K</kbd> Knife, <kbd>M</kbd> Merge, <kbd>X</kbd> Delete цэс, <kbd>F</kbd> сонгосон ирмэгийн хооронд тал бөглөнө.</li>
<li><kbd>O</kbd> Proportional Editing-ийг сэлгэнэ; falloff хажууд нь толгой хэсэгт байна. Ойр ч тусдаа хэсгийг барихгүйн тулд <b>Connected Only</b>-г асаа.</li>
<li>Overlays цэс ▸ <b>Face Orientation</b>; <b>Statistics</b> V/E/F тоог харуулна. Нормалийг Edit Mode-ийн overlay-д зурж болно.</li>
<li><kbd>Shift</kbd>+<kbd>N</kbd> Recalculate Outside; <kbd>Alt</kbd>+<kbd>N</kbd> бол Normals цэс бүхэлдээ (Flip, Set from Faces…).</li>
<li>Баруун товч ▸ <b>Shade Smooth</b>, <b>Shade Auto Smooth</b> (Smooth by Angle модификатор нэмнэ) эсвэл <b>Shade Flat</b>. Ирмэгийг гараар хурц гэж тэмдэглэж болно: <em>Edge ▸ Mark Sharp</em>.</li></ul>`)}
${box('key', 'mn', `<p>Edit Mode-ийн багажууд оройн ба талсын жагсаалтын нарийн засвар: Extrude, Inset k орой, 2k ирмэг, k тал нэмэх ба V − E + F = 2 меш битүү хэвээр гэдгийг хэлнэ. Proportional editing хөршүүдийг f(1 − d/size) falloff муруйгаар хөдөлгөнө. Нормаль булангийн дарааллаас гарах тул эргэсэн тал Face Orientation-д улаан, гэрэлтүүлэгт харанхуй, тоглоомын хөдөлгүүрт алга болно; Recalculate Outside засна. Smooth shading булангийн нормалийг дундажлана; Smooth by Angle зөвхөн өнцөг доторх талсыг дундажлах тул муруй бөөрөнхий, хурц ирмэг хурц үлдэнэ.</p>`)}`,

    ja: `
<h2>編集モードのツールはリストを書き換える</h2>
<p>第2章で、メッシュは2つのリストだと見ました。頂点の位置と、頂点の番号を並べた面です。編集モードのツールはどれも、このリストを小さく正確に書き換えます。それぞれが何を足すかを知れば、モデリングはぐっとわかりやすくなり、メッシュがなぜNゴンや穴だらけになるのかもわかります。</p>
<ul><li><strong>押し出し</strong>（<kbd>E</kbd>）は面のk個の角をコピーして法線方向に動かし、新旧をつなぐ四角形を辺ごとに1つ足します：頂点 +k、辺 +2k、面 +k。</li>
<li><strong>差し込み</strong>（<kbd>I</kbd>）も同じ新しいリストを作りますが、コピーは中心へ縮み、面の平面にとどまります。差し込みのあと押し出し、がパネルや窓やボタンを作る方法です。</li>
<li><strong>Poke</strong> は中心に頂点を1つ足し、面を三角形の扇に置き換えます。</li>
<li><strong>結合</strong>（<kbd>M</kbd>）は複数の頂点を1つにします。そのうち2つを使っていた面は角を1つ失い、つぶれることもあります。</li>
<li><strong>削除</strong>（<kbd>X</kbd>）は頂点、辺、または面だけを消せます。面だけを消すと穴が残ります。</li></ul>
<p>手早い健康診断が、第2章のオイラーの公式です。穴のない閉じたメッシュでは V − E + F = 2。穴が1つあくごとに1減ります。形を作るツール（押し出し、差し込み、Poke、結合）は2を保ちますが、うっかりの削除は保ちません。</p>
<div data-w="meshops"></div>
${box('try', 'ja', `<ul><li>上の面を押し出し、新しい上の面を選んでもう一度押し出し：毎回 V +4、E +8、F +4。</li>
<li>差し込んでから<em>マイナス</em>の距離で押し出すと、面にくぼみができます。パネルをモデリングする定番の方法です。</li>
<li>側面を選んで<b>結合</b>：4つの角が1点にまとまり、立方体はピラミッドに。V − E + F は2のまま。</li>
<li><b>削除</b>すると、公式は1に下がります。こんな穴はソリッド化、ブーリアン、3Dプリントを壊します。</li></ul>`)}

<h2>プロポーショナル編集：まわりごと動かす</h2>
<p>細かいメッシュの頂点を1つ動かすと、トゲができます。<strong>プロポーショナル編集</strong>（<kbd>O</kbd>）をオンにすると、まわりの頂点が距離に応じて少しずつついてきます。各頂点について、Blenderは t = 1 − d / 範囲 を計算し（d は選択部分までの距離）、t を<strong>フォールオフ曲線</strong> f に通して、移動量の f(t) 倍だけ動かします。範囲より遠い頂点はまったく動きません。範囲は移動中にマウスホイールで変えられます。</p>
<div data-w="proportional"></div>
${box('try', 'ja', `<ul><li>同じ範囲で <b>Smooth</b>、<b>Sphere</b>、<b>Sharp</b> を比べると、なだらかな丘、ドーム、すそ野の広いトゲ。</li>
<li><b>Constant</b> は円の中を全部同じだけ持ち上げます。崖のふちのある台地。</li>
<li>グリッドの端に近い別の頂点をクリックすると、円が途中で切れ、中にある頂点だけが動きます。</li></ul>`)}

<h2>どちらが外？実際の法線</h2>
<p>面の法線は角の順番から決まります（第7章）：n = (b − a) × (c − a)。順番を逆にすると法線は反転します。インポートしたメッシュ、マイナスのスケールでのミラー、雑な押し出しのあとでは、内向きの面がよく混ざります。ふつうのソリッド表示では見えませんが、ほかのあらゆる場面で表に出ます：</p>
<ul><li><strong>ライティング</strong>は法線を使うので、反転した面は暗くなり、スムーズシェードだと暗さがまわりの面にまでにじみます。</li>
<li><strong>ゲームエンジン</strong>は裏から見た面を描きません（裏面カリング、第7章）。反転した面は消え、物体の中が見えてしまいます。</li>
<li>ソリッド化やベベルなどのモディファイアー、ブーリアン、3Dプリント用の書き出しも、どちらが外かを知っていることが前提です。</li></ul>
<p><strong>面の向き</strong>オーバーレイをオンにしましょう。青は面の表、赤は裏を見ているという意味です。閉じたメッシュを外から見たら、全部青のはずです。<strong>外側に再計算</strong>（<kbd>Shift</kbd>+<kbd>N</kbd>）で、すべての面が内側から離れる向きになります。</p>
<div data-w="faceorient"></div>
${box('try', 'ja', `<ul><li><b>面の向き</b>でぐるっと回ると、赤い面が反転した面です。クリックで元に戻せます。</li>
<li><b>ゲームエンジン</b>に切り替えると、反転した面が消え、奥の壁の内側が見えます。</li>
<li><b>外側に再計算</b>を押すと全部青になり、シアンの法線の矢印がすべて外を向きます。</li></ul>`)}

<h2>スムーズ、フラット、そしてその間の角度</h2>
<p>シェーディングは、各面の各<em>角</em>で法線を読みます（第7章）。<strong>フラットシェード</strong>はどの角にもその面自身の法線を与えるので、面がそのまま見えます。<strong>スムーズシェード</strong>はどの角にも、その頂点を囲むすべての面の平均を与えます。これで円柱は丸く見えますが、側面とふたの間の90°の辺でも光を曲げてしまい、ふたが暗いグラデーションで埋まります。</p>
<p><strong>角度でスムーズ</strong>（以前の「自動スムーズ」）は、角の属する面と法線の角度が設定値以内の面だけを平均します。ゆるい曲がりはなめらかに、鋭い辺は鋭いままです。同じ角が面ごとにちがう法線を持てるわけで、これを<strong>分割法線</strong>と呼びます。硬い辺に小さなベベルを入れ、<strong>法線の重み付け</strong>（Weighted Normal）モディファイアーを加えると、ハードサーフェスらしいくっきりした見た目になります。</p>
<div data-w="autosmooth"></div>
${box('try', 'ja', `<ul><li><b>Shade Smooth</b> を選ぶと、側面は丸いがふたがへこんで見えます。30°の <b>Smooth by Angle</b> にすると、ふたはまた平らに。</li>
<li>角度を 360° / 分割数（12分割なら30°）より小さくすると、側面まで角ばります。分割数を増やすとまたなめらかに。</li>
<li><b>ベベルした円柱</b>を Smooth by Angle 50°で：細い45°のベベルがハイライトを拾い、本物の削り出しの角のように見えます。</li>
<li><b>角の法線を表示</b>をオンにすると、鋭い辺では1つの頂点が2つのちがう法線を持っているのがわかります。</li></ul>`)}

<h2>きれいなメッシュのチェックリスト</h2>
<ul><li><strong>曲がるところは四角形で。</strong>サブディビジョンと変形は四角形が好きです（第{{#modeling}}章）。Nゴンは平らで動かない部分なら大丈夫、三角形は完成したゲーム用モデルなら大丈夫。</li>
<li><strong>重複頂点なし。</strong>同じ場所にある2つの頂点（ミラーや結合のあとによくある）は見た目は平気でも、スムーズを壊します。<em>メッシュ ▸ クリーンアップ ▸ 距離で統合</em>。</li>
<li><strong>マニフォールド。</strong>どの辺もちょうど2枚の面を持つべきです。<em>選択 ▸ 特徴で全選択 ▸ 非マニフォールド</em>で、穴、内部の面、3枚の面が共有する辺が見つかります。</li>
<li><strong>法線は外向き。</strong>面の向きが全部青、または <kbd>Shift</kbd>+<kbd>N</kbd>。</li>
<li><strong>スケールは適用済み</strong>（第{{#blender}}章）。モディファイアーや物理の前に。</li></ul>
${box('blender', 'ja', `<ul><li><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> で頂点／辺／面選択。<kbd>Alt</kbd>+クリックでループ選択。<kbd>L</kbd> でマウスの下のつながった部分を全部選択。</li>
<li><kbd>E</kbd> 押し出し、<kbd>I</kbd> 差し込み（面ごとにするなら <kbd>I</kbd> を2回）、<kbd>Ctrl</kbd>+<kbd>B</kbd> ベベル、<kbd>Ctrl</kbd>+<kbd>R</kbd> ループカット、<kbd>K</kbd> ナイフ、<kbd>M</kbd> 結合、<kbd>X</kbd> 削除メニュー、<kbd>F</kbd> 選んだ辺の間に面を張る。</li>
<li><kbd>O</kbd> でプロポーショナル編集の切り替え。フォールオフはその隣のヘッダーに。近くにある別のパーツをつかまないよう <b>接続のみ</b>をオンに。</li>
<li>オーバーレイメニュー ▸ <b>面の向き</b>。<b>統計</b>で頂点・辺・面の数が出る。法線は編集モードのオーバーレイで表示できる。</li>
<li><kbd>Shift</kbd>+<kbd>N</kbd> で外側に再計算。<kbd>Alt</kbd>+<kbd>N</kbd> がノーマルメニュー全体（反転、面から設定…）。</li>
<li>右クリック ▸ <b>スムーズシェード</b>、<b>自動スムーズシェード</b>（角度でスムーズのモディファイアーを追加）、<b>フラットシェード</b>。辺を手でシャープにもできる：<em>辺 ▸ シャープをマーク</em>。</li></ul>`)}
${box('key', 'ja', `<p>編集モードのツールは、頂点と面のリストの正確な書き換え。押し出しと差し込みは頂点k、辺2k、面kを足し、V − E + F = 2 ならメッシュはまだ閉じている。プロポーショナル編集はまわりをフォールオフ曲線 f(1 − d/範囲) で動かす。法線は角の順番から決まるので、反転した面は面の向きで赤、ライティングで暗く、ゲームエンジンで消える。外側に再計算で直る。スムーズシェードは角の法線を平均し、角度でスムーズは角度以内の面だけを平均するので、曲面は丸く、硬い辺は鋭いまま。</p>`)}`,
  };

  APP.chapter({
    id: 'editmode',
    num: 16,
    part: 2,
    title: { en: 'Edit Mode in practice: tools, normals & shading', mn: 'Edit Mode практикт: багаж, нормаль, сүүдэрлэлт', ja: '編集モードの実際：ツール、法線、シェーディング' },
    lead: {
      en: 'What Extrude, Inset and Merge do to the vertex and face lists, proportional-editing falloffs, flipped normals and Face Orientation, and smooth shading by angle.',
      mn: 'Extrude, Inset, Merge оройн ба талсын жагсаалтад юу хийдэг вэ, proportional editing-ийн falloff, эргэсэн нормаль ба Face Orientation, өнцгөөр зөөлрүүлэх сүүдэрлэлт.',
      ja: '押し出し・差し込み・結合が頂点と面のリストに何をするか、プロポーショナル編集のフォールオフ、反転した法線と面の向き、角度によるスムーズシェード。',
    },
    blurb: { en: 'Extrude/Inset/Merge, Euler check, proportional falloff, Face Orientation, Smooth by Angle.', mn: 'Extrude/Inset/Merge, Эйлерийн шалгалт, proportional falloff, Face Orientation, Smooth by Angle.', ja: '押し出し・差し込み・結合、オイラー、フォールオフ、面の向き、角度でスムーズ。' },
    body,
    widgets: { meshops, proportional, faceorient, autosmooth },
  });
})();
