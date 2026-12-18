(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);

  // ------------------------------------------------------------------ widget: timeline + dope sheet + graph editor
  function keyframes(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag keys · click to scrub', mn: 'түлхүүрийг чир · дарж гүйлгэ', ja: 'キーをドラッグ・クリックでスクラブ' } });
    const g = w.g;
    const END = 100;
    let keys = [{ f: 1, v: 0 }, { f: 40, v: 10 }, { f: 96, v: 2 }];
    let frame = 1, playing = true, interp = 'bezier', fps = 24, sel = 1, acc = 0, drag = null;

    const playBtn = UI.button(w.controls, '', () => {
      playing = !playing;
      lbl();
    });
    const lbl = () => (playBtn.innerHTML = playing ? L({ en: '❚❚ Pause', mn: '❚❚ Зогсоох', ja: '❚❚ 一時停止' }) + ' <kbd>Space</kbd>' : L({ en: '▶ Play', mn: '▶ Тоглуулах', ja: '▶ 再生' }) + ' <kbd>Space</kbd>');
    lbl();
    UI.seg(w.controls, { label: { en: 'Interpolation', mn: 'Интерполяц', ja: '補間' }, options: [['constant', 'Constant'], ['linear', 'Linear'], ['bezier', 'Bezier']], value: interp, onChange: (v) => (interp = v) });
    UI.seg(w.controls, { label: { en: 'Frame rate (fps)', mn: 'Кадрын давтамж (fps)', ja: 'フレームレート (fps)' }, options: [[12, '12'], [24, '24'], [30, '30'], [60, '60']], value: fps, onChange: (v) => (fps = v) });
    const vs = UI.slider(w.controls, { label: { en: 'Value of the selected key', mn: 'Сонгосон түлхүүрийн утга', ja: '選択キーの値' }, min: -1, max: 11, step: 0.1, value: keys[sel].v, digits: 1, color: C.x, onInput: (v) => sel >= 0 && (keys[sel].v = v) });
    const r = UI.row(w.controls);
    UI.button(r, { en: 'Insert Keyframe <kbd>I</kbd>', mn: 'Түлхүүр кадр нэмэх <kbd>I</kbd>', ja: 'キーフレーム挿入 <kbd>I</kbd>' }, () => {
      const i = keys.findIndex((k) => k.f === frame);
      if (i >= 0) sel = i;
      else {
        keys.push({ f: frame, v: Math.round(evalAt(frame, handles()).v * 10) / 10 });
        keys.sort((a, b) => a.f - b.f);
        sel = keys.findIndex((k) => k.f === frame);
      }
      vs.set(keys[sel].v);
    });
    UI.button(r, { en: 'Delete <kbd>Alt</kbd>+<kbd>I</kbd>', mn: 'Устгах <kbd>Alt</kbd>+<kbd>I</kbd>', ja: '削除 <kbd>Alt</kbd>+<kbd>I</kbd>' }, () => {
      if (sel < 0 || keys.length <= 2) return;
      keys.splice(sel, 1);
      sel = Math.min(sel, keys.length - 1);
      vs.set(keys[sel].v);
    });

    // auto-clamped handles: flat at the ends and at peaks/valleys, otherwise parallel to the neighbours
    function handles() {
      return keys.map((k, i) => {
        const p = keys[i - 1], n = keys[i + 1];
        let m = 0;
        if (p && n && !((k.v >= p.v && k.v >= n.v) || (k.v <= p.v && k.v <= n.v))) m = (n.v - p.v) / (n.f - p.f);
        const dl = p ? (k.f - p.f) / 3 : 0, dr = n ? (n.f - k.f) / 3 : 0;
        return { l: [k.f - dl, k.v - m * dl], r: [k.f + dr, k.v + m * dr] };
      });
    }
    function evalAt(f, H) {
      const last = keys[keys.length - 1];
      if (f <= keys[0].f) return { v: keys[0].v, i: -1 };
      if (f >= last.f) return { v: last.v, i: -2 };
      let i = 0;
      while (i < keys.length - 2 && keys[i + 1].f <= f) i++;
      const a = keys[i], b = keys[i + 1], t = (f - a.f) / (b.f - a.f);
      if (interp === 'constant') return { v: a.v, i, t };
      if (interp === 'linear') return { v: a.v + (b.v - a.v) * t, i, t };
      const P = [[a.f, a.v], H[i].r, H[i + 1].l, [b.f, b.v]];
      const bz = (s, k) => (1 - s) ** 3 * P[0][k] + 3 * (1 - s) ** 2 * s * P[1][k] + 3 * (1 - s) * s * s * P[2][k] + s ** 3 * P[3][k];
      let lo = 0, hi = 1;
      for (let it = 0; it < 30; it++) {
        const m = (lo + hi) / 2;
        if (bz(m, 0) < f) lo = m;
        else hi = m;
      }
      const s = (lo + hi) / 2;
      return { v: bz(s, 1), i, t, s, P };
    }

    // layout
    let vpH, dsY, dsH = 26, gy0, gy1, gx0 = 44, gx1;
    const lay = () => {
      vpH = g.h * 0.25;
      dsY = vpH + 6;
      gy0 = dsY + dsH + 10;
      gy1 = g.h - 22;
      gx1 = g.w - 14;
    };
    const fx = (f) => gx0 + (f / (END + 1)) * (gx1 - gx0);
    const xf = (x) => ((x - gx0) / (gx1 - gx0)) * (END + 1);
    const vy = (v) => gy1 - ((v + 1) / 12) * (gy1 - gy0);
    const yv = (y) => ((gy1 - y) / (gy1 - gy0)) * 12 - 1;
    const bxOf = (v) => 30 + ((v + 1) / 12) * (g.w - 60);
    const scrub = (x) => (frame = clamp(Math.round(xf(x)), 1, END));

    UI.pointer(w.canvas, {
      down(x, y) {
        lay();
        let best = -1, bd = 11;
        keys.forEach((k, i) => {
          const d = Math.hypot(fx(k.f) - x, vy(k.v) - y);
          if (d < bd) (bd = d), (best = i);
        });
        let type = 'key';
        if (best < 0 && y >= dsY && y <= dsY + dsH) {
          keys.forEach((k, i) => {
            const d = Math.abs(fx(k.f) - x);
            if (d < bd) (bd = d), (best = i);
          });
          type = 'dope';
        }
        if (best >= 0) {
          sel = best;
          drag = { type };
          vs.set(keys[sel].v);
          return;
        }
        if (y > vpH) {
          drag = { type: 'scrub' };
          playing = false;
          lbl();
          scrub(x);
        }
      },
      drag(x, y) {
        if (!drag) return;
        if (drag.type === 'scrub') return scrub(x);
        const k = keys[sel];
        const lo = sel > 0 ? keys[sel - 1].f + 1 : 1, hi = sel < keys.length - 1 ? keys[sel + 1].f - 1 : END;
        k.f = clamp(Math.round(xf(x)), lo, hi);
        if (drag.type === 'key') {
          k.v = clamp(Math.round(yv(y) * 10) / 10, -1, 11);
          vs.set(k.v);
        }
      },
      up() {
        drag = null;
      },
    });

    APP.anim(el, (time, dt) => {
      if (playing) {
        acc += dt * fps;
        while (acc >= 1) {
          acc -= 1;
          frame = frame >= END ? 1 : frame + 1;
        }
      }
      lay();
      const H = handles();
      const cur = evalAt(frame, H);
      g.begin(C.bg);
      const ctx = g.ctx;

      // --- viewport strip
      ctx.fillStyle = '#26292e';
      ctx.fillRect(0, 0, g.w, vpH);
      const floor = vpH - 12;
      UI.draw.line(ctx, 0, floor, g.w, floor, '#555', 1);
      for (let v = 0; v <= 10; v += 2) {
        UI.draw.line(ctx, bxOf(v), floor, bxOf(v), floor + 5, '#666', 1);
      }
      for (let f = 1; f <= END; f++) {
        const isKey = keys.some((k) => k.f === f);
        const x = bxOf(evalAt(f, H).v);
        UI.draw.dot(ctx, x, floor - 34 - (isKey ? 0 : 0), isKey ? 3.5 : 1.6, isKey ? C.yellow : 'rgba(255,255,255,.45)');
      }
      UI.draw.text(ctx, L({ en: 'motion path: one dot per frame', mn: 'хөдөлгөөний зам: кадр бүрт нэг цэг', ja: 'モーションパス：1フレームに1点' }), g.w - 10, 14, C.dim, { size: 11, align: 'right' });
      const bx = bxOf(cur.v), R = 13;
      UI.draw.dot(ctx, bx, floor - R, R, C.accent);
      const rot = (bx - 30) / R;
      ctx.strokeStyle = '#7a4a14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - Math.cos(rot) * R, floor - R - Math.sin(rot) * R);
      ctx.lineTo(bx + Math.cos(rot) * R, floor - R + Math.sin(rot) * R);
      ctx.stroke();
      UI.draw.text(ctx, L({ en: 'Viewport', mn: 'Viewport', ja: 'ビューポート' }) + `   frame ${frame}`, 10, 14, C.text, { size: 12, weight: 600 });

      // --- dope sheet row
      ctx.fillStyle = '#1f2125';
      ctx.fillRect(0, dsY, g.w, dsH);
      UI.draw.text(ctx, 'Dope', 6, dsY + dsH / 2 - 6, C.dim, { size: 9.5 });
      UI.draw.text(ctx, 'Sheet', 6, dsY + dsH / 2 + 6, C.dim, { size: 9.5 });
      keys.forEach((k, i) => {
        const x = fx(k.f), y = dsY + dsH / 2, s = 6;
        ctx.fillStyle = i === sel ? C.accent : '#ddd';
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s, y);
        ctx.closePath();
        ctx.fill();
      });

      // --- graph editor
      ctx.fillStyle = '#1c1e22';
      ctx.fillRect(0, gy0, g.w, gy1 - gy0);
      UI.draw.text(ctx, 'Graph Editor: Location X', gx0 + 6, gy0 + 12, C.dim, { size: 11 });
      for (let f = 0; f <= END; f += 10) {
        UI.draw.line(ctx, fx(f), gy0, fx(f), gy1, C.grid, 1);
        UI.draw.text(ctx, String(f), fx(f), gy1 + 11, C.dim, { size: 10, align: 'center' });
      }
      for (let v = 0; v <= 10; v += 2) {
        UI.draw.line(ctx, gx0, vy(v), gx1, vy(v), v === 0 ? C.grid2 : C.grid, 1);
        UI.draw.text(ctx, String(v), gx0 - 6, vy(v), C.dim, { size: 10, align: 'right' });
      }
      // the curve
      ctx.strokeStyle = C.x;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = gx0; x <= gx1; x += 1.5) {
        const v = evalAt(xf(x), H).v;
        x === gx0 ? ctx.moveTo(x, vy(v)) : ctx.lineTo(x, vy(v));
      }
      ctx.stroke();
      if (interp === 'bezier')
        keys.forEach((k, i) => {
          const hs = [];
          if (i > 0) hs.push(H[i].l);
          if (i < keys.length - 1) hs.push(H[i].r);
          hs.forEach((p) => {
            UI.draw.line(ctx, fx(k.f), vy(k.v), fx(p[0]), vy(p[1]), i === sel ? '#ffcf99' : '#888', 1);
            UI.draw.dot(ctx, fx(p[0]), vy(p[1]), 2.8, i === sel ? '#ffcf99' : '#aaa');
          });
        });
      keys.forEach((k, i) => {
        UI.draw.dot(ctx, fx(k.f), vy(k.v), 5, '#111');
        UI.draw.dot(ctx, fx(k.f), vy(k.v), 4, i === sel ? C.accent : '#eee');
      });
      // playhead
      const px = fx(frame);
      UI.draw.line(ctx, px, dsY, px, gy1, '#4b8eff', 2);
      UI.draw.line(ctx, gx0, vy(cur.v), px, vy(cur.v), 'rgba(255,79,106,.4)', 1);
      UI.draw.dot(ctx, px, vy(cur.v), 4, C.x);
      UI.draw.text(ctx, String(frame), px, dsY - 1, '#fff', { size: 11, weight: 700, align: 'center', bg: '#4b8eff' });

      // --- readout
      const tsec = (frame - 1) / fps;
      let s = `<div class="calc">frame ${frame} → ${L({ en: 'time', mn: 'хугацаа', ja: '時間' })} = (${frame} − 1) / ${fps} = <b>${f2(tsec)} s</b></div>`;
      if (cur.i < 0) s += `<div class="calc">${L({ en: 'outside the keys: the value stays at the end key', mn: 'түлхүүрүүдээс гадна: утга захын түлхүүр дээр тогтоно', ja: 'キーの外側：値は端のキーのまま' })}: <b>${UI.f(cur.v, 2)}</b></div>`;
      else {
        const a = keys[cur.i], b = keys[cur.i + 1];
        s += `<div class="calc">${L({ en: 'between keys', mn: 'түлхүүрүүдийн хооронд', ja: 'キーの間' })} (${a.f}, ${UI.f(a.v, 1)}) → (${b.f}, ${UI.f(b.v, 1)})<br>t = (${frame} − ${a.f}) / (${b.f} − ${a.f}) = <b>${f2(cur.t)}</b></div>`;
        if (interp === 'constant') s += `<div class="calc">Constant: v = v₀ = <b style="color:var(--x)">${UI.f(cur.v, 2)}</b></div>`;
        else if (interp === 'linear') s += `<div class="calc">Linear: v = v₀ + (v₁ − v₀)·t<br>= ${UI.f(a.v, 1)} + (${UI.f(b.v, 1)} − ${UI.f(a.v, 1)})·${f2(cur.t)} = <b style="color:var(--x)">${UI.f(cur.v, 2)}</b></div>`;
        else {
          const y = cur.P.map((p) => UI.f(p[1], 2)), u = cur.s;
          s += `<div class="calc">Bezier: s = ${f2(u)}<br>${L({ en: '(solved so that x(s) = frame)', mn: '(x(s) = кадр байхаар олсон)', ja: '(x(s) = フレーム となるよう解く)' })}<br>v = (1−s)³·${y[0]} + 3(1−s)²s·${y[1]}<br>&nbsp;&nbsp;+ 3(1−s)s²·${y[2]} + s³·${y[3]}<br>= <b style="color:var(--x)">${UI.f(cur.v, 2)}</b></div>`;
        }
      }
      w.readout.innerHTML = s;
    });
  }

  // ------------------------------------------------------------------ widget: armature, skinning, FK / IK
  function rig(el) {
    const w = UI.frame(el, { aspect: 0.72, hint: { en: 'drag bones · hover the mesh', mn: 'ясыг чир · меш дээр хулганаа аваач', ja: 'ボーンをドラッグ・メッシュにカーソル' } });
    const g = w.g;
    const LEN = [2.2, 1.8, 1.0], J = [2.2, 4.0];
    const NAMES = [{ en: 'upper arm', mn: 'бугалга', ja: '上腕' }, { en: 'forearm', mn: 'шуу', ja: '前腕' }, { en: 'hand', mn: 'гар', ja: '手' }];
    const BCOL = ['#ff7b5c', '#5cc8ff', '#c38bff'];
    let ang = [15 * DEG, 50 * DEG, 10 * DEG], ik = false, blend = 0.45, mode = 'solid', wb = 1, bend = 1, showBones = true;
    let target = [3, 2.2], hover = -1, drag = null;

    const sl = ['Shoulder', 'Elbow', 'Wrist'].map((n, i) =>
      UI.slider(w.controls, {
        label: [{ en: 'Shoulder rotation', mn: 'Мөрний эргэлт', ja: '肩の回転' }, { en: 'Elbow rotation', mn: 'Тохойн эргэлт', ja: 'ひじの回転' }, { en: 'Wrist rotation', mn: 'Бугуйн эргэлт', ja: '手首の回転' }][i],
        min: i === 1 ? -150 : -90,
        max: i === 1 ? 150 : 90,
        step: 1,
        digits: 0,
        unit: '°',
        color: BCOL[i],
        value: Math.round(ang[i] / DEG),
        onInput: (v) => {
          ang[i] = v * DEG;
          if (ik && i < 2) ikT.set(false), (ik = false);
        },
      })
    );
    const ikT = UI.toggle(w.controls, { label: { en: '<b>IK</b>: drag a target, the arm solves itself', mn: '<b>IK</b>: зорилтыг чир, гар өөрөө шийднэ', ja: '<b>IK</b>：ターゲットをドラッグすると腕が自動で解く' }, onChange: (v) => { ik = v; if (v) target = tip2(); } });
    const r = UI.row(w.controls);
    UI.button(r, { en: 'Flip elbow', mn: 'Тохойг эргүүлэх', ja: 'ひじを反転' }, () => (bend = -bend));
    UI.button(r, { en: 'Rest pose <kbd>Alt</kbd>+<kbd>R</kbd>', mn: 'Rest pose <kbd>Alt</kbd>+<kbd>R</kbd>', ja: 'レストポーズ <kbd>Alt</kbd>+<kbd>R</kbd>' }, () => {
      ang = [0, 0, 0];
      ik = false;
      ikT.set(false);
      sl.forEach((s) => s.set(0));
    });
    UI.slider(w.controls, { label: { en: 'Weight blend at the joints', mn: 'Үе дэх жингийн холилт', ja: '関節でのウェイトのぼかし' }, min: 0, max: 0.9, step: 0.01, value: blend, onInput: (v) => (blend = v) });
    UI.seg(w.controls, { label: { en: 'Display', mn: 'Харагдац', ja: '表示' }, options: [['solid', 'Pose Mode'], ['weights', 'Weight Paint']], value: mode, onChange: (v) => (mode = v) });
    UI.seg(w.controls, { label: { en: 'Vertex group (bone) to paint', mn: 'Будах оройн бүлэг (яс)', ja: '表示する頂点グループ（ボーン）' }, options: NAMES.map((n, i) => [i, n]), value: wb, onChange: (v) => ((wb = v), (mode = 'weights'), el.querySelectorAll('.ui-seg')[0].children[1].click()) });
    UI.toggle(w.controls, { label: { en: 'Show bones', mn: 'Яс харуулах', ja: 'ボーンを表示' }, value: true, onChange: (v) => (showBones = v) });

    // rest-pose mesh: a tapered strip along +X
    const NX = 46, X0 = -0.25, X1 = 5.1;
    const rad = (x) => (x > 4.0 ? 0.3 : 0.44 - 0.03 * x);
    const rest = [];
    for (let c = 0; c <= NX; c++) {
      const x = X0 + ((X1 - X0) * c) / NX;
      for (const k of [-1, 0, 1]) rest.push([x, k * rad(x), 0]);
    }
    const vid = (c, k) => c * 3 + k;
    function weights(x) {
      const s = J.map((j) => (blend < 0.01 ? (x >= j ? 1 : 0) : smoothstep(clamp((x - (j - blend)) / (2 * blend), 0, 1))));
      return [1 - s[0], s[0] * (1 - s[1]), s[0] * s[1]];
    }
    const restX = [0, LEN[0], LEN[0] + LEN[1]];
    function bones() {
      const M = [];
      M[0] = M4.rotZ(ang[0]);
      M[1] = M4.chain(M[0], M4.translate(LEN[0], 0, 0), M4.rotZ(ang[1]));
      M[2] = M4.chain(M[1], M4.translate(LEN[1], 0, 0), M4.rotZ(ang[2]));
      const S = M.map((m, i) => M4.mul(m, M4.translate(-restX[i], 0, 0)));
      return { M, S };
    }
    const tip2 = () => {
      const { M } = bones();
      const p = M4.point(M[1], [LEN[1], 0, 0]);
      return [p[0], p[1]];
    };
    function solveIK() {
      const [a, b] = LEN;
      const raw = Math.hypot(target[0], target[1]);
      const d = clamp(raw, Math.abs(a - b) + 0.01, a + b - 0.0005);
      const cosE = (a * a + b * b - d * d) / (2 * a * b);
      const cosA = (a * a + d * d - b * b) / (2 * a * d);
      ang[1] = bend * (Math.PI - Math.acos(clamp(cosE, -1, 1)));
      ang[0] = Math.atan2(target[1], target[0]) - bend * Math.acos(clamp(cosA, -1, 1));
      ang[0] = Math.atan2(Math.sin(ang[0]), Math.cos(ang[0]));
      sl[0].set(Math.round(ang[0] / DEG));
      sl[1].set(Math.round(ang[1] / DEG));
      return { raw, d, cosE, reach: raw <= a + b };
    }

    let S0 = 1, O = [0, 0];
    const toS = (p) => [O[0] + p[0] * S0, O[1] - p[1] * S0];
    const toW = (x, y) => [(x - O[0]) / S0, (O[1] - y) / S0];
    function segD(p, a, b) {
      const ab = [b[0] - a[0], b[1] - a[1]], t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2), 0, 1);
      return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t);
    }
    let lastSkin = [];
    UI.pointer(w.canvas, {
      down(x, y) {
        if (ik) {
          drag = { t: 'target' };
          target = toW(x, y);
          return;
        }
        const { M } = bones();
        let best = -1, bd = 22;
        M.forEach((m, i) => {
          const hd = toS(M4.point(m, [0, 0, 0])), tl = toS(M4.point(m, [LEN[i], 0, 0]));
          const d = segD([x, y], hd, tl);
          if (d < bd) (bd = d), (best = i);
        });
        if (best >= 0) drag = { t: 'bone', i: best };
      },
      drag(x, y) {
        if (!drag) return;
        if (drag.t === 'target') return (target = toW(x, y));
        const i = drag.i, { M } = bones();
        const hd = M4.point(M[i], [0, 0, 0]), p = toW(x, y);
        const parent = i ? ang.slice(0, i).reduce((s, a) => s + a, 0) : 0;
        let a = Math.atan2(p[1] - hd[1], p[0] - hd[0]) - parent;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        const lim = i === 1 ? 150 : 90;
        ang[i] = clamp(a, -lim * DEG, lim * DEG);
        sl[i].set(Math.round(ang[i] / DEG));
      },
      up() {
        drag = null;
      },
      hover(x, y) {
        let best = -1, bd = 14;
        lastSkin.forEach((p, i) => {
          const q = toS(p), d = Math.hypot(q[0] - x, q[1] - y);
          if (d < bd) (bd = d), (best = i);
        });
        hover = best;
      },
      leave() {
        hover = -1;
      },
    });

    const ramp = (t) => {
      const stops = [[0, [20, 40, 200]], [0.25, [0, 190, 220]], [0.5, [30, 200, 60]], [0.75, [240, 220, 20]], [1, [240, 30, 20]]];
      for (let i = 0; i < 4; i++)
        if (t <= stops[i + 1][0]) {
          const u = (t - stops[i][0]) / 0.25;
          return `rgb(${[0, 1, 2].map((k) => Math.round(stops[i][1][k] + (stops[i + 1][1][k] - stops[i][1][k]) * u)).join(',')})`;
        }
      return 'rgb(240,30,20)';
    };

    APP.anim(el, () => {
      let ikInfo = null;
      if (ik) ikInfo = solveIK();
      S0 = g.w / 8.6;
      O = [g.w * 0.3, g.h * 0.52];
      const { M, S } = bones();
      const W = rest.map((p) => weights(p[0]));
      const skin = rest.map((p, vi) => {
        const out = [0, 0, 0];
        W[vi].forEach((wt, b) => {
          if (wt < 1e-4) return;
          const q = M4.point(S[b], p);
          out[0] += wt * q[0];
          out[1] += wt * q[1];
        });
        return out;
      });
      lastSkin = skin;
      g.begin(C.bg);
      const ctx = g.ctx;
      // grid + torso
      for (let gx = -4; gx <= 7; gx++) UI.draw.line(ctx, ...toS([gx, -7]), ...toS([gx, 7]), C.grid, 1);
      for (let gy = -7; gy <= 7; gy++) UI.draw.line(ctx, ...toS([-4, gy]), ...toS([7, gy]), C.grid, 1);
      ctx.fillStyle = '#3a3f47';
      const tl = toS([-2.4, 1.0]), br = toS([-0.2, -6]);
      ctx.beginPath();
      ctx.roundRect(tl[0], tl[1], br[0] - tl[0], br[1] - tl[1], 18);
      ctx.fill();
      // mesh
      for (let c = 0; c < NX; c++)
        for (let k = 0; k < 2; k++) {
          const ids = [vid(c, k), vid(c + 1, k), vid(c + 1, k + 1), vid(c, k + 1)];
          const pts = ids.map((i) => toS(skin[i]));
          let fill;
          if (mode === 'weights') fill = ramp(ids.reduce((s, i) => s + W[i][wb], 0) / 4);
          else {
            const x = rest[ids[0]][0];
            const wt = weights(x + 0.05);
            const dom = wt.indexOf(Math.max(...wt));
            fill = ['#d9a682', '#d2a07c', '#cf9b78'][dom];
          }
          ctx.fillStyle = fill;
          ctx.strokeStyle = 'rgba(0,0,0,.28)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      // bones (Blender-style octahedral silhouettes)
      if (showBones)
        M.forEach((m, i) => {
          const L0 = LEN[i];
          const P = [[0, 0], [L0 * 0.12, L0 * 0.1], [L0, 0], [L0 * 0.12, -L0 * 0.1]].map((q) => toS(M4.point(m, [q[0], q[1], 0])));
          ctx.fillStyle = mode === 'weights' && i === wb ? 'rgba(120,180,255,.85)' : 'rgba(40,44,52,.82)';
          ctx.strokeStyle = BCOL[i];
          ctx.lineWidth = 2;
          ctx.beginPath();
          P.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p)));
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          UI.draw.dot(ctx, ...P[0], 4.5, BCOL[i]);
        });
      // IK target
      if (ik) {
        const t = toS(target), tp = toS(tip2());
        if (ikInfo && !ikInfo.reach) {
          ctx.setLineDash([4, 4]);
          UI.draw.line(ctx, ...tp, ...t, C.yellow, 1.5);
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = C.yellow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t[0], t[1], 11, 0, Math.PI * 2);
        ctx.stroke();
        UI.draw.line(ctx, t[0] - 16, t[1], t[0] + 16, t[1], C.yellow, 1.5);
        UI.draw.line(ctx, t[0], t[1] - 16, t[0], t[1] + 16, C.yellow, 1.5);
        UI.draw.text(ctx, 'IK target', t[0] + 14, t[1] - 14, C.yellow, { size: 11 });
      }
      // hovered vertex
      let ro = '';
      if (hover >= 0) {
        const q = toS(skin[hover]);
        UI.draw.dot(ctx, ...q, 6, '#fff');
        UI.draw.dot(ctx, ...q, 4, C.accent);
        const wv = W[hover], p = rest[hover];
        ro += `<div class="ro-h">${L({ en: 'Vertex', mn: 'Орой', ja: '頂点' })} #${hover}: ${L({ en: 'rest position', mn: 'rest байрлал', ja: 'レスト位置' })} v = (${f2(p[0])}, ${f2(p[1])})</div>`;
        ro += wv.map((x, b) => `<div style="display:flex;align-items:center;gap:6px;font-size:12.5px"><span style="width:90px;color:${BCOL[b]}">${L(NAMES[b])}</span><span style="flex:1;height:8px;background:#333;border-radius:4px;overflow:hidden"><span style="display:block;height:100%;width:${x * 100}%;background:${BCOL[b]}"></span></span><span style="font-family:var(--mono);width:36px;text-align:right">${f2(x)}</span></div>`).join('');
        const parts = wv.map((x, b) => (x > 1e-3 ? { x, b, q: M4.point(S[b], p) } : null)).filter(Boolean);
        ro += `<div class="calc">v′ = ${parts.map((o) => `<span style="color:${BCOL[o.b]}">${f2(o.x)}·(${f2(o.q[0])}, ${f2(o.q[1])})</span>`).join(' + ')}<br>= <b>(${f2(skin[hover][0])}, ${f2(skin[hover][1])})</b></div>`;
      } else ro += `<p style="margin:0 0 6px;font-size:13px;color:var(--dim)">${L({ en: 'Hover over the mesh to see how one vertex is moved by its bones.', mn: 'Нэг орой яснуудаараа хэрхэн хөдөлдгийг харахын тулд меш дээр хулганаа аваач.', ja: 'メッシュにカーソルを当てると、1つの頂点がボーンでどう動くかが見えます。' })}</p>`;
      if (ikInfo) {
        const [a, b] = LEN;
        ro += `<div class="ro-h">${L({ en: 'IK by the law of cosines', mn: 'Косинусын теоремоор IK', ja: '余弦定理によるIK' })}</div><div class="calc">d = |target| = <b>${f2(ikInfo.raw)}</b>${ikInfo.reach ? '' : ` > ${f2(a + b)} ${L({ en: '(out of reach!)', mn: '(хүрэхгүй!)', ja: '（届かない！）' })}`}<br>cos γ = (a² + b² − d²) / (2ab)<br>= (${f2(a)}² + ${f2(b)}² − ${f2(ikInfo.d)}²)<br>&nbsp;&nbsp;/ (2·${f2(a)}·${f2(b)}) = <b>${f2(ikInfo.cosE)}</b><br>γ = ${UI.f(Math.acos(clamp(ikInfo.cosE, -1, 1)) / DEG, 1)}°<br>${L({ en: 'elbow bend', mn: 'тохойн нугалаа', ja: 'ひじの曲げ' })} = 180° − γ = <b>${UI.f(Math.abs(ang[1]) / DEG, 1)}°</b></div>`;
      }
      w.readout.innerHTML = ro;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Animation is numbers that change over time</h2>
<p>A film is a fast slideshow: usually <strong>24 frames per second</strong> (fps), 25 or 30 for TV and video, and 60 or more for games. Each frame is a separate rendered image (chapter {{#render}}). To animate, you don't change the scene for every frame by hand. You set <strong>keyframes</strong>: “at frame 1, Location X is 0; at frame 40, it is 10.” The computer fills in all the frames between them. This is called <strong>interpolation</strong>, or <em>in-betweening</em> (“tweening”).</p>
<p>Almost any property that has a number can be keyed: location, rotation, scale, a colour, a light's strength, a modifier setting. The value of one property over time, drawn as a graph, is called an <strong>F-curve</strong> (function curve). Blender's <strong>Graph Editor</strong> shows these curves. The <strong>Dope Sheet</strong> shows only <em>when</em> the keys are (diamonds), and the <strong>Timeline</strong> has the play controls and the current frame (the blue <em>playhead</em>).</p>
<div data-w="keyframes"></div>
${box('try', 'en', `<ul><li>Look at the <b>motion path</b> above the ball. With <b>Linear</b>, the dots are evenly spaced: the ball moves at constant speed and starts and stops instantly, like a robot. With <b>Bezier</b>, the dots crowd together near each key: the ball <em>eases in</em> and <em>eases out</em>. Animators call this “slow in, slow out”, one of the classic 12 principles of animation.</li>
<li><b>Constant</b> holds each value until the next key, so the ball jumps. Animators use this “stepped” mode while <em>blocking</em> out the main poses.</li>
<li>Drag a key up, down or sideways in the graph, or a diamond in the Dope Sheet. Change the fps: the same 100 frames last 8.3 s at 12 fps but only 1.7 s at 60 fps.</li></ul>`)}
${box('deep', 'en', `<p>Each Bezier segment uses 4 points: the two keys P₀ and P₃ and their two <em>handles</em> P₁ and P₂ (the little lines sticking out of each key):</p>
<div class="eq">B(s) = (1−s)³·P₀ + 3(1−s)²s·P₁ + 3(1−s)s²·P₂ + s³·P₃,&nbsp;&nbsp; s ∈ [0, 1]</div>
<p>Every point here has two numbers, (frame, value). The catch: s is not the frame. So for the current frame the computer first finds the s where the curve's frame-coordinate equals the current frame. It does this by repeatedly halving the range (bisection). Then it reads the value at that s. Blender's default <b>Auto Clamped</b> handles lie flat at peaks and valleys, so the motion never overshoots a key.</p>`)}
${box('blender', 'en', `<ul>
<li><kbd>I</kbd> in the 3D Viewport inserts a keyframe for the selected objects (location, rotation and scale by default). Hover over <em>any</em> property field and press <kbd>I</kbd> to key just that one. The field turns <span style="color:#e3c500">yellow</span> on a keyed frame and <span style="color:#6c4">green</span> in between. <kbd>Alt</kbd>+<kbd>I</kbd> deletes a key.</li>
<li><kbd>Space</kbd> play/pause · <kbd>←</kbd>/<kbd>→</kbd> one frame · <kbd>↑</kbd>/<kbd>↓</kbd> jump to the next/previous keyframe · <kbd>Shift</kbd>+<kbd>←</kbd> jump to the start.</li>
<li>The round ● <b>Auto Keying</b> button in the Timeline records a key whenever you change something.</li>
<li>Graph Editor: <kbd>T</kbd> sets the interpolation, <kbd>V</kbd> sets the handle type, <kbd>Shift</kbd>+<kbd>E</kbd> sets the extrapolation (Make Cyclic is useful for loops like a walk cycle).</li>
<li>Frame rate and range: <b>Output Properties</b> ▸ Frame Rate, and Start/End in the Timeline.</li></ul>`)}

<h2>Rigging: a skeleton inside the mesh</h2>
<p>A character mesh can have 50,000 vertices. Keying each of them is impossible. Instead, you build an <strong>armature</strong>: a skeleton of <strong>bones</strong>. A bone is just a transform (chapter 5), and the bones form a parent–child chain: the upper arm is the parent of the forearm, which is the parent of the hand. Rotating the shoulder carries everything after it, exactly like the sun–earth–moon example. The pose in which the mesh was modelled is the <strong>rest pose</strong> (bind pose).</p>
<p>Then every vertex gets a <strong>weight</strong> for each bone: how strongly that bone pulls it. In Blender, these are stored as <em>vertex groups</em> named after the bones. Each frame, the vertex is moved by every bone separately, and the results are mixed by the weights. This is <strong>linear blend skinning</strong>:</p>
<div class="eq">v′ = Σᵢ wᵢ · Mᵢ · Bᵢ⁻¹ · v &nbsp;&nbsp;&nbsp; (w₁ + w₂ + … = 1)</div>
<p>B<sub>i</sub>⁻¹ moves the vertex from rest-pose space into bone i's own space. M<sub>i</sub> then puts it where bone i is now. When the bone hasn't moved, M<sub>i</sub>·B<sub>i</sub>⁻¹ is the identity and the vertex stays where it is.</p>
<div data-w="rig"></div>
${box('try', 'en', `<ul><li>Bend the elbow, then set <b>Weight blend</b> to 0. Every vertex now follows exactly one bone (rigid weights), so the skin cracks open on one side of the elbow and overlaps on the other. Raise the blend and the joint bends smoothly.</li>
<li>Hover over a vertex near the elbow: you can see its two weights, where each bone alone would put it, and the weighted mix.</li>
<li>Switch to <b>Weight Paint</b>: the same colours as in Blender. <span style="color:#36f">Blue</span> = 0, <span style="color:#3c3">green</span> = 0.5, <span style="color:#f33">red</span> = 1.</li>
<li>Look at a strongly bent elbow with smooth weights: the inside gets thin. This “volume loss” is a known weakness of linear blend skinning. Riggers fix it with extra bones, <em>corrective shape keys</em>, or Blender's <b>Preserve Volume</b> option (dual quaternion skinning).</li></ul>`)}

<h2>FK and IK</h2>
<p><strong>Forward kinematics (FK)</strong>: you rotate each bone yourself, from the shoulder outwards, and the hand ends up wherever the angles put it. That is natural for swinging motions, like arms during a walk.</p>
<p><strong>Inverse kinematics (IK)</strong>: you place the <em>end</em> of the chain (a hand on a table, a foot on the floor) and the computer works out the angles. For two bones there is an exact answer from the <strong>law of cosines</strong>. The upper arm (a), the forearm (b) and the line from shoulder to target (d) form a triangle, so</p>
<div class="eq">d² = a² + b² − 2ab·cos γ &nbsp;⟹&nbsp; cos γ = (a² + b² − d²) / (2ab)</div>
<p>where γ is the angle inside the elbow. There are always two mirror-image solutions (elbow up or elbow down). In Blender, a <em>pole target</em> picks which one. Longer chains have no simple formula, so solvers adjust the angles step by step until the end reaches the target.</p>
${box('try', 'en', `<p>Turn on <b>IK</b> and drag the yellow target. The shoulder and elbow sliders now move by themselves: they show the solution. Drag the target farther than a + b = 4.0 and the arm can only point at it. Press <b>Flip elbow</b> to see the other solution.</p>`)}

<h2>More animation tools</h2>
<table class="t"><tr><td><b>Constraint</b></td><td>A rule that controls a transform: <em>Track To</em> (always face something), <em>Copy Rotation</em>, <em>Child Of</em>, <em>Limit Rotation</em>, <em>IK</em>.</td></tr>
<tr><td><b>Driver</b></td><td>A property calculated from other properties by an expression. For example, a door opens as a handle turns.</td></tr>
<tr><td><b>Shape key</b></td><td>A stored copy of all vertex positions (a smile, a blink). Mixing them: v = base + Σ wₖ·(keyₖ − base). Called <em>blend shapes</em> or <em>morph targets</em> in other programs.</td></tr>
<tr><td><b>Action / NLA</b></td><td>An action is a named clip of keyframes (Walk, Jump). The NLA editor layers and blends clips like tracks in a video editor.</td></tr>
<tr><td><b>Simulation</b></td><td>Cloth, rigid bodies, fluids, hair: computed frame by frame from physics instead of keyed, then <em>baked</em> (stored).</td></tr>
<tr><td><b>Motion blur</b></td><td>The renderer averages the scene over the time the shutter is open, so fast things smear like in a real camera.</td></tr></table>
${box('blender', 'en', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ <b>Armature</b>. In Edit Mode (<kbd>Tab</kbd>), <kbd>E</kbd> extrudes a new bone from the tip of the selected one.</li>
<li>Parent the mesh to the armature: select the mesh, then <kbd>Shift</kbd>-click the armature, then <kbd>Ctrl</kbd>+<kbd>P</kbd> ▸ <b>With Automatic Weights</b>. This creates one vertex group per bone and fills in the weights.</li>
<li><b>Pose Mode</b> (<kbd>Ctrl</kbd>+<kbd>Tab</kbd> with the armature selected) is where you animate. <kbd>Alt</kbd>+<kbd>R</kbd> / <kbd>Alt</kbd>+<kbd>G</kbd> / <kbd>Alt</kbd>+<kbd>S</kbd> clear rotation / location / scale back to the rest pose.</li>
<li><b>Weight Paint</b> mode lets you paint the weights with a brush. The vertex groups are listed in Object Data Properties (the green triangle tab).</li>
<li>In Pose Mode, <kbd>Shift</kbd>+<kbd>I</kbd> adds an IK constraint. Set its <b>Chain Length</b> (2 for an arm) and a <b>Pole Target</b>.</li>
<li>The built-in <b>Rigify</b> add-on generates a complete human rig, with FK/IK switches, from a simple “metarig”.</li></ul>`)}
${box('key', 'en', `<p>Animation = keyframes + interpolation (F-curves). Rigging = a bone hierarchy (chapter 5 transforms) + skinning weights that blend each vertex between bones. FK sets angles → position; IK sets position → angles.</p>`)}`,

    mn: `
<h2>Хөдөлгөөнт дүрс гэдэг нь цаг хугацаанд өөрчлөгддөг тоонууд</h2>
<p>Кино бол хурдан слайд шоу: ихэвчлэн <strong>секундэд 24 кадр</strong> (fps), ТВ болон видеод 25 эсвэл 30, тоглоомд 60 ба түүнээс дээш. Кадр бүр тусдаа рендерлэсэн зураг ({{#render}}-р бүлэг). Хөдөлгөөн хийхдээ та кадр бүрт үзэгдлийг гараар өөрчлөхгүй. <strong>Түлхүүр кадр</strong> (keyframe) тавина: «1-р кадрт Location X нь 0, 40-р кадрт 10». Компьютер тэдгээрийн хоорондох бүх кадрыг нөхнө. Үүнийг <strong>интерполяц</strong>, эсвэл <em>завсрын кадр</em> үүсгэх («tweening») гэнэ.</p>
<p>Тоон утгатай бараг бүх шинж чанарт түлхүүр тавьж болно: байрлал, эргэлт, хэмжээ, өнгө, гэрлийн хүч, модификаторын тохиргоо. Нэг шинж чанарын цаг хугацааны туршах утгыг график болгон зурсныг <strong>F-curve</strong> (функцийн муруй) гэнэ. Blender-ийн <strong>Graph Editor</strong> эдгээр муруйг харуулна. <strong>Dope Sheet</strong> зөвхөн түлхүүрүүд <em>хэзээ</em> байгааг (ромбо) харуулах ба <strong>Timeline</strong> дээр тоглуулах товчнууд болон одоогийн кадр (цэнхэр <em>playhead</em>) байна.</p>
<div data-w="keyframes"></div>
${box('try', 'mn', `<ul><li>Бөмбөгний дээрх <b>хөдөлгөөний зам</b>-ыг хар. <b>Linear</b> үед цэгүүд жигд зайтай: бөмбөг тогтмол хурдтай хөдөлж, робот шиг гэнэт хөдөлж эхлээд гэнэт зогсоно. <b>Bezier</b> үед цэгүүд түлхүүр бүрийн ойролцоо бөөгнөрнө: бөмбөг аажмаар хурдсаж (<em>ease in</em>), аажмаар удааширна (<em>ease out</em>). Аниматорууд үүнийг «slow in, slow out» гэдэг бөгөөд энэ нь хөдөлгөөнт дүрсийн сонгодог 12 зарчмын нэг.</li>
<li><b>Constant</b> дараагийн түлхүүр хүртэл утгаа барина, тиймээс бөмбөг үсэрнэ. Аниматорууд гол позуудыг <em>blocking</em> хийхдээ энэ «шаталсан» горимыг ашигладаг.</li>
<li>Графикт түлхүүрийг дээш, доош, хажуу тийш, эсвэл Dope Sheet дахь ромбыг чир. fps-ийг өөрчил: ижил 100 кадр 12 fps-д 8.3 секунд, 60 fps-д ердөө 1.7 секунд үргэлжилнэ.</li></ul>`)}
${box('deep', 'mn', `<p>Bezier хэсэг бүр 4 цэг ашиглана: хоёр түлхүүр P₀, P₃ ба тэдгээрийн хоёр <em>бариул</em> (handle) P₁, P₂ (түлхүүр бүрээс цухуйсан жижиг шугамууд):</p>
<div class="eq">B(s) = (1−s)³·P₀ + 3(1−s)²s·P₁ + 3(1−s)s²·P₂ + s³·P₃,&nbsp;&nbsp; s ∈ [0, 1]</div>
<p>Энд цэг бүр (кадр, утга) гэсэн хоёр тоотой. Гол асуудал: s бол кадр биш. Тиймээс компьютер эхлээд муруйн кадр-координат одоогийн кадртай тэнцэх s-ийг олно. Үүнийг мужийг дахин дахин хоёр хуваах (bisection) аргаар хийнэ. Дараа нь тэр s дээрх утгыг уншина. Blender-ийн анхдагч <b>Auto Clamped</b> бариулууд оргил ба хонхорт хэвтээ байдаг тул хөдөлгөөн түлхүүрээс хэтрэхгүй.</p>`)}
${box('blender', 'mn', `<ul>
<li>3D Viewport-д <kbd>I</kbd> нь сонгосон объектуудад түлхүүр кадр нэмнэ (анхдагчаар байрлал, эргэлт, хэмжээ). <em>Дурын</em> шинж чанарын талбар дээр хулганаа аваачаад <kbd>I</kbd> дарвал зөвхөн түүнд түлхүүр тавина. Түлхүүртэй кадр дээр талбар <span style="color:#e3c500">шар</span>, хооронд нь <span style="color:#6c4">ногоон</span> болно. <kbd>Alt</kbd>+<kbd>I</kbd> түлхүүрийг устгана.</li>
<li><kbd>Space</kbd> тоглуулах/зогсоох · <kbd>←</kbd>/<kbd>→</kbd> нэг кадр · <kbd>↑</kbd>/<kbd>↓</kbd> дараагийн/өмнөх түлхүүр рүү · <kbd>Shift</kbd>+<kbd>←</kbd> эхлэл рүү.</li>
<li>Timeline дахь дугуй ● <b>Auto Keying</b> товч таныг юм өөрчлөх бүрт түлхүүр бичнэ.</li>
<li>Graph Editor: <kbd>T</kbd> интерполяцыг, <kbd>V</kbd> бариулын төрлийг, <kbd>Shift</kbd>+<kbd>E</kbd> экстраполяцыг тохируулна (Make Cyclic нь алхааны давталт зэрэгт хэрэгтэй).</li>
<li>Кадрын давтамж ба муж: <b>Output Properties</b> ▸ Frame Rate, Timeline дахь Start/End.</li></ul>`)}

<h2>Rigging: мешийн доторх араг яс</h2>
<p>Дүрийн меш 50,000 оройтой байж болно. Тэдгээр бүрт түлхүүр тавих боломжгүй. Үүний оронд <strong>арматур</strong> бүтээнэ: <strong>яснуудаас</strong> (bone) бүрдсэн араг яс. Яс гэдэг нь зүгээр л хувиргалт (5-р бүлэг), яснууд эцэг-хүүхэд гинж үүсгэнэ: бугалга нь шууны эцэг, шуу нь гарын эцэг. Мөрийг эргүүлэхэд түүний араас байгаа бүх зүйл дагана, яг нар–дэлхий–сарны жишээ шиг. Мешийг загварчилсан позыг <strong>rest pose</strong> (bind pose) гэнэ.</p>
<p>Дараа нь орой бүр яс тус бүрээр <strong>жин</strong> (weight) авна: тэр яс оройг хэр хүчтэй татах вэ. Blender-т эдгээрийг яснуудын нэрээр нэрлэсэн <em>оройн бүлэг</em> (vertex group) болгон хадгална. Кадр бүрт орой яс тус бүрээр тусад нь хөдөлж, үр дүнг жингээр холино. Үүнийг <strong>шугаман холимог арьсжуулалт</strong> (linear blend skinning) гэнэ:</p>
<div class="eq">v′ = Σᵢ wᵢ · Mᵢ · Bᵢ⁻¹ · v &nbsp;&nbsp;&nbsp; (w₁ + w₂ + … = 1)</div>
<p>B<sub>i</sub>⁻¹ нь оройг rest pose-ийн огторгуйгаас i ясны өөрийн огторгуй руу шилжүүлнэ. Дараа нь M<sub>i</sub> түүнийг i яс одоо байгаа газар руу тавина. Яс хөдлөөгүй үед M<sub>i</sub>·B<sub>i</sub>⁻¹ нь нэгж матриц тул орой байрандаа үлдэнэ.</p>
<div data-w="rig"></div>
${box('try', 'mn', `<ul><li>Тохойг нугалаад <b>Жингийн холилт</b>-ыг 0 болго. Одоо орой бүр яг нэг ясыг дагана (хатуу жин), тиймээс тохойн нэг талд арьс ангайж, нөгөө талд давхцана. Холилтыг өсгөвөл үе зөөлөн нугарна.</li>
<li>Тохойн ойролцоох орой дээр хулганаа аваач: түүний хоёр жин, яс бүр дангаараа хаана тавих байсан, мөн жигнэсэн холимогийг харна.</li>
<li><b>Weight Paint</b> руу шилж: Blender-тэй ижил өнгө. <span style="color:#36f">Цэнхэр</span> = 0, <span style="color:#3c3">ногоон</span> = 0.5, <span style="color:#f33">улаан</span> = 1.</li>
<li>Зөөлөн жинтэй, хүчтэй нугалсан тохойг хар: дотор тал нь нимгэрнэ. Энэ «эзлэхүүн алдах» нь шугаман холимог арьсжуулалтын мэдэгдэж буй сул тал. Rigger-ууд үүнийг нэмэлт яс, <em>засварлах shape key</em>, эсвэл Blender-ийн <b>Preserve Volume</b> (dual quaternion skinning) сонголтоор засдаг.</li></ul>`)}

<h2>FK ба IK</h2>
<p><strong>Шулуун кинематик (FK)</strong>: та яс бүрийг мөрнөөс гадагш өөрөө эргүүлэх ба гар өнцгүүдийн тавьсан газарт очно. Энэ нь алхах үеийн гарын савлалт зэрэг дүүжлэх хөдөлгөөнд байгалийн.</p>
<p><strong>Урвуу кинематик (IK)</strong>: та гинжний <em>төгсгөлийг</em> (ширээн дээрх гар, шалан дээрх хөл) тавихад компьютер өнцгүүдийг тооцоолно. Хоёр ясны хувьд <strong>косинусын теоремоос</strong> яг хариу гарна. Бугалга (a), шуу (b), мөрнөөс зорилт хүртэлх шугам (d) гурвалжин үүсгэнэ:</p>
<div class="eq">d² = a² + b² − 2ab·cos γ &nbsp;⟹&nbsp; cos γ = (a² + b² − d²) / (2ab)</div>
<p>Энд γ бол тохойн доторх өнцөг. Үргэлж толин тусгал хоёр шийд бий (тохой дээш эсвэл доош). Blender-т <em>pole target</em> аль нэгийг сонгоно. Урт гинжинд энгийн томьёо байхгүй тул шийдэгч төгсгөл зорилтод хүртэл өнцгүүдийг алхам алхмаар тохируулна.</p>
${box('try', 'mn', `<p><b>IK</b>-г асааж шар зорилтыг чир. Мөр ба тохойн гулсагч одоо өөрөө хөдөлж шийдийг харуулна. Зорилтыг a + b = 4.0-оос хол чирвэл гар зөвхөн түүн рүү чиглэж чадна. Нөгөө шийдийг харахын тулд <b>Тохойг эргүүлэх</b> дар.</p>`)}

<h2>Бусад хөдөлгөөний хэрэгслүүд</h2>
<table class="t"><tr><td><b>Constraint</b></td><td>Хувиргалтыг удирдах дүрэм: <em>Track To</em> (үргэлж ямар нэг зүйл рүү харах), <em>Copy Rotation</em>, <em>Child Of</em>, <em>Limit Rotation</em>, <em>IK</em>.</td></tr>
<tr><td><b>Driver</b></td><td>Бусад шинж чанараас илэрхийллээр тооцоолсон шинж чанар. Жишээ нь бариулыг эргүүлэхэд хаалга нээгдэнэ.</td></tr>
<tr><td><b>Shape key</b></td><td>Бүх оройн байрлалын хадгалсан хуулбар (инээмсэглэл, нүд ирмэх). Холих нь: v = base + Σ wₖ·(keyₖ − base). Бусад программд <em>blend shape</em> эсвэл <em>morph target</em> гэнэ.</td></tr>
<tr><td><b>Action / NLA</b></td><td>Action бол түлхүүр кадрын нэртэй клип (Walk, Jump). NLA засварлагч клипүүдийг видео засварлагчийн зам шиг давхарлаж холино.</td></tr>
<tr><td><b>Симуляц</b></td><td>Даавуу, хатуу бие, шингэн, үс: түлхүүрээр биш физикээр кадр бүрт тооцоолоод <em>bake</em> хийнэ (хадгална).</td></tr>
<tr><td><b>Motion blur</b></td><td>Рендерлэгч хаалт нээлттэй байх хугацааны туршах үзэгдлийг дундажлах тул хурдан зүйлс жинхэнэ камерынх шиг бүдгэрнэ.</td></tr></table>
${box('blender', 'mn', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ <b>Armature</b>. Edit Mode-д (<kbd>Tab</kbd>) <kbd>E</kbd> сонгосон ясны үзүүрээс шинэ яс сунгана.</li>
<li>Мешийг арматурт холбох: мешийг сонгоод, <kbd>Shift</kbd> дарж арматурыг сонго, дараа нь <kbd>Ctrl</kbd>+<kbd>P</kbd> ▸ <b>With Automatic Weights</b>. Энэ нь яс бүрт нэг оройн бүлэг үүсгэж жинг бөглөнө.</li>
<li><b>Pose Mode</b> (арматурыг сонгоод <kbd>Ctrl</kbd>+<kbd>Tab</kbd>) дээр хөдөлгөөн хийнэ. <kbd>Alt</kbd>+<kbd>R</kbd> / <kbd>Alt</kbd>+<kbd>G</kbd> / <kbd>Alt</kbd>+<kbd>S</kbd> эргэлт / байрлал / хэмжээг rest pose руу буцаана.</li>
<li><b>Weight Paint</b> горимд жинг бийрээр будна. Оройн бүлгүүд Object Data Properties (ногоон гурвалжин таб)-д жагсана.</li>
<li>Pose Mode-д <kbd>Shift</kbd>+<kbd>I</kbd> IK constraint нэмнэ. <b>Chain Length</b> (гарт 2) болон <b>Pole Target</b>-ыг тохируул.</li>
<li>Суулгасан <b>Rigify</b> нэмэлт нь энгийн «metarig»-ээс FK/IK шилжүүлэгтэй бүрэн хүний rig үүсгэнэ.</li></ul>`)}
${box('key', 'mn', `<p>Хөдөлгөөнт дүрс = түлхүүр кадр + интерполяц (F-curve). Rigging = ясны шатлал (5-р бүлгийн хувиргалт) + орой бүрийг яснуудын хооронд холих арьсжуулалтын жин. FK өнцгөөс байрлал, IK байрлалаас өнцөг гаргана.</p>`)}`,

    ja: `
<h2>アニメーションとは、時間とともに変わる数値</h2>
<p>映画は高速なスライドショーです。ふつうは<strong>1秒あたり24フレーム</strong>（fps）、テレビや動画では25か30、ゲームでは60以上。各フレームは別々にレンダリングされた画像です（第{{#render}}章）。アニメーションを作るとき、フレームごとにシーンを手で変えたりはしません。<strong>キーフレーム</strong>を打ちます：「1フレーム目で Location X は0、40フレーム目で10」。そのあいだのフレームはすべてコンピューターが埋めます。これを<strong>補間</strong>（中割り、トゥイーン）といいます。</p>
<p>数値を持つプロパティなら、ほぼ何にでもキーを打てます：位置、回転、スケール、色、ライトの強さ、モディファイアーの設定。1つのプロパティの値を時間に沿ってグラフにしたものを <strong>Fカーブ</strong>（関数カーブ）といいます。Blenderの <strong>Graph Editor</strong> はこのカーブを表示します。<strong>Dope Sheet</strong> はキーが<em>いつ</em>あるか（ひし形）だけを表示し、<strong>Timeline</strong> には再生ボタンと現在のフレーム（青い<em>再生ヘッド</em>）があります。</p>
<div data-w="keyframes"></div>
${box('try', 'ja', `<ul><li>ボールの上の<b>モーションパス</b>を見てください。<b>Linear</b> では点が等間隔です。ボールは一定の速さで動き、ロボットのように急に動き出して急に止まります。<b>Bezier</b> では点が各キーの近くで詰まります。ボールはゆっくり加速し（<em>イーズイン</em>）、ゆっくり減速します（<em>イーズアウト</em>）。アニメーターはこれを「スローイン・スローアウト」と呼び、アニメーションの古典的な12原則の1つです。</li>
<li><b>Constant</b> は次のキーまで値を保つので、ボールはパッと跳びます。アニメーターは主要なポーズを決める<em>ブロッキング</em>の段階で、この「ステップ」モードを使います。</li>
<li>グラフ上のキーを上下左右に、または Dope Sheet のひし形をドラッグしてみましょう。fpsも変えてみてください。同じ100フレームでも、12 fpsなら8.3秒、60 fpsならたった1.7秒です。</li></ul>`)}
${box('deep', 'ja', `<p>ベジェの各区間は4つの点を使います。2つのキー P₀ と P₃、そしてそれぞれの<em>ハンドル</em> P₁ と P₂（キーから伸びている短い線）です：</p>
<div class="eq">B(s) = (1−s)³·P₀ + 3(1−s)²s·P₁ + 3(1−s)s²·P₂ + s³·P₃,&nbsp;&nbsp; s ∈ [0, 1]</div>
<p>ここでの点はどれも (フレーム, 値) の2つの数を持ちます。落とし穴は、s がフレームそのものではないことです。そこでコンピューターはまず、カーブのフレーム座標が現在のフレームと等しくなる s を探します。範囲を半分にしていく方法（二分法）で求めます。そしてその s での値を読み取ります。Blenderの既定の <b>Auto Clamped</b> ハンドルは山と谷で水平になるので、動きがキーを行き過ぎることはありません。</p>`)}
${box('blender', 'ja', `<ul>
<li>3Dビューポートで <kbd>I</kbd> を押すと、選択オブジェクトにキーフレームが入ります（既定では位置・回転・スケール）。<em>どんな</em>プロパティ欄でも、カーソルを乗せて <kbd>I</kbd> を押せばそれだけにキーを打てます。キーのあるフレームでは欄が<span style="color:#e3c500">黄色</span>に、そのあいだでは<span style="color:#6c4">緑</span>になります。<kbd>Alt</kbd>+<kbd>I</kbd> でキーを削除。</li>
<li><kbd>Space</kbd> 再生/停止 · <kbd>←</kbd>/<kbd>→</kbd> 1フレーム移動 · <kbd>↑</kbd>/<kbd>↓</kbd> 次/前のキーフレームへ · <kbd>Shift</kbd>+<kbd>←</kbd> 先頭へ。</li>
<li>Timelineの丸い ● <b>自動キー挿入</b>（Auto Keying）ボタンをオンにすると、何かを変えるたびにキーが記録されます。</li>
<li>Graph Editor：<kbd>T</kbd> で補間、<kbd>V</kbd> でハンドルの種類、<kbd>Shift</kbd>+<kbd>E</kbd> で外挿を設定（Make Cyclic は歩きのループなどに便利）。</li>
<li>フレームレートと範囲：<b>Output Properties</b> ▸ Frame Rate、Timelineの Start/End。</li></ul>`)}

<h2>リギング：メッシュの中の骨格</h2>
<p>キャラクターのメッシュは5万頂点もあることがあります。そのすべてにキーを打つのは不可能です。そこで<strong>アーマチュア</strong>、つまり<strong>ボーン</strong>でできた骨格を作ります。ボーンはただのトランスフォーム（第5章）で、ボーンどうしは親子のチェーンになっています。上腕は前腕の親、前腕は手の親。肩を回せば、その先のすべてがついてきます。太陽・地球・月の例とまったく同じです。メッシュをモデリングしたときのポーズを<strong>レストポーズ</strong>（バインドポーズ）といいます。</p>
<p>次に、各頂点がボーンごとの<strong>ウェイト</strong>を持ちます。そのボーンにどれだけ強く引っぱられるか、です。Blenderでは、ボーンと同じ名前の<em>頂点グループ</em>として保存されます。毎フレーム、頂点はボーンごとに別々に動かされ、その結果がウェイトで混ぜられます。これが<strong>線形ブレンドスキニング</strong>です：</p>
<div class="eq">v′ = Σᵢ wᵢ · Mᵢ · Bᵢ⁻¹ · v &nbsp;&nbsp;&nbsp; (w₁ + w₂ + … = 1)</div>
<p>B<sub>i</sub>⁻¹ は頂点をレストポーズの空間からボーン i 自身の空間へ移します。M<sub>i</sub> がそれを、いまボーン i がある場所に置きます。ボーンが動いていなければ M<sub>i</sub>·B<sub>i</sub>⁻¹ は単位行列なので、頂点はその場にとどまります。</p>
<div data-w="rig"></div>
${box('try', 'ja', `<ul><li>ひじを曲げてから<b>ウェイトのぼかし</b>を0にしてみましょう。各頂点がちょうど1本のボーンだけに従う（リジッドなウェイト）ので、ひじの片側で皮膚が裂け、反対側で重なります。ぼかしを上げると関節がなめらかに曲がります。</li>
<li>ひじの近くの頂点にカーソルを当てると、2つのウェイト、それぞれのボーン単独ならどこへ動かすか、そしてウェイトで混ぜた結果が見えます。</li>
<li><b>Weight Paint</b> に切り替えると、Blenderと同じ色で表示されます。<span style="color:#36f">青</span>＝0、<span style="color:#3c3">緑</span>＝0.5、<span style="color:#f33">赤</span>＝1。</li>
<li>なめらかなウェイトでひじを強く曲げると、内側がやせて見えます。この「体積の減少」は線形ブレンドスキニングの有名な弱点です。リガーは補助ボーン、<em>補正シェイプキー</em>、またはBlenderの <b>Preserve Volume</b>（デュアルクォータニオンスキニング）で対処します。</li></ul>`)}

<h2>FKとIK</h2>
<p><strong>フォワードキネマティクス（FK）</strong>：肩から順に各ボーンを自分で回し、手は角度の結果として決まる位置に行きます。歩くときの腕の振りのような、振り子のような動きに向いています。</p>
<p><strong>インバースキネマティクス（IK）</strong>：チェーンの<em>先端</em>（テーブルの上の手、床の上の足）を置くと、コンピューターが角度を計算します。ボーンが2本なら、<strong>余弦定理</strong>で正確な答えが出ます。上腕 (a)、前腕 (b)、肩からターゲットまでの線 (d) は三角形をつくるので</p>
<div class="eq">d² = a² + b² − 2ab·cos γ &nbsp;⟹&nbsp; cos γ = (a² + b² − d²) / (2ab)</div>
<p>γ はひじの内側の角度です。解はいつも鏡写しの2つ（ひじが上か下か）。Blenderでは<em>ポールターゲット</em>でどちらにするかを選びます。もっと長いチェーンには簡単な公式がないので、ソルバーが先端がターゲットに届くまで少しずつ角度を調整します。</p>
${box('try', 'ja', `<p><b>IK</b> をオンにして黄色のターゲットをドラッグしましょう。肩とひじのスライダーがひとりでに動いて解を示します。a + b = 4.0 より遠くへドラッグすると、腕はそちらを指すことしかできません。<b>ひじを反転</b>でもう1つの解が見られます。</p>`)}

<h2>そのほかのアニメーション道具</h2>
<table class="t"><tr><td><b>コンストレイント</b></td><td>トランスフォームを制御するルール：<em>Track To</em>（常に何かの方を向く）、<em>Copy Rotation</em>、<em>Child Of</em>、<em>Limit Rotation</em>、<em>IK</em>。</td></tr>
<tr><td><b>ドライバー</b></td><td>ほかのプロパティから式で計算されるプロパティ。たとえば、ドアノブを回すとドアが開く。</td></tr>
<tr><td><b>シェイプキー</b></td><td>全頂点の位置を保存したコピー（笑顔、まばたき）。混ぜ方：v = base + Σ wₖ·(keyₖ − base)。ほかのソフトでは<em>ブレンドシェイプ</em>や<em>モーフターゲット</em>と呼ばれます。</td></tr>
<tr><td><b>アクション／NLA</b></td><td>アクションは名前つきのキーフレームのクリップ（Walk、Jump）。NLAエディターは、動画編集のトラックのようにクリップを重ねて混ぜます。</td></tr>
<tr><td><b>シミュレーション</b></td><td>布、剛体、流体、髪：キーではなく物理でフレームごとに計算し、<em>ベイク</em>（保存）します。</td></tr>
<tr><td><b>モーションブラー</b></td><td>シャッターが開いているあいだのシーンをレンダラーが平均するので、本物のカメラのように速いものがぶれます。</td></tr></table>
${box('blender', 'ja', `<ul>
<li><kbd>Shift</kbd>+<kbd>A</kbd> ▸ <b>Armature</b>。編集モード（<kbd>Tab</kbd>）で <kbd>E</kbd> を押すと、選択したボーンの先端から新しいボーンを押し出せます。</li>
<li>メッシュをアーマチュアにペアレント：メッシュを選び、<kbd>Shift</kbd>+クリックでアーマチュアを選んで、<kbd>Ctrl</kbd>+<kbd>P</kbd> ▸ <b>With Automatic Weights</b>。ボーンごとに頂点グループが作られ、ウェイトが自動で入ります。</li>
<li>アニメーションは<b>ポーズモード</b>（アーマチュアを選んで <kbd>Ctrl</kbd>+<kbd>Tab</kbd>）で行います。<kbd>Alt</kbd>+<kbd>R</kbd> / <kbd>Alt</kbd>+<kbd>G</kbd> / <kbd>Alt</kbd>+<kbd>S</kbd> で回転／位置／スケールをレストポーズに戻します。</li>
<li><b>Weight Paint</b> モードではブラシでウェイトを塗れます。頂点グループは Object Data Properties（緑の三角形のタブ）に並んでいます。</li>
<li>ポーズモードで <kbd>Shift</kbd>+<kbd>I</kbd> を押すとIKコンストレイントが追加されます。<b>Chain Length</b>（腕なら2）と <b>Pole Target</b> を設定しましょう。</li>
<li>標準アドオンの <b>Rigify</b> は、シンプルな「メタリグ」から、FK/IK切り替えつきの完全な人型リグを生成します。</li></ul>`)}
${box('key', 'ja', `<p>アニメーション＝キーフレーム＋補間（Fカーブ）。リギング＝ボーンの階層（第5章のトランスフォーム）＋各頂点をボーンのあいだで混ぜるスキンウェイト。FKは角度から位置を、IKは位置から角度を決める。</p>`)}`,
  };

  APP.chapter({
    id: 'animation',
    num: 18,
    part: 2,
    title: { en: 'Animation & rigging', mn: 'Хөдөлгөөнт дүрс ба rigging', ja: 'アニメーションとリギング' },
    lead: {
      en: 'Keyframes, F-curves and easing; then bones, skin weights and the triangle math behind IK.',
      mn: 'Түлхүүр кадр, F-curve, easing; дараа нь яс, арьсны жин, IK-ийн цаадах гурвалжны математик.',
      ja: 'キーフレーム、Fカーブ、イージング。そしてボーン、スキンウェイト、IKの裏にある三角形の数学。',
    },
    blurb: { en: 'Keyframes, interpolation, armatures, skinning, FK/IK.', mn: 'Түлхүүр кадр, интерполяц, арматур, арьсжуулалт, FK/IK.', ja: 'キーフレーム・補間・アーマチュア・スキニング・FK/IK。' },
    body,
    widgets: { keyframes, rig },
  });
})();
