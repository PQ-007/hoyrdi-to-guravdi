(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const deg = (r) => (r * 180) / Math.PI;

  // ------------------------------------------------------------------ widget: unit circle + waves
  function unitCircle(el) {
    const w = UI.frame(el, { aspect: 1.9, hint: { en: 'drag the point around the circle', mn: 'цэгийг тойргийн дагуу чир', ja: '円の上の点をドラッグ' } });
    const g = w.g;
    let th = 30 * DEG, play = false, drag = false;
    const sl = UI.slider(w.controls, { label: { en: 'Angle θ', mn: 'Өнцөг θ', ja: '角度 θ' }, min: 0, max: 360, step: 1, value: 30, digits: 0, unit: '°', onInput: (v) => (th = v * DEG) });
    UI.toggle(w.controls, { label: { en: 'Play (keep turning)', mn: 'Тоглуулах (эргэсээр байх)', ja: '再生（回り続ける）' }, onChange: (v) => (play = v) });
    const geo = () => {
      const R = Math.min(g.h * 0.36, g.w * 0.17);
      return { R, cx: R + 34, cy: g.h / 2 };
    };
    UI.pointer(w.canvas, {
      down(x, y) {
        const { R, cx, cy } = geo();
        drag = Math.abs(Math.hypot(x - cx, y - cy) - R) < 30 || Math.hypot(x - cx - Math.cos(th) * R, y - cy + Math.sin(th) * R) < 20;
        if (drag) this.drag(x, y);
      },
      drag(x, y) {
        if (!drag) return;
        const { cx, cy } = geo();
        th = Math.atan2(cy - y, x - cx);
        if (th < 0) th += Math.PI * 2;
        sl.set(Math.round(deg(th)));
      },
      up: () => (drag = false),
    });
    APP.anim(el, (t, dt) => {
      if (play) {
        th = (th + dt * 0.9) % (Math.PI * 2);
        sl.set(Math.round(deg(th)));
      }
      g.begin(C.bg);
      const ctx = g.ctx, { R, cx, cy } = geo();
      const c = Math.cos(th), s = Math.sin(th);
      UI.draw.line(ctx, cx - R - 20, cy, cx + R + 20, cy, 'rgba(255,255,255,.25)');
      UI.draw.line(ctx, cx, cy - R - 20, cx, cy + R + 20, 'rgba(255,255,255,.25)');
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,166,77,.18)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R * 0.28, 0, -th, true);
      ctx.closePath();
      ctx.fill();
      UI.draw.text(ctx, 'θ', cx + R * 0.33 * Math.cos(th / 2), cy - R * 0.33 * Math.sin(th / 2), C.accent, { size: 14, weight: 700, align: 'center' });
      const px = cx + c * R, py = cy - s * R;
      UI.draw.line(ctx, cx, cy, px, cy, C.x, 4);
      UI.draw.line(ctx, px, cy, px, py, C.y, 4);
      UI.draw.line(ctx, cx, cy, px, py, '#fff', 1.5);
      UI.draw.text(ctx, 'cos θ', (cx + px) / 2, cy + (s >= 0 ? 14 : -14), C.x, { align: 'center', size: 12, weight: 700 });
      UI.draw.text(ctx, 'sin θ', px + (c >= 0 ? 8 : -8), (cy + py) / 2, C.y, { align: c >= 0 ? 'left' : 'right', size: 12, weight: 700 });
      UI.draw.text(ctx, '1', (cx + px) / 2 - 10 * s, (cy + py) / 2 - 10 * c, '#fff', { size: 12, align: 'center' });
      UI.draw.dot(ctx, px, py, 7, C.accent, '#000');
      UI.draw.text(ctx, `(${UI.f(c)}, ${UI.f(s)})`, px + 10, py - 14, C.accent, { size: 12, weight: 700, bg: 'rgba(15,17,20,.8)' });
      // waves
      const x0 = cx + R + 50, x1 = g.w - 16, W = x1 - x0;
      const wy = (v) => cy - v * R;
      UI.draw.line(ctx, x0, cy, x1, cy, 'rgba(255,255,255,.25)');
      [90, 180, 270, 360].forEach((d) => {
        const x = x0 + (d / 360) * W;
        UI.draw.line(ctx, x, cy - R, x, cy + R, C.grid);
        UI.draw.text(ctx, d + '°', x, cy + R + 14, C.dim, { size: 10, align: 'center' });
      });
      [[Math.cos, C.x, 'cos'], [Math.sin, C.y, 'sin']].forEach(([fn, col, nm]) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 200; i++) {
          const a = (i / 200) * Math.PI * 2;
          const x = x0 + (i / 200) * W, y = wy(fn(a));
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        UI.draw.text(ctx, nm, x1 - 18, wy(fn(Math.PI * 2)) - 10, col, { size: 11, weight: 700 });
      });
      const mx = x0 + (th / (Math.PI * 2)) * W;
      UI.draw.line(ctx, mx, cy - R - 6, mx, cy + R + 6, C.accent, 1.5, [4, 3]);
      UI.draw.dot(ctx, mx, wy(c), 5, C.x);
      UI.draw.dot(ctx, mx, wy(s), 5, C.y);
      UI.draw.line(ctx, px, py, mx, wy(s), 'rgba(139,220,42,.3)', 1, [3, 4]);

      w.readout.innerHTML = `<div class="calc">θ = <b>${Math.round(deg(th))}°</b> = ${UI.f(th, 3)} rad<br>
      <span class="x">cos θ</span> = <b>${UI.f(c, 3)}</b><br><span class="y">sin θ</span> = <b>${UI.f(s, 3)}</b><br>
      cos²θ + sin²θ = ${UI.f(c * c, 3)} + ${UI.f(s * s, 3)} = <b>1</b></div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">${L({ en: 'Always 1: that is Pythagoras on a circle of radius 1.', mn: 'Үргэлж 1: энэ бол радиус 1 тойрог дээрх Пифагор.', ja: 'いつも1：半径1の円の上のピタゴラスです。' })}</p>`;
    });
  }

  // ------------------------------------------------------------------ widget: 2D rotation, built from rotated axes
  function rotate2d(el) {
    const w = UI.frame(el, { aspect: 1.3, hint: { en: 'drag the point P', mn: 'P цэгийг чир', ja: '点Pをドラッグ' } });
    const g = w.g;
    let P = [2, 1], th = 40 * DEG, drag = false, path = true;
    UI.slider(w.controls, { label: { en: 'Rotation angle θ', mn: 'Эргүүлэх өнцөг θ', ja: '回転角 θ' }, min: -180, max: 180, step: 1, value: 40, digits: 0, unit: '°', onInput: (v) => (th = v * DEG) });
    UI.toggle(w.controls, { label: { en: 'Show the path along the rotated axes', mn: 'Эргэсэн тэнхлэгүүдийн дагуух замыг харуулах', ja: '回転した軸に沿った道すじを表示' }, value: true, onChange: (v) => (path = v) });
    const S = () => Math.min(g.w, g.h) / 7.2, O = () => [g.w / 2, g.h / 2];
    const px = (p) => [O()[0] + p[0] * S(), O()[1] - p[1] * S()];
    UI.pointer(w.canvas, {
      down(x, y) {
        const q = px(P);
        drag = Math.hypot(q[0] - x, q[1] - y) < 22;
      },
      drag(x, y) {
        if (drag) P = [Math.round(((x - O()[0]) / S()) * 10) / 10, Math.round(((O()[1] - y) / S()) * 10) / 10];
      },
      up: () => (drag = false),
    });
    APP.anim(el, () => {
      g.begin(C.bg);
      const ctx = g.ctx, s = S(), [ox, oy] = O();
      for (let i = -8; i <= 8; i++) {
        UI.draw.line(ctx, ox + i * s, 0, ox + i * s, g.h, C.grid);
        UI.draw.line(ctx, 0, oy + i * s, g.w, oy + i * s, C.grid);
      }
      UI.draw.line(ctx, 0, oy, g.w, oy, 'rgba(255,255,255,.25)');
      UI.draw.line(ctx, ox, 0, ox, g.h, 'rgba(255,255,255,.25)');
      const c = Math.cos(th), sn = Math.sin(th);
      const ix = [c, sn], jy = [-sn, c];
      const Pr = [P[0] * c - P[1] * sn, P[0] * sn + P[1] * c];
      const A = (p, q, col, wd = 3) => {
        const a = px(p), b = px(q);
        UI.draw.arrow(ctx, a[0], a[1], b[0], b[1], col, wd, 11);
      };
      const D = (p, q, col) => {
        const a = px(p), b = px(q);
        UI.draw.line(ctx, a[0], a[1], b[0], b[1], col, 2, [6, 4]);
      };
      // original axes (faint)
      A([0, 0], [1, 0], 'rgba(255,79,106,.35)', 2);
      A([0, 0], [0, 1], 'rgba(139,220,42,.35)', 2);
      // arc from P to P'
      const r = Math.hypot(...P), a0 = Math.atan2(P[1], P[0]);
      ctx.strokeStyle = 'rgba(255,166,77,.55)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(ox, oy, r * s, -a0, -(a0 + th), th > 0);
      ctx.stroke();
      ctx.setLineDash([]);
      if (path) {
        const m = [ix[0] * P[0], ix[1] * P[0]];
        D([0, 0], m, C.x);
        D(m, Pr, C.y);
        D([0, 0], [P[0], 0], 'rgba(255,79,106,.4)');
        D([P[0], 0], P, 'rgba(139,220,42,.4)');
      }
      A([0, 0], ix, C.x, 3.5);
      A([0, 0], jy, C.y, 3.5);
      const tl = (p, t, col) => {
        const q = px(p);
        UI.draw.text(ctx, t, q[0] + 8, q[1] - 10, col, { size: 13, weight: 700, bg: 'rgba(15,17,20,.75)' });
      };
      tl(ix, "X'", C.x);
      tl(jy, "Y'", C.y);
      const p0 = px(P), p1 = px(Pr);
      UI.draw.dot(ctx, p0[0], p0[1], 8, 'rgba(255,255,255,.15)', '#fff');
      UI.draw.dot(ctx, p0[0], p0[1], 3, '#fff');
      UI.draw.dot(ctx, p1[0], p1[1], 6, C.accent, '#000');
      tl(P, 'P', '#fff');
      tl(Pr, "P'", C.accent);

      const f = (n) => UI.f(n, 2);
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Rotated axes', mn: 'Эргэсэн тэнхлэгүүд', ja: '回転した軸' })}</div>
      <div class="calc"><span class="x">X'</span> = (cos θ, sin θ) = (${f(c)}, ${f(sn)})<br><span class="y">Y'</span> = (−sin θ, cos θ) = (${f(-sn)}, ${f(c)})</div>
      <div class="ro-h">P' = x·X' + y·Y'</div>
      <div class="calc">x' = x·cos θ − y·sin θ<br>&nbsp;&nbsp;&nbsp;= ${f(P[0])}×${f(c)} − ${f(P[1])}×${f(sn)} = <b>${f(Pr[0])}</b><br>
      y' = x·sin θ + y·cos θ<br>&nbsp;&nbsp;&nbsp;= ${f(P[0])}×${f(sn)} + ${f(P[1])}×${f(c)} = <b>${f(Pr[1])}</b></div>
      <div class="ro-h">${L({ en: 'As a matrix', mn: 'Матриц хэлбэрээр', ja: '行列で書くと' })}</div>
      ${UI.mat([[c, -sn], [sn, c]], { cell: (r, k) => (k === 0 ? 'cx' : 'cy') })} ${UI.vec(P)} = ${UI.vec(Pr, { cell: () => 'ct' })}`;
    });
  }

  // ------------------------------------------------------------------ widget: 3D Euler rotation of an airplane
  function rotate3d(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 8, yaw: -0.65, pitch: 0.38, target: [0, 0, 0.2] });
    const plane = Mesh.airplane();
    const partCol = ['#c9d1db', '#5fa8ff', '#ff7a7a', '#7fd17f', '#ffb347'];
    let ang = [0, 0, 0], order = 'XYZ', rings = false;
    const sl = [0, 1, 2].map((k) =>
      UI.slider(w.controls, { label: `<b class="${'xyz'[k]}">${'XYZ'[k]}</b> ${L({ en: 'rotation', mn: 'эргэлт', ja: '回転' })}`, min: -180, max: 180, step: 1, value: 0, digits: 0, unit: '°', color: [C.x, C.y, C.z][k], onInput: (v) => (ang[k] = v * DEG) })
    );
    UI.seg(w.controls, { label: { en: 'Euler order (applied left → right)', mn: 'Эйлерийн дараалал (зүүнээс баруун тийш)', ja: 'オイラー順序（左から順に適用）' }, options: ['XYZ', 'XZY', 'YXZ', 'YZX', 'ZXY', 'ZYX'].map((o) => [o, o]), value: order, onChange: (v) => (order = v) });
    UI.toggle(w.controls, { label: { en: 'Show gimbal rings', mn: 'Гимбалын цагиргуудыг харуулах', ja: 'ジンバルの輪を表示' }, onChange: (v) => (rings = v) });
    const row = UI.row(w.controls);
    UI.button(row, { en: 'Gimbal lock (Y = 90°)', mn: 'Гимбал түгжрэл (Y = 90°)', ja: 'ジンバルロック（Y = 90°）' }, () => {
      ang = [0, 90 * DEG, 0];
      order = 'XYZ';
      sl.forEach((s, k) => s.set(deg(ang[k])));
      el.querySelectorAll('.ui-seg')[0].children[0].click();
      rings = true;
      el.querySelectorAll('.ui-toggle input')[0].checked = true;
    });
    UI.button(row, { en: 'Reset', mn: 'Тэглэх', ja: 'リセット' }, () => {
      ang = [0, 0, 0];
      sl.forEach((s) => s.set(0));
    });
    const ring = (axis, M, r, col) => {
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
        const p = axis === 'X' ? [0, c, s] : axis === 'Y' ? [c, 0, s] : [c, s, 0];
        pts.push(M4.point(M, p));
      }
      for (let i = 0; i < 64; i++) view.line(pts[i], pts[i + 1], col, 3);
    };
    APP.anim(el, (t, dt) => {
      view.update(dt);
      view.begin();
      view.grid(4);
      const R = M4.euler(ang[0], ang[1], ang[2], order);
      view.zmesh([{ mesh: plane, M: R, color: (i) => partCol[plane.part[i]] }]);
      if (rings) {
        const Rs = { X: M4.rotX(ang[0]), Y: M4.rotY(ang[1]), Z: M4.rotZ(ang[2]) };
        const col = { X: 'rgba(255,79,106,.85)', Y: 'rgba(139,220,42,.85)', Z: 'rgba(61,155,255,.85)' };
        const outer = order[2], mid = order[1], inner = order[0];
        ring(outer, M4.identity(), 2.5, col[outer]);
        ring(mid, Rs[outer], 2.25, col[mid]);
        ring(inner, M4.mul(Rs[outer], Rs[mid]), 2.0, col[inner]);
      }
      // local axes = columns of R
      [0, 1, 2].forEach((k) => {
        const tip = [R[k] * 2.1, R[4 + k] * 2.1, R[8 + k] * 2.1];
        view.arrow([0, 0, 0], tip, [C.x, C.y, C.z][k], 3);
        view.label(tip, ['X', 'Y', 'Z'][k] + "'", [C.x, C.y, C.z][k], { bg: null, weight: 700, size: 13 });
      });
      const R3 = (m) => M4.rows3(m);
      const cc = (r, k) => 'c' + 'xyz'[k];
      const names = { X: 'R<sub>x</sub>', Y: 'R<sub>y</sub>', Z: 'R<sub>z</sub>' };
      const mats = { X: M4.rotX(ang[0]), Y: M4.rotY(ang[1]), Z: M4.rotZ(ang[2]) };
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'The three single-axis rotations', mn: 'Нэг тэнхлэгийн гурван эргэлт', ja: '1軸ずつの3つの回転' })}</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:13px">${['X', 'Y', 'Z'].map((a) => `<span>${names[a]} ${UI.mat(R3(mats[a]), { digits: 2 })}</span>`).join('')}</div>
      <div class="ro-h">${L({ en: 'Combined', mn: 'Нийлмэл', ja: '合成' })}: R = ${names[order[2]]} · ${names[order[1]]} · ${names[order[0]]}</div>
      ${UI.mat(R3(R), { cell: cc })}
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">${L({ en: "Column 1 = where the plane's X' axis points, column 2 = Y', column 3 = Z'.", mn: "1-р багана = онгоцны X' тэнхлэгийн чиглэл, 2-р багана = Y', 3-р багана = Z'.", ja: "1列目＝飛行機のX'軸の向き、2列目＝Y'、3列目＝Z'。" })}</p>`;
    });
  }

  // ------------------------------------------------------------------ widget: Euler interpolation vs quaternion slerp
  const Q = {
    axis: (a, t) => [Math.cos(t / 2), a[0] * Math.sin(t / 2), a[1] * Math.sin(t / 2), a[2] * Math.sin(t / 2)],
    mul: (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
    norm: (q) => {
      const l = Math.hypot(...q) || 1;
      return q.map((c) => c / l);
    },
    // XYZ Euler: X first, then Y, then Z  →  q = qz · qy · qx
    euler: (x, y, z) => Q.mul(Q.axis([0, 0, 1], z), Q.mul(Q.axis([0, 1, 0], y), Q.axis([1, 0, 0], x))),
    mat: (q) => {
      const [w, x, y, z] = q;
      return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 0, 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 0, 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
    },
    slerp: (a, b, t) => {
      const d = clamp(Q.dot(a, b), -1, 1);
      if (Math.abs(d) > 0.9995) return Q.norm(a.map((c, i) => lerp(c, b[i], t)));
      const om = Math.acos(d), s = Math.sin(om);
      return a.map((c, i) => (Math.sin((1 - t) * om) * c + Math.sin(t * om) * b[i]) / s);
    },
  };
  function slerp(el) {
    const w = UI.frame(el, { aspect: 0.72, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 10, yaw: -0.65, pitch: 0.4, target: [0, 0, 0] });
    const plane = Mesh.airplane();
    const partCol = ['#c9d1db', '#5fa8ff', '#ff7a7a', '#7fd17f', '#ffb347'];
    const st = { b: [-60, 70, 160], t: 0, play: true, show: 'slerp', short: true };
    UI.seg(w.controls, { label: { en: 'Interpolate with', mn: 'Интерполяц хийх арга', ja: '補間の方法' }, options: [['euler', { en: 'Euler angles (lerp each)', mn: 'Эйлерийн өнцөг (тус бүрийг lerp)', ja: 'オイラー角（それぞれlerp）' }], ['slerp', { en: 'Quaternion slerp', mn: 'Кватернион slerp', ja: 'クォータニオン slerp' }]], value: st.show, onChange: (v) => (st.show = v) });
    [0, 1, 2].forEach((k) =>
      UI.slider(w.controls, { label: `${L({ en: 'End pose', mn: 'Төгсгөлийн pose', ja: '終わりのポーズ' })} <b class="${'xyz'[k]}">${'XYZ'[k]}</b>`, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.b[k], color: [C.x, C.y, C.z][k], onInput: (v) => (st.b[k] = v) })
    );
    const tS = UI.slider(w.controls, { label: 't', min: 0, max: 1, step: 0.01, value: 0, onInput: (v) => ((st.t = v), (st.play = false)) });
    UI.toggle(w.controls, { label: { en: 'Shortest way (flip q₁ if q₀·q₁ < 0)', mn: 'Хамгийн богино зам (q₀·q₁ < 0 бол q₁-ийг урвуулах)', ja: '最短経路（q₀·q₁ < 0 なら q₁ を反転）' }, value: st.short, onChange: (v) => (st.short = v) });
    const row = UI.row(w.controls);
    UI.button(row, { en: '▶ Play', mn: '▶ Тоглуулах', ja: '▶ 再生' }, () => (st.play = true));
    const q0 = [1, 0, 0, 0], NOSE = [0, 1.6, 0];
    const qB = () => {
      const q = Q.euler(st.b[0] * DEG, st.b[1] * DEG, st.b[2] * DEG);
      return st.short && Q.dot(q0, q) < 0 ? q.map((c) => -c) : q;
    };
    const atEuler = (t) => M4.euler(lerp(0, st.b[0], t) * DEG, lerp(0, st.b[1], t) * DEG, lerp(0, st.b[2], t) * DEG, 'XYZ');
    const atSlerp = (t) => Q.mat(Q.slerp(q0, qB(), t));
    // how far the orientation actually turns along a path, in degrees
    const travel = (fn) => {
      let sum = 0, prev = null;
      for (let k = 0; k <= 120; k++) {
        const M = fn(k / 120), n = [M4.dir(M, [0, 1, 0]), M4.dir(M, [0, 0, 1])];
        if (prev) {
          // angle between successive orientations from their nose and up vectors
          const tr = (V3.dot(prev[0], n[0]) + V3.dot(prev[1], n[1]) + V3.dot(V3.cross(prev[0], prev[1]), V3.cross(n[0], n[1])) - 1) / 2;
          sum += Math.acos(clamp(tr, -1, 1));
        }
        prev = n;
      }
      return sum / DEG;
    };
    let tm = 0, lastKey = '', trav = null;
    APP.anim(el, (t, dt) => {
      if (st.play) {
        tm += dt / 3;
        st.t = Math.min(1, (tm % 1.35));
        tS.set(st.t);
      } else tm = st.t;
      view.update(dt);
      view.begin();
      // a faint sphere the nose moves on
      for (let a = 0; a < 3; a++) {
        let prev = null;
        for (let k = 0; k <= 48; k++) {
          const u = (k / 48) * 2 * Math.PI, c = Math.cos(u) * 1.6, s2 = Math.sin(u) * 1.6, p = a === 0 ? [c, s2, 0] : a === 1 ? [c, 0, s2] : [0, c, s2];
          if (prev) view.line(prev, p, 'rgba(255,255,255,.08)', 1);
          prev = p;
        }
      }
      // both nose paths
      [['euler', C.accent], ['slerp', C.cyan]].forEach(([m, col]) => {
        let prev = null;
        for (let k = 0; k <= 60; k++) {
          const p = M4.point(m === 'euler' ? atEuler(k / 60) : atSlerp(k / 60), NOSE);
          if (prev) view.line(prev, p, col, m === st.show ? 2.6 : 1.2, m === st.show ? null : [4, 4]);
          prev = p;
        }
      });
      const M = st.show === 'euler' ? atEuler(st.t) : atSlerp(st.t);
      view.zmesh([{ mesh: plane, M, color: (i) => partCol[plane.part[i]] }]);
      view.dot(M4.point(M, NOSE), 4, '#fff');
      view.label(M4.point(atSlerp(1), NOSE), L({ en: 'end', mn: 'төгсгөл', ja: '終わり' }), C.text, { size: 11 });
      view.label(NOSE, L({ en: 'start', mn: 'эхлэл', ja: 'はじめ' }), C.text, { size: 11 });
      const key = JSON.stringify([st.b, st.short, st.show]) + st.t.toFixed(2);
      if (key !== lastKey) {
        const bk = JSON.stringify([st.b, st.short]);
        if (!trav || trav.k !== bk) trav = { k: bk, e: travel(atEuler), s: travel(atSlerp) };
        lastKey = key;
        const b = qB(), d = Q.dot(q0, b), om = Math.acos(clamp(d, -1, 1)), qt = Q.slerp(q0, b, st.t), fq = (q) => `(${q.map((c) => UI.f(c, 2)).join(', ')})`;
        w.readout.innerHTML =
          `<div class="calc wrap">q = (cos ½θ, sin ½θ · ${L({ en: 'axis', mn: 'тэнхлэг', ja: '軸' })})</div>` +
          `<div class="calc wrap">q₀ = ${fq(q0)}<br>q₁ = ${fq(b)}</div>` +
          `<div class="calc wrap">q₀·q₁ = cos Ω = ${UI.f(d, 3)} → Ω = ${UI.f(om / DEG, 1)}° · ${L({ en: 'total turn', mn: 'нийт эргэлт', ja: '全体の回転' })} 2Ω = ${UI.f((2 * om) / DEG, 1)}°</div>` +
          `<div class="calc wrap">slerp: q(t) = [sin((1−t)Ω)·q₀ + sin(tΩ)·q₁] / sin Ω<br>q(${UI.f(st.t, 2)}) = ${fq(qt)}</div>` +
          `<div class="calc wrap">${L({ en: 'how far the plane actually turns', mn: 'онгоц үнэндээ хэр эргэх вэ', ja: '飛行機が実際に回る量' })}: <span style="color:${C.accent}">Euler ${UI.f(trav.e, 0)}°</span> · <span style="color:${C.cyan}">slerp ${UI.f(trav.s, 0)}°</span></div>` +
          `<div class="calc wrap muted">${L(
            st.short || d >= 0
              ? { en: 'Slerp turns around one fixed axis at a steady speed, so it covers the smallest possible angle. Lerping three Euler angles separately wanders off on a detour, speeds up and slows down.', mn: 'Slerp нэг тогтмол тэнхлэгийг тойрон жигд хурдтай эргэх тул боломжит хамгийн бага өнцгийг туулна. Эйлерийн гурван өнцгийг тусад нь lerp хийвэл тойруу замаар төөрч, хурдсаж, удааширна.', ja: 'slerp は1本の決まった軸のまわりを一定の速さで回るので、できるだけ小さい角度ですむ。3つのオイラー角を別々に lerp すると、寄り道し、速くなったり遅くなったりする。' }
              : { en: 'q and −q are the same rotation. Without the flip, slerp goes from q₀ to the far copy and turns the long way round: more than 180°.', mn: 'q ба −q нь ижил эргэлт. Урвуулахгүй бол slerp q₀-оос холын хуулбар руу явж, урт замаар тойрно: 180°-аас их.', ja: 'q と −q は同じ回転。反転しないと slerp は遠いほうのコピーへ向かい、遠回りする：180°より大きい。' }
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const m2 = UI.mat([['cos θ', '−sin θ'], ['sin θ', 'cos θ']], { cell: (r, c) => (c ? 'cy' : 'cx') });
  const rx = UI.mat([['1', '0', '0'], ['0', 'cos θ', '−sin θ'], ['0', 'sin θ', 'cos θ']]);
  const ry = UI.mat([['cos θ', '0', 'sin θ'], ['0', '1', '0'], ['−sin θ', '0', 'cos θ']]);
  const rz = UI.mat([['cos θ', '−sin θ', '0'], ['sin θ', 'cos θ', '0'], ['0', '0', '1']]);
  const matEq = `<div class="eq">${m2} ${UI.vec(['x', 'y'])} = ${UI.vec(['x·cos θ − y·sin θ', 'x·sin θ + y·cos θ'])}</div>`;
  const threeEq = `<div class="eq" style="font-size:1em">R<sub>x</sub> = ${rx} &nbsp; R<sub>y</sub> = ${ry} &nbsp; R<sub>z</sub> = ${rz}</div>`;
  const rotEq = `<div class="eq"><i>x'</i> = <i>x</i>·cos θ − <i>y</i>·sin θ &nbsp;&nbsp;&nbsp; <i>y'</i> = <i>x</i>·sin θ + <i>y</i>·cos θ</div>`;

  const body = {
    en: `
<h2>Why sine and cosine?</h2>
<p>Moving was easy: just add. Rotating is trickier. Turn something by 30° and a point that was at (1, 0) ends up at an odd-looking place, (0.866, 0.5). Where do those numbers come from? From the <strong>unit circle</strong>.</p>
<p>Draw a circle of radius 1 around the origin. Start at the X axis and walk around the circle by an angle <span class="m">θ</span> (theta). The point you reach has the coordinates</p>
<div class="eq">( cos θ , sin θ )</div>
<p>That is the real definition of <strong>cosine</strong> and <strong>sine</strong>: after turning by θ on a circle of radius 1, cosine is <em>how far right</em> you are and sine is <em>how far up</em>.</p>
<div data-w="unitCircle"></div>
${box('try', 'en', `<p>Drag the point around the circle. At 0° it is (1, 0), at 90° it is (0, 1), at 180° it is (−1, 0). The waves on the right are the same two numbers unrolled. That is why sine waves show up in everything that turns or swings, including animation curves.</p>`)}
<p>In math and in code, angles are usually measured in <strong>radians</strong> instead of degrees. A full circle is <span class="m">2π ≈ 6.283</span> radians, which is the length of the circle's edge when its radius is 1. So 180° = π and 90° = π/2. To convert: radians = degrees × π / 180.</p>

<h2>Rotating a point in 2D</h2>
<p>Here is the key insight. Any point can be described as “x steps along the X axis, plus y steps along the Y axis”:</p>
<div class="eq"><i>P</i> = <i>x</i> · (1, 0) + <i>y</i> · (0, 1)</div>
<p>To rotate the point, rotate the two axis arrows, then take the <em>same</em> steps along the new arrows. After turning by θ, the X arrow (1, 0) points to (cos θ, sin θ): that is the unit circle. The Y arrow (0, 1) is 90° further along, at (−sin θ, cos θ). So:</p>
<div class="eq"><i>P'</i> = <i>x</i> · (cos θ, sin θ) + <i>y</i> · (−sin θ, cos θ)</div>
<p>Writing out each coordinate gives the famous rotation formula:</p>
${rotEq}
<div data-w="rotate2d"></div>
${box('try', 'en', `<p>Drag P and change the angle. Follow the dashed path: x steps along the rotated red arrow, then y steps along the rotated green arrow, and you land exactly on P'. That is all the formula says.</p>`)}

<h2>The rotation matrix</h2>
<p>Mathematicians pack those four numbers into a grid called a <strong>matrix</strong>. To multiply a matrix by a vector, take each row of the matrix, multiply its numbers with the matching numbers of the vector, and add them up:</p>
${matEq}
<p>Now look at the matrix's <em>columns</em>. The first column is where the X axis goes; the second column is where the Y axis goes. <b>A matrix is simply a list of where the axes end up.</b> This one idea makes every matrix in 3D graphics readable.</p>

<h2>Rotation in 3D: three axes</h2>
<p>In 3D, rotating around the Z axis is just the 2D rotation above, with z left alone. Rotating around X or Y does the same thing to the other pairs of coordinates:</p>
${threeEq}
<p>To reach any orientation, Blender combines three rotations, one around each axis. These three angles are called <strong>Euler angles</strong>. The combined matrix is the product of the three, and <b>the order matters</b>. Blender's default “XYZ Euler” turns around X first, then Y, then Z, so <span class="m">R = R<sub>z</sub> · R<sub>y</sub> · R<sub>x</sub></span> (the matrix on the right acts first).</p>
<div data-w="rotate3d"></div>
${box('try', 'en', `<ul><li>Move one slider at a time and watch which numbers in R change. The coloured arrows on the plane are its own local X', Y', Z' axes, and they are exactly the three columns of R.</li>
<li>Set X = 40° and Z = 60°, then switch between orders XYZ and ZYX. Same angles, different result!</li>
<li>Press <b>Gimbal lock</b>. With Y at 90°, moving the X slider and moving the Z slider now turn the plane around the <em>same</em> line. One direction of freedom is gone, and you can see two rings lying on top of each other.</li></ul>`)}

<h2>Gimbal lock and quaternions</h2>
<p>Euler angles are easy for people (three sliders), but they have this flaw called <strong>gimbal lock</strong>, and they can make animations between two rotations wobble in strange ways. So 3D programs also offer <strong>quaternions</strong>: four numbers (w, x, y, z) that describe “turn by some angle around one single axis”. They never lock and they blend smoothly, but they are hard to read. <strong>Axis Angle</strong> stores that axis and angle directly.</p>
<p>Here is what the four numbers are. To turn by angle θ around a unit axis a:</p>
<p class="eq">q = (w, x, y, z) = (cos ½θ, a·sin ½θ)</p>
<p>A point v is rotated by v′ = q·v·q⁻¹, where v is written as the quaternion (0, v) and the product is the quaternion product, a rule for multiplying 4-number values. Because q appears twice, each copy turns by only half the angle. That is why the formula uses ½θ. It also means q and −q give exactly the same rotation: a full 360° turn takes q to −q, and only 720° brings it back to q. Two rotations combine by multiplying: q = q₂·q₁ means “q₁ first, then q₂”, the same order as matrices.</p>
<p>Quaternions earn their keep in animation. Every unit quaternion is a point on a sphere in 4D, and the best path between two orientations is the arc of that sphere between them. <strong>Slerp</strong> (spherical linear interpolation) walks along that arc at constant speed:</p>
<p class="eq">q(t) = [sin((1−t)Ω)·q₀ + sin(tΩ)·q₁] / sin Ω, &nbsp; cos Ω = q₀·q₁</p>
<p>The result turns around one fixed axis at an even speed, through the smallest possible angle (2Ω). If q₀·q₁ is negative, one of them is negated first so the turn goes the short way. Interpolating the three Euler angles separately has none of these properties.</p>
<div data-w="slerp"></div>
${box('try', 'en', `<ul><li>Press Play with <b>Euler angles</b>, then with <b>Quaternion slerp</b>. The orange line is the nose’s path for Euler, the cyan line for slerp. Slerp travels the short arc; Euler takes a detour and turns much further in total (see the readout).</li>
<li>Set the end pose to X = 0, Y = 0, Z = 90°. Now both paths are the same: with one axis there is nothing to disagree about.</li>
<li>Turn off <b>Shortest way</b> with the default end pose: slerp now goes the long way round, because q₁ and −q₁ are the same orientation reached from opposite sides.</li></ul>`)}
${box('blender', 'en', `<ul>
<li><kbd>R</kbd> rotates. <kbd>R</kbd> <kbd>Z</kbd> <kbd>45</kbd> <kbd>Enter</kbd> turns 45° around Z. Press <kbd>R</kbd> twice for free “trackball” rotation.</li>
<li><kbd>N</kbd> ▸ <b>Item</b> ▸ <b>Rotation</b> shows the Euler angles in degrees. The drop-down below is the <b>Rotation Mode</b>: XYZ Euler (default), the other five orders, Axis Angle, and Quaternion (WXYZ).</li>
<li>Animators often change the Euler order or switch a bone to Quaternion to avoid gimbal lock on joints like shoulders. Bones are Quaternion by default; objects are XYZ Euler.</li>
<li>Blender keys a quaternion as four separate F-curves (W, X, Y, Z) and normalises the result. Between close keys this is very near slerp; for big turns, add a key in between.</li>
<li>Internally Blender also keeps the full 4×4 matrix. In Python: <code>bpy.context.object.matrix_world</code>.</li></ul>`)}
${box('key', 'en', `<p>Rotation = sine and cosine from the unit circle. The columns of a rotation matrix are where the axes point after rotating. 3D rotations combine three of them, and the order matters. A quaternion (cos ½θ, a·sin ½θ) stores one axis and angle; q and −q are the same rotation, and slerp blends two of them along the shortest arc at constant speed.</p>`)}`,

    mn: `
<h2>Яагаад синус, косинус гэж?</h2>
<p>Шилжүүлэх амархан байсан: зүгээр л нэмнэ. Эргүүлэх арай төвөгтэй. Ямар нэг зүйлийг 30° эргүүлэхэд (1, 0)-д байсан цэг (0.866, 0.5) гэх хачин байрлалд очдог. Эдгээр тоо хаанаас гарч ирдэг вэ? <strong>Нэгж тойргоос</strong>.</p>
<p>Эх цэгийг тойруулан радиус нь 1 тойрог зур. X тэнхлэгээс эхлээд тойргийн дагуу <span class="m">θ</span> (тэта) өнцгөөр яв. Таны хүрсэн цэгийн координат нь</p>
<div class="eq">( cos θ , sin θ )</div>
<p>Энэ бол <strong>косинус</strong>, <strong>синус</strong>-ын жинхэнэ тодорхойлолт: радиус 1 тойрог дээр θ-гаар эргэсний дараа косинус нь <em>хэр баруун тийш</em>, синус нь <em>хэр дээш</em> байгааг хэлнэ.</p>
<div data-w="unitCircle"></div>
${box('try', 'mn', `<p>Цэгийг тойргийн дагуу чир. 0°-д (1, 0), 90°-д (0, 1), 180°-д (−1, 0) байна. Баруун талын долгионууд бол яг энэ хоёр тоог дэлгэн зурсан хэлбэр. Тиймээс синус долгион эргэдэг, савладаг бүх зүйлд, тэр дундаа анимацийн муруйд гарч ирдэг.</p>`)}
<p>Математик болон кодод өнцгийг ихэвчлэн градусын оронд <strong>радианаар</strong> хэмждэг. Бүтэн тойрог нь <span class="m">2π ≈ 6.283</span> радиан. Энэ нь радиус 1 үед тойргийн хүрээний урт юм. Тэгэхээр 180° = π, 90° = π/2. Хөрвүүлэх нь: радиан = градус × π / 180.</p>

<h2>2D-д цэгийг эргүүлэх</h2>
<p>Гол санаа нь энэ. Аливаа цэгийг «X тэнхлэгийн дагуу x алхам, дээр нь Y тэнхлэгийн дагуу y алхам» гэж тайлбарлаж болно:</p>
<div class="eq"><i>P</i> = <i>x</i> · (1, 0) + <i>y</i> · (0, 1)</div>
<p>Цэгийг эргүүлэхийн тулд хоёр тэнхлэгийн сумыг эргүүлээд, шинэ сумнуудын дагуу <em>ижил</em> алхмуудыг хийнэ. θ-гаар эргэсний дараа X сум (1, 0) нь (cos θ, sin θ) рүү заана: энэ бол нэгж тойрог. Y сум (0, 1) нь түүнээс 90° цааш, (−sin θ, cos θ)-д байна. Тэгэхээр:</p>
<div class="eq"><i>P'</i> = <i>x</i> · (cos θ, sin θ) + <i>y</i> · (−sin θ, cos θ)</div>
<p>Координат бүрийг задалж бичвэл алдарт эргүүлэлтийн томьёо гарна:</p>
${rotEq}
<div data-w="rotate2d"></div>
${box('try', 'mn', `<p>P-г чирч, өнцгийг өөрчил. Тасархай замыг дага: эргэсэн улаан сумны дагуу x алхам, дараа нь эргэсэн ногоон сумны дагуу y алхам. Тэгэхэд яг P' дээр буна. Томьёо ердөө үүнийг л хэлж байгаа юм.</p>`)}

<h2>Эргүүлэлтийн матриц</h2>
<p>Математикчид эдгээр дөрвөн тоог <strong>матриц</strong> гэж нэрлэгдэх тор болгон багцалдаг. Матрицыг вектороор үржүүлэхдээ матрицын мөр бүрийн тоонуудыг векторын харгалзах тоонуудаар үржүүлж, нэмнэ:</p>
${matEq}
<p>Одоо матрицын <em>багануудыг</em> хар. Эхний багана нь X тэнхлэг хаашаа очсон, хоёр дахь нь Y тэнхлэг хаашаа очсоныг харуулна. <b>Матриц гэдэг нь тэнхлэгүүд хаана очсоны жагсаалт л юм.</b> Энэ ганц санаа 3D графикийн бүх матрицыг уншигдахуйц болгодог.</p>

<h2>3D дахь эргүүлэлт: гурван тэнхлэг</h2>
<p>3D-д Z тэнхлэгийг тойруулан эргүүлэх нь z-г хөндөхгүйгээр дээрх 2D эргүүлэлттэй яг адил. X эсвэл Y-г тойруулан эргүүлэх нь бусад хос координат дээр ижил зүйлийг хийнэ:</p>
${threeEq}
<p>Дурын чиглэлд хүрэхийн тулд Blender тэнхлэг тус бүрийг тойрсон гурван эргэлтийг нийлүүлдэг. Эдгээр гурван өнцгийг <strong>Эйлерийн өнцгүүд</strong> гэнэ. Нийлмэл матриц нь гурвын үржвэр бөгөөд <b>дараалал чухал</b>. Blender-ийн анхдагч «XYZ Euler» эхлээд X, дараа нь Y, дараа нь Z-ийг тойрон эргүүлдэг тул <span class="m">R = R<sub>z</sub> · R<sub>y</sub> · R<sub>x</sub></span> (баруун талын матриц эхэлж үйлчилнэ).</p>
<div data-w="rotate3d"></div>
${box('try', 'mn', `<ul><li>Нэг удаад нэг гулсагч хөдөлгөж, R-ийн аль тоонууд өөрчлөгдөхийг ажигла. Онгоцон дээрх өнгөт сумнууд бол түүний өөрийн X', Y', Z' тэнхлэгүүд бөгөөд яг R-ийн гурван багана юм.</li>
<li>X = 40°, Z = 60° болгоод XYZ ба ZYX дарааллын хооронд шилж. Ижил өнцгүүд, өөр үр дүн!</li>
<li><b>Гимбал түгжрэл</b>-ийг дар. Y = 90° үед X гулсагч, Z гулсагч хоёулаа онгоцыг <em>нэг ижил</em> шугамыг тойруулан эргүүлнэ. Нэг чөлөөт чиглэл алга болж, хоёр цагираг давхцаж байгааг харж болно.</li></ul>`)}

<h2>Гимбал түгжрэл ба кватернион</h2>
<p>Эйлерийн өнцгүүд хүнд ойлгомжтой (гурван гулсагч), гэхдээ <strong>гимбал түгжрэл</strong> (gimbal lock) гэх энэ дутагдалтай, мөн хоёр эргэлтийн хоорондох анимацийг хачин долгилуулж болдог. Тиймээс 3D программууд <strong>кватернион</strong> (quaternion) бас санал болгодог: «нэг тэнхлэгийг тойруулан тодорхой өнцгөөр эргүүл» гэдгийг дүрслэх дөрвөн тоо (w, x, y, z). Тэд хэзээ ч түгжрэхгүй, жигд холилддог боловч уншихад хэцүү. <strong>Axis Angle</strong> нь тэр тэнхлэг, өнцгийг шууд хадгалдаг.</p>
<p>Дөрвөн тоо гэж юу вэ гэвэл: нэгж тэнхлэг a-г тойруулан θ өнцгөөр эргүүлэхэд</p>
<p class="eq">q = (w, x, y, z) = (cos ½θ, a·sin ½θ)</p>
<p>v цэгийг v′ = q·v·q⁻¹-ээр эргүүлнэ; энд v-г (0, v) кватернион гэж бичих ба үржвэр нь кватернионы үржвэр, дөрвөн тоот утгыг үржүүлэх дүрэм. q хоёр удаа орох тул хуулбар бүр өнцгийн зөвхөн хагасаар эргүүлнэ. Томъёо ½θ ашигладаг шалтгаан энэ. Мөн q ба −q яг ижил эргэлт өгнө гэсэн үг: бүтэн 360° эргэлт q-г −q болгох ба зөвхөн 720° л q руу буцаана. Хоёр эргэлтийг үржүүлж нийлүүлнэ: q = q₂·q₁ нь «эхлээд q₁, дараа нь q₂», матрицтай ижил дараалал.</p>
<p>Кватернион анимейшнд өөрийгөө зөвтгөнө. Нэгж кватернион бүр 4D бөмбөрцөг дээрх цэг бөгөөд хоёр чиглэлийн хоорондох хамгийн сайн зам нь тэдгээрийн хоорондох тэр бөмбөрцгийн нум. <strong>Slerp</strong> (spherical linear interpolation) тэр нумын дагуу тогтмол хурдтай алхана:</p>
<p class="eq">q(t) = [sin((1−t)Ω)·q₀ + sin(tΩ)·q₁] / sin Ω, &nbsp; cos Ω = q₀·q₁</p>
<p>Үр дүн нь нэг тогтмол тэнхлэгийг тойрон жигд хурдтай, боломжит хамгийн бага өнцгөөр (2Ω) эргэнэ. q₀·q₁ сөрөг бол эргэлт богино замаар явахын тулд аль нэгийг нь эхлээд сөрөг болгоно. Эйлерийн гурван өнцгийг тусад нь интерполяц хийхэд эдгээр шинж нэг нь ч байхгүй.</p>
<div data-w="slerp"></div>
${box('try', 'mn', `<ul><li><b>Эйлерийн өнцөг</b>-тэй, дараа нь <b>Кватернион slerp</b>-тэй Тоглуулах дар. Улбар шар шугам нь Эйлерийн, цэнхэр нь slerp-ийн хамрын зам. Slerp богино нумаар явна; Эйлер тойруу замаар явж нийтдээ хамаагүй их эргэнэ (readout-ыг хар).</li>
<li>Төгсгөлийн pose-ыг X = 0, Y = 0, Z = 90° болго. Одоо хоёр зам ижил: нэг тэнхлэгтэй үед санал зөрөх зүйл алга.</li>
<li>Анхдагч төгсгөлийн pose-той <b>Хамгийн богино зам</b>-ыг унтраа: slerp одоо урт замаар тойрно, учир нь q₁ ба −q₁ эсрэг талаас хүрсэн ижил чиглэл.</li></ul>`)}
${box('blender', 'mn', `<ul>
<li><kbd>R</kbd> эргүүлнэ. <kbd>R</kbd> <kbd>Z</kbd> <kbd>45</kbd> <kbd>Enter</kbd> нь Z-ийг тойруулан 45° эргүүлнэ. <kbd>R</kbd>-г хоёр дарвал чөлөөт «trackball» эргүүлэлт болно.</li>
<li><kbd>N</kbd> ▸ <b>Item</b> ▸ <b>Rotation</b> нь Эйлерийн өнцгүүдийг градусаар харуулна. Доорх сонголт бол <b>Rotation Mode</b>: XYZ Euler (анхдагч), бусад таван дараалал, Axis Angle, Quaternion (WXYZ).</li>
<li>Аниматорууд мөр гэх мэт үе дээр гимбал түгжрэлээс зайлсхийхийн тулд Эйлерийн дарааллыг өөрчлөх эсвэл ясыг Quaternion болгох нь элбэг. Яс анхдагчаар Quaternion; объект XYZ Euler.</li>
<li>Blender кватернионыг дөрвөн тусдаа F-curve (W, X, Y, Z) болгон түлхүүрлэж, үр дүнг нормчилно. Ойрхон түлхүүрүүдийн хооронд энэ нь slerp-тэй маш ойр; том эргэлтэд дунд нь түлхүүр нэм.</li>
<li>Blender дотроо бүтэн 4×4 матрицыг бас хадгалдаг. Python-д: <code>bpy.context.object.matrix_world</code>.</li></ul>`)}
${box('key', 'mn', `<p>Эргүүлэлт = нэгж тойргийн синус, косинус. Эргүүлэлтийн матрицын баганууд нь эргэсний дараа тэнхлэгүүд хаашаа чиглэснийг харуулна. 3D эргүүлэлт гурвыг нь нийлүүлдэг бөгөөд дараалал чухал. Кватернион (cos ½θ, a·sin ½θ) нэг тэнхлэг, өнцгийг хадгална; q ба −q ижил эргэлт, slerp хоёрыг хамгийн богино нумаар тогтмол хурдтай холино.</p>`)}`,

    ja: `
<h2>なぜサインとコサイン？</h2>
<p>移動は簡単でした。足すだけです。回転はもう少し複雑です。物を30°回すと、(1, 0) にあった点は (0.866, 0.5) という半端な場所に移ります。この数はどこから来るのでしょう？<strong>単位円</strong>からです。</p>
<p>原点を中心に半径1の円を描きます。X軸から出発して、円に沿って角度 <span class="m">θ</span>（シータ）だけ進みます。たどり着いた点の座標は</p>
<div class="eq">( cos θ , sin θ )</div>
<p>これが<strong>コサイン</strong>と<strong>サイン</strong>の本当の定義です。半径1の円の上でθだけ回ったとき、コサインは<em>どれだけ右にいるか</em>、サインは<em>どれだけ上にいるか</em>を表します。</p>
<div data-w="unitCircle"></div>
${box('try', 'ja', `<p>点を円に沿ってドラッグしてみよう。0°で (1, 0)、90°で (0, 1)、180°で (−1, 0)。右側の波は、同じ2つの数を横に広げたものです。回転したり揺れたりするものすべて（アニメーションのカーブも！）にサイン波が現れるのはこのためです。</p>`)}
<p>数学やプログラムでは、角度を度ではなく<strong>ラジアン</strong>で表すのが普通です。1周は <span class="m">2π ≈ 6.283</span> ラジアン。半径1の円の円周の長さです。つまり 180° = π、90° = π/2。変換は：ラジアン＝度 × π / 180。</p>

<h2>2Dで点を回転する</h2>
<p>ここが一番のポイントです。どんな点も「X軸に沿ってx歩、そこからY軸に沿ってy歩」と言い表せます：</p>
<div class="eq"><i>P</i> = <i>x</i> · (1, 0) + <i>y</i> · (0, 1)</div>
<p>点を回転させるには、2本の軸の矢印を回転させてから、新しい矢印に沿って<em>同じ</em>歩数だけ進めばよいのです。θだけ回ると、X軸の矢印 (1, 0) は (cos θ, sin θ) を指します。単位円そのものです。Y軸の矢印 (0, 1) はそこから90°先、(−sin θ, cos θ) にあります。だから：</p>
<div class="eq"><i>P'</i> = <i>x</i> · (cos θ, sin θ) + <i>y</i> · (−sin θ, cos θ)</div>
<p>座標ごとに書き出すと、有名な回転の公式になります：</p>
${rotEq}
<div data-w="rotate2d"></div>
${box('try', 'ja', `<p>Pをドラッグし、角度を変えてみよう。点線の道すじをたどってください。回転した赤い矢印に沿ってx歩、次に回転した緑の矢印に沿ってy歩進むと、ぴったりP'に着きます。公式が言っているのはこれだけです。</p>`)}

<h2>回転行列</h2>
<p>数学では、この4つの数を<strong>行列</strong>というマス目にまとめます。行列とベクトルのかけ算は、行列の各行の数とベクトルの対応する数をかけて、足し合わせることです：</p>
${matEq}
<p>行列の<em>列</em>を見てください。1列目はX軸の行き先、2列目はY軸の行き先です。<b>行列とは「軸がどこへ行ったか」のリストにすぎません。</b>この考え方ひとつで、3Dグラフィックスのどんな行列も読めるようになります。</p>

<h2>3Dの回転：3つの軸</h2>
<p>3DでZ軸まわりに回すのは、zをそのままにした上の2D回転と同じです。X軸やY軸まわりの回転も、別の座標のペアに同じことをするだけです：</p>
${threeEq}
<p>どんな向きにもできるように、Blenderは各軸まわりの3つの回転を組み合わせます。この3つの角度を<strong>オイラー角</strong>といいます。合成した行列は3つの積で、<b>順番が重要</b>です。Blenderの初期設定「XYZ Euler」はX、Y、Zの順に回すので、<span class="m">R = R<sub>z</sub> · R<sub>y</sub> · R<sub>x</sub></span> となります（右側の行列が先に作用します）。</p>
<div data-w="rotate3d"></div>
${box('try', 'ja', `<ul><li>スライダーを1つずつ動かし、Rのどの数が変わるか見てみよう。飛行機の色つき矢印は飛行機自身のローカル軸 X'・Y'・Z' で、ちょうどRの3つの列になっています。</li>
<li>X = 40°、Z = 60° にして、順序 XYZ と ZYX を切り替えてみよう。同じ角度なのに結果が違います！</li>
<li><b>ジンバルロック</b>を押してみよう。Yが90°のとき、XスライダーとZスライダーはどちらも飛行機を<em>同じ</em>線のまわりに回します。動かせる方向が1つ失われ、2つの輪が重なっているのが見えます。</li></ul>`)}

<h2>ジンバルロックとクォータニオン</h2>
<p>オイラー角は人間にはわかりやすい（スライダー3本）のですが、この<strong>ジンバルロック</strong>という欠点があり、2つの回転のあいだのアニメーションが妙にぐらつくこともあります。そこで3Dソフトは<strong>クォータニオン</strong>（四元数）も用意しています。「1本の軸のまわりにある角度だけ回す」を表す4つの数 (w, x, y, z) です。ロックせず、なめらかに補間できますが、人間には読みにくいのが難点です。<strong>Axis Angle</strong>（軸と角度）は、その軸と角度を直接保存します。</p>
<p>4つの数の正体はこうです。単位軸 a のまわりに角度 θ だけ回すとき：</p>
<p class="eq">q = (w, x, y, z) = (cos ½θ, a·sin ½θ)</p>
<p>点 v は v′ = q·v·q⁻¹ で回ります。v はクォータニオン (0, v) として書き、積はクォータニオンの積（4つの数の組どうしのかけ算の規則）です。q が2回出てくるので、それぞれが角度の半分ずつ回します。式が ½θ を使うのはそのためです。これは q と −q がまったく同じ回転になることも意味します。360°回すと q は −q になり、720°でやっと q に戻ります。2つの回転はかけ算で合成します。q = q₂·q₁ は「先に q₁、次に q₂」で、行列と同じ順番です。</p>
<p>クォータニオンが本領を発揮するのはアニメーションです。単位クォータニオンはどれも4次元の球面上の点で、2つの向きの間のいちばん良い道は、その球面上の2点を結ぶ弧です。<strong>slerp</strong>（球面線形補間）はその弧を一定の速さで進みます：</p>
<p class="eq">q(t) = [sin((1−t)Ω)·q₀ + sin(tΩ)·q₁] / sin Ω、 cos Ω = q₀·q₁</p>
<p>結果は1本の決まった軸のまわりを一定の速さで、できるだけ小さい角度（2Ω）で回ります。q₀·q₁ が負なら、近いほうを回るよう、先に片方の符号を反転します。3つのオイラー角を別々に補間しても、こうした性質はひとつもありません。</p>
<div data-w="slerp"></div>
${box('try', 'ja', `<ul><li><b>オイラー角</b>で再生し、次に<b>クォータニオン slerp</b>で再生しましょう。オレンジの線がオイラーの、シアンの線が slerp の機首の軌跡です。slerp は短い弧を進み、オイラーは寄り道して全体でずっと多く回ります（表示を見よう）。</li>
<li>終わりのポーズを X = 0、Y = 0、Z = 90° に。2つの軌跡は同じになります。軸が1本なら意見が分かれる余地がありません。</li>
<li>既定の終わりのポーズで<b>最短経路</b>をオフにすると、slerp は遠回りします。q₁ と −q₁ は、反対側からたどり着く同じ向きだからです。</li></ul>`)}
${box('blender', 'ja', `<ul>
<li><kbd>R</kbd> で回転。<kbd>R</kbd> <kbd>Z</kbd> <kbd>45</kbd> <kbd>Enter</kbd> でZ軸まわりに45°回ります。<kbd>R</kbd> を2回押すと自由な「トラックボール」回転になります。</li>
<li><kbd>N</kbd> ▸ <b>Item</b> ▸ <b>Rotation</b> にオイラー角が度で表示されます。その下のメニューが <b>Rotation Mode</b>：XYZ Euler（初期値）、ほかの5つの順序、Axis Angle、Quaternion (WXYZ)。</li>
<li>アニメーターは、肩などの関節でジンバルロックを避けるために、オイラー順序を変えたりボーンをクォータニオンにしたりします。ボーンの既定はクォータニオン、オブジェクトは XYZ Euler です。</li>
<li>Blenderはクォータニオンを4本の別々のFカーブ（W, X, Y, Z）としてキーにし、結果を正規化します。近いキーの間ではほぼ slerp と同じ。大きく回すときは途中にキーを足しましょう。</li>
<li>Blenderは内部で4×4行列も持っています。Pythonでは <code>bpy.context.object.matrix_world</code>。</li></ul>`)}
${box('key', 'ja', `<p>回転＝単位円のサインとコサイン。回転行列の列は、回転後に軸が向いている方向。3Dの回転は3つを組み合わせたもので、順番が重要です。クォータニオン (cos ½θ, a·sin ½θ) は1本の軸と角度を表し、q と −q は同じ回転。slerp は2つを最短の弧に沿って一定の速さで混ぜる。</p>`)}`,
  };

  APP.chapter({
    id: 'rotation',
    num: 4,
    part: 1,
    title: { en: 'Rotation & trigonometry', mn: 'Эргүүлэлт ба тригонометр', ja: '回転と三角関数' },
    lead: {
      en: 'Where sine and cosine come from, and how a rotation matrix really works.',
      mn: 'Синус, косинус хаанаас гаралтай, эргүүлэлтийн матриц хэрхэн ажилладаг вэ.',
      ja: 'サインとコサインの正体と、回転行列のほんとうのしくみ。',
    },
    blurb: { en: 'Unit circle, rotation matrix, Euler angles, gimbal lock, quaternions & slerp.', mn: 'Нэгж тойрог, эргүүлэлтийн матриц, Эйлерийн өнцөг, гимбал түгжрэл, кватернион ба slerp.', ja: '単位円・回転行列・オイラー角・ジンバルロック・クォータニオンとslerp。' },
    body,
    widgets: { unitCircle, rotate2d, rotate3d, slerp },
  });
})();
